"""SCODE Wordy: a card word game for the TV + phones (Quiddler-style rules).
aiohttp websocket server on 127.0.0.1:8771, reached through a Cloudflare quick tunnel (see run.py)."""
import asyncio, base64, json, os, random, re, secrets, string, time
from collections import Counter
from aiohttp import web, WSMsgType

VERSION = "2.0"
PORT = 8771
FAST = os.environ.get("WORDY_FAST") == "1"
ALLOWED_ORIGINS = {"https://driftlinegame.github.io", "http://localhost:8000", "http://127.0.0.1:8000"}
NAME_RE = re.compile(r"^[^\x00-\x1f<>]{1,14}$")
AVATARS = ["🦊", "🐸", "🐼", "🦁", "🐙", "🦄", "🐵", "🐧", "🐯", "🐻", "🐨", "🦖", "🐷", "🐔", "🦉", "🐢", "👽", "🤖", "👻", "🎃", "🤠", "🧙", "🦸", "🧛"]
COLORS = ["#ff4d5e", "#1f8bff", "#2fd37a", "#ffc94a", "#3fd5ff", "#ff8a2b", "#ff6fb1", "#b8f03a"]
ROUNDS = 8
MAX_PLAYERS = 8
CHALLENGE_SECS = 10

# ---------------------------------------------------------------- deck (118 cards: two 59-card decks)
DIST = {"A": (2, 10), "B": (8, 2), "C": (8, 2), "D": (5, 4), "E": (2, 12), "F": (6, 2), "G": (6, 4), "H": (7, 2), "I": (2, 8),
        "J": (13, 2), "K": (8, 2), "L": (3, 4), "M": (5, 2), "N": (5, 6), "O": (2, 8), "P": (6, 2), "Q": (15, 2), "R": (5, 6),
        "S": (3, 4), "T": (3, 6), "U": (4, 6), "V": (11, 2), "W": (10, 2), "X": (12, 2), "Y": (4, 4), "Z": (14, 2),
        "CL": (10, 2), "ER": (7, 2), "IN": (7, 2), "QU": (9, 2), "TH": (9, 2)}
CARDS = []
for letter, (pts, n) in DIST.items():
    for _ in range(n):
        CARDS.append(dict(id=len(CARDS), l=letter, p=pts))
assert len(CARDS) == 118

# ---------------------------------------------------------------- dictionary (ENABLE word list, public domain)
_here = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(_here, "words.txt"), encoding="utf-8") as f:
    WORDLIST = [w.strip().lower() for w in f if w.strip().isalpha()]
WORDS = set(WORDLIST)

ROOMS = {}
HITS = {}
PHOTOS = {}


def T(sec):
    return 0.5 if FAST else sec


def now_ms():
    return int(time.time() * 1000)


def log(msg):
    print(time.strftime("[%H:%M:%S] ") + msg, flush=True)


def rate_ok(key, per_min):
    t = time.time()
    h = [x for x in HITS.get(key, []) if x > t - 60]
    if len(h) >= per_min:
        HITS[key] = h
        return False
    h.append(t)
    HITS[key] = h
    return True


def clean_text(s, n=80):
    s = " ".join(str(s or "").split())[:n]
    return re.sub(r"[<>]", "", s)


def card(i):
    return CARDS[i]


def spell(ids):
    return "".join(CARDS[i]["l"] for i in ids).lower()


def word_pts(ids):
    return sum(CARDS[i]["p"] for i in ids)


def best_word(hand):
    """Highest-scoring dictionary word that can be made from these card ids (for hints)."""
    have = Counter()
    tokens = {}
    for i in hand:
        l = CARDS[i]["l"].lower()
        have.update(l)
        tokens.setdefault(l, []).append(i)
    total = sum(have.values())
    best = None
    for w in WORDLIST:
        if len(w) > total or len(w) < 2:
            continue
        ok = True
        for ch in set(w):
            if w.count(ch) > have[ch]:
                ok = False
                break
        if not ok:
            continue
        # split the word into the cards we hold (single letters and double-letter cards)
        pools = {k: list(v) for k, v in tokens.items()}
        found = []

        def dfs(pos):
            if pos == len(w):
                return True
            for size in (2, 1):
                tok = w[pos:pos + size]
                if len(tok) == size and pools.get(tok):
                    cid = pools[tok].pop()
                    found.append(cid)
                    if dfs(pos + size):
                        return True
                    found.pop()
                    pools[tok].append(cid)
            return False
        if dfs(0) and len(found) >= 2:
            sc = (word_pts(found), len(w))
            if best is None or sc > best[0]:
                best = (sc, list(found), w)
    return best


