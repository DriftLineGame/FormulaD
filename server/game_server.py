"""
Formula D (SCODE digital edition) - game server.

  * GAME server  on 127.0.0.1:8767 - the pages talk to it over a WebSocket (/ws). The Cloudflare
                                     tunnel started by run.py makes it reachable from the internet.

Rooms live in memory. A room ends when the host ends it or after 4 hours without activity;
profile photos are deleted with the room.

Run it with start-server.bat (which runs run.py), not directly, so the tunnel starts too.
"""
import asyncio, base64, copy, hashlib, json, os, re, secrets, sqlite3, string, sys, time
from aiohttp import web, WSMsgType

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import engine, radio

GAME_NAME = "Formula D"
VERSION = "Beta 2.2"
GAME_PORT = 8767
ALLOWED_ORIGINS = {"https://driftlinegame.github.io", "http://localhost:8000", "http://127.0.0.1:8000"}

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "data")
os.makedirs(DATA, exist_ok=True)
STARTED = time.time()
FAST = os.environ.get("FD_FAST") == "1"      # tests: bots move instantly
INTRO_SECONDS = 0 if FAST else int(os.environ.get("FD_INTRO", "19"))            # qualifying results (5 s) + track fly-over (14 s), then lights out
TRACK = engine.Track()


def log(msg):
    print(time.strftime("[%H:%M:%S] ") + msg, flush=True)


def now():
    return int(time.time() * 1000)


# ------------------------------------------------------------------ database (race history + phone error reports)
db = sqlite3.connect(os.path.join(DATA, "game.db"), isolation_level=None, check_same_thread=False)
db.row_factory = sqlite3.Row
db.execute("PRAGMA journal_mode=WAL")
db.executescript("""
CREATE TABLE IF NOT EXISTS races(id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, room TEXT, mode TEXT, laps INTEGER, players INTEGER, winner TEXT, results TEXT);
CREATE TABLE IF NOT EXISTS client_errors(id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, ip TEXT, ver TEXT, place TEXT, msg TEXT, stack TEXT, ua TEXT);
""")


def q(sql, *a):
    return [dict(r) for r in db.execute(sql, a).fetchall()]


def q1(sql, *a):
    r = db.execute(sql, a).fetchone()
    return dict(r) if r else None


HITS = {}


def rate_ok(key, per_minute):
    t = time.time()
    h = [x for x in HITS.get(key, []) if x > t - 60]
    if len(h) >= per_minute:
        HITS[key] = h
        return False
    HITS[key] = h + [t]
    return True


def client_ip(request):
    return request.headers.get("CF-Connecting-IP") or request.remote or "?"


def cors(request, resp):
    origin = request.headers.get("Origin", "")
    if origin in ALLOWED_ORIGINS:
        resp.headers["Access-Control-Allow-Origin"] = origin
        resp.headers["Vary"] = "Origin"
        resp.headers["Access-Control-Allow-Headers"] = "Content-Type"
        resp.headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS"
    return resp


# ------------------------------------------------------------------ rooms
TEAM_COLORS = ["#2f8fe0", "#e0453a", "#2e9e57", "#efc22e", "#eef1f5"]
TEAM_NAMES = ["Blue", "Red", "Green", "Yellow", "White"]
CAR_COLORS = ["#2f8fe0", "#e0453a", "#2e9e57", "#efc22e", "#eef1f5", "#ff8a1f", "#9b5de5", "#ff5fa2", "#22c7c7", "#3a3f4b"]
NAME_RE = re.compile(r"^[^\x00-\x1f<>]{1,16}$")
COLOR_RE = re.compile(r"^#[0-9a-fA-F]{6}$")
ROOMS = {}


def new_code():
    while True:
        c = "".join(secrets.choice("ABCDEFGHJKLMNPQRSTUVWXYZ") for _ in range(4))
        if c not in ROOMS:
            return c


REACTIONS = ["🔥", "😂", "😱", "👏", "😭", "😡", "🏎️", "💨", "👀", "🙏", "💀", "🎉"]


