"""SCODE Party: TV + phones party games, 20 of them (see GAME_IDS).
aiohttp websocket server on 127.0.0.1:8768, reached through a Cloudflare quick tunnel (see run.py)."""
import asyncio, base64, json, os, random, re, secrets, string, time
from aiohttp import web, WSMsgType
import prompts as P
import prompts2 as P2
import prompts3 as P3
import math
import games3 as G3
import games4 as G4
import games6 as G6
import games7 as G7
import packs as PK
import voice as VC
import profiles as PROF

VERSION = "8.3"
PORT = 8768
FAST = os.environ.get("PARTY_FAST") == "1"          # tests: short timers
ALLOWED_ORIGINS = {"https://driftlinegame.github.io", "http://localhost:8000", "http://127.0.0.1:8000"}
NAME_RE = re.compile(r"^[^\x00-\x1f<>]{1,14}$")
AVATARS = ["🦊", "🐸", "🐼", "🦁", "🐙", "🦄", "🐵", "🐧", "🐯", "🐻", "🐨", "🦖", "🐷", "🐔", "🦉", "🐢", "👽", "🤖", "👻", "🎃", "🤠", "🧙", "🦸", "🧛"]
COLORS = ["#ff4b3e", "#2468ff", "#19c37d", "#ffb800", "#00b8ff", "#ff7a1a", "#ff5fa2", "#12b5a3", "#8bd400", "#3b4252", "#c4562a", "#e8364f"]
GAME_IDS = ("wave", "hot", "scale", "geo", "price", "hilo", "rush", "sketch", "fib", "mlt", "quip", "imp") + G6.GAMES6 + G4.GAMES4 + G7.GAMES7
HEADLINERS = ("imp", "wave", "cap", "meme", "geo", "price", "dm")          # the big games: always on the ballot first
INPUT_PHASES = {"wave_clue", "wave_guess", "hot_q", "scale_q", "geo_v", "geo_q", "price_q", "hilo_q", "sketch_d", "sketch_w", "sketch_v", "fib_w", "fib_v", "mlt_q", "quip_w", "quip_v", "quip_fw", "quip_fv",
                "imp_talk", "imp_write", "imp_vote", "imp_guess", "vote"} | G4.INPUTS4 | G6.INPUTS6 | G7.INPUTS7
PACE = {"relaxed": 1.4, "normal": 1.0, "fast": .7}
LENGTH = {"short": .6, "normal": 1.0, "long": 1.5}
PHOTOS = {}
# secrets players tell Monty in the lobby: {n} = the player, {x} = what they wrote
SECRETS = dict(good=("{n} is weirdly good at ____.", "Who's most likely to beat {n} at {x}?"),
               bad=("{n} is hilariously bad at ____.", "Who's most likely to be even worse than {n} at {x}?"),
               food=("The food {n} would fight for is ____.", "Who's most likely to steal {n}'s {x}?"),
               excuse=("{n}'s go-to excuse is: ____.", "Who's most likely to believe {n}'s excuse: {x}?"),
               scare=("{n} is secretly scared of ____.", "Who's most likely to prank {n} with {x}?"),
               song=("The song {n} sings when nobody's around is ____.", "Who's most likely to sing {x} louder than {n}?"),
               lose=("{n} is always losing ____.", "Who's most likely to be hiding {n}'s {x}?"),
               tease=("Everybody teases {n} about ____.", "Who's most likely to tease {n} about {x}?"),
               job=("{n} would make a terrible ____.", "Who's most likely to hire {n} as a {x}?"))
REACTIONS = ["😂", "🔥", "😱", "👏", "💀", "😭", "🙄", "😡", "🤯", "❤️", "👀", "🎉"]
BOT_QUIPS = ["A haunted toaster", "Grandma's secret dance moves", "Three raccoons in a trench coat", "Absolutely nothing, and that's the problem",
             "A very confused moose", "The dog did it", "Soggy cereal", "A strongly worded letter", "Glitter. Everywhere.", "Uncle's karaoke night"]
ROOMS = {}
HITS = {}


def T(sec):
    return 0.6 if FAST else sec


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