class Room:
    def __init__(self):
        self.code = "".join(random.choice("ABCDEFGHJKLMNPQRSTUVWXYZ") for _ in range(4))
        while self.code in ROOMS:
            self.code = "".join(random.choice("ABCDEFGHJKLMNPQRSTUVWXYZ") for _ in range(4))
        self.host_key = secrets.token_urlsafe(12)
        self.players, self.order, self.socks = {}, [], {}
        self.settings = dict(timer=0, hints=2, bonus="longest")
        self.touched = time.time()
        self.seq = 0
        self.reset_game()

    def reset_game(self):
        self.phase = "lobby"
        self.deadline = None
        self.wait_from = None
        self.round = 0
        self.dealer = -1
        self.events = []
        self.history = []          # per-round results
        self.stats = dict(chal_won=Counter(), best_word=None, longest=None, best_round=None)
        for p in self.players.values():
            p["score"] = 0
        self.clear_round()

    def clear_round(self):
        self.deck, self.discard, self.hands = [], [], {}
        self.turn, self.step = 0, "draw"
        self.out_pid, self.last_left = None, []
        self.laid, self.penalty, self.hints_left = {}, Counter(), {}
        self.chal = None
        self.result = None
        self.turn_started = time.time()

    # ------------------------------------------------------------ players
    def add_player(self, name):
        pid = secrets.token_hex(4)
        used_a = {p["avatar"] for p in self.players.values()}
        used_c = {p["color"] for p in self.players.values()}
        av = next((a for a in AVATARS if a not in used_a), random.choice(AVATARS))
        co = next((c for c in COLORS if c not in used_c), random.choice(COLORS))
        p = dict(pid=pid, name=name, avatar=av, color=co, key=secrets.token_urlsafe(10), online=True, score=0, photo=0)
        self.players[pid] = p
        self.order.append(pid)
        return p

    def event(self, **kw):
        self.seq += 1
        kw["seq"] = self.seq
        self.events = (self.events + [kw])[-20:]

    # ------------------------------------------------------------ round flow
    def start_round(self):
        self.round += 1
        self.clear_round()
        n = len(self.order)
        self.dealer = (self.dealer + 1) % n
        deck = list(range(len(CARDS)))
        random.shuffle(deck)
        size = self.round + 2
        for pid in self.order:
            self.hands[pid] = [deck.pop() for _ in range(size)]
            self.laid[pid] = []
            self.hints_left[pid] = self.settings["hints"]
        self.discard = [deck.pop()]
        self.deck = deck
        self.turn = (self.dealer + 1) % n
        self.phase = "play"
        self.event(k="deal", round=self.round, size=size)
        self.begin_turn()

    def cur(self):
        return self.order[self.turn]

    def begin_turn(self):
        self.step = "draw"
        self.turn_started = time.time()
        t = self.settings["timer"]
        self.deadline = time.time() + T(t) if t else None

    def next_turn(self):
        if self.out_pid is None:
            self.turn = (self.turn + 1) % len(self.order)
            return self.begin_turn()
        if not self.last_left:
            return self.end_round()
        self.turn = self.order.index(self.last_left[0])
        self.begin_turn()

    def draw(self, pid, src):
        if src == "discard" and self.discard:
            cid = self.discard.pop()
        else:
            if not self.deck:                         # reshuffle the discard pile (keeping the top card)
                top = self.discard.pop() if self.discard else None
                self.deck = self.discard
                random.shuffle(self.deck)
                self.discard = [top] if top is not None else []
                self.event(k="reshuffle")
            if not self.deck:
                return None
            cid = self.deck.pop()
            src = "deck"
        self.hands[pid].append(cid)
        self.step = "discard"
        self.event(k="draw", pid=pid, src=src, card=card(cid) if src == "discard" else None)
        return cid

    def do_discard(self, pid, cid):
        self.hands[pid].remove(cid)
        self.discard.append(cid)
        self.event(k="discard", pid=pid, card=card(cid))

    def lay(self, pid, words, cid):
        """Lay words (going out, or on a last turn) then discard."""
        going_out = self.out_pid is None
        for ids in words:
            for i in ids:
                self.hands[pid].remove(i)
            self.laid[pid].append(dict(cards=list(ids), word=spell(ids), pts=word_pts(ids),
                                       letters=len(spell(ids)), status="ok", challenger=None))
        self.do_discard(pid, cid)
        if going_out:
            self.out_pid = pid
            n = len(self.order)
            i = self.order.index(pid)
            self.last_left = [self.order[(i + k) % n] for k in range(1, n)]
            self.event(k="out", pid=pid)
        else:
            self.event(k="laid", pid=pid, n=len(words))
        others = [p for p in self.order if p != pid and self.players[p]["online"]]
        if words and others:
            self.chal = dict(pid=pid, responded=[], going_out=going_out, start=len(self.laid[pid]) - len(words))
            self.phase = "challenge"
            self.deadline = time.time() + T(CHALLENGE_SECS)
            self.wait_from = None
        else:
            self.after_lay(pid)

    def after_lay(self, pid):
        self.phase = "play"
        self.chal = None
        if pid in self.last_left:
            self.last_left.remove(pid)
        self.next_turn()

    def resolve_challenges(self):
        c = self.chal
        pid = c["pid"]
        results = []
        for w in self.laid[pid][c["start"]:]:
            if w["challenger"]:
                valid = w["word"] in WORDS
                loser = w["challenger"] if valid else pid
                winner = pid if valid else w["challenger"]
                self.penalty[loser] += w["pts"]
                self.stats["chal_won"][winner] += 1
                if not valid:
                    w["status"] = "invalid"
                else:
                    w["status"] = "upheld"
                results.append(dict(word=w["word"], valid=valid, challenger=w["challenger"], pid=pid, pts=w["pts"], loser=loser))
        c["results"] = results
        if results:
            self.phase = "chal_r"
            self.deadline = time.time() + T(3 + 3.2 * len(results))
        else:
            self.after_lay(pid)

    def auto_turn(self):
        """Timer ran out (or the player's phone dropped): draw from the deck and throw away the priciest card."""
        pid = self.cur()
        if self.step == "draw":
            self.draw(pid, "deck")
        hand = self.hands[pid]
        if not hand:
            return self.next_turn()
        cid = max(hand, key=lambda i: CARDS[i]["p"])
        if self.out_pid is not None:
            self.lay(pid, [], cid)
        else:
            self.do_discard(pid, cid)
            self.next_turn()

    def end_round(self):
        res = {}
        for pid in self.order:
            valid = [w for w in self.laid.get(pid, []) if w["status"] != "invalid"]
            wp = sum(w["pts"] for w in valid)
            unused = self.hands.get(pid, [])
            up = word_pts(unused)
            res[pid] = dict(words=[dict(word=w["word"], cards=[card(i) for i in w["cards"]], pts=w["pts"], letters=w["letters"], status=w["status"])
                                   for w in self.laid.get(pid, [])], unused=[card(i) for i in unused], wp=wp, up=up,
                            base=max(0, wp - up), bonus=[], pen=self.penalty.get(pid, 0), nwords=len(valid),
                            longest=max([w["letters"] for w in valid], default=0))
        bonuses = {}
        kinds = ["longest", "most"] if len(self.order) > 2 else [self.settings["bonus"]]
        for kind in kinds:
            key = "longest" if kind == "longest" else "nwords"
            top = max((r[key] for r in res.values()), default=0)
            winners = [p for p, r in res.items() if r[key] == top]
            if top > 0 and len(winners) == 1:
                bonuses[kind] = winners[0]
                res[winners[0]]["bonus"].append(kind)
        for pid, r in res.items():
            r["total"] = r["base"] + 10 * len(r["bonus"]) - r["pen"]
            self.players[pid]["score"] += r["total"]
            for w in r["words"]:
                if w["status"] == "invalid":
                    continue
                if not self.stats["best_word"] or w["pts"] > self.stats["best_word"]["pts"]:
                    self.stats["best_word"] = dict(pid=pid, word=w["word"], pts=w["pts"])
                if not self.stats["longest"] or w["letters"] > self.stats["longest"]["letters"]:
                    self.stats["longest"] = dict(pid=pid, word=w["word"], letters=w["letters"])
            if not self.stats["best_round"] or r["total"] > self.stats["best_round"]["pts"]:
                self.stats["best_round"] = dict(pid=pid, pts=r["total"], round=self.round)
        ranks = self.ranks()
        self.history.append(dict(round=self.round, scores={p: self.players[p]["score"] for p in self.order}, ranks=ranks))
        self.result = dict(res=res, bonuses=bonuses, out=self.out_pid)
        self.phase = "round_end"
        self.deadline = time.time() + T(14 + 4 * len(self.order))
        self.event(k="round_end", round=self.round)

    def ranks(self):
        s = sorted(self.order, key=lambda p: -self.players[p]["score"])
        return {p: s.index(p) + 1 for p in self.order}

    def finish(self):
        self.phase = "game_over"
        self.deadline = None
        aw = []
        st = self.stats
        if st["best_word"]:
            aw.append(dict(k="best_word", title="Best Word", icon="🏅", pid=st["best_word"]["pid"], detail=f'{st["best_word"]["word"].upper()} · {st["best_word"]["pts"]} pts'))
        if st["longest"]:
            aw.append(dict(k="longest", title="Longest Word", icon="📏", pid=st["longest"]["pid"], detail=f'{st["longest"]["word"].upper()} · {st["longest"]["letters"]} letters'))
        if st["best_round"]:
            aw.append(dict(k="best_round", title="Best Round", icon="🔥", pid=st["best_round"]["pid"], detail=f'{st["best_round"]["pts"]} pts in round {st["best_round"]["round"]}'))
        final = self.ranks()
        best = None
        for pid in self.order:
            worst = max(h["ranks"][pid] for h in self.history) if self.history else 1
            gain = worst - final[pid]
            if gain > 0 and (best is None or gain > best[1]):
                best = (pid, gain, worst)
        if best:
            aw.append(dict(k="comeback", title="Biggest Comeback", icon="📈", pid=best[0], detail=f"From #{best[2]} to #{final[best[0]]}"))
        if st["chal_won"]:
            pid, n = st["chal_won"].most_common(1)[0]
            aw.append(dict(k="chal", title="Challenge Champ", icon="🎯", pid=pid, detail=f"{n} challenge{'s' if n != 1 else ''} won"))
        self.awards = aw

    def advance(self):
        self.wait_from = None
        if self.phase == "play":
            self.auto_turn()
        elif self.phase == "challenge":
            self.resolve_challenges()
        elif self.phase == "chal_r":
            self.after_lay(self.chal["pid"])
        elif self.phase == "round_end":
            if self.round >= ROUNDS:
                self.finish()
            else:
                self.start_round()

    # ------------------------------------------------------------ state for screens
    def public(self):
        pl = []
        for pid in self.order:
            p = self.players[pid]
            pl.append(dict(pid=pid, name=p["name"], avatar=p["avatar"], color=p["color"], score=p["score"], online=p["online"], photo=p.get("photo", 0),
                           cards=len(self.hands.get(pid, [])),
                           laid=[dict(word=w["word"], cards=[card(i) for i in w["cards"]], pts=w["pts"], status=w["status"])
                                 for w in self.laid.get(pid, [])]))
        st = dict(code=self.code, phase=self.phase, players=pl, round=self.round, rounds=ROUNDS, size=self.round + 2,
                  deck=len(self.deck), discard=card(self.discard[-1]) if self.discard else None, discard_n=len(self.discard),
                  turn=self.order[self.turn] if self.order and self.phase in ("play", "challenge", "chal_r") else None,
                  step=self.step, dealer=self.order[self.dealer] if self.order and self.dealer >= 0 else None,
                  out=self.out_pid, last_left=self.last_left, settings=self.settings, deadline=int(self.deadline * 1000) if self.deadline else None,
                  now=now_ms(), events=self.events, avatars=AVATARS, colors=COLORS, version=VERSION,
                  turn_started=int(self.turn_started * 1000))
        if self.chal:
            c = self.chal
            st["chal"] = dict(pid=c["pid"], going_out=c["going_out"], responded=c["responded"],
                              words=[dict(i=k, word=w["word"], cards=[card(i) for i in w["cards"]], pts=w["pts"], challenger=w["challenger"], status=w["status"])
                                     for k, w in enumerate(self.laid[c["pid"]]) if k >= c["start"]],
                              results=c.get("results"))
        if self.result and self.phase in ("round_end", "game_over"):
            st["result"] = self.result
        if self.phase == "game_over":
            st["awards"] = self.awards
            st["history"] = self.history
        return st

    def private(self, pid):
        return dict(pid=pid, hand=[card(i) for i in self.hands.get(pid, [])], hints=self.hints_left.get(pid, 0),
                    myturn=self.phase == "play" and self.order and self.order[self.turn] == pid)