def clean_settings(s, old=None):
    o = dict(old or dict(mode="beginner", laps=1, pits=0, timer=45, teams=False, buildCar=False, longRepair=True, drs=False, radio=True, radioPerLap=3))
    s = s if isinstance(s, dict) else {}
    if s.get("mode") in ("beginner", "advanced"):
        o["mode"] = s["mode"]
    if "laps" in s:
        o["laps"] = max(1, min(10, int(s.get("laps") or 1)))
        if "pits" not in s:
            o["pits"] = max(0, o["laps"] - 1)
    if "pits" in s:
        o["pits"] = max(0, min(9, int(s.get("pits") or 0)))
    if "timer" in s:
        t = int(s.get("timer") or 0)
        o["timer"] = 0 if t <= 0 else max(10, min(180, t))
    if "radioPerLap" in s:
        o["radioPerLap"] = max(0, min(10, int(s.get("radioPerLap") or 0)))
    for k in ("teams", "buildCar", "longRepair", "drs", "radio"):
        if k in s:
            o[k] = bool(s[k])
    if o["mode"] == "beginner":
        o["buildCar"] = False
        o["drs"] = False
    return o


class Room:
    def __init__(self, settings):
        self.code = new_code()
        self.host_key = secrets.token_urlsafe(16)
        self.settings = clean_settings(settings)
        self.players = {}            # pid -> dict
        self.order = []              # join order
        self.teams = [dict(name=TEAM_NAMES[i], color=TEAM_COLORS[i]) for i in range(5)]
        self.socks = {}              # ws -> dict(role, pid)
        self.race = None
        self.history = []
        self.photos = {}
        self.team_chat = {}         # team -> [messages] (private between teammates)
        self.react_last = {}
        self.ev_at = time.time()
        self.team_last = {}
        self.created = now()
        self.touched = now()
        self.deadline = None
        self.bot_due = None
        self.state_id = 0
        self.tv_seen = 0            # last race event the TV finished showing
        self.wait_timer = None      # turn timer that starts once the TV has caught up
        self.ended = False

    # ---------------------------------------------------------- lobby
    def add_player(self, name, number=None, color=None, bot=False):
        pid = "p" + secrets.token_hex(4)
        used_n = {p["number"] for p in self.players.values()}
        n = number if (isinstance(number, int) and 1 <= number <= 99 and number not in used_n) else \
            next(x for x in range(1, 100) if x not in used_n)
        used_c = {p["color"] for p in self.players.values()}
        col = color if (isinstance(color, str) and COLOR_RE.match(color) and color not in used_c) else \
            next((c for c in CAR_COLORS if c not in used_c), CAR_COLORS[0])
        p = dict(pid=pid, key=secrets.token_urlsafe(12), name=name, number=n, color=col, team=None,
                 bot=bot, online=False, photo=0, build=None, joined=now())
        if self.settings["teams"]:
            p["team"] = self.free_team()
        self.players[pid] = p
        self.order.append(pid)
        return p

    def free_team(self, skip=None):
        for i in range(5):
            if sum(1 for p in self.players.values() if p["team"] == i and p["pid"] != skip) < 2:
                return i
        return None

    def public_players(self):
        out = []
        for pid in self.order:
            p = self.players.get(pid)
            if not p:
                continue
            d = {k: p[k] for k in ("pid", "name", "number", "color", "team", "bot", "online", "photo")}
            d["build"] = p["build"] if self.settings.get("buildCar") else None
            if self.settings["teams"] and p["team"] is not None:
                d["color"] = self.teams[p["team"]]["color"]
            out.append(d)
        return out

    # ---------------------------------------------------------- race
    def start_race(self):
        players = []
        for i, pid in enumerate(self.order):
            p = self.players[pid]
            team = p["team"] if self.settings["teams"] else None
            box = (team * 2 + sum(1 for q in players if q.get("team") == team)) if team is not None else i
            players.append(dict(pid=pid, name=p["name"], team=team, box=(9 - box) % 10, bot=p["bot"], build=p["build"]))
        self.race = engine.Race(TRACK, self.settings, players)
        self.intro_until = None
        self.history = []
        self.team_chat, self.team_last = {}, {}
        self.arm_timer()

    def snapshot(self):
        if self.race:
            self.history.append(copy.deepcopy(self.race, memo={id(TRACK): TRACK}))
            self.history = self.history[-40:]

    def arm_timer(self):
        r = self.race
        self.deadline = None
        self.bot_due = None
        if not r or r.phase == "done":
            return
        t = self.settings.get("timer") or 0
        if r.phase == "grid":
            humans = [p for p in r.grid_tied if not self.is_bot(p) and r.grid_rolls.get(p) is None]
            if not humans:
                self.bot_due = time.time() + (0 if FAST else 0.8)
            elif t:
                self.deadline = time.time() + t
            if any(self.is_bot(p) and r.grid_rolls.get(p) is None for p in r.grid_tied):
                self.bot_due = time.time() + (0 if FAST else 1.0)
            return
        if r.phase == "intro":
            if not getattr(self, "intro_until", None):
                self.intro_start = time.time()
                self.intro_until = time.time() + INTRO_SECONDS
            return
        c = r.current()
        self.wait_timer = None
        if c and self.is_bot(c.pid):
            self.bot_due = time.time() + (0 if FAST else 1.2)     # and the TV must have caught up (see ticker)
        elif t:
            self.wait_timer = t

    def tv_watching(self):
        return any(v.get("role") == "tv" for v in self.socks.values())

    def tv_caught_up(self):
        r = self.race
        return FAST or not r or not self.tv_watching() or self.tv_seen >= r.ev_id

    def is_bot(self, pid):
        p = self.players.get(pid)
        return (not p) or p["bot"]

    def public_state(self):
        r = self.race
        st = dict(code=self.code, version=VERSION, settings=self.settings, players=self.public_players(),
                  teams=self.teams, deadline=int(self.deadline * 1000) if self.deadline else None, now=now(),
                  canUndo=bool(self.history), tvSeen=self.tv_seen, tvWatching=self.tv_watching(),
                  introStart=int(self.intro_start * 1000) if getattr(self, "intro_until", None) else None,
                  introUntil=int(self.intro_until * 1000) if getattr(self, "intro_until", None) else None)
        if r:
            cars = {}
            for pid, c in r.cars.items():
                cars[pid] = dict(space=c.space, gear=c.gear, wp=c.wp, wpStart=c.wp_start, status=c.status,
                                 crossings=c.crossings, rank=c.rank, inBox=c.in_box, box=c.box, stops=c.cstops,
                                 stopCorner=c.stop_corner, pits=c.pits_used, spun=c.spun, started=c.started,
                                 lastRoll=getattr(c, "last_roll", None), grid=getattr(c, "grid_pos", None),
                                 place=getattr(c, "place", None), points=getattr(c, "points", None),
                                 dist=round(r.dist(c), 5), maxGear=c.max_gear_next, forceFirst=c.force_first,
                                 repair=c.repair)
            pend = r.pending
            if pend and pend.get("options"):
                pend = dict(pend)
            st["race"] = dict(phase=r.phase, round=r.round, order=r.order, turn=r.turn_idx,
                              current=r.current().pid if r.current() else None, pending=pend, cars=cars,
                              debris=sorted(r.debris), gridRolls=r.grid_rolls, gridTied=sorted(r.grid_tied),
                              laps=r.laps, maxPits=r.max_pits, teamPool=r.team_pool,
                              results=getattr(r, "results", None), teamResults=getattr(r, "team_results", None),
                              events=r.events[-80:], radioQ=radio.QUESTIONS,
                              radioUsed={pid: c.radio_used.get(max(1, min(r.laps, c.crossings)), 0) for pid, c in r.cars.items()},
                              drsArmed={pid: c.drs_ok for pid, c in r.cars.items()})
        return st

    async def broadcast(self):
        self.touched = now()
        self.state_id += 1
        msg = json.dumps(dict(t="state", s=self.public_state()), separators=(",", ":"))
        dead = []
        for ws in list(self.socks):
            try:
                await ws.send_str(msg)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.socks.pop(ws, None)

    def record_result(self):
        r = self.race
        if not r or getattr(r, "recorded", False) or r.phase != "done":
            return
        r.recorded = True
        res = [dict(name=self.players.get(pid, {}).get("name", "?"), status=r.cars[pid].status) for pid in r.results]
        db.execute("INSERT INTO races(ts, room, mode, laps, players, winner, results) VALUES(?,?,?,?,?,?,?)",
                   (now(), self.code, self.settings["mode"], r.laps, len(r.cars), res[0]["name"] if res else "", json.dumps(res)))