class Room(G3.Games3, G4.Games4, G6.Games6, G7.Games7):
    def __init__(self):
        self.code = "".join(random.choice("BCDFGHJKLMNPQRSTVWXZ") for _ in range(4))
        while self.code in ROOMS:
            self.code = "".join(random.choice("BCDFGHJKLMNPQRSTVWXZ") for _ in range(4))
        self.host_key = secrets.token_hex(12)
        self.players = {}          # pid -> dict
        self.order = []
        self.socks = {}            # ws -> {role, pid}
        self.phase = "lobby"
        self.game = None
        self.g = {}                # game state
        self.deadline = None
        self.wait_from = None      # when every input is in, move on a moment later
        self.used = {"mlt": set(), "quip": set(), "final": set(), "imp": set(), "wave": set(), "fib": set(), "hot": set(), "scale": set(), "geo": set(), "price": set(), "hilo": set(), "rush": set(), "sketch": set()}
        self.cfg = dict(pace="normal", len="normal", bold=False, off=[])
        self.paused = None         # seconds that were left when the host paused
        self.banned = set()        # phones the host blocked
        self.levelups = []
        self.played = []
        self.stats = {}            # pid -> {stat: count} for end-of-night awards
        self.vote = None           # phones voting on the next game
        self.night = True          # the show keeps going: phones vote on the next game while the scores are up
        self.last_winners = []
        self.touched = time.time()
        self.epoch = 0
        self.told, self.stretch = set(), [0, 0.0]
        self.out = []              # quick messages that skip the full update: ("host" or player id, message)

    # ---------------------------------------------------------------- players
    def add_player(self, name, bot=False, dev=None):
        pid = secrets.token_hex(4)
        taken_a = {p["avatar"] for p in self.players.values()}
        taken_c = {p["color"] for p in self.players.values()}
        av = next((a for a in random.sample(AVATARS, len(AVATARS)) if a not in taken_a), random.choice(AVATARS))
        col = next((c for c in COLORS if c not in taken_c), random.choice(COLORS))
        self.players[pid] = dict(pid=pid, name=name, avatar=av, color=col, score=0, online=True, bot=bot, key=secrets.token_hex(8), last=0, photo=0, wins=0, dev=dev, gone=False, rp=0, facts={})
        if dev:
            PROF.get(dev, name)
        self.stats.setdefault(pid, {})
        self.order.append(pid)
        return self.players[pid]

    def active(self):
        return [pid for pid in self.order if pid in self.players]

    def humans(self):
        return [pid for pid in self.active() if not self.players[pid]["bot"]]

    def stat(self, pid, key, n=1):
        if pid in self.players:
            d = self.stats.setdefault(pid, {})
            d[key] = d.get(key, 0) + n

    def award(self, pid, n):
        if pid in self.players and n:
            self.players[pid]["score"] += n
            self.players[pid]["last"] += n
            self.players[pid]["rp"] = self.players[pid].get("rp", 0) + n

    # ---------------------------------------------------------------- flow
    def set_phase(self, phase, secs=None):
        self.phase = phase
        self.phase_at = time.time()
        self.epoch += 1                        # answers are tagged with this, so a late one can never land in the next round
        if phase in INPUT_PHASES and secs:
            secs *= PACE[self.cfg["pace"]]
        if (phase in INPUT_PHASES and phase not in ("an_talk", "an_vote", "pl_w", "pl_v", "ms_s", "ms_c")) or phase in ("rush_i", "intro") + G4.FRESH4:
            for q in self.players.values():
                q["rp"] = 0                    # points from this round, for the phone's result card
        self.paused = None
        self.deadline = time.time() + T(secs) if secs else None
        self.wait_from = None
        self.touched = time.time()

    def secret(self, use, skip=()):
        """one secret nobody has heard yet, from somebody who's playing: (player, key, text)"""
        c = [(p, k, x) for p in self.humans() for k, x in self.players[p]["facts"].items() if p not in skip and (use, p, k, x) not in self.told]
        if not c:
            return None
        who = random.choice(sorted({x[0] for x in c}))
        one = random.choice([x for x in c if x[0] == who])
        self.told.add((use,) + one)
        return one

    def bolder(self, pool, extra, key, n=1):
        """with Bolder prompts on, about half come from the extra pile"""
        out = []
        for _ in range(n):
            out += self.pick(extra, key + "_bold") if self.cfg.get("bold") and random.random() < .5 else self.pick(pool, key)
        return out

    def pick(self, pool, key, n=1):
        self.used.setdefault(key, set())
        avail = [i for i in range(len(pool)) if i not in self.used[key]]
        if len(avail) < n:
            self.used[key] = set()
            avail = list(range(len(pool)))
        idx = random.sample(avail, n)
        self.used[key].update(idx)
        return [pool[i] for i in idx]

    def start_game(self, game):
        for p in self.players.values():
            p["last"] = 0
            p["late"] = False
        self.game = game
        self.g = dict(round=0)
        if game == "mlt":
            self.g["rounds"] = 7
            tw = ["", "duel", "exposed", "", "least", "duel", "double_exposed"]
            self.g["twists"] = tw
        elif game == "quip":
            self.g["rounds"] = 2
        elif game == "imp":
            self.g["rounds"] = 5
        elif game == "wave":
            order = self.active()
            random.shuffle(order)
            order.sort(key=lambda x: self.players[x]["bot"])          # humans are the psychic first
            self.g["psychics"] = order
            self.g["rounds"] = n = max(5, min(len(order), 8))
            mid = ["live", "sniper"] + ["normal"] * (n - 4)
            random.shuffle(mid)
            self.g["kinds"] = ["normal"] + mid + ["double"]
        elif game == "hot":
            self.g["rounds"] = 7
            mid = ["guess", "live", "guess", "normal", "normal"]
            random.shuffle(mid)
            self.g["kinds"] = ["normal"] + mid + ["double"]
        elif game in ("scale", "price"):
            self.g["rounds"] = 6
            sp = "many" if game == "scale" else "cart"
            self.g["kinds"] = ["normal", "normal", sp, "normal", sp, "double"]
        elif game == "geo":
            self.g["rounds"] = 6
            self.g["kinds"] = ["normal", "normal", "blitz", "normal", "normal", "double"]
        elif game == "hilo":
            self.g["rounds"] = 12
        elif game == "rush":
            self.g["rounds"] = 5
        elif game == "sketch":
            self.g["rounds"] = 1
        elif game == "fib":
            self.g["rounds"] = 6
            mid = ["stakes", "speed", "normal", "normal"]
            random.shuffle(mid)
            self.g["kinds"] = ["normal"] + mid + ["double"]
        elif game in G4.GAMES4:
            self.start4(game)
        elif game in G6.GAMES6:
            self.start6(game)
        elif game in G7.GAMES7:
            self.start7(game)
        self.resize()
        self.levelups = []
        self.vote = None
        again = game in self.played
        self.set_phase("intro", (9 if again else 20) if game == "hot" else 6 if again else 13)
        self.g["rdy"] = []

    def resize(self):
        """short / long games: fewer or more rounds, keeping the opener and the big finish"""
        f, g = LENGTH[self.cfg["len"]], self.g
        if f == 1 or self.game in ("quip", "sketch") + G4.GAMES4 + G6.GAMES6 + G7.GAMES7:
            return
        n = max(3, round(g["rounds"] * f))
        for k in ("kinds", "twists"):
            if k in g:
                a, mid, z = g[k][0], g[k][1:-1], g[k][-1]
                while len(mid) < n - 2:
                    mid = mid + mid
                mid = mid[:n - 2]
                g[k] = [a] + mid + [z]
        g["rounds"] = n

    def purge(self):
        """players the host removed mid-game leave at the next safe moment"""
        for pid in [p for p, q in self.players.items() if q.get("gone")]:
            self.players.pop(pid, None)
            self.order = [x for x in self.order if x != pid]
            if "psychics" in self.g:
                self.g["psychics"] = [x for x in self.g["psychics"] if x != pid] or self.active()

    def next_round(self):
        g = self.g
        if self.game not in ("quip", "sketch"):
            self.purge()
        if not self.active():
            return self.set_phase("menu")
        g["round"] += 1
        if g["round"] > g["rounds"] and self.game != "quip":
            return self.end_game()
        getattr(self, f"{self.game}_round")()

    def end_game(self):
        self.played.append(self.game)
        best = max((self.players[p]["last"] for p in self.active()), default=0)
        self.last_winners = [p for p in self.active() if best > 0 and self.players[p]["last"] == best]
        for p in self.last_winners:
            self.players[p]["wins"] += 1
            self.stat(p, "wins")
        self.levelups = []
        for pid in self.active():
            p = self.players[pid]
            p["xp"] = None
            if p.get("dev") and not p["gone"]:
                r = PROF.finish_game(p["dev"], p["last"], pid in self.last_winners, game=self.game, bulls=self.stats.get(pid, {}).get("bulls", 0) - p.get("bulls0", 0))
                p["bulls0"] = self.stats.get(pid, {}).get("bulls", 0)
                if r:
                    p["xp"] = r[0]
                    if r[2] > r[1]:
                        self.levelups.append(dict(pid=pid, lv=r[2], title=PROF.title(r[2])))
        PROF.rivals([(self.players[p]["dev"], self.players[p]["last"]) for p in self.active() if self.players[p].get("dev") and not self.players[p]["gone"]])
        PROF.save()
        self.purge()
        if self.night and len(self.active()) >= 3:
            self.vote = dict(opts=self.ballot(), votes={})
        self.set_phase("scores", 15 if self.vote else 12)

    def start_vote(self):
        """Phones vote on the next game: 3 choices, games not played yet first."""
        self.vote = dict(opts=self.ballot(), votes={})
        self.set_phase("vote", 20)

    def ballot(self):
        """two headliners and one from the rest, games not played tonight first"""
        def order(l):
            l = [g for g in l if g != (self.played[-1] if self.played else None)]
            random.shuffle(l)
            return sorted(l, key=lambda g: self.played.count(g))
        off = self.cfg["off"]                                             # games switched off in Settings stay out of the vote
        a, b = order([g for g in HEADLINERS if g not in off]), order([g for g in GAME_IDS if g not in HEADLINERS and g not in off])
        o = a[:2] + b[:1]
        o += [g for g in a[2:] + b[1:] if g not in o][:3 - len(o)]
        random.shuffle(o)
        return o

    def after_vote(self):
        v = self.vote
        for pid in self.active():
            if self.players[pid]["bot"] and pid not in v["votes"]:
                v["votes"][pid] = random.choice(v["opts"])
        tally = {o: 0 for o in v["opts"]}
        for o in v["votes"].values():
            tally[o] += 1
        top = max(tally.values())
        win = random.choice([o for o, n in tally.items() if n == top])
        v.update(tally=tally, winner=win)
        self.set_phase("vote_r", 3.4)

    def after_vote_r(self):
        self.start_game(self.vote["winner"])

    def awards(self):
        """End-of-night awards from what happened in every game."""
        defs = [("wins", "Party Animal", "🎉", "game wins"), ("bulls", "Mind Reader", "🎯", "bullseyes"), ("fooled", "Master Liar", "🤥", "people fooled"),
                ("truths", "Truth Seeker", "🔍", "truths found"), ("quipvotes", "Comedian", "🎤", "votes for answers"), ("caught", "Detective", "🕵️", "imposters caught"),
                ("escaped", "Smooth Criminal", "🦹", "escapes as imposter"), ("mltpick", "Everybody's Pick", "👉", "times the crowd picked them"),
                ("sweeps", "Clean Sweeper", "🧹", "clean sweeps"), ("spicy", "Hot Head", "🌶️", "spiciest takes"),
                ("scales", "Eagle Eye", "📏", "spot-on scale guesses"), ("geos", "World Traveller", "🌍", "countries sized perfectly"), ("prices", "Bargain Hunter", "🏷️", "spot-on prices"),
                ("rushwins", "Lightning Hands", "⚡", "mini-game wins"), ("artist", "Picasso", "🎨", "drawings guessed right"), ("laststand", "Last One Standing", "🏔️", "survivor wins"),
                ("debates", "Silver Tongue", "🗣️", "debates won"), ("memes", "Meme Lord", "🐸", "memes that won"), ("dms", "Smooth Operator", "💬", "best DMs"), ("sorted", "Sorting Machine", "🗂️", "words sorted"), ("champs", "Fashion Icon", "👕", "champion shirts")]
        out = []
        for key, title, icon, unit in defs:
            best = max(((self.stats.get(p, {}).get(key, 0), p) for p in self.active()), default=(0, None))
            if best[0] > 0:
                ties = [p for p in self.active() if self.stats.get(p, {}).get(key, 0) == best[0]]
                if len(ties) == 1:
                    out.append(dict(key=key, title=title, icon=icon, pid=best[1], n=best[0], unit=unit))
        return out[:6]

    def advance(self):
        """called when the deadline passes (or everyone is in)"""
        ph = self.phase
        if ph == "intro":
            return self.next_round()
        if ph == "scores":
            return self.after_vote() if self.vote else self.set_phase("menu")
        fn = getattr(self, f"after_{ph}", None)
        if fn:
            fn()

    # ================================================================ Most Likely To
    def mlt_round(self):
        g = self.g
        tw = g["twists"][g["round"] - 1] if g["round"] - 1 < len(g["twists"]) else ""
        q = self.bolder(P.MLT, PK.MLT_BOLD, "mlt")[0]
        if g["round"] == g.setdefault("mine", random.choice((2, 3))) and "duel" not in tw:
            sec = self.secret("mlt")
            if sec:
                q = SECRETS[sec[1]][1].format(n=self.players[sec[0]]["name"], x=sec[2].rstrip(".!?"))
        if "least" in tw:
            q = q.replace("most likely", "LEAST likely")
        duel = random.sample(self.active(), 2) if "duel" in tw and len(self.active()) >= 3 else None
        if "duel" in tw and not duel:
            tw = ""
        g.update(q=q, twist=tw, votes={}, result=None, duel=duel)
        self.set_phase("mlt_q", 22)

    def mlt_inputs_done(self):
        return all(pid in self.g["votes"] for pid in self.humans())

    def after_mlt_q(self):
        g = self.g
        for pid in self.active():                       # bots vote at random
            if self.players[pid]["bot"] and pid not in g["votes"]:
                g["votes"][pid] = random.choice(g["duel"] or self.active())
        tally = {}
        for v, t in g["votes"].items():
            tally[t] = tally.get(t, 0) + 1
        top = max(tally.values()) if tally else 0
        winners = [t for t, n in tally.items() if n == top] if top else []
        mult = 2 if "double" in g["twist"] else 1
        unanimous = len(winners) == 1 and top == len(g["votes"]) and top >= 3
        for v, t in g["votes"].items():
            if t in winners:
                self.award(v, (100 + (50 if unanimous else 0)) * mult)
        for w in winners:
            self.stat(w, "mltpick")
        g["result"] = dict(tally=tally, winners=winners, unanimous=unanimous, mult=mult,
                           votes=dict(g["votes"]) if "exposed" in g["twist"] else None)
        self.set_phase("mlt_r", 12 if "exposed" in g["twist"] else 9)

    def after_mlt_r(self):
        self.next_round()

    # ================================================================ Quip Clash
    def quip_round(self):
        g = self.g
        r = g["round"]
        pl = self.active()
        if r <= g["rounds"]:
            random.shuffle(pl)
            n = len(pl)
            texts = self.bolder(P.QUIPS, PK.QUIPS_BOLD, "quip", n)
            # prompt i goes to players i and i+1, so everyone answers two prompts and faces two people
            g["matchups"] = [dict(id=i, prompt=texts[i], a=pl[i], b=pl[(i + 1) % n], ans={}, votes={}) for i in range(n)]
            g["mult"] = r
            g["m"] = 0
            self.set_phase("quip_w", 80)
        else:
            if random.random() < .5:
                letters = "".join(random.choice("ABCDEFGHIJKLMNOPRSTW") for _ in range(3))
                g["final"] = f"What does {'.'.join(letters)}. stand for?"
                g["acro"] = letters
            else:
                g["final"] = self.pick(P.FINAL_QUIPS, "final")[0]
                g["acro"] = None
            g["fans"] = {}
            g["fvotes"] = {}
            self.set_phase("quip_fw", 55)

    def quip_my_prompts(self, pid):
        return [m for m in self.g.get("matchups", []) if pid in (m["a"], m["b"])]

    def quip_inputs_done(self):
        ph = self.phase
        g = self.g
        if ph == "quip_w":
            return all(pid in m["ans"] for m in g["matchups"] for pid in (m["a"], m["b"]) if not self.players.get(pid, {}).get("bot"))
        if ph == "quip_v":
            m = g["matchups"][g["m"]]
            voters = [p for p in self.humans() if p not in (m["a"], m["b"])]
            return all(p in m["votes"] for p in voters)
        if ph == "quip_fw":
            return all(p in g["fans"] for p in self.humans())
        if ph == "quip_fv":
            return all(p in g["fvotes"] for p in self.humans())
        return False

    def after_quip_w(self):
        for m in self.g["matchups"]:
            for pid in (m["a"], m["b"]):
                if pid not in m["ans"] and self.players.get(pid, {}).get("bot"):
                    m["ans"][pid] = random.choice(BOT_QUIPS)
        self.g["m"] = 0
        self.quip_show_vote()

    def quip_show_vote(self):
        g = self.g
        m = g["matchups"][g["m"]]
        m["flip"] = random.random() < .5          # which answer is shown left
        self.set_phase("quip_v", 18)

    def after_quip_v(self):
        g = self.g
        m = g["matchups"][g["m"]]
        for pid in self.active():
            if self.players[pid]["bot"] and pid not in (m["a"], m["b"]) and pid not in m["votes"]:
                m["votes"][pid] = random.choice([m["a"], m["b"]])
        va = sum(1 for v in m["votes"].values() if v == m["a"])
        vb = sum(1 for v in m["votes"].values() if v == m["b"])
        mult = g["mult"]
        self.award(m["a"], va * 50 * mult)
        self.award(m["b"], vb * 50 * mult)
        self.stat(m["a"], "quipvotes", va)
        self.stat(m["b"], "quipvotes", vb)
        sweep = None
        tot = va + vb
        if tot >= 2 and (va == tot or vb == tot):
            sweep = m["a"] if va == tot else m["b"]
            self.award(sweep, 150 * mult)
            self.stat(sweep, "sweeps")
        if not m["ans"].get(m["a"]) and m["ans"].get(m["b"]):
            sweep = sweep or None
        m["res"] = dict(va=va, vb=vb, sweep=sweep)
        self.set_phase("quip_r", 8)

    def after_quip_r(self):
        g = self.g
        g["m"] += 1
        if g["m"] < len(g["matchups"]):
            return self.quip_show_vote()
        if g["round"] < g["rounds"]:
            self.set_phase("quip_break", 6)
        else:
            g["round"] += 1
            self.quip_round()

    def after_quip_break(self):
        self.next_round()

    def after_quip_fw(self):
        g = self.g
        for pid in self.active():
            if self.players[pid]["bot"] and pid not in g["fans"]:
                g["fans"][pid] = random.choice(BOT_QUIPS)
        ids = [pid for pid in self.active() if g["fans"].get(pid)]
        random.shuffle(ids)
        g["forder"] = ids
        self.set_phase("quip_fv", 28)

    def after_quip_fv(self):
        g = self.g
        for pid in self.active():
            if self.players[pid]["bot"] and pid not in g["fvotes"]:
                opts = [x for x in g["forder"] if x != pid]
                if opts:
                    g["fvotes"][pid] = random.choice(opts)
        tally = {}
        for v, t in g["fvotes"].items():
            tally[t] = tally.get(t, 0) + 1
        for t, n in tally.items():
            self.award(t, n * 100)
        top = max(tally.values()) if tally else 0
        g["fres"] = dict(tally=tally, winners=[t for t, n in tally.items() if n == top] if top else [])
        self.set_phase("quip_fr", 12)

    def after_quip_fr(self):
        self.end_game()

    # ================================================================ Imposter
    def imp_round(self):
        g = self.g
        pl = self.active()
        cats = list(P.IMPOSTER)
        cat = self.pick(cats, "imp")[0]
        words = P.IMPOSTER[cat]
        word, alt = random.sample(words, 2)
        r = g["round"]
        mode = ["classic", "written", "undercover", "double" if len(pl) >= 6 else "written", "silent"][(r - 1) % 5]
        n_imp = 2 if mode == "double" else 1
        imps = random.sample(pl, min(n_imp, max(1, len(pl) - 2)))
        first = random.choice(pl)
        start = pl.index(first)
        talk_order = pl[start:] + pl[:start]
        g.update(cat=cat, word=word, alt=alt, mode=mode, imps=imps, order=talk_order, votes={}, res=None, guess=None, clues={}, talked=set(), words=words,
                 options=random.sample([w for w in words if w != word], min(7, len(words) - 1)) + [word])
        random.shuffle(g["options"])
        self.set_phase("imp_show", 10)

    def after_imp_show(self):
        if self.g["mode"] == "written":
            return self.set_phase("imp_write", 35)
        self.set_phase("imp_talk", min(110, 18 + 11 * len(self.active())))

    def after_imp_write(self):
        g = self.g
        for pid in self.active():
            if self.players[pid]["bot"] and pid not in g["clues"]:
                pool = [w for w in g["words"] if w not in (g["word"],)]
                g["clues"][pid] = random.choice(pool).split()[0]
        self.set_phase("imp_clues", 14 + 2.2 * len(self.active()))

    def after_imp_clues(self):
        self.set_phase("imp_vote", 25)

    def after_imp_talk(self):
        self.set_phase("imp_vote", 25)

    def imp_inputs_done(self):
        if self.phase == "imp_vote":
            return all(p in self.g["votes"] for p in self.humans())
        if self.phase == "imp_talk":                    # more than half want to vote: enough talking
            h = self.humans()
            return bool(h) and sum(1 for p in h if p in self.g["talked"]) > len(h) / 2
        if self.phase == "imp_write":
            return all(p in self.g["clues"] for p in self.humans())
        if self.phase == "imp_guess":
            return self.g.get("guess") is not None or all(self.players[p]["bot"] for p in self.g["caught"])
        return False

    def after_imp_vote(self):
        g = self.g
        for pid in self.active():
            if self.players[pid]["bot"] and pid not in g["votes"]:
                g["votes"][pid] = random.choice([x for x in self.active() if x != pid])
        tally = {}
        for v, t in g["votes"].items():
            tally[t] = tally.get(t, 0) + 1
        top = max(tally.values()) if tally else 0
        accused = [t for t, n in tally.items() if n == top] if top else []
        caught = [i for i in g["imps"] if i in accused and len(accused) <= len(g["imps"])]
        for v, t in g["votes"].items():
            if t in g["imps"] and v not in g["imps"]:
                self.award(v, 100)
                self.stat(v, "caught")
        for i in g["imps"]:
            if i not in caught:
                self.award(i, 300)
                self.stat(i, "escaped")
        g["res"] = dict(tally=tally, accused=accused, caught=caught, votes=dict(g["votes"]))
        g["caught"] = caught
        self.set_phase("imp_r", 10 + .45 * len(g["votes"]))

    def after_imp_r(self):
        g = self.g
        if g["caught"] and g["mode"] != "undercover":
            self.set_phase("imp_guess", 18)
        else:
            self.next_round()

    def after_imp_guess(self):
        g = self.g
        if g.get("guess") is None and all(self.players[p]["bot"] for p in g["caught"]):
            g["guess"] = dict(pid=g["caught"][0], word=random.choice(g["options"]))
        gs = g.get("guess")
        g["guess_ok"] = bool(gs and gs["word"] == g["word"])
        if g["guess_ok"]:
            self.award(gs["pid"], 200)
        self.set_phase("imp_gr", 7)

    def after_imp_gr(self):
        self.next_round()

    # ================================================================ Wavelength
    def wave_round(self):
        g = self.g
        left, right = self.pick(P2.WAVE, "wave")[0]
        g.update(left=left, right=right, target=random.randint(6, 94), psychic=g["psychics"][(g["round"] - 1) % len(g["psychics"])],
                 clue=None, guesses={}, pts=None, live={}, kind=g["kinds"][g["round"] - 1])
        self.set_phase("wave_clue", 75)

    def wave_inputs_done(self):
        g = self.g
        if self.phase == "wave_clue":
            return bool(g["clue"])
        if self.phase == "wave_guess":
            return all(p in g["guesses"] for p in self.humans() if p != g["psychic"])
        return False

    def after_wave_clue(self):
        g = self.g
        if not g["clue"]:
            g["clue"] = random.choice(P2.WAVE_BOT_CLUES) if self.players.get(g["psychic"], {}).get("bot") else "(no clue… good luck!)"
        self.set_phase("wave_guess", 40)

    def after_wave_guess(self):
        g = self.g
        for pid in self.active():
            if self.players[pid]["bot"] and pid != g["psychic"] and pid not in g["guesses"]:
                g["guesses"][pid] = max(0, min(100, g["target"] + random.randint(-30, 30)))
        pts = {}
        k = g["kind"]
        for pid, v in g["guesses"].items():
            d = abs(v - g["target"])
            if k == "sniper":
                pts[pid] = 400 if d <= 1.5 else 240 if d <= 4.5 else 120 if d <= 8 else 0
                if d <= 1.5:
                    self.stat(pid, "bulls")
            else:
                pts[pid] = 200 if d <= 3 else 120 if d <= 9 else 60 if d <= 16 else 0
                if d <= 3:
                    self.stat(pid, "bulls")
                if k == "double":
                    pts[pid] *= 2
            self.award(pid, pts[pid])
        ps = round(sum(pts.values()) / len(pts) / 10) * 10 if pts else 0
        bulls = sum(1 for v in pts.values() if v in (200, 400) and (k != 'double' or v == 400))
        if pts and bulls == len(pts) and len(pts) >= 2:
            ps += 200
        self.award(g["psychic"], ps)
        g["pts"] = pts
        g["ppts"] = ps
        n = len(g["guesses"])
        self.set_phase("wave_r", 7.5 + min(n, 11) * 0.7)

    def after_wave_r(self):
        self.next_round()

    # ================================================================ Hot Takes (Wavelength 2)
    def hot_round(self):
        g = self.g
        kind = g["kinds"][g["round"] - 1]
        humans = self.humans() or self.active()
        g.update(take=self.pick(P3.HOT, "hot")[0], kind=kind, ops={}, gs={}, live={}, res=None,
                 target=random.choice(humans) if kind == "guess" else None)
        self.set_phase("hot_q", 45)

    def hot_inputs_done(self):
        g = self.g
        return self.phase == "hot_q" and all(p in g["ops"] and (p in g["gs"] or p == g["target"]) for p in self.humans())

    def after_hot_q(self):
        g = self.g
        for pid in self.active():
            if self.players[pid]["bot"] and pid not in g["ops"]:
                g["ops"][pid] = random.choice([random.uniform(0, 30), random.uniform(30, 70), random.uniform(70, 100)])
        ops = g["ops"]
        if not ops:
            g["res"] = dict(avg=50, aim=50, pts={}, spicy=None, mates=None, divided=False)
            return self.set_phase("hot_r", 6)
        avg = sum(ops.values()) / len(ops)
        aim = ops.get(g["target"], avg) if g["kind"] == "guess" else avg
        for pid in self.active():
            if self.players[pid]["bot"] and pid not in g["gs"] and pid != g["target"]:
                g["gs"][pid] = max(0, min(100, aim + random.uniform(-25, 25)))
        mult = 2 if g["kind"] == "double" else 1
        pts = {}
        for pid, v in g["gs"].items():
            if pid == g["target"]:
                continue
            d = abs(v - aim)
            pts[pid] = (200 if d <= 4 else 120 if d <= 10 else 60 if d <= 18 else 0) * mult
            if d <= 4:
                self.stat(pid, "bulls")
            self.award(pid, pts[pid])
        spicy = mates = None
        if len(ops) >= 3:
            spicy = max(ops, key=lambda p: abs(ops[p] - avg))
            self.award(spicy, 50)
            self.stat(spicy, "spicy")
            ids = list(ops)
            best = None
            for i in range(len(ids)):
                for j in range(i + 1, len(ids)):
                    d = abs(ops[ids[i]] - ops[ids[j]])
                    if best is None or d < best:
                        best, mates = d, [ids[i], ids[j]]
        lo = sum(1 for v in ops.values() if v < 40)
        hi = sum(1 for v in ops.values() if v > 60)
        divided = len(ops) >= 4 and lo >= len(ops) * .35 and hi >= len(ops) * .35
        g["res"] = dict(avg=round(avg, 1), aim=round(aim, 1), pts=pts, spicy=spicy, mates=mates, divided=divided)
        self.set_phase("hot_r", 11 + min(len(ops), 12) * 0.55)

    def after_hot_r(self):
        self.next_round()

    # ================================================================ Fake Facts
    @staticmethod
    def norm(s):
        s = re.sub(r"[^a-z0-9 ]", "", str(s).lower()).strip()
        s = re.sub(r"^(a|an|the) ", "", s)
        return s.replace(" ", "")

    def fib_round(self):
        g = self.g
        fact, truth = self.pick(P2.FIB, "fib")[0]
        kind, about = g["kinds"][g["round"] - 1], None
        if "mine" not in g:                                   # which rounds are about somebody in the room
            mid = [i + 1 for i, k in enumerate(g["kinds"]) if 0 < i < len(g["kinds"]) - 1]
            mid.sort(key=lambda i: (g["kinds"][i - 1] != "normal", random.random()))
            g["mine"], g["subjects"] = mid[:2 if len(mid) > 3 else 1], []
        if g["round"] in g["mine"]:
            sec = self.secret("fib", g["subjects"])
            if sec:
                about = sec[0]
                g["subjects"].append(about)
                fact, truth = SECRETS[sec[1]][0].format(n=self.players[about]["name"]), sec[2].rstrip(".!?")
        g.update(about=about, fact=fact, truth=truth, lies={}, votes={}, likes={}, opts=None, res=None, mult=2 if kind == "double" else 1, kind=kind)
        self.set_phase("fib_w", 22 if kind == "speed" else 50)

    def fib_inputs_done(self):
        g = self.g
        if self.phase == "fib_w":
            return all(p in g["lies"] for p in self.humans())
        if self.phase == "fib_v":
            return all(p in g["votes"] for p in self.humans() if p != g["about"])
        return False

    def after_fib_w(self):
        g = self.g
        bl = [x for x in P2.FIB_BOT_LIES if self.norm(x) != self.norm(g["truth"])]
        random.shuffle(bl)
        for pid in self.active():
            if self.players[pid]["bot"] and pid not in g["lies"]:
                g["lies"][pid] = bl.pop()
        opts = {}                                            # normalised text -> option
        for pid, text in g["lies"].items():
            k = self.norm(text)
            if k not in opts:
                opts[k] = dict(text=text, authors=[], truth=False)
            opts[k]["authors"].append(pid)
        opts["__truth__"] = dict(text=g["truth"], authors=[], truth=True)
        o = list(opts.values())
        random.shuffle(o)
        for i, x in enumerate(o):
            x["i"] = i
        g["opts"] = o
        self.set_phase("fib_v", 15 if g["kind"] == "speed" else 30)

    def after_fib_v(self):
        g = self.g
        for pid in self.active():
            if self.players[pid]["bot"] and pid not in g["votes"]:
                ok = [x["i"] for x in g["opts"] if pid not in x["authors"]]
                g["votes"][pid] = random.choice(ok)
                if random.random() < .35:
                    lk = [x["i"] for x in g["opts"] if not x["truth"] and pid not in x["authors"]]
                    if lk:
                        g["likes"][pid] = {random.choice(lk)}
        m = g["mult"]
        for x in g["opts"]:
            x["pickers"] = [v for v, i in g["votes"].items() if i == x["i"]]
            if x["truth"]:
                for v in x["pickers"]:
                    self.award(v, (400 if g["kind"] == "stakes" else 200) * m)
                    self.stat(v, "truths")
            else:
                if g["kind"] == "stakes":
                    for v in x["pickers"]:
                        if v not in x["authors"]:
                            self.award(v, -200)
                for a in x["authors"]:
                    self.award(a, 100 * m * len([v for v in x["pickers"] if v != a]))
                    self.stat(a, "fooled", len([v for v in x["pickers"] if v != a]))
        for x in g["opts"]:
            x["likes"] = sum(1 for v, st_ in g["likes"].items() if x["i"] in st_ and v not in x["authors"])
            if x["likes"] and not x["truth"]:
                for a in x["authors"]:
                    self.award(a, 50 * x["likes"])
        lies = sorted([x for x in g["opts"] if not x["truth"] and (x["pickers"] or x["likes"])], key=lambda x: len(x["pickers"]))
        g["reveal"] = [x["i"] for x in lies] + [next(x["i"] for x in g["opts"] if x["truth"])]
        self.set_phase("fib_r", 3 + 3.2 * (len(g["reveal"]) - 1) + 6)

    def after_fib_r(self):
        self.next_round()

    # ================================================================ state for screens
    def inputs_done(self):
        if self.game == "mlt" and self.phase == "mlt_q":
            return self.mlt_inputs_done()
        if self.game == "quip":
            return self.quip_inputs_done()
        if self.game == "imp":
            return self.imp_inputs_done()
        if self.game == "wave":
            return self.wave_inputs_done()
        if self.game == "fib":
            return self.fib_inputs_done()
        if self.game == "hot":
            return self.hot_inputs_done()
        if self.game in ("scale", "geo", "price", "hilo", "rush", "sketch") + G4.GAMES4 + G6.GAMES6 + G7.GAMES7:
            return getattr(self, f"{self.game}_inputs_done")()
        return False

    def pub_players(self):
        return [dict(pid=p["pid"], name=p["name"], avatar=p["avatar"], color=p["color"], score=p["score"], last=p["last"],
                     online=p["online"], bot=p["bot"], late=bool(p.get("late")), photo=p.get("photo", 0), fr=p.get("fr", ""), fw=p.get("fw", 2), wins=p.get("wins", 0), gone=p.get("gone", False),
                     lv=(PROF.card(p.get("dev")) or {}).get("lv"), crown=PROF.is_champ(p.get("dev")))
                for pid in self.order if (p := self.players.get(pid))]

    def public(self):
        g = self.g
        st = dict(code=self.code, version=VERSION, ack=1, ep=self.epoch, voice=VC.STATE == "ready", phase=self.phase, game=self.game, players=self.pub_players(),
                  deadline=int(self.deadline * 1000) if self.deadline else None, now=now_ms(), played=self.played,
                  reactions=REACTIONS, avatars=AVATARS, colors=COLORS, night=self.night, winners=self.last_winners, cfg=self.cfg, paused=self.paused is not None, levelups=self.levelups if self.phase == "scores" else [])
        ph = self.phase
        if ph == "intro":
            st["rdy"] = sorted(g.get("rdy", ()))
        if ph in ("vote", "vote_r", "scores") and self.vote:
            st["vote"] = dict(opts=self.vote["opts"], picks=self.vote["votes"] if ph == "scores" else None, voted=sorted(self.vote["votes"]), tally=self.vote.get("tally") if ph == "vote_r" else None,
                              winner=self.vote.get("winner") if ph == "vote_r" else None)
        if ph == "podium":
            st["awards"] = self.awards()
        if self.game:
            st["round"] = g.get("round")
            st["rounds"] = g.get("rounds")
        if self.game == "mlt" and ph in ("mlt_q", "mlt_r"):
            st["mlt"] = dict(q=g["q"], twist=g["twist"], duel=g.get("duel"), voted=sorted(g["votes"]), result=g["result"] if ph == "mlt_r" else None)
        if self.game == "quip":
            if ph == "quip_w":
                done = [pid for pid in self.active() if all(pid in m["ans"] for m in self.quip_my_prompts(pid))]
                st["quip"] = dict(done=done, mult=g["mult"])
            elif ph in ("quip_v", "quip_r"):
                m = g["matchups"][g["m"]]
                L, R = (m["b"], m["a"]) if m.get("flip") else (m["a"], m["b"])
                q = dict(prompt=m["prompt"], left=m["ans"].get(L) or "(no answer)", right=m["ans"].get(R) or "(no answer)",
                         idx=g["m"], total=len(g["matchups"]), mult=g["mult"], voted=sorted(m["votes"]), authors=[m["a"], m["b"]])
                if ph == "quip_r":
                    res = m["res"]
                    q.update(lpid=L, rpid=R, lv=res["va"] if L == m["a"] else res["vb"], rv=res["vb"] if L == m["a"] else res["va"],
                             sweep=res["sweep"], lvoters=[v for v, t in m["votes"].items() if t == L], rvoters=[v for v, t in m["votes"].items() if t == R])
                st["quip"] = q
            elif ph == "quip_break":
                st["quip"] = dict(next=g["round"] + 1)
            elif ph == "quip_fw":
                st["quip"] = dict(final=g["final"], acro=g.get("acro"), done=sorted(g["fans"]))
            elif ph in ("quip_fv", "quip_fr"):
                q = dict(final=g["final"], acro=g.get("acro"), answers=[dict(i=i, text=g["fans"][pid]) for i, pid in enumerate(g["forder"])], voted=sorted(g["fvotes"]))
                if ph == "quip_fr":
                    q["authors"] = g["forder"]
                    q["tally"] = g["fres"]["tally"]
                    q["winners"] = g["fres"]["winners"]
                st["quip"] = q
        if self.game == "imp" and ph.startswith("imp_"):
            i = dict(talked=sorted(g.get("talked", ())) if ph == "imp_talk" else [], cat=g["cat"], mode=g["mode"], order=g["order"], voted=sorted(g["votes"]), n_imps=len(g["imps"]), wrote=sorted(g["clues"]))
            if g["mode"] == "written" and ph not in ("imp_show", "imp_write"):
                i["clues"] = g["clues"]
            if ph in ("imp_r", "imp_guess", "imp_gr"):
                i.update(res=g["res"], imps=g["imps"], word=g["word"], alt=g["alt"] if g["mode"] == "undercover" else None, mode=g["mode"])
            if ph in ("imp_guess", "imp_gr"):
                i["options"] = g["options"]
                i["guess"] = g.get("guess")
                i["guess_ok"] = g.get("guess_ok")
            st["imp"] = i
        if self.game == "wave" and ph.startswith("wave_"):
            w = dict(kind=g["kind"], live=g["live"] if g["kind"] == "live" and ph == "wave_guess" else None, left=g["left"], right=g["right"], psychic=g["psychic"], clue=g["clue"] if ph != "wave_clue" else None,
                     guessed=sorted(g["guesses"]), round=g["round"])
            if ph == "wave_r":
                w.update(target=g["target"], guesses=g["guesses"], pts=g["pts"], ppts=g["ppts"])
            st["wave"] = w
        if self.game == "hot" and ph.startswith("hot_"):
            h = dict(take=g["take"], kind=g["kind"], target=g["target"], round=g["round"],
                     done=sorted(p for p in g["ops"] if p in g["gs"] or p == g["target"]),
                     live=g["live"] if g["kind"] == "live" and ph == "hot_q" else None)
            if ph == "hot_r":
                h.update(ops=g["ops"], gs=g["gs"], res=g["res"])
            st["hot"] = h
        self.public3(st)
        self.public4(st)
        self.public6(st)
        self.public7(st)
        if self.game == "fib" and ph.startswith("fib_"):
            f = dict(about=g["about"], fact=g["fact"], mult=g["mult"], kind=g["kind"], done=sorted(g["lies"]))
            if ph in ("fib_v", "fib_r"):
                f["opts"] = [dict(i=x["i"], text=x["text"]) for x in g["opts"]]
                f["voted"] = sorted(g["votes"])
            if ph == "fib_r":
                f["opts"] = [dict(i=x["i"], text=x["text"], truth=x["truth"], authors=x["authors"], pickers=x["pickers"], likes=x.get("likes", 0)) for x in g["opts"]]
                f["reveal"] = g["reveal"]
                f["truth"] = g["truth"]
            st["fib"] = f
        return st

    def private(self, pid):
        g, ph = self.g, self.phase
        p = self.players[pid]
        you = dict(pid=pid, rp=p.get("rp", 0), prof=PROF.card(p.get("dev")), xp=p.get("xp"), late=bool(p.get("late")))
        if ph in ("vote", "scores") and self.vote:
            you["gvote"] = self.vote["votes"].get(pid)
        if self.game == "mlt" and ph == "mlt_q":
            you["voted"] = g["votes"].get(pid)
        if self.game == "quip":
            if ph == "quip_w":
                you["prompts"] = [dict(id=m["id"], text=m["prompt"], done=pid in m["ans"]) for m in self.quip_my_prompts(pid)]
            elif ph == "quip_v":
                m = g["matchups"][g["m"]]
                you["author"] = pid in (m["a"], m["b"])
                v = m["votes"].get(pid)
                L = m["b"] if m.get("flip") else m["a"]
                you["voted"] = None if v is None else ("left" if v == L else "right")
            elif ph == "quip_fw":
                you["answered"] = pid in g["fans"]
            elif ph == "quip_fv":
                you["mine"] = g["forder"].index(pid) if pid in g["forder"] else None
                v = g["fvotes"].get(pid)
                you["voted"] = g["forder"].index(v) if v in g["forder"] else None
        if self.game == "imp" and ph.startswith("imp_") and ph != "imp_gr":
            if g["mode"] == "undercover":
                you["word"] = g["alt"] if pid in g["imps"] else g["word"]
                you["role"] = "crew"                       # nobody knows who's undercover
            elif pid in g["imps"]:
                you["role"] = "imposter"
                you["word"] = None
                if g["mode"] == "double":
                    you["partner"] = None                  # double imposters don't know each other
            else:
                you["role"] = "crew"
                you["word"] = g["word"]
            you["voted"] = g["votes"].get(pid)
            if ph == "imp_guess":
                you["guessing"] = pid in g.get("caught", []) and g.get("guess") is None
        if self.game == "wave" and ph in ("wave_clue", "wave_guess"):
            you["psychic"] = pid == g["psychic"]
            if you["psychic"]:
                you["target"] = g["target"]
                you["clue"] = g["clue"]
            you["guess"] = g["guesses"].get(pid)
        if self.game == "hot" and ph == "hot_q":
            you["o"] = g["ops"].get(pid)
            you["g"] = g["gs"].get(pid)
            you["target"] = pid == g["target"]
        if self.game in ("scale", "geo", "price", "hilo", "rush", "sketch"):
            self.private3(pid, you)
        if self.game in G4.GAMES4:
            self.private4(pid, you)
        if self.game in G6.GAMES6:
            self.private6(pid, you)
        if self.game in G7.GAMES7:
            self.private7(pid, you)
        if self.game == "fib" and ph in ("fib_w", "fib_v"):
            you["lie"] = g["lies"].get(pid)
            if ph == "fib_v":
                you["mine"] = [x["i"] for x in g["opts"] if pid in x["authors"]]
                you["voted"] = g["votes"].get(pid)
                you["likes"] = sorted(g["likes"].get(pid, ()))
        if self.game == "imp" and ph == "imp_write":
            you["clue"] = g["clues"].get(pid)
        return you