# ================================================================ networking
async def send(ws, **kw):
    try:
        await ws.send_str(json.dumps(kw, separators=(",", ":"), ensure_ascii=False))
    except Exception:
        pass


async def broadcast(room):
    pub = room.public()
    for ws, info in list(room.socks.items()):
        st = dict(pub)
        if info.get("role") == "player" and info.get("pid") in room.players:
            st["you"] = room.private(info["pid"])
        await send(ws, t="state", s=st)


def valid_ids(room, pid, ids):
    return isinstance(ids, list) and all(isinstance(i, int) for i in ids) and len(set(ids)) == len(ids) and all(i in room.hands.get(pid, []) for i in ids)


async def handle(ws, me, m, ip):
    t = m.get("t")
    if t == "ping":
        return await send(ws, t="pong")
    if t == "check":                                       # dictionary lookups, any time
        ws_ = m.get("w")
        if isinstance(ws_, list):
            res = {}
            for w in ws_[:30]:
                w = re.sub(r"[^a-z]", "", str(w).lower())[:20]
                if w:
                    res[w] = w in WORDS
            return await send(ws, t="checked", res=res)
        return
    if t == "create":
        if not rate_ok(ip + "|create", 6):
            return await send(ws, t="error", msg="Too many rooms. Wait a minute.")
        room = Room()
        ROOMS[room.code] = room
        me.update(room=room.code, role="host")
        room.socks[ws] = dict(role="host")
        log(f"Room {room.code} created")
        await send(ws, t="hosting", code=room.code, key=room.host_key)
        return await broadcast(room)
    code = str(m.get("code") or me.get("room") or "").upper()[:6]
    room = ROOMS.get(code)
    if not room:
        return await send(ws, t="error", msg="That room code isn't open. Check the TV.", code="noroom")
    room.touched = time.time()
    if t == "host":
        if not secrets.compare_digest(str(m.get("key", "")), room.host_key):
            return await send(ws, t="error", msg="Host key doesn't match.", code="nohost")
        me.update(room=code, role="host")
        room.socks[ws] = dict(role="host")
        return await broadcast(room)
    if t == "join":
        if not rate_ok(ip + "|join", 15):
            return await send(ws, t="error", msg="Too many tries. Wait a moment.")
        if room.phase != "lobby":
            return await send(ws, t="error", msg="This game has already started. Join the next one!")
        name = clean_text(m.get("name"), 14)
        if not name or not NAME_RE.match(name):
            return await send(ws, t="error", msg="Pick a name (up to 14 letters).")
        if len(room.players) >= MAX_PLAYERS:
            return await send(ws, t="error", msg=f"This table is full ({MAX_PLAYERS} players).")
        if any(p["name"].lower() == name.lower() for p in room.players.values()):
            return await send(ws, t="error", msg="Someone already has that name.")
        p = room.add_player(name)
        me.update(room=code, role="player", pid=p["pid"])
        room.socks[ws] = dict(role="player", pid=p["pid"])
        await send(ws, t="joined", code=code, pid=p["pid"], key=p["key"])
        return await broadcast(room)
    if t == "rejoin":
        p = room.players.get(str(m.get("pid")))
        if not p or not secrets.compare_digest(str(m.get("key", "")), p["key"]):
            return await send(ws, t="error", msg="Couldn't rejoin. Join again.", code="norejoin")
        p["online"] = True
        p.pop("off_since", None)
        me.update(room=code, role="player", pid=p["pid"])
        room.socks[ws] = dict(role="player", pid=p["pid"])
        return await broadcast(room)

    role, pid = me.get("role"), me.get("pid")
    if role == "host" and room.socks.get(ws, {}).get("role") == "host":
        if t == "settings" and room.phase == "lobby":
            s = m.get("s") or {}
            if s.get("timer") in (0, 30, 60, 90):
                room.settings["timer"] = s["timer"]
            if isinstance(s.get("hints"), int) and 0 <= s["hints"] <= 5:
                room.settings["hints"] = s["hints"]
            if s.get("bonus") in ("longest", "most"):
                room.settings["bonus"] = s["bonus"]
        elif t == "start" and room.phase == "lobby":
            if len(room.order) < 2:
                return await send(ws, t="error", msg="Need at least 2 players.")
            room.start_round()
            log(f"Room {code}: game started with {len(room.order)} players")
        elif t == "next" and room.phase in ("round_end", "chal_r", "challenge"):
            room.advance()
        elif t == "lobby":
            room.reset_game()
        elif t == "kick":
            k = str(m.get("pid"))
            if k in room.players and room.phase == "lobby":
                room.players.pop(k)
                room.order.remove(k)
                for s_, info in list(room.socks.items()):
                    if info.get("pid") == k:
                        await send(s_, t="kicked")
        return await broadcast(room)

    if role != "player" or pid not in room.players:
        return
    p = room.players[pid]
    if t == "profile" and room.phase == "lobby":
        if m.get("avatar") in AVATARS and all(q["avatar"] != m["avatar"] for q in room.players.values() if q is not p):
            p["avatar"] = m["avatar"]
        if m.get("color") in COLORS and all(q["color"] != m["color"] for q in room.players.values() if q is not p):
            p["color"] = m["color"]
        return await broadcast(room)
    if t == "photo":                                       # profile photo (small JPEG made on the phone)
        d = str(m.get("data", ""))
        if d.startswith("data:image/jpeg;base64,") and len(d) < 90000:
            try:
                raw = base64.b64decode(d.split(",", 1)[1], validate=True)
            except Exception:
                return await send(ws, t="error", msg="That photo didn't work. Try another.")
            if raw[:2] == b"\xff\xd8":
                PHOTOS[(room.code, pid)] = raw
                p["photo"] = p.get("photo", 0) + 1
                return await broadcast(room)
        return await send(ws, t="error", msg="That photo didn't work. Try another.")
    if t == "photo_clear":
        PHOTOS.pop((room.code, pid), None)
        p["photo"] = 0
        return await broadcast(room)
    if t == "order":                                       # the player rearranged their hand
        ids = m.get("ids")
        if isinstance(ids, list) and sorted(ids) == sorted(room.hands.get(pid, [])):
            room.hands[pid] = list(ids)
        return
    if t == "hint" and room.phase in ("play", "challenge", "chal_r"):
        if room.hints_left.get(pid, 0) <= 0:
            return await send(ws, t="hint", none=True, msg="No hints left this round.")
        b = await asyncio.get_running_loop().run_in_executor(None, best_word, list(room.hands.get(pid, [])))
        if not b:
            return await send(ws, t="hint", none=True, msg="No words in your hand yet. Try drawing!")
        room.hints_left[pid] -= 1
        await send(ws, t="hint", cards=b[1], word=b[2], pts=b[0][0])
        return await broadcast(room)
    if t == "challenge" and room.phase == "challenge" and pid != room.chal["pid"]:
        c = room.chal
        k = m.get("i")
        words = room.laid[c["pid"]]
        if isinstance(k, int) and c["start"] <= k < len(words) and not words[k]["challenger"] and pid not in c["responded"]:
            words[k]["challenger"] = pid
            c["responded"].append(pid)
            room.event(k="challenge", pid=pid, word=words[k]["word"])
        return await finish_chal_check(room)
    if t == "pass" and room.phase == "challenge" and pid != room.chal["pid"]:
        if pid not in room.chal["responded"]:
            room.chal["responded"].append(pid)
        return await finish_chal_check(room)

    # ---------------------------------------------------------- turn actions
    if room.phase != "play" or room.cur() != pid:
        return
    if t == "draw" and room.step == "draw":
        room.draw(pid, "discard" if m.get("src") == "discard" else "deck")
        return await broadcast(room)
    if t == "discard" and room.step == "discard" and room.out_pid is None:
        cid = m.get("card")
        if cid in room.hands[pid]:
            room.do_discard(pid, cid)
            room.next_turn()
            return await broadcast(room)
    if t == "lay" and room.step == "discard":
        words, cid = m.get("words") or [], m.get("card")
        if not isinstance(words, list) or cid not in room.hands[pid]:
            return await send(ws, t="error", msg="Pick a card to discard.")
        flat = [i for w in words for i in (w if isinstance(w, list) else [None])]
        if not valid_ids(room, pid, flat) or cid in flat or any(len(w) < 2 for w in words):
            return await send(ws, t="error", msg="Each word needs at least 2 cards.")
        if room.out_pid is None and len(flat) != len(room.hands[pid]) - 1:
            return await send(ws, t="error", msg="To go out, use every card except your discard.")
        room.lay(pid, words, cid)
        log(f"Room {code}: {p['name']} laid {', '.join(spell(w) for w in words) or 'nothing'}")
        return await broadcast(room)