# ------------------------------------------------------------------ websocket
async def ws_handler(request):
    origin = request.headers.get("Origin", "")
    if origin and origin not in ALLOWED_ORIGINS:
        return web.Response(status=403, text="Origin not allowed")
    ip = client_ip(request)
    if not rate_ok(ip + "|ws", 40):
        return web.Response(status=429, text="Slow down")
    ws = web.WebSocketResponse(heartbeat=25, max_msg_size=400 * 1024)
    await ws.prepare(request)
    me = dict(room=None, role=None, pid=None, hits=[])
    try:
        async for msg in ws:
            if msg.type != WSMsgType.TEXT:
                continue
            t = time.time()
            me["hits"] = [x for x in me["hits"] if x > t - 5] + [t]
            if len(me["hits"]) > 60:
                await ws.send_str(json.dumps(dict(t="error", msg="Too many messages.")))
                continue
            try:
                m = json.loads(msg.data)
                if not isinstance(m, dict):
                    continue
                await handle(ws, me, m, ip)
            except Exception as e:
                log(f"!! ws error: {e!r}")
                try:
                    await ws.send_str(json.dumps(dict(t="error", msg="Something went wrong with that.")))
                except Exception:
                    pass
    finally:
        room = ROOMS.get(me["room"])
        if room:
            room.socks.pop(ws, None)
            if me["pid"] and me["pid"] in room.players and not any(v.get("pid") == me["pid"] for v in room.socks.values()):
                room.players[me["pid"]]["online"] = False
                await room.broadcast()
    return ws


