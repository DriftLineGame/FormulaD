"""SCODE Party v6 games made from the players' own photos: Caption This and Meme Deck.
Pictures arrive by plain HTTP (POST /pic, see party_server) so a slow upload never blocks the game's messages. They live in memory only and are wiped when the next game starts."""
import random, secrets, time
import prompts7 as P7

GAMES6 = ("cap", "meme")
INPUTS6 = {"cap_p", "cap_w", "cap_v", "meme_m", "meme_c", "meme_j"}
PICS = {}                                       # (room code, picture id) -> jpeg bytes
LEN = {"short": 0, "normal": 1, "long": 2}
HAND = 3                                        # photos in everybody's hand


class Games6:
    def crew(self, humans=False):
        return [p for p in (self.humans() if humans else self.active()) if not self.players[p].get("late")]

    def wipe_pics(self):
        for k in [k for k in PICS if k[0] == self.code]:
            PICS.pop(k, None)

    def start6(self, game):
        g, h, L = self.g, self.crew(True), LEN[self.cfg["len"]]
        self.wipe_pics()
        random.shuffle(h)
        if game == "cap":
            g["owners"] = h[:[3, 6, 12][L]]
            if L == 2 and len(h) < 5:
                g["owners"] = h + h
            g["rounds"] = max(1, len(g["owners"]))
        else:
            g["judges"] = h or self.active()
            g["rounds"] = [max(3, min(4, len(h))), max(4, min(8, len(h))), max(6, min(12, 2 * len(h)))][L]
            n = len(self.crew())                    # enough photos for a full hand each, plus a few spares for the deck
            g.update(memes=[], hands={}, deck=[], used=[], need=max(3, min(8, -(-(HAND * n + 2) // max(1, len(h))))))

    def take_pic(self, pid, raw):
        """a picture landed. Returns True when it was wanted."""
        g, ph = self.g, self.phase
        if self.game == "cap" and ph == "cap_p" and pid == g["owner"] and self.paused is None:
            g["pic"] = self.keep(raw)
            self.set_phase("cap_w", 65)
            return True
        if self.game == "meme" and (ph == "meme_m" or (g.get("late_ok", 0) > time.time() and ph.startswith("meme_"))):
            if sum(1 for m in g["memes"] if m["by"] == pid) >= g["need"]:
                return False
            g["memes"].append(dict(id=self.keep(raw), by=pid))
            if ph == "meme_m" and self.meme_inputs_done() and self.wait_from is None and self.paused is None:
                self.wait_from = time.time()
            return True
        return False

    def keep(self, raw):
        i = secrets.token_hex(6)
        PICS[(self.code, i)] = raw
        return i

    # ================================================================ Caption This
    def cap_round(self):
        g = self.g
        while g["owners"] and g["owners"][0] not in self.crew(True):
            g["owners"].pop(0)
        if not g["owners"] or len(self.crew()) < 3:
            return self.end_game()
        g.update(owner=g["owners"].pop(0), pic=None, caps={}, opts=[], votes={}, cres=None)
        self.set_phase("cap_p", 75)

    def after_cap_p(self):
        self.set_phase("cap_x", 5)              # nobody picked a photo in time

    def after_cap_x(self):
        self.next_round()

    def after_cap_w(self):
        g, own = self.g, self.g["owner"]
        for p in self.crew():
            if self.players[p]["bot"] and p not in g["caps"]:
                g["caps"][p] = self.pick(P7.BOT_CAPS, "botcap")[0]
        if own not in g["caps"]:
            g["caps"][own] = self.pick(P7.BOT_CAPS, "botcap")[0]
        same = lambda t: self.norm(t) or t.strip()      # emoji-only captions have nothing left after norm()
        real, opts = same(g["caps"][own]), []
        g["same"] = []
        for p, t in g["caps"].items():
            if p == own or p not in self.players:
                continue
            if same(t) == real:            # wrote exactly the real one: that's worth points, not a second copy
                g["same"].append(p)
                continue
            o = next((x for x in opts if same(x["text"]) == same(t)), None)
            if o:
                o["by"].append(p)
            else:
                opts.append(dict(text=t, by=[p], real=False))
        opts.append(dict(text=g["caps"][own], by=[own], real=True))
        random.shuffle(opts)
        for i, o in enumerate(opts):
            o["i"] = i
        g["opts"] = opts
        self.set_phase("cap_s", 2.6 + 2.5 * len(opts))

    def after_cap_s(self):
        self.set_phase("cap_v", 40)

    def after_cap_v(self):
        g, own, pts = self.g, self.g["owner"], {}
        for p in self.crew():
            if self.players[p]["bot"] and p != own and p not in g["votes"]:
                g["votes"][p] = random.choice([o["i"] for o in g["opts"] if p not in o["by"]] or [0])
        def give(p, n):
            if p in self.players:
                pts[p] = pts.get(p, 0) + n
        for o in g["opts"]:
            o["pickers"] = [p for p, v in g["votes"].items() if v == o["i"] and p in self.players]
            for p in o["pickers"]:
                if o["real"]:
                    give(p, 200)
                    give(own, 50)
                    self.stat(p, "truths")
                else:
                    for a in o["by"]:
                        give(a, 100)
                        self.stat(a, "fooled")
        for p in g["same"]:
            give(p, 200)
        for p, n in pts.items():
            self.award(p, n)
        fakes = sorted([o for o in g["opts"] if not o["real"]], key=lambda o: len(o["pickers"]))
        show = [o["i"] for o in fakes if o["pickers"]][-3:] + [o["i"] for o in g["opts"] if o["real"]]
        g["cres"] = dict(order=show, pts=pts, same=g["same"])
        self.set_phase("cap_r", 1.2 + 2.6 * len(show) + 7)

    def after_cap_r(self):
        self.next_round()

    def cap_inputs_done(self):
        g, h = self.g, self.crew(True)
        if self.phase == "cap_w":
            return all(p in g["caps"] for p in h)
        if self.phase == "cap_v":
            return all(p in g["votes"] for p in h if p != g["owner"])
        return False

    # ================================================================ Meme Deck
    def meme_round(self):
        g = self.g
        if g["round"] == 1:
            return self.set_phase("meme_m", 200)
        self.meme_deal()

    def after_meme_m(self):
        self.g["late_ok"] = time.time() + 12    # a photo that was still uploading when the clock hit zero
        self.meme_deal()

    def meme_deal(self):
        g, who = self.g, self.crew()
        if not g["memes"] or len(who) < 3:
            return self.end_game()
        js = [p for p in g["judges"] if p in who] or who
        judge = js[(g["round"] - 1) % len(js)]
        g.update(judge=judge, card=self.pick(P7.CARDS, "memecard")[0], plays={}, opts=[], votes={}, mres=None)
        own = {m["id"]: m["by"] for m in g["memes"]}
        for p in [p for p in g["hands"] if p not in who]:            # somebody left: their photos go back in the deck
            g["used"] += g["hands"].pop(p)
        known = set(g["deck"]) | set(g["used"]) | {i for h in g["hands"].values() for i in h}
        fresh = [i for i in own if i not in known]
        random.shuffle(fresh)
        g["deck"] += fresh
        size = max(1, min(HAND, len(own) // len(who)))              # same number for everybody, whatever got uploaded
        for _ in range(size):                                       # one card at a time around the table, never your own photo if that can be helped
            for p in random.sample(who, len(who)):
                hand = g["hands"].setdefault(p, [])
                if len(hand) >= size:
                    continue
                if not g["deck"]:
                    g["deck"], g["used"] = random.sample(g["used"], len(g["used"])), []
                if not g["deck"]:
                    break
                i = next((x for x in g["deck"] if own.get(x) != p), g["deck"][0])
                g["deck"].remove(i)
                hand.append(i)
        for p in who:                                               # fewer photos than players: share
            if not g["hands"].get(p):
                g["hands"][p] = [random.choice(list(own))]
        self.set_phase("meme_c", 45)

    def after_meme_c(self):
        g = self.g
        for p, hand in g["hands"].items():
            if p != g["judge"] and p in self.players and p not in g["plays"] and self.players[p]["bot"]:
                g["plays"][p] = random.choice(hand)
        opts = {}
        for p, i in g["plays"].items():
            if p in self.players:
                opts.setdefault(i, []).append(p)
        if not opts:                            # nobody played anything: deal for everybody
            for p, hand in g["hands"].items():
                if p != g["judge"] and p in self.players:
                    g["plays"][p] = random.choice(hand)
                    opts.setdefault(g["plays"][p], []).append(p)
        for p, i in g["plays"].items():         # played photos leave the hand; everyone draws back up next round
            if i in g["hands"].get(p, []):
                g["hands"][p].remove(i)
                if i not in g["used"]:
                    g["used"].append(i)
        g["opts"] = [dict(id=i, by=by) for i, by in opts.items()]
        random.shuffle(g["opts"])
        for i, o in enumerate(g["opts"]):
            o["i"] = i
        self.set_phase("meme_s", 1.6 + 2.6 * len(g["opts"]))

    def after_meme_s(self):
        self.set_phase("meme_j", 40)

    def after_meme_j(self):
        g, pts = self.g, {}
        for p in self.crew():
            if self.players[p]["bot"] and p not in g["votes"]:
                g["votes"][p] = random.choice([o["i"] for o in g["opts"] if p not in o["by"]] or [0])
        cnt = {o["i"]: [p for p, v in g["votes"].items() if v == o["i"] and p != g["judge"] and p in self.players] for o in g["opts"]}
        top = max((len(v) for v in cnt.values()), default=0)
        crowd = [i for i, v in cnt.items() if top and len(v) == top]
        win = g["votes"].get(g["judge"])
        if win is None:
            win = random.choice(crowd or [o["i"] for o in g["opts"]])
        maker = {m["id"]: m["by"] for m in g["memes"]}
        def give(p, n):
            if p in self.players:
                pts[p] = pts.get(p, 0) + n
        for o in g["opts"]:
            o["maker"], o["voters"] = maker.get(o["id"]), cnt[o["i"]]
            if o["i"] == win:
                for p in o["by"]:
                    give(p, 200)
                    self.stat(p, "memes")
                give(o["maker"], 50)
            if o["i"] in crowd:
                for p in o["by"]:
                    give(p, 100)
        for p, n in pts.items():
            self.award(p, n)
        g["mres"] = dict(win=win, crowd=crowd, pts=pts)
        self.set_phase("meme_r", 13)

    def after_meme_r(self):
        self.next_round()

    def meme_inputs_done(self):
        g, h = self.g, self.crew(True)
        if self.phase == "meme_m":
            return bool(h) and all(sum(1 for m in g["memes"] if m["by"] == p) >= g["need"] for p in h)
        if self.phase == "meme_c":
            return all(p in g["plays"] for p in h if p != g["judge"] and p in g["hands"])
        if self.phase == "meme_j":
            return all(p in g["votes"] for p in h if any(p not in o["by"] for o in g["opts"]))
        return False

    # ================================================================ screens
    def public6(self, st):
        g, ph = self.g, self.phase
        if self.game == "cap" and ph.startswith("cap_"):
            x = dict(owner=g["owner"], pic=g["pic"], done=sorted(g["caps"] if ph == "cap_w" else g["votes"]))
            if ph in ("cap_s", "cap_v"):
                x["opts"] = [dict(i=o["i"], text=o["text"]) for o in g["opts"]]
            if ph == "cap_r":
                x.update(opts=g["opts"], res=g["cres"])
            st["cap"] = x
        if self.game == "meme" and ph.startswith("meme_"):
            if ph == "meme_m":
                n = {}
                for m in g["memes"]:
                    n[m["by"]] = n.get(m["by"], 0) + 1
                st["meme"] = dict(made=n, need=g["need"], done=sorted(p for p, k in n.items() if k >= g["need"]))
            else:
                x = dict(judge=g["judge"], card=g["card"], done=sorted(g["plays"] if ph == "meme_c" else g["votes"]))
                if ph in ("meme_s", "meme_j"):
                    x["opts"] = [dict(i=o["i"], id=o["id"]) for o in g["opts"]]
                if ph == "meme_r":
                    x.update(opts=g["opts"], res=g["mres"])
                st["meme"] = x

    def private6(self, pid, you):
        g, ph = self.g, self.phase
        if ph == "cap_w":
            you["cap"] = g["caps"].get(pid)
        if ph == "cap_v":
            you.update(voted=g["votes"].get(pid), mine=[o["i"] for o in g["opts"] if pid in o["by"]])
        if ph == "meme_m":
            you["made"] = [m["id"] for m in g["memes"] if m["by"] == pid]
        if ph == "meme_c":
            you.update(hand=[] if pid == g["judge"] else g["hands"].get(pid, []), played=g["plays"].get(pid))
        if ph == "meme_j":
            you.update(voted=g["votes"].get(pid), mine=[o["i"] for o in g["opts"] if pid in o["by"]])

    def input6(self, pid, t, m, clean):
        g, ph = self.g, self.phase
        if ph == "cap_w" and t == "cap":
            x = clean(m.get("text"), 90)
            if x:
                g["caps"][pid] = x
                return True
        if ph == "cap_v" and t == "vote" and pid != g["owner"]:
            if any(o["i"] == m.get("i") and pid not in o["by"] for o in g["opts"]):
                g["votes"][pid] = m["i"]
                return True
        if ph == "meme_c" and t == "play" and pid != g["judge"] and m.get("id") in g["hands"].get(pid, []):
            g["plays"][pid] = m["id"]
            return True
        if ph == "meme_j" and t == "vote":
            if any(o["i"] == m.get("i") and pid not in o["by"] for o in g["opts"]):
                g["votes"][pid] = m["i"]
                return True
        return False