async def finish_chal_check(room):
    c = room.chal
    others = [p for p in room.order if p != c["pid"] and room.players[p]["online"]]
    if all(p in c["responded"] for p in others):
        room.deadline = time.time() + T(1.0)
    await broadcast(room)


async def ws_handler(request):
    origin = request.headers.get("Origin", "")
    if origin and origin not in ALLOWED_ORIGINS:
        return web.Response(status=403, text="Origin not allowed")
    ip = request.headers.get("CF-Connecting-IP") or request.remote or "?"
    if not rate_ok(ip + "|ws", 60):
        return web.Response(status=429, text="Slow down")
    ws = web.WebSocketResponse(heartbeat=25, max_msg_size=160 * 1024)
    await ws.prepare(request)
    me = dict(room=None, role=None, pid=None, hits=[])
    try:
        async for msg in ws:
            if msg.type != WSMsgType.TEXT:
                continue
            t = time.time()
            me["hits"] = [x for x in me["hits"] if x > t - 5] + [t]
            if len(me["hits"]) > 60:
                continue
            try:
                m = json.loads(msg.data)
                if isinstance(m, dict):
                    await handle(ws, me, m, ip)
            except Exception as e:
                log(f"!! ws error: {e!r}")
    finally:
        room = ROOMS.get(me.get("room"))
        if room:
            room.socks.pop(ws, None)
            pid = me.get("pid")
            if pid in room.players and not any(v.get("pid") == pid for v in room.socks.values()):
                room.players[pid]["online"] = False
                room.players[pid]["off_since"] = time.time()
                await broadcast(room)
    return ws