async def send(ws, **kw):
    await ws.send_str(json.dumps(kw, separators=(",", ":")))


def name_ok(n):
    return isinstance(n, str) and NAME_RE.match(n.strip() or "x") and n.strip()


async def handle(ws, me, m, ip):
    t = m.get("t")
    if t == "ping":
        return await send(ws, t="pong")
    if t == "create":
        if not rate_ok(ip + "|create", 6):
            return await send(ws, t="error", msg="Too many rooms made. Try again in a minute.")
        room = Room(m.get("settings"))
        ROOMS[room.code] = room
        me.update(room=room.code, role="host")
        room.socks[ws] = dict(role="host")
        log(f"Room {room.code} created")
        await send(ws, t="hosting", code=room.code, key=room.host_key)
        return await room.broadcast()

    code = str(m.get("code") or me.get("room") or "").upper()[:6]
    room = ROOMS.get(code)
    if not room:
        return await send(ws, t="error", msg="That room code isn't open. Check the code on the TV.", code="noroom")

    if t == "host":
        if not secrets.compare_digest(str(m.get("key", "")), room.host_key):
            return await send(ws, t="error", msg="Host key doesn't match.")
        me.update(room=code, role="host")
        room.socks[ws] = dict(role="host")
        await send(ws, t="hosting", code=code, key=room.host_key)
        return await send(ws, t="state", s=room.public_state())

    if t == "tvdone":
        if me.get("role") == "tv" and me.get("room") == code:
            try:
                seen = max(room.tv_seen, int(m.get("ev") or 0))
            except (TypeError, ValueError):
                return
            if seen != room.tv_seen:
                room.tv_seen = seen
                # tiny message so phones know what the TV has shown (dice reveal, the car before you finished driving)
                for w, info in list(room.socks.items()):
                    if info.get("role") == "player":
                        try:
                            await send(w, t="tv", seen=seen)
                        except Exception:
                            pass
        return

    if t == "watch":
        me.update(room=code, role="tv")
        room.socks[ws] = dict(role="tv")
        return await send(ws, t="state", s=room.public_state())

    if t == "join":
        if not rate_ok(ip + "|join", 12):
            return await send(ws, t="error", msg="Too many tries. Wait a moment.")
        nm = name_ok(m.get("name"))
        if not nm:
            return await send(ws, t="error", msg="Pick a name up to 16 letters.")
        if room.race:
            return await send(ws, t="error", msg="This race has already started. Ask the host to start a new one.")
        if len(room.players) >= 10:
            return await send(ws, t="error", msg="This room is full (10 drivers).")
        p = room.add_player(nm)
        p["online"] = True
        me.update(room=code, role="player", pid=p["pid"])
        room.socks[ws] = dict(role="player", pid=p["pid"])
        await send(ws, t="joined", code=code, pid=p["pid"], key=p["key"])
        return await room.broadcast()

    if t == "rejoin":
        p = room.players.get(str(m.get("pid")))
        if not p or not secrets.compare_digest(str(m.get("key", "")), p["key"]):
            return await send(ws, t="error", msg="Couldn't rejoin. Join again with the code.", code="norejoin")
        p["online"] = True
        if room.race and p["bot"] and not p.get("kicked"):
            p["bot"] = False
            room.arm_timer()
        me.update(room=code, role="player", pid=p["pid"])
        room.socks[ws] = dict(role="player", pid=p["pid"])
        await send(ws, t="joined", code=code, pid=p["pid"], key=p["key"])
        if team_log_for(room, p["pid"]):
            await send(ws, t="teamlog", msgs=team_log_for(room, p["pid"]))
        return await room.broadcast()

    is_host = me.get("role") == "host" and me.get("room") == code
    pid = me.get("pid") if me.get("room") == code else None
    p = room.players.get(pid) if pid else None
    r = room.race

    # ---------------------------------------------------------- lobby: player profile
    if t == "profile" and p and not r:
        if "name" in m and name_ok(m["name"]):
            p["name"] = name_ok(m["name"])
        if "number" in m:
            try:
                n = int(m["number"])
            except (TypeError, ValueError):
                n = 0
            if 1 <= n <= 99:
                if any(q["number"] == n and q["pid"] != pid for q in room.players.values()):
                    await send(ws, t="error", msg=f"Number {n} is taken. Pick another.")
                else:
                    p["number"] = n
        if "color" in m and isinstance(m["color"], str) and COLOR_RE.match(m["color"]) and not room.settings["teams"]:
            if any(q["color"].lower() == m["color"].lower() and q["pid"] != pid for q in room.players.values()):
                await send(ws, t="error", msg="Someone already has that colour.")
            else:
                p["color"] = m["color"]
        if "team" in m and room.settings["teams"]:
            tm = m["team"]
            if isinstance(tm, int) and 0 <= tm < 5 and sum(1 for q in room.players.values() if q["team"] == tm and q["pid"] != pid) < 2:
                p["team"] = tm
        if "build" in m:
            p["build"] = m["build"] if engine.valid_build(m["build"]) else None
        return await room.broadcast()

    if t == "photo" and p:
        data = str(m.get("data") or "")
        if not data.startswith("data:image/jpeg;base64,") or len(data) > 300 * 1024:
            return await send(ws, t="error", msg="That photo is too big.")
        try:
            room.photos[pid] = base64.b64decode(data.split(",", 1)[1])
        except Exception:
            return
        p["photo"] += 1
        return await room.broadcast()

    # ---------------------------------------------------------- host controls
    if is_host:
        if t == "settings" and not r:
            room.settings = clean_settings(m.get("settings"), room.settings)
            if room.settings["teams"]:
                for q in room.players.values():
                    if q["team"] is None:
                        q["team"] = room.free_team(q["pid"])
            return await room.broadcast()
        if t == "team":
            i = m.get("index")
            if isinstance(i, int) and 0 <= i < 5:
                if name_ok(m.get("name")):
                    room.teams[i]["name"] = name_ok(m["name"])
                if isinstance(m.get("color"), str) and COLOR_RE.match(m["color"]):
                    room.teams[i]["color"] = m["color"]
            return await room.broadcast()
        if t == "assign" and not r:
            q = room.players.get(str(m.get("pid")))
            tm = m.get("team")
            if q and (tm is None or (isinstance(tm, int) and 0 <= tm < 5)):
                q["team"] = tm
            return await room.broadcast()
        if t == "addbot" and not r and len(room.players) < 10:
            n = sum(1 for q in room.players.values() if q["bot"]) + 1
            room.add_player(f"Bot {n}", bot=True)
            return await room.broadcast()
        if t == "kick":
            q = room.players.get(str(m.get("pid")))
            if q:
                if r:
                    q["bot"], q["kicked"] = True, True
                    room.arm_timer()
                else:
                    room.players.pop(q["pid"], None)
                    room.order = [x for x in room.order if x != q["pid"]]
                    room.photos.pop(q["pid"], None)
                    for w, info in list(room.socks.items()):
                        if info.get("pid") == q["pid"]:
                            await send(w, t="kicked")
            return await room.broadcast()
        if t == "start" and not r:
            if len(room.players) < 2:
                return await send(ws, t="error", msg="You need at least 2 drivers (add a bot to test).")
            if room.settings["teams"] and any(q["team"] is None for q in room.players.values()):
                return await send(ws, t="error", msg="Every driver needs a team first.")
            room.start_race()
            log(f"Room {code}: race started with {len(room.players)} drivers ({room.settings['mode']}, {room.settings['laps']} laps)")
            return await room.broadcast()
        if t == "skipintro" and r and r.phase == "intro":
            r.begin()
            room.intro_until = None
            after_change(room)
            return await room.broadcast()
        if t == "undo" and room.history:
            last_id = room.race.ev_id
            room.race = room.history.pop()
            room.race.ev_id = max(room.race.ev_id, last_id)     # event ids only go up, so screens see what follows
            room.race.ev("undo")
            room.arm_timer()
            return await room.broadcast()
        if t == "restart" and r:
            room.race = None
            room.history = []
            room.deadline = room.bot_due = None
            return await room.broadcast()
        if t == "end":
            await close_room(room, "The host ended the room.")
            return

    # ---------------------------------------------------------- race actions (players)
    if not r or not p:
        return
    await race_action(room, pid, m, ws)