# ------------------------------------------------------------------ websocket
class Outbox:
    """One per phone. Sending never waits for a slow phone: small messages queue up, and only the NEWEST full state is kept.
    A phone that takes nothing for 8 seconds is dropped, so it reconnects by itself (and nobody else ever feels it)."""

    def __init__(self, ws):
        self.ws, self.q, self.state, self.ev = ws, [], None, asyncio.Event()
        self.task = asyncio.create_task(self.run())

    def put(self, kw):
        raw = json.dumps(kw, separators=(",", ":"), ensure_ascii=False)
        if kw.get("t") == "state":
            self.state = raw
        elif len(self.q) < 200:
            self.q.append(raw)
        self.ev.set()

    async def run(self):
        try:
            while not self.ws.closed:
                await self.ev.wait()
                self.ev.clear()
                while self.q or self.state:
                    if self.q:
                        raw = self.q.pop(0)
                    else:
                        raw, self.state = self.state, None
                    await asyncio.wait_for(self.ws.send_str(raw), 8)
        except asyncio.CancelledError:
            raise
        except Exception:
            tr = getattr(getattr(self.ws, "_req", None), "transport", None)
            if tr:
                tr.abort()


OUT = {}


async def send(ws, **kw):
    o = OUT.get(ws)
    if o:
        o.put(kw)