AUTO_AFTER = 30      # seconds a disconnected player's turn waits before it's played for them


async def ticker():
    while True:
        await asyncio.sleep(0.05 if FAST else 0.25)
        t = time.time()
        for code, room in list(ROOMS.items()):
            try:
                if t - room.touched > 6 * 3600:
                    ROOMS.pop(code, None)
                    for k in [k for k in PHOTOS if k[0] == code]:
                        PHOTOS.pop(k, None)
                    continue
                go = room.deadline and t >= room.deadline
                if room.phase == "play" and room.order:
                    p = room.players[room.cur()]
                    if not p["online"] and t - max(p.get("off_since", t), room.turn_started) > AUTO_AFTER:
                        go = True
                if go:
                    room.advance()
                    await broadcast(room)
            except Exception as e:
                log(f"!! ticker error in {code}: {e!r}")


async def photo(request):
    raw = PHOTOS.get((request.match_info["code"], request.match_info["pid"]))
    if not raw:
        return web.Response(status=404)
    return web.Response(body=raw, content_type="image/jpeg", headers={"Cache-Control": "public, max-age=86400"})


async def health(request):
    resp = web.json_response(dict(ok=True, game="SCODE Wordy", version=VERSION, rooms=len(ROOMS), words=len(WORDS)))
    o = request.headers.get("Origin", "")
    if o in ALLOWED_ORIGINS:
        resp.headers["Access-Control-Allow-Origin"] = o
    return resp


async def main():
    app = web.Application()
    app.router.add_get("/ws", ws_handler)
    app.router.add_get("/api/health", health)
    app.router.add_get("/photo/{code}/{pid}", photo)
    app.router.add_get("/", health)
    runner = web.AppRunner(app, access_log=None)
    await runner.setup()
    await web.TCPSite(runner, "127.0.0.1", PORT).start()
    log(f"SCODE Wordy server {VERSION} running on port {PORT} ({len(WORDS):,} words)")
    asyncio.create_task(ticker())
    await asyncio.Event().wait()


if __name__ == "__main__":
    asyncio.run(main())