async def radio_call(room, pid, m, ws):
    r = room.race
    q = str(m.get("q") or "")
    if not room.settings.get("radio") or q not in radio.QIDS or not r or r.phase in ("grid", "intro", "done"):
        return
    c = r.cars.get(pid)
    if not c:
        return
    lap = max(1, min(r.laps, c.crossings))
    per = room.settings.get("radioPerLap", 3)
    used = c.radio_used.get(lap, 0)
    if per and used >= per:
        return await send(ws, t="radio", q=q, lines=[f"No radio calls left this lap ({per} per lap). They reset next lap."], left=0)
    c.radio_used[lap] = used + 1
    try:
        lines = radio.answer(r, pid, q)
    except Exception as e:
        log(f"!! radio error: {e!r}")
        lines = ["Radio's breaking up. Try again."]
    left = (per - used - 1) if per else None
    await send(ws, t="radio", q=q, lines=lines, left=left)


def team_log_for(room, pid):
    p = room.players.get(pid)
    if not p or not room.settings.get("teams") or p.get("team") is None:
        return []
    return room.team_chat.get(p["team"], [])[-60:]


async def team_msg(room, pid, m):
    """private chat between the two drivers of a team"""
    p = room.players.get(pid)
    if not p or not room.settings.get("teams") or p.get("team") is None:
        return
    text = " ".join(str(m.get("text") or "").split())[:200]
    if not text:
        return
    last = room.team_last.get(pid, 0)
    if time.time() - last < 0.7:
        return
    room.team_last[pid] = time.time()
    msg = dict(id=secrets.token_hex(4), pid=pid, name=p["name"], text=text, ts=now())
    log_ = room.team_chat.setdefault(p["team"], [])
    log_.append(msg)
    del log_[:-60]
    for ws, v in list(room.socks.items()):
        q = room.players.get(v.get("pid")) if v.get("role") == "player" else None
        if q and q.get("team") == p["team"]:
            await send(ws, t="team", msg=msg)