async def to_host(room, **kw):
    for w, info in list(room.socks.items()):
        if info.get("role") == "host":
            await send(w, **kw)


async def flush_out(room):
    q, room.out = room.out, []
    for who, msg in q:
        for w, info in list(room.socks.items()):
            if (who == "host" and info.get("role") == "host") or (who != "host" and info.get("pid") == who):
                await send(w, **msg)


async def broadcast(room):
    pub = room.public()
    for ws, info in list(room.socks.items()):
        st = dict(pub)
        if info.get("role") == "host":
            st["facts"] = {k: q["facts"] for k, q in room.players.items() if q["facts"] and not q["gone"]}
        elif info.get("role") == "player" and info.get("pid") in room.players:
            st["you"] = room.private(info["pid"])
        await send(ws, t="state", s=st)


async def handle(ws, me, m, ip):
    t = m.get("t")
    if t == "ping":
        return await send(ws, t="pong")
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
        name = clean_text(m.get("name"), 14)
        dev = PROF.key(m.get("dev"))
        if dev and dev in room.banned:
            return await send(ws, t="error", msg="The host has blocked this phone from the room.", code="blocked")
        old = next((q for q in room.players.values() if dev and q.get("dev") == dev and not q["gone"]), None)
        if old and not old["online"]:                      # same phone coming back: give them their seat and score
            old.update(online=True, name=name if not any(q is not old and q["name"].lower() == name.lower() for q in room.players.values()) else old["name"])
            old.pop("off_since", None)
            if old.get("auto"):
                old.update(bot=False, auto=False)
            me.update(room=code, role="player", pid=old["pid"])
            room.socks[ws] = dict(role="player", pid=old["pid"])
            await send(ws, t="joined", code=code, pid=old["pid"], key=old["key"])
            return await broadcast(room)
        if old:
            dev = None                                         # two tabs on one phone: the second plays without a profile
        if not name or not NAME_RE.match(name):
            return await send(ws, t="error", msg="Pick a name (up to 14 letters).")
        if len(room.players) >= 12:
            return await send(ws, t="error", msg="This room is full (12 players).")
        if any(p["name"].lower() == name.lower() for p in room.players.values()):
            return await send(ws, t="error", msg="Someone already has that name.")
        p = room.add_player(name, dev=dev)
        if room.phase not in ("lobby", "menu"):
            p["late"] = True
        me.update(room=code, role="player", pid=p["pid"])
        room.socks[ws] = dict(role="player", pid=p["pid"])
        await send(ws, t="joined", code=code, pid=p["pid"], key=p["key"])
        return await broadcast(room)
    if t == "rejoin":
        p = room.players.get(str(m.get("pid")))
        if not p or p["gone"] or not secrets.compare_digest(str(m.get("key", "")), p["key"]):
            return await send(ws, t="error", msg="Couldn't rejoin. Join again with the code.", code="norejoin")
        p["online"] = True
        p.pop("off_since", None)
        if p.get("auto"):                       # was standing in as a bot while they were away
            p["bot"] = False
            p["auto"] = False
        me.update(room=code, role="player", pid=p["pid"])
        room.socks[ws] = dict(role="player", pid=p["pid"])
        await send(ws, t="joined", code=code, pid=p["pid"], key=p["key"])
        return await broadcast(room)

    is_host = me.get("role") == "host" and me.get("room") == code
    pid = me.get("pid") if me.get("room") == code and me.get("role") == "player" else None
    p = room.players.get(pid) if pid else None
    g, ph = room.g, room.phase

    if is_host:
        if t == "pause" and room.phase not in ("lobby", "menu", "podium"):
            now = time.time()
            if room.paused is None and room.deadline:
                room.paused, room.deadline, room.wait_from = max(1, room.deadline - now), None, None
            elif room.paused is not None:
                room.deadline, room.paused = now + room.paused, None
                if room.inputs_done():
                    room.wait_from = now
            return await broadcast(room)
        if t == "cfg":
            if m.get("pace") in PACE:
                room.cfg["pace"] = m["pace"]
            if m.get("bold") in ("0", "1"):
                room.cfg["bold"] = m["bold"] == "1"
            if m.get("len") in LENGTH:
                room.cfg["len"] = m["len"]
            if isinstance(m.get("off"), list):
                off = [g for g in GAME_IDS if g in m["off"]]
                if len(GAME_IDS) - len(off) >= 4:                           # always leave enough for a vote
                    room.cfg["off"] = off
            return await broadcast(room)
        if t == "pace" and isinstance(m.get("ms"), (int, float)) and room.deadline and room.paused is None and re.search(r"(_r|_gr|_fr|_br|_vr|_i|_break)$|^(scores|intro)$", ph) and ph not in INPUT_PHASES:
            now, ms = time.time(), max(0.3, min(12, m["ms"] / 1000))          # the TV knows how long Monty needs: finish early, or hold a reveal until his line is done
            if room.stretch[0] != room.epoch:
                room.stretch = [room.epoch, 0.0]
            if m.get("cut"):
                room.deadline = min(room.deadline, now + ms)
            else:
                add = min(now + ms - room.deadline, 14 - room.stretch[1])
                if add > 0.05:
                    room.deadline += add
                    room.stretch[1] += add
            return await broadcast(room)
        if t == "unblock":
            room.banned.clear()
            return await broadcast(room)
        if t == "night":
            room.night = bool(m.get("on"))
            return await broadcast(room)
        if t == "hall":
            return await send(ws, t="hall", d=PROF.board())
        if t == "hall_hide":
            PROF.hide(str(m.get("name", "")))
            return await send(ws, t="hall", d=PROF.board())
        if t == "vote" and ph in ("lobby", "menu", "scores"):
            if len(room.active()) < 3:
                return await send(ws, t="error", msg="You need at least 3 players.")
            room.start_vote()
            return await broadcast(room)
        if t == "start" and m.get("game") in GAME_IDS and ph in ("lobby", "menu", "scores", "vote", "vote_r"):
            need = 3
            if len(room.active()) < need:
                return await send(ws, t="error", msg=f"You need at least {need} players.")
            room.start_game(m["game"])
            log(f"Room {code}: {m['game']} with {len(room.active())} players")
            return await broadcast(room)
        if t == "skip" and ph not in ("lobby", "menu"):
            room.paused = None
            room.advance()
            return await broadcast(room)
        if t == "menu":
            room.purge()
            room.set_phase("menu")
            room.game = None
            return await broadcast(room)
        if t == "podium":
            room.set_phase("podium")
            return await broadcast(room)
        if t == "reset_scores":
            for q in room.players.values():
                q["score"] = q["last"] = q["wins"] = 0
            room.stats = {k: {} for k in room.stats}
            room.played = []
            return await broadcast(room)
        if t == "kick":
            q = room.players.get(str(m.get("pid")))
            if not q:
                return
            if m.get("block") and q.get("dev"):
                room.banned.add(q["dev"])
            for w, info in list(room.socks.items()):
                if info.get("pid") == q["pid"]:
                    await send(w, t="kicked", block=bool(m.get("block")))
                    room.socks.pop(w, None)
            q.update(gone=True, bot=True, online=False)           # mid-game a bot finishes the round so nothing breaks
            q.pop("off_since", None)
            log(f"Room {code}: host removed {q['name']}")
            if room.phase in ("lobby", "menu", "podium", "scores", "vote", "vote_r", "intro"):
                room.purge()
            elif room.inputs_done() and room.wait_from is None:
                room.wait_from = time.time()
            return await broadcast(room)
        if t == "addbot" and len(room.players) < 12 and ph in ("lobby", "menu"):
            n = sum(1 for q in room.players.values() if q["bot"]) + 1
            room.add_player(f"Bot {n}", bot=True)
            return await broadcast(room)
        return

    if not p or p.get("gone"):
        return
    if t == "rename" and ph in ("lobby", "menu", "scores", "podium"):
        nm = clean_text(m.get("name"), 14)
        if nm and NAME_RE.match(nm) and not any(q["name"].lower() == nm.lower() and q["pid"] != pid for q in room.players.values()):
            p["name"] = nm
            PROF.get(p.get("dev"), nm)
            return await broadcast(room)
        return await send(ws, t="error", msg="That name is taken or won't work. Try another.")
    if t == "profile" and ph in ("lobby", "menu"):
        if m.get("avatar") in AVATARS and not any(q["avatar"] == m["avatar"] and q["pid"] != pid for q in room.players.values()):
            p["avatar"] = m["avatar"]
        if m.get("color") in COLORS and not any(q["color"] == m["color"] and q["pid"] != pid for q in room.players.values()):
            p["color"] = m["color"]
        return await broadcast(room)
    if t == "fact" and m.get("k") in SECRETS:
        x = clean_text(m.get("text"), 40)
        if x:
            p["facts"][m["k"]] = x
        else:
            p["facts"].pop(m["k"], None)
        return await to_host(room, t="facts", facts={k: q["facts"] for k, q in room.players.items() if q["facts"] and not q["gone"]})
    if t == "photo":
        d = str(m.get("data", ""))
        if d.startswith("data:image/jpeg;base64,") and len(d) < 90000:
            try:
                raw = base64.b64decode(d.split(",", 1)[1], validate=True)
            except Exception:
                raw = b""
            if raw[:2] == b"\xff\xd8":
                n = str(m.get("id", ""))[:20]
                if n and n == p.get("face_n"):                    # the full copy beat this one here
                    return None
                PHOTOS[(room.code, pid)] = (raw, raw)
                p["photo"] = photo_ver(p)
                p["fr"] = m.get("f") if m.get("f") in FRAMES else ""
                p["fw"] = m["w"] if m.get("w") in (1, 2, 3) else 2
                return await broadcast(room)
        return await send(ws, t="error", msg="That photo didn't work. Try another.")
    if t == "photo_clear":
        PHOTOS.pop((room.code, pid), None)
        p["photo"] = 0
        p["fr"] = ""
        return await broadcast(room)
    if t == "hall":
        return await send(ws, t="hall", d=PROF.board()) if rate_ok(pid + "|hall", 20) else None
    if t == "ready" and ph == "intro" and room.paused is None:
        if pid not in g["rdy"]:
            g["rdy"].append(pid)
        if all(x in g["rdy"] for x in room.humans() if room.players[x]["online"]) and room.wait_from is None:
            room.wait_from = time.time() - .7
        return await broadcast(room)
    if t == "gvote" and ph in ("vote", "scores") and room.vote and m.get("g") in room.vote["opts"]:
        room.vote["votes"][pid] = m["g"]
        if all(x in room.vote["votes"] for x in room.humans() if room.players[x]["online"]) and room.wait_from is None:
            room.wait_from = max(time.time(), room.phase_at + (8.5 if ph == "scores" else 0))      # never skip past the standings
        return await broadcast(room)
    if t == "react":
        e = str(m.get("e") or "")
        if e in REACTIONS and time.time() - p.get("reacted", 0) > (0.28 if ph in ("cap_p", "meme_s", "cap_s") else 0.9):
            p["reacted"] = time.time()
            for w, info in list(room.socks.items()):
                if info.get("role") == "host":
                    await send(w, t="react", e=e, pid=pid)
        return
    if p.get("late") and ph not in ("lobby", "menu", "scores", "podium", "intro"):
        return                  # joined mid-game: plays from the next game

    if room.paused is not None:
        return await send(ws, t="error", msg="The game is paused. Hang on!")
    changed = False
    if ph == "mlt_q" and t == "vote" and m.get("pid") in room.players and (not g.get("duel") or m["pid"] in g["duel"]):
        g["votes"][pid] = m["pid"]
        changed = True
    elif ph == "quip_w" and t == "answer":
        mm = next((x for x in g["matchups"] if x["id"] == m.get("id") and pid in (x["a"], x["b"])), None)
        text = clean_text(m.get("text"), 80)
        if mm and text and g.get("mult") == 2 and len(text.split()) > 3:
            return await send(ws, t="error", msg="Round 2 rule: 3 words max! ✂️")
        if mm and text:
            mm["ans"][pid] = text
            changed = True
    elif ph == "quip_v" and t == "vote" and m.get("side") in ("left", "right"):
        mm = g["matchups"][g["m"]]
        if pid not in (mm["a"], mm["b"]):
            L, R = (mm["b"], mm["a"]) if mm.get("flip") else (mm["a"], mm["b"])
            mm["votes"][pid] = L if m["side"] == "left" else R
            changed = True
    elif ph == "quip_fw" and t == "answer":
        text = clean_text(m.get("text"), 80)
        if text:
            g["fans"][pid] = text
            changed = True
    elif ph == "quip_fv" and t == "vote" and isinstance(m.get("i"), int):
        i = m["i"]
        if 0 <= i < len(g["forder"]) and g["forder"][i] != pid:
            g["fvotes"][pid] = g["forder"][i]
            changed = True
    elif ph == "imp_write" and t == "clue":
        text = clean_text(m.get("text"), 24)
        if text:
            text = text.split()[0]
            if g["mode"] == "written" and pid not in g["imps"] and room.norm(text) == room.norm(g["word"]):
                return await send(ws, t="error", msg="Don't write the secret word itself! 🤫")
            g["clues"][pid] = text
            changed = True
    elif ph == "imp_talk" and t == "talked":
        g.setdefault("talked", set()).symmetric_difference_update({pid})
        changed = True
    elif ph == "imp_vote" and t == "vote" and m.get("pid") in room.players and m["pid"] != pid:
        g["votes"][pid] = m["pid"]
        changed = True
    elif ph == "imp_guess" and t == "guess" and pid in g.get("caught", []) and g.get("guess") is None and m.get("word") in g["options"]:
        g["guess"] = dict(pid=pid, word=m["word"])
        changed = True
    elif ph == "wave_clue" and t == "clue" and pid == g["psychic"] and not g["clue"]:
        text = clean_text(m.get("text"), 40)
        if text:
            g["clue"] = text
            changed = True
    elif ph == "hot_q" and t == "hotmove" and g.get("kind") == "live" and isinstance(m.get("v"), (int, float)):
        if time.time() - p.get("moved", 0) < 0.08:
            return
        p["moved"] = time.time()
        g["live"][pid] = max(0, min(100, round(float(m["v"]), 1)))
        return await to_host(room, t="dlive", k="hot", pid=pid, v=g["live"][pid])      # only the TV needs this
    elif ph == "hot_q" and t == "hot":
        o, gg = m.get("o"), m.get("g")
        if isinstance(o, (int, float)):
            g["ops"][pid] = max(0, min(100, round(float(o), 1)))
            g["live"][pid] = g["ops"][pid]
            changed = True
        if isinstance(gg, (int, float)) and pid != g["target"] and pid in g["ops"]:
            g["gs"][pid] = max(0, min(100, round(float(gg), 1)))
            changed = True
    elif ph == "wave_guess" and t == "dialmove" and g.get("kind") == "live" and pid != g["psychic"] and isinstance(m.get("v"), (int, float)):
        if time.time() - p.get("moved", 0) < 0.08:
            return
        p["moved"] = time.time()
        g["live"][pid] = max(0, min(100, round(float(m["v"]), 1)))
        return await to_host(room, t="dlive", k="wave", pid=pid, v=g["live"][pid])
    elif ph == "wave_guess" and t == "dial" and pid != g["psychic"] and isinstance(m.get("v"), (int, float)):
        g["guesses"][pid] = max(0, min(100, round(float(m["v"]), 1)))
        changed = True
    elif room.game in ("scale", "geo", "price", "hilo", "rush", "sketch"):
        r = room.input3(pid, t, m, clean_text)
        if isinstance(r, str) and r not in ("quiet", "live"):
            return await send(ws, t="error", msg=r)
        if r == "live":                         # live race numbers go straight to the TV, no full update
            for w, info in list(room.socks.items()):
                if info.get("role") == "host":
                    await send(w, t="live", pid=pid, v=g["live"][pid])
            return
        changed = r is True
    elif room.game in G4.GAMES4:
        r = room.input3(pid, t, m, clean_text) if t == "draw" else room.input4(pid, t, m, clean_text)
        if isinstance(r, str) and r not in ("quiet", "out"):
            return await send(ws, t="error", msg=r)
        changed = r is True
        await flush_out(room)
    elif room.game in G6.GAMES6:
        changed = room.input6(pid, t, m, clean_text) is True
    elif room.game in G7.GAMES7:
        changed = room.input7(pid, t, m, clean_text) is True
        await flush_out(room)
    elif ph == "fib_w" and t == "lie":
        text = clean_text(m.get("text"), 40)
        if text:
            if room.norm(text) == room.norm(g["truth"]):
                return await send(ws, t="error", msg="That's your real secret! Write a lie about yourself. 🤫" if pid == g["about"] else "Whoa, that's actually the TRUE answer! Write a lie instead. 🤫", code="truth")
            g["lies"][pid] = text
            changed = True
    elif ph == "fib_v" and t == "like" and isinstance(m.get("i"), int):
        o = next((x for x in g["opts"] if x["i"] == m["i"]), None)
        if o and pid not in o["authors"]:
            st_ = g["likes"].setdefault(pid, set())
            st_.symmetric_difference_update({m["i"]})
            await broadcast(room)
        return
    elif ph == "fib_v" and t == "vote" and isinstance(m.get("i"), int):
        o = next((x for x in g["opts"] if x["i"] == m["i"]), None)
        if o and pid not in o["authors"] and pid != g["about"]:
            g["votes"][pid] = m["i"]
            changed = True
    if changed:
        if room.inputs_done() and room.wait_from is None:
            room.wait_from = time.time()
        await broadcast(room)


