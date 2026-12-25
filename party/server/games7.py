"""SCODE Party 7.0: Slide into DMs. One long game with no rounds.
Everybody plays a character and is in up to three secret chats at once. Work out who you're really talking to, get people to say your secret word,
and be funny: the best moments go up on the TV. Chat lines are sent one by one ("dm" messages) so a busy chat never redraws anybody's screen."""
import random, re, time
import prompts8 as P8

GAMES7 = ("dm",)
INPUTS7 = {"dm_n", "dm_c", "dm_v"}
CHAT = {"short": 210, "normal": 330, "long": 480}
CAST = P8.WHO + P8.WHO_BOLD
CLIPS = 6


class Games7:
    def start7(self, game):
        g, pl = self.g, self.crew()
        random.shuffle(pl)
        n = len(pl)
        ring = {tuple(sorted((i, (i + 1) % n))) for i in range(n)}
        if n >= 4 and n % 2 == 0:
            ring |= {(i, i + n // 2) for i in range(n // 2)}
        elif n >= 5:                                              # odd groups: everybody but one gets a third chat
            i = 0
            while i + 3 < n:
                ring |= {(i, i + 2), (i + 1, i + 3)}
                i += 4
            if n - i == 3:
                ring.add((i, i + 2))
        chats = {}
        for k, (a, b) in enumerate(sorted(ring)):
            chats[f"c{k}"] = dict(a=pl[a], b=pl[b], m=[])
        pool = list(range(len(P8.WHO))) + ([i for i in range(len(P8.WHO), len(CAST))] if self.cfg.get("bold") else [])
        used = self.used.setdefault("dm", set())
        free = [i for i in pool if i not in used]
        if len(free) < n * 3:
            used.clear()
            free = pool
        picks = random.sample(free, min(len(free), n * 3))
        g.update(rounds=1, chats=chats, opt={p: picks[i * 3:i * 3 + 3] for i, p in enumerate(pl)}, who={}, gs={}, word={}, hits={}, leaks=[], clips=[], votes={}, twist=None, tw=[], pts={}, fly=0)

    # ---------------------------------------------------------------- helpers
    def dm_mine(self, pid):
        return [c for c, x in self.g["chats"].items() if pid in (x["a"], x["b"])]

    def dm_other(self, c, pid):
        x = self.g["chats"][c]
        return x["b"] if pid == x["a"] else x["a"]

    def dm_card(self, pid):
        n, h, b, i = CAST[self.g["who"][pid]]
        return dict(n=n, h=h, b=b, i=i)

    def dm_word(self, pid):
        used = self.used.setdefault("dmw", set())
        free = [w for w in P8.WORDS if w not in used and w not in self.g["word"].values()] or P8.WORDS
        w = self.g["word"][pid] = random.choice(free)
        used.add(w)
        return w

    @staticmethod
    def dm_said(w, text):
        return re.search(r"(?<![a-z])" + re.escape(w) + r"(?:e?s)?(?![a-z])", text.lower()) is not None

    # ---------------------------------------------------------------- the night
    def dm_round(self):
        self.set_phase("dm_n", 28)

    def after_dm_n(self):
        g = self.g
        for p in list(g["opt"]):
            if p not in g["who"]:
                g["who"][p] = random.choice(g["opt"][p])
        self.used.setdefault("dm", set()).update(g["who"].values())
        for p in g["opt"]:
            self.dm_word(p)
        t = P8.TWISTS + (P8.TWISTS_BOLD * 2 if self.cfg.get("bold") else [])
        random.shuffle(t)
        seen = []
        for x in t:
            if x not in seen:
                seen.append(x)
        g["tw"] = seen[:3]
        self.set_phase("dm_c", CHAT[self.cfg["len"]])
        now = time.time()
        g.update(t0=now, total=max(1, (self.deadline or now) - now), leak_at=now + 16, bot_at={}, hurry=False)

    def dm_left(self):
        return max(0, (self.deadline or time.time()) - time.time())

    def dm_worth(self):
        """a right guess is worth more the earlier you make it"""
        k = 1 - self.dm_left() / self.g["total"]
        return 300 if k < .4 else 200 if k < .75 else 100

    def dm_send(self, c, pid, text):
        g, x = self.g, self.g["chats"][c]
        to = self.dm_other(c, pid)
        i = len(x["m"])
        x["m"].append(dict(i=i, by=pid, x=text, h=0, at=time.time()))
        self.out.append((pid, dict(t="dm", c=c, i=i, me=1, x=text)))
        self.out.append((to, dict(t="dm", c=c, i=i, me=0, x=text)))
        self.out.append(("host", dict(t="dmfly", a=g["who"][pid], b=g["who"][to], n=sum(len(q["m"]) for q in g["chats"].values()))))
        w = g["word"].get(to)
        if w and self.dm_said(w, text):                            # they got you to say it!
            g["hits"][to] = g["hits"].get(to, 0) + 1
            self.out.append((to, dict(t="dmw", ok=w, w=self.dm_word(to), n=g["hits"][to])))
            self.out.append(("host", dict(t="dmhit", a=g["who"][to], b=g["who"][pid], w=w)))
        w = g["word"].get(pid)
        if w and self.dm_said(w, text):                            # saying your own word gives it away: new word, no points
            self.out.append((pid, dict(t="dmw", ok=None, own=w, w=self.dm_word(pid), n=g["hits"].get(pid, 0))))

    def tick7(self):
        """runs four times a second while people are chatting. True = send everybody a full update"""
        g, now = self.g, time.time()
        if self.phase != "dm_c":
            return False
        for c, x in g["chats"].items():
            for me in (x["a"], x["b"]):
                if not self.players.get(me, {}).get("bot") or sum(1 for m in x["m"] if m["by"] == me) >= 14:
                    continue
                if x["m"] and x["m"][-1]["by"] == me:
                    continue
                k = (c, me)
                if k not in g["bot_at"]:
                    g["bot_at"][k] = now + random.uniform(3, 9)
                elif now > g["bot_at"][k]:
                    g["bot_at"].pop(k)
                    said = {m["x"] for m in x["m"]}
                    self.dm_send(c, me, random.choice([b for b in (P8.BOT if x["m"] else P8.LINES) if b not in said] or P8.BOT))
        k = 1 - self.dm_left() / g["total"]
        step = 0 if k < .25 else 1 if k < .5 else 2 if k < .75 else 3
        if step and (g["twist"] or 0) < step:
            g["twist"] = step
            tw = g["tw"][step - 1]
            for p in list(g["who"]):
                self.out.append((p, dict(t="dmt", h=tw[0], x=tw[1])))
            self.out.append(("host", dict(t="dmt", h=tw[0], x=tw[1])))
            g["leak_at"] = now + 11
        if now > g["leak_at"]:
            g["leak_at"] = now + random.uniform(11, 15)
            fresh = [(c, m) for c, x in g["chats"].items() for m in x["m"] if (c, m["i"]) not in g["leaks"] and len(m["x"].split()) >= 3 and now - m["at"] < 45]
            if fresh:
                c, m = max(fresh, key=lambda q: (q[1]["h"], random.random()))
                g["leaks"].append((c, m["i"]))
                self.out.append(("host", dict(t="dmleak", a=g["who"][m["by"]], b=g["who"][self.dm_other(c, m["by"])], x=m["x"])))
        h = self.humans()
        if not g["hurry"] and self.dm_left() > 40 and h and all(all(c in g["gs"].get(p, {}) for c in self.dm_mine(p)) for p in h if p in g["who"]):
            g["hurry"] = True                                       # everybody has guessed everything: last call
            self.deadline = now + 35
            return True
        return False

    def after_dm_c(self):
        g = self.g
        best = []
        for c, x in g["chats"].items():
            ms = x["m"]
            if len(ms) < 2 or len({m["by"] for m in ms}) < 2:
                continue
            for m in ms:
                if m["i"] > 0:
                    best.append((m["h"] * 60 + min(len(m["x"]), 60) + random.random() * 12, c, m["i"]))
        best.sort(reverse=True)
        clips, seen, by = [], [], {}
        for loose in (0, 1):
            for s, c, i in best:
                x = g["chats"][c]
                w = x["m"][i]["by"]
                if len(clips) >= min(CLIPS, max(3, len(g["who"]))) or any(q == c and abs(j - i) < 4 for q, j in seen) or (not loose and (by.get(w, 0) or any(q == c for q, _ in seen))):
                    continue
                a = max(0, i - 2)
                seen.append((c, i))
                by[w] = by.get(w, 0) + 1
                clips.append(dict(c=c, w=w, o=self.dm_other(c, w), m=[dict(p=g["who"][m["by"]], x=m["x"]) for m in x["m"][a:i + 1]]))
        random.shuffle(clips)
        g["clips"] = clips
        if len(clips) < 2:
            return self.dm_finish()
        self.set_phase("dm_s", 3 + sum(2.2 + 1.7 * len(c["m"]) for c in clips))

    def after_dm_s(self):
        self.set_phase("dm_v", 25)

    def after_dm_v(self):
        self.dm_finish()

    def dm_finish(self):
        g, L = self.g, {p: dict(guess=0, word=0, hid=0, love=0, best=0) for p in self.g["who"]}
        for p, d in g["gs"].items():
            for c, (q, n) in d.items():
                if p in L and q == self.dm_other(c, p):
                    L[p]["guess"] += n
                    self.stat(p, "caught")
        for c, x in g["chats"].items():
            for p, o in ((x["a"], x["b"]), (x["b"], x["a"])):
                if len([m for m in x["m"] if m["by"] == p]) > 1 and g["gs"].get(o, {}).get(c, (None,))[0] != p:
                    L[p]["hid"] += 50
            for m in x["m"]:
                L[m["by"]]["love"] += 20 if m["h"] else 0
        for p, n in g["hits"].items():
            L[p]["word"] += 100 * n
        for p in L:
            L[p]["love"] = min(200, L[p]["love"])
        g["top"] = []
        if g["votes"]:
            t = [list(g["votes"].values()).count(i) for i in range(len(g["clips"]))]
            g["top"] = [i for i, n in enumerate(t) if n == max(t) and n]
            for i in g["top"]:
                L[g["clips"][i]["w"]]["best"] += 200
                L[g["clips"][i]["o"]]["best"] += 100
                self.stat(g["clips"][i]["w"], "dms")
        g["pts"] = {p: dict(d, all=sum(d.values())) for p, d in L.items()}
        order = [p for p in g["who"] if p in self.players]
        order.sort(key=lambda p: g["pts"][p]["all"])
        g["order"] = order
        self.set_phase("dm_r", (5.5 if g["top"] else 1.2) + 2.5 * len(order) + 7)
        for p in order:
            self.award(p, g["pts"][p]["all"])

    def after_dm_r(self):
        self.end_game()

    # ---------------------------------------------------------------- phones
    def dm_inputs_done(self):
        g, h = self.g, [p for p in self.humans() if p in self.g["opt"]]
        if self.phase == "dm_n":
            return all(p in g["who"] for p in h)
        if self.phase == "dm_v":
            return all(p in g["votes"] for p in h)
        return False

    def input7(self, pid, t, m, clean):
        g, ph = self.g, self.phase
        if pid not in g["opt"]:
            return False
        if ph == "dm_n" and t == "who" and m.get("i") in g["opt"][pid]:
            g["who"][pid] = m["i"]
            return True
        if ph == "dm_c":
            c = m.get("c")
            if c not in g["chats"] or c not in self.dm_mine(pid):
                return False
            x = g["chats"][c]
            if t == "dm":
                text = clean(m.get("x"), 140)
                if text and len(x["m"]) < 150:
                    self.dm_send(c, pid, text)
            elif t == "dmh":                                        # a heart for something they said
                i = m.get("i")
                if isinstance(i, int) and 0 <= i < len(x["m"]) and x["m"][i]["by"] != pid:
                    x["m"][i]["h"] ^= 1
                    for p in (x["a"], x["b"]):
                        self.out.append((p, dict(t="dmh", c=c, i=i, h=x["m"][i]["h"])))
            elif t == "dmy":
                self.out.append((self.dm_other(c, pid), dict(t="dmy", c=c)))
                self.out.append(("host", dict(t="dmy", a=g["who"][pid])))
            elif t == "dmg" and m.get("pid") in g["who"] and m["pid"] != pid and c not in g["gs"].setdefault(pid, {}):
                g["gs"][pid][c] = (m["pid"], self.dm_worth())
                self.out.append((pid, dict(t="dmg", c=c, pid=m["pid"], n=g["gs"][pid][c][1])))
            return "out"
        if ph == "dm_v" and t == "vote" and isinstance(m.get("i"), int) and 0 <= m["i"] < len(g["clips"]) and g["clips"][m["i"]]["w"] != pid:
            g["votes"][pid] = m["i"]
            return True
        return False

    # ---------------------------------------------------------------- what the screens get
    def public7(self, st):
        g, ph = self.g, self.phase
        if self.game != "dm" or not ph.startswith("dm_"):
            return
        d = dict(ready=sorted(g["who"]) if ph == "dm_n" else [], n=len(g["opt"]))
        if ph != "dm_n":
            d["cast"] = {i: dict(n=CAST[i][0], h=CAST[i][1], i=CAST[i][3]) for i in sorted(g["who"].values())}
            d["total"] = sum(len(x["m"]) for x in g["chats"].values())
        if ph == "dm_c":
            d["people"] = sorted(g["who"])
            d["span"] = g.get("total")
            d["tw"] = g["tw"][g["twist"] - 1] if g["twist"] else None
        if ph in ("dm_s", "dm_v"):
            d["clips"] = [dict(i=i, m=c["m"]) for i, c in enumerate(g["clips"])]
            d["voted"] = sorted(g["votes"])
        if ph == "dm_r":
            d.update(order=g["order"], who=g["who"], pts=g["pts"], top=[dict(m=g["clips"][i]["m"], w=g["clips"][i]["w"], o=g["clips"][i]["o"]) for i in g["top"]],
                     found={p: [q for q in g["gs"] for c, (r, n) in g["gs"][q].items() if r == p and self.dm_other(c, q) == p] for p in g["order"]})
        st["dm"] = d

    def private7(self, pid, you):
        g, ph = self.g, self.phase
        if self.game != "dm" or pid not in g.get("opt", {}):
            return
        if ph == "dm_n":
            you["opts"] = [dict(k=i, n=CAST[i][0], h=CAST[i][1], b=CAST[i][2], i=CAST[i][3]) for i in g["opt"][pid]]
            you["who"] = g["who"].get(pid)
        elif ph == "dm_c":
            you["card"] = self.dm_card(pid)
            you["chats"] = [dict(c=c, w=g["who"][self.dm_other(c, pid)], m=[dict(i=m["i"], me=int(m["by"] == pid), x=m["x"], h=m["h"]) for m in g["chats"][c]["m"]], g=g["gs"].get(pid, {}).get(c)) for c in self.dm_mine(pid)]
            you["word"], you["hits"], you["lines"] = g["word"].get(pid), g["hits"].get(pid, 0), random.sample(P8.LINES, 6)
        elif ph == "dm_v":
            you["mine"] = [i for i, c in enumerate(g["clips"]) if c["w"] == pid]
            you["voted"] = g["votes"].get(pid)
        elif ph == "dm_r":
            you["card"], you["pts"] = self.dm_card(pid), g["pts"].get(pid)