async def race_action(room, pid, m, ws=None):
    r = room.race
    t = m.get("t")
    if t == "radio":
        return await radio_call(room, pid, m, ws)
    if t == "team":
        return await team_msg(room, pid, m)
    if t == "react":
        e = str(m.get("e") or "")
        if e not in REACTIONS:
            return
        last = room.react_last.get(pid, 0)
        if time.time() - last < 1.0:
            return
        room.react_last[pid] = time.time()
        for w, info in list(room.socks.items()):
            if info.get("role") == "tv":
                try:
                    await send(w, t="react", e=e, pid=pid)
                except Exception:
                    pass
        return
    if t == "steps":
        c = r.current()
        if not c or c.pid != pid or r.phase not in ("move", "slip"):
            return
        path = [str(x) for x in (m.get("path") or [])][:40]
        o = r.route_option(c, path) if len(path) > 1 else None
        info = None
        if o:
            info = {k: o[k] for k in ("to", "steps", "brake", "penalty", "elim", "debris", "spin", "finish", "collide")}
            info["over"] = [[r.t.corners[k]["name"], n] for k, n in o["over"]]
            info["slipNext"] = r._slip_possible(c, o["to"]) if o["to"] != "PIT" and not o["finish"] else False
        return await send(ws, t="steps", path=path, next=r.route_next(c, path), opt=info, roll=r.pending.get("roll"))
    ent = str(m.get("entropy", ""))[:200]
    before = r.ev_id
    if r.phase == "grid" and t == "roll":
        room.snapshot()
        r.grid_roll(pid, ent)
    elif r.current() and r.current().pid == pid:
        if t == "gear":
            try:
                r.select_gear(pid, int(m.get("g")))
            except (TypeError, ValueError):
                return
            return await room.broadcast()
        if t == "drs":
            r.set_drs(pid, m.get("on"))
            return await room.broadcast()
        if t == "roll":
            if r.phase == "gear" and not room.tv_caught_up() and time.time() - room.ev_at < 25:
                return await send(ws, t="error", msg="Wait for the TV to finish the last move.", code="tvbusy")
            room.snapshot()
            if r.phase == "start":
                r.start_roll(pid, ent)
            else:
                g = m.get("g")
                r.roll(pid, ent, int(g) if isinstance(g, int) else None)
        elif t == "move":
            room.snapshot()
            ok = r.choose_path(pid, m["path"]) if isinstance(m.get("path"), list) else r.choose(pid, str(m.get("to")))
            if not ok:
                room.history.pop()
                return await send(ws, t="error", msg="That route isn't allowed. Try again.")
    if r.ev_id != before:
        after_change(room)
        await room.broadcast()