async def take(ws, me, m, ip):
    """Reliable delivery: phones number every answer and repeat it until they get a receipt. Repeats are recognised and never count twice."""
    n = m.get("mid")
    if not isinstance(n, int):
        return await handle(ws, me, m, ip)
    room = ROOMS.get(me.get("room"))
    p = room.players.get(me.get("pid")) if room and me.get("role") == "player" else None
    if not p:
        return                                                  # not back in the room yet: the phone will repeat it once it is
    seen = p.setdefault("seen", [])
    if n not in seen:
        seen.append(n)
        del seen[:-80]
        if m.get("ep") is None or m["ep"] == room.epoch:
            await handle(ws, me, m, ip)
    await send(ws, t="ack", mid=n)


async def ws_handler(request):
    origin = request.headers.get("Origin", "")
    if origin and origin not in ALLOWED_ORIGINS:
        return web.Response(status=403, text="Origin not allowed")
    ip = request.headers.get("CF-Connecting-IP") or request.remote or "?"
    if not rate_ok(ip + "|ws", 60):
        return web.Response(status=429, text="Slow down")
    ws = web.WebSocketResponse(heartbeat=25, max_msg_size=160 * 1024)
    await ws.prepare(request)
    OUT[ws] = Outbox(ws)
    me = dict(room=None, role=None, pid=None, hits=[])
    try:
        async for msg in ws:
            if msg.type != WSMsgType.TEXT:
                continue
            t = time.time()
            me["hits"] = [x for x in me["hits"] if x > t - 5] + [t]
            if len(me["hits"]) > 70:
                continue
            try:
                m = json.loads(msg.data)
                if isinstance(m, dict):
                    await take(ws, me, m, ip)
            except Exception as e:
                log(f"!! ws error: {e!r}")
    finally:
        o = OUT.pop(ws, None)
        if o:
            o.task.cancel()
        room = ROOMS.get(me.get("room"))
        if room:
            room.socks.pop(ws, None)
            pid = me.get("pid")
            if pid in room.players and not any(v.get("pid") == pid for v in room.socks.values()):
                room.players[pid]["online"] = False
                room.players[pid]["off_since"] = time.time()
                await broadcast(room)
    return ws