def after_change(room):
    room.ev_at = time.time()
    room.arm_timer()
    if room.race and room.race.phase == "done":
        room.record_result()


async def close_room(room, why):
    room.ended = True
    for ws in list(room.socks):
        try:
            await send(ws, t="closed", msg=why)
            await ws.close()
        except Exception:
            pass
    room.photos.clear()
    ROOMS.pop(room.code, None)
    log(f"Room {room.code} closed: {why}")


async def ticker():
    """turn timer, bots, and cleaning up old rooms"""
    while True:
        await asyncio.sleep(0.02 if FAST else 0.25)
        t = time.time()
        for room in list(ROOMS.values()):
            try:
                r = room.race
                if now() - room.touched > 4 * 3600 * 1000:
                    await close_room(room, "Closed after 4 hours without play.")
                    continue
                if not r or r.phase == "done":
                    continue
                acted = False
                if r.phase == "intro":
                    if room.intro_until and t >= room.intro_until:
                        r.begin()
                        room.intro_until = None
                        acted = True
                elif room.wait_timer and (room.tv_caught_up() or t - room.touched / 1000 > 60):
                    room.deadline = t + room.wait_timer
                    room.wait_timer = None
                    await room.broadcast()
                elif room.bot_due and t >= room.bot_due and (room.tv_caught_up() or t - room.bot_due > 40):
                    room.bot_due = None
                    if r.phase == "grid":
                        for pid in sorted(r.grid_tied):
                            if room.is_bot(pid) and r.grid_rolls.get(pid) is None:
                                r.grid_roll(pid)
                    else:
                        room.snapshot()
                        engine.autoplay_step(r)
                    acted = True
                elif room.deadline and t >= room.deadline:
                    room.deadline = None
                    room.snapshot()
                    if r.phase == "grid":
                        for pid in sorted(r.grid_tied):
                            if r.grid_rolls.get(pid) is None:
                                r.grid_roll(pid)
                    else:
                        r.ev("timeout", pid=r.current().pid if r.current() else None)
                        if r.phase == "gear":      # out of time: roll the gear that's selected
                            r.roll(r.current().pid)
                        else:
                            engine.autoplay_step(r)
                    acted = True
                if acted:
                    after_change(room)
                    await room.broadcast()
            except Exception as e:
                log(f"!! ticker error in room {room.code}: {e!r}")
                room.bot_due = None
                room.deadline = time.time() + 30