BOT_AFTER = 25        # seconds offline mid-game before a bot plays for them
KICK_AFTER = 90       # seconds offline between games before they're removed (only if 3+ players stay)


def dropouts(room, t):
    """Players whose phone dropped: a bot stands in during a game; between games they're removed if enough players remain."""
    changed = False
    between = room.phase in ("lobby", "menu", "podium", "scores", "vote", "vote_r")
    for pid in list(room.order):
        p = room.players.get(pid)
        if not p or p["online"] or "off_since" not in p:
            continue
        gone = t - p["off_since"]
        if not between and not p["bot"] and gone > BOT_AFTER:
            p["bot"] = True
            p["auto"] = True
            log(f"Room {room.code}: {p['name']} dropped, a bot is playing for them")
            changed = True
        elif between and gone > (BOT_AFTER if p.get("auto") else KICK_AFTER) and len(room.active()) > 3:
            room.players.pop(pid, None)
            room.order = [x for x in room.order if x != pid]
            log(f"Room {room.code}: removed {p['name']} (disconnected)")
            changed = True
    if changed and not between and room.inputs_done() and room.wait_from is None:
        room.wait_from = t
    return changed


async def ticker():
    while True:
        await asyncio.sleep(0.05 if FAST else 0.25)
        t = time.time()
        for code, room in list(ROOMS.items()):
            try:
                if t - room.touched > 5 * 3600:
                    ROOMS.pop(code, None)
                    for d in (PHOTOS, G3.DRAWINGS, G6.PICS):
                        for k in [k for k in d if k[0] == code]:
                            d.pop(k, None)
                    continue
                if dropouts(room, t):
                    await broadcast(room)
                if room.paused is not None:
                    continue
                if room.phase in ("lm_d", "so_p"):
                    room.tick4()
                    await flush_out(room)
                if room.phase == "dm_c":
                    if room.tick7():
                        await broadcast(room)
                    await flush_out(room)
                grace = 1.4 if room.phase in INPUT_PHASES and not FAST else 0          # phones send whatever is on screen at zero: give it time to land
                go = (room.deadline and t >= room.deadline + grace) or (room.wait_from and t - room.wait_from > (0.2 if FAST else 1.2))
                if go:
                    room.advance()
                    await broadcast(room)
            except Exception as e:
                log(f"!! ticker error in {code}: {e!r}")