# ------------------------------------------------------------------ plain HTTP endpoints
async def game_handler(request):
    if request.method == "OPTIONS":
        return cors(request, web.Response(status=204))
    path = request.path
    try:
        if path == "/api/health":
            return cors(request, web.json_response({"ok": True, "game": GAME_NAME, "version": VERSION}))
        if path == "/api/photo":
            room = ROOMS.get(request.query.get("room", "").upper())
            img = room.photos.get(request.query.get("pid", "")) if room else None
            if not img:
                return cors(request, web.Response(status=404))
            return cors(request, web.Response(body=img, content_type="image/jpeg", headers={"Cache-Control": "max-age=3600"}))
        if path == "/api/client-error" and request.method == "POST":
            ip = client_ip(request)
            if not rate_ok(ip + "|err", 10):
                return cors(request, web.json_response({"ok": False}, status=429))
            raw = await request.content.read(8 * 1024)
            b = json.loads(raw or b"{}")
            clip = lambda k, n: str(b.get(k) or "")[:n]
            db.execute("INSERT INTO client_errors(ts, ip, ver, place, msg, stack, ua) VALUES(?,?,?,?,?,?,?)",
                       (now(), ip, clip("ver", 12), clip("where", 60), clip("msg", 300), clip("stack", 1500), clip("ua", 200)))
            db.execute("DELETE FROM client_errors WHERE id <= (SELECT MAX(id) FROM client_errors) - 300")
            log(f"!! Error on a player's device ({clip('where', 60)}): {clip('msg', 300)}")
            return cors(request, web.json_response({"ok": True}))
        return cors(request, web.json_response({"ok": False, "error": "Unknown endpoint"}, status=404))
    except Exception as e:
        log(f"!! Error in {path}: {e!r}")
        return cors(request, web.json_response({"ok": False, "error": "Server error"}, status=500))


# ------------------------------------------------------------------ start
async def main():
    game = web.Application(client_max_size=512 * 1024)
    game.router.add_get("/ws", ws_handler)
    game.router.add_route("*", "/{tail:.*}", game_handler)
    runner = web.AppRunner(game, access_log=None)
    await runner.setup()
    await web.TCPSite(runner, "127.0.0.1", GAME_PORT).start()
    log(f"{GAME_NAME} server {VERSION} running on port {GAME_PORT}")
    asyncio.create_task(ticker())
    while True:
        await asyncio.sleep(3600)


if __name__ == "__main__":
    try:
        asyncio.run(main())
    except KeyboardInterrupt:
        pass