async def photo(request):
    raw = PHOTOS.get((request.match_info["code"], request.match_info["pid"]))
    if not raw:
        return web.Response(status=404)
    raw = raw[1 if request.query.get("s") else 0]                # the TV gets the full 1080 photo, phones get a small copy
    return web.Response(body=raw, content_type="image/jpeg", headers=dict({"Cache-Control": "public, max-age=86400", "Vary": "Origin"},
                        **({"Access-Control-Allow-Origin": request.headers["Origin"]} if request.headers.get("Origin") in ALLOWED_ORIGINS else {})))


def photo_ver(p):
    """never the same number twice, so no screen can show an old saved copy"""
    return max(p.get("photo", 0) + 1, int(time.time() * 10) % 10**10)


FRAMES = ("", "white", "black", "gold", "scode", "neon", "rainbow", "candy", "wood", "film", "stripe", "none")


async def face_in(request):
    """a profile photo: the small copy and the full one in a single body, so both always match"""
    o = request.headers.get("Origin", "")
    h = {"Access-Control-Allow-Origin": o} if o in ALLOWED_ORIGINS else {}
    room = ROOMS.get(request.match_info["code"].upper())
    p = room.players.get(request.match_info["pid"]) if room else None
    ip = request.headers.get("CF-Connecting-IP") or request.remote or "?"
    q = request.query
    if (o and o not in ALLOWED_ORIGINS) or not p or p["gone"] or not secrets.compare_digest(str(q.get("k", "")), p["key"]) or not rate_ok(ip + "|face", 60):
        return web.Response(status=403, headers=h)
    raw = await request.read()
    n = int(q["sm"]) if str(q.get("sm", "")).isdigit() else 0
    small, big = raw[:n], raw[n:]
    if small[:3] != b"\xff\xd8\xff" or big[:3] != b"\xff\xd8\xff" or len(small) > 160000 or len(big) > 1300000:
        return web.Response(status=415, headers=h)
    if p.get("face_n") != q.get("n") or not q.get("n"):          # a repeated upload changes nothing
        p["face_n"] = q.get("n")
        PHOTOS[(room.code, p["pid"])] = (big, small)
        p["photo"] = photo_ver(p)
        p["fr"] = q.get("f") if q.get("f") in FRAMES else ""
        p["fw"] = int(q["w"]) if q.get("w") in ("1", "2", "3") else 2
        await broadcast(room)
    return web.Response(text="ok", headers=h)


async def pic_in(request):
    """a photo or finished meme from a phone. Sent as text/plain so browsers skip the extra permission round trip."""
    o = request.headers.get("Origin", "")
    h = {"Access-Control-Allow-Origin": o} if o in ALLOWED_ORIGINS else {}
    room = ROOMS.get(request.match_info["code"].upper())
    p = room.players.get(request.match_info["pid"]) if room else None
    ip = request.headers.get("CF-Connecting-IP") or request.remote or "?"
    if (o and o not in ALLOWED_ORIGINS) or not p or p["gone"] or not secrets.compare_digest(str(request.query.get("k", "")), p["key"]) or not rate_ok(ip + "|pic", 90):
        return web.Response(status=403, headers=h)
    raw = await request.read()
    if raw[:3] != b"\xff\xd8\xff" or len(raw) > 900000:
        return web.Response(status=415, headers=h)
    n = str(request.query.get("n", ""))[:20]                    # the phone repeats an upload it isn't sure about: never count it twice
    got = p.setdefault("pics", [])
    if n and n in got:
        return web.Response(text="ok", headers=h)
    ok = room.take_pic(p["pid"], raw)
    if ok:
        got.append(n)
        del got[:-20]
        await broadcast(room)
    return web.Response(status=200 if ok else 409, text="ok" if ok else "late", headers=h)


async def pic_out(request):
    raw = G6.PICS.get((request.match_info["code"].upper(), request.match_info["id"]))
    if not raw:
        return web.Response(status=404)
    h = {"Cache-Control": "private, max-age=7200", "X-Content-Type-Options": "nosniff"}
    if request.headers.get("Origin") in ALLOWED_ORIGINS:
        h["Access-Control-Allow-Origin"] = request.headers["Origin"]
    return web.Response(body=raw, content_type="image/jpeg", headers=h)


async def drawing(request):
    raw = G3.DRAWINGS.get((request.match_info["code"], request.match_info["pid"]))
    if raw is None:
        return web.Response(status=404)
    h = {"Cache-Control": "no-store"}
    if request.headers.get("Origin") in ALLOWED_ORIGINS:
        h["Access-Control-Allow-Origin"] = request.headers["Origin"]
    return web.Response(text=raw, content_type="application/json", headers=h)


async def say(request):
    """the host's live voice: only the TV of an open room can ask, and only for short lines"""
    o = request.headers.get("Origin", "")
    room = ROOMS.get(str(request.query.get("room", "")).upper())
    text = str(request.query.get("t", ""))[:300]
    ip = request.headers.get("CF-Connecting-IP") or request.remote or "?"
    if o not in ALLOWED_ORIGINS or not room or not secrets.compare_digest(str(request.query.get("k", "")), room.host_key) or not rate_ok(ip + "|say", 90):
        return web.Response(status=403)
    ep = request.query.get("e")
    wav = await VC.say(text, (lambda: str(room.epoch) != ep) if ep else None)
    if not wav:
        return web.Response(status=204, headers={"Access-Control-Allow-Origin": o})
    return web.Response(body=wav, content_type="audio/wav", headers={"Access-Control-Allow-Origin": o, "Cache-Control": "no-store"})


async def health(request):
    resp = web.json_response(dict(ok=True, game="SCODE Party", version=VERSION, rooms=len(ROOMS)))
    o = request.headers.get("Origin", "")
    if o in ALLOWED_ORIGINS:
        resp.headers["Access-Control-Allow-Origin"] = o
    return resp


async def main():
    app = web.Application(client_max_size=2 * 1024 * 1024)
    app.router.add_get("/ws", ws_handler)
    app.router.add_get("/api/health", health)
    app.router.add_get("/photo/{code}/{pid}", photo)
    app.router.add_post("/face/{code}/{pid}", face_in)
    app.router.add_get("/draw/{code}/{pid}", drawing)
    app.router.add_get("/say", say)
    app.router.add_post("/pic/{code}/{pid}", pic_in)
    app.router.add_get("/pic/{code}/{id}", pic_out)
    app.router.add_get("/", health)
    runner = web.AppRunner(app, access_log=None)
    await runner.setup()
    await web.TCPSite(runner, "127.0.0.1", PORT).start()
    log(f"SCODE Party server {VERSION} running on port {PORT}")
    asyncio.create_task(ticker())
    if not FAST and os.environ.get("PARTY_VOICE") != "0":
        VC.boot(log)
    await asyncio.Event().wait()


if __name__ == "__main__":
    asyncio.run(main())
