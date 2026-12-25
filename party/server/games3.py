"""SCODE Party v3 games: Higher or Lower, Reaction Rush, Sketch & Guess, plus the sharper Scale It and Price Check.
Mixed into Room (party_server.py)."""
import json, math, os, random
import prompts4 as P4
import prompts5 as P5

SHAPES = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "shapes.json"), encoding="utf-8"))
SH = [{k: x[k] for k in ("id", "name", "cat", "axis", "dim", "m", "w", "h")} for x in SHAPES]
CO = [{k: x[k] for k in ("id", "name", "r", "the", "note", "easy", "a", "m", "w", "h")} for x in json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "countries.json"), encoding="utf-8"))]
REGIONS = ("world", "africa", "asia", "europe", "namerica", "samerica", "oceania")


def _geo_pairs():
    """every fair matchup: clearly different sizes, but close enough that both can be seen on a phone"""
    log = {c["id"]: (math.log10(c["m"]), math.log10(max(c["w"], c["h"]))) for c in CO}
    out = {k: [] for k in REGIONS}
    for t in CO:
        for r in CO:
            if t is not r:
                (a, b), (x, y) = log[t["id"]], log[r["id"]]
                if .1 <= abs(a - x) <= .74 and abs(b - y) <= .8:
                    out["world"].append((t, r))
                    if t["r"] == r["r"]:
                        out[t["r"]].append((t, r))
    for k in REGIONS[1:]:                                              # the odd one out in its continent (the Maldives) gets the two nearest in size
        have = {t["id"] for t, _ in out[k]}
        for t in CO:
            if t["r"] == k and t["id"] not in have:
                near = sorted((c for c in CO if c["r"] == k and c is not t), key=lambda c: abs(log[c["id"]][0] - log[t["id"]][0]))
                out[k] += [(t, r) for r in near[:2]]
    return out


GEO_PAIRS = _geo_pairs()
DRAWINGS = {}          # (room, pid) -> json text

# ---------------------------------------------------------------- Reaction Rush mini-games: seconds, lower is better?, highest believable value
MINIS = {"tap": (8, False, 160), "stop": (13, True, 20000), "light": (9, True, 9999), "memory": (32, False, 40), "odd": (15, False, 60), "stroop": (15, False, 60), "crowd": (14, True, 9999)}
RANK_PTS = [200, 150, 120, 100, 80, 70, 60, 50]


class Games3:
    # ================================================================ Scale It
    def scale_round(self):
        g = self.g
        g["kind"] = kind = g["kinds"][g["round"] - 1]
        lo_r, hi_r = (4, 90) if kind == "many" else (1 / 40, 40)
        best = None
        for _ in range(3000):
            t, r = random.sample(SH, 2)
            ratio = t["m"] / r["m"]
            if not lo_r <= ratio <= hi_r or abs(math.log10(ratio)) < .18 or t["id"] in self.used["scale"]:
                continue
            if kind == "many" and (t["cat"] == r["cat"] or "place" == r["cat"]):
                continue
            if t["cat"] == r["cat"] and random.random() < .7:
                continue
            best = (t, r, ratio)
            if r["id"] not in self.used["scale"]:
                break
        if not best:
            self.used["scale"] = set()
            return self.scale_round()
        t, r, ratio = best
        self.used["scale"].add(t["id"])
        lr = math.log10(ratio)
        c = lr + random.uniform(-.55, .55)
        g.update(tgt=t, ref=r, ratio=ratio, lo=c - 1.15, hi=c + 1.15, guesses={}, pts=None)
        self.set_phase("scale_q", 32 if kind == "many" else 40)

    def scale_inputs_done(self):
        return self.phase == "scale_q" and all(p in self.g["guesses"] for p in self.humans())

    def after_scale_q(self):
        g = self.g
        lr = math.log10(g["ratio"])
        for pid in self.active():
            if self.players[pid]["bot"] and pid not in g["guesses"]:
                v = 10 ** (lr + random.gauss(0, .2))
                g["guesses"][pid] = max(1, round(v)) if g["kind"] == "many" else 10 ** max(g["lo"], min(g["hi"], math.log10(v)))
        mult = 2 if g["kind"] == "double" else 1
        pts = {}
        for pid, v in g["guesses"].items():
            e = abs(math.log10(v) - lr)
            pts[pid] = (200 if e <= .05 else 120 if e <= .12 else 60 if e <= .25 else 25 if e <= .4 else 0) * mult
            if e <= .05:
                self.stat(pid, "scales")
            self.award(pid, pts[pid])
        g["pts"] = pts
        self.set_phase("scale_r", 10 + min(len(pts), 12) * .5)

    def after_scale_r(self):
        self.next_round()

    # ================================================================ Scale It 2.0: every country, true size, no clues
    def geo_round(self):
        g, used = self.g, self.used["geo"]
        if "region" not in g:                                          # the group picks where in the world first
            g.update(gvotes={}, tally=None, tie=False)
            return self.set_phase("geo_v", 20)
        g["kind"] = kind = g["kinds"][g["round"] - 1]
        easy = g["round"] <= 2 or kind in ("double", "blitz")          # famous shapes to open, for the fast round and for the finish; anything in between
        pairs = GEO_PAIRS[g["region"]]
        fame = {t["id"] for t, _ in pairs if t["easy"]}
        easy = easy and len(fame) >= 4                                 # Oceania has too few famous ones to be picky
        pool = fame if easy else {t["id"] for t, _ in pairs}
        if pool <= used:                                               # been everywhere: start again
            used -= pool
        tg, rf = g.setdefault("tgts", []), g.setdefault("refs", [])

        # the country first, so every one of them gets the same chance: new to this game, then new tonight
        def least(items, cost):
            low = min(map(cost, items))
            return random.choice([x for x in items if cost(x) == low])
        met, refs = g.setdefault("met", set()), {}
        for t, r in pairs:
            refs.setdefault(t["id"], []).append(r["id"])
        stale = {t for t, rs in refs.items() if all((r, t) in met for r in rs)}         # could only be a rematch
        t = least(list({t["id"]: t for t, _ in pairs}.values()), lambda c: 150 * (c["id"] in stale) + 1000 * (c["id"] in tg) + 100 * (easy and not c["easy"]) + 40 * (c["id"] in used))
        # then what to hold it up against: preferably one people know
        r = least([r for x, r in pairs if x is t], lambda c: 400 * ((c["id"], t["id"]) in met) + 12 * (c["id"] in rf) + 10 * (not c["easy"]) + 6 * (c["id"] in tg) + 3 * (c["id"] in used))
        tg.append(t["id"])
        rf.append(r["id"])
        met.add((t["id"], r["id"]))
        used.add(t["id"])
        lr = math.log10(t["m"] / r["m"])
        c = lr + random.uniform(-.45, .45)                             # where the slider sits says nothing about the answer
        lo, hi = c - 1, c + 1
        g.update(tgt=t, ref=r, ratio=t["m"] / r["m"], lo=lo, hi=hi, start=random.uniform(lo + .15, hi - .15), guesses={}, pts=None)
        self.set_phase("geo_q", 20 if kind == "blitz" else 40)

    def after_geo_v(self):
        """most votes wins, a tie is drawn at random, and no votes at all means the whole world. Bots don't vote."""
        g = self.g
        tally = {k: 0 for k in REGIONS}
        for k in g["gvotes"].values():
            tally[k] += 1
        top = max(tally.values())
        win = [k for k, n in tally.items() if n == top] if top else ["world"]
        g.update(tally=tally, tie=len(win) > 1, tied=win, region=random.choice(win))
        self.set_phase("geo_vr", 7 if len(win) > 1 else 5.5)

    def after_geo_vr(self):
        self.geo_round()

    def geo_inputs_done(self):
        if self.phase == "geo_v":
            return all(p in self.g["gvotes"] for p in self.humans())
        return self.phase == "geo_q" and all(p in self.g["guesses"] for p in self.humans())

    def after_geo_q(self):
        g = self.g
        lr = math.log10(g["ratio"])
        for pid in self.active():
            if self.players[pid]["bot"] and pid not in g["guesses"]:
                g["guesses"][pid] = 10 ** max(g["lo"], min(g["hi"], lr + random.gauss(0, .14)))
        mult = 2 if g["kind"] == "double" else 1
        pts = {}
        for pid, v in g["guesses"].items():
            e = abs(math.log10(v) - lr)
            pts[pid] = (200 if e <= .04 else 120 if e <= .09 else 60 if e <= .18 else 25 if e <= .3 else 0) * mult
            if e <= .04:
                self.stat(pid, "geos")
            self.award(pid, pts[pid])
        g["pts"] = pts
        self.set_phase("geo_r", 11.5 + min(len(pts), 12) * .5)

    def after_geo_r(self):
        self.next_round()

    # ================================================================ Price Check
    def price_round(self):
        g = self.g
        g["kind"] = kind = g["kinds"][g["round"] - 1]
        if kind == "cart":                                   # guess the total of three things
            pool = [i for i, p in enumerate(P4.PRODUCTS) if p[3] < 400 and i not in self.used["price"]]
            if len(pool) < 3:
                self.used["price"] = set()
                pool = [i for i, p in enumerate(P4.PRODUCTS) if p[3] < 400]
            a = random.choice(pool)
            near = [i for i in pool if i != a and 1 / 6 < P4.PRODUCTS[i][3] / P4.PRODUCTS[a][3] < 6 and P4.PRODUCTS[i][0] != P4.PRODUCTS[a][0]]
            idx = [a] + random.sample(near if len(near) >= 2 else [i for i in pool if i != a], 2)
            self.used["price"].update(idx)
            items = [P4.PRODUCTS[i] for i in idx]
        else:
            food = g.get("food") is False or (g.get("food") is None and random.random() < .5)      # groceries, then something else, and so on
            if kind == "double":                              # the big finish is never a jar of something
                food = False
            g["food"] = food
            side = [i for i, p in enumerate(P4.PRODUCTS) if (p[4] == "food") == food]
            fresh = [i for i in side if i not in self.used["price"]]
            if not fresh:
                self.used["price"] -= set(side)
                fresh = side
            i = random.choice(fresh)
            self.used["price"].add(i)
            items = [P4.PRODUCTS[i]]
        g.update(items=items, total=round(sum(p[3] for p in items), 2), guesses={}, res=None)
        self.set_phase("price_q", 45 if kind == "cart" else 32)

    def price_inputs_done(self):
        return self.phase == "price_q" and all(p in self.g["guesses"] for p in self.humans())

    def after_price_q(self):
        g = self.g
        t = g["total"]
        for pid in self.active():
            if self.players[pid]["bot"] and pid not in g["guesses"]:
                g["guesses"][pid] = round(t * math.exp(random.gauss(0, .4)), 2)
        mult = 2 if g["kind"] == "double" else 1
        pts = {}
        for pid, v in g["guesses"].items():
            e = abs(v - t) / t
            pts[pid] = (200 if e <= .05 else 120 if e <= .15 else 60 if e <= .3 else 20 if e <= .5 else 0) * mult
            if e <= .05:
                self.stat(pid, "prices")
        under = {p: v for p, v in g["guesses"].items() if 0 < v <= t}
        best = []
        if under:
            top = max(under.values())
            best = [p for p, v in under.items() if v == top]
            for p in best:
                pts[p] += 100 * mult
        for pid, n in pts.items():
            self.award(pid, n)
        g["res"] = dict(pts=pts, best=best)
        self.set_phase("price_r", 9.5 + min(len(pts), 12) * .6)

    def after_price_r(self):
        self.next_round()

    # ================================================================ Higher or Lower
    HCATS = {"size": ("Which is BIGGER?", "BIGGER", "SMALLER"), "price": ("Which costs MORE?", "MORE", "LESS"), "year": ("Which came LATER?", "LATER", "EARLIER"), "speed": ("Which is FASTER?", "FASTER", "SLOWER")}

    def hilo_pool(self, cat):
        if cat == "size":
            return [dict(id=x["id"], name=x["name"], sub=x["dim"], v=x["m"], shape=x["id"]) for x in SH if x["cat"] != "place"]
        if cat == "price":
            return [dict(id=p[1], name=p[1], sub=p[2], v=p[3], e=p[0], src=P4.SOURCES[p[4]]) for p in P4.PRODUCTS]
        if cat == "year":
            return [dict(id=y[1], name=y[1], sub="", v=y[2], e=y[0]) for y in P5.YEARS]
        return [dict(id=y[1], name=y[1], sub="", v=y[2], e=y[0]) for y in P5.SPEEDS]

    def hilo_round(self):
        g = self.g
        r = g["round"]
        if r == 1:
            g.update(alive=list(self.active()), ghost={}, cats=[], b=None)
        g["alive"] = [p for p in g["alive"] if p in self.players]
        block = (r - 1) // 3
        while len(g["cats"]) <= block:
            left = [c for c in self.HCATS if c not in g["cats"][-3:]]
            g["cats"].append(random.choice(left))
        cat = g["cats"][block]
        pool = self.hilo_pool(cat)
        fresh = [x for x in pool if x["id"] not in self.used["hilo"]]
        if len(fresh) < 8:
            self.used["hilo"] -= {x["id"] for x in pool}
            fresh = pool
        chain = (r - 1) % 3 != 0 and g["b"]
        prog = (r - 1) / max(1, g["rounds"] - 1)              # it gets tighter and tighter
        for tries in range(4000):
            a = g["b"] if chain else random.choice(fresh)
            b = random.choice(fresh)
            if a["id"] == b["id"]:
                continue
            if cat == "year":
                d = abs(a["v"] - b["v"])
                ok = d >= 4 and (25 - 15 * prog <= d <= 130 - 90 * prog)
            else:
                d = max(a["v"], b["v"]) / min(a["v"], b["v"])
                ok = 1.15 <= d and (3.2 - 1.9 * prog <= d <= 30 - 26 * prog)
            if ok or tries > 3000 and a["v"] != b["v"]:
                break
        self.used["hilo"] |= {a["id"], b["id"]}
        g.update(cat=cat, a=a, b=b, picks={}, hres=None, chain=bool(chain))
        self.set_phase("hilo_q", 14)

    def hilo_inputs_done(self):
        return self.phase == "hilo_q" and all(p in self.g["picks"] for p in self.humans())

    def after_hilo_q(self):
        g = self.g
        right = "hi" if g["b"]["v"] > g["a"]["v"] else "lo"
        for pid in self.active():
            if self.players[pid]["bot"] and pid not in g["picks"]:
                g["picks"][pid] = right if random.random() < .68 else ("lo" if right == "hi" else "hi")
        ok = [p for p in self.active() if g["picks"].get(p) == right]
        alive0 = [p for p in g["alive"] if p in self.players]
        surv = [p for p in alive0 if p in ok]
        out, back, pts, note = [], [], {}, ""
        for p in ok:
            pts[p] = 100 + 10 * g["round"] if p in alive0 else 40
        for p in self.active():
            if p not in alive0:
                g["ghost"][p] = g["ghost"].get(p, 0) + 1 if p in ok else 0
                if g["ghost"][p] >= 2:
                    back.append(p)
        if not surv and alive0:
            note = "saved"                                    # everyone still in missed: nobody goes out
            surv = alive0
        else:
            out = [p for p in alive0 if p not in ok]
        for p in out:
            g["ghost"][p] = 0
        if len(surv) == 1 and len(alive0) > 1 and len(self.active()) > 2:
            note = "last"                                     # last one standing: bonus, then everyone's back in
            pts[surv[0]] = pts.get(surv[0], 0) + 150
            self.stat(surv[0], "laststand")
            g["alive"] = list(self.active())
        else:
            g["alive"] = surv + back
        if g["round"] == g["rounds"]:
            for p in g["alive"]:
                pts[p] = pts.get(p, 0) + 100
        for p, n in pts.items():
            self.award(p, n)
        g["hres"] = dict(right=right, ok=ok, out=out, back=back, note=note, pts=pts, last=surv[0] if note == "last" else None)
        self.set_phase("hilo_r", 8.5)

    def after_hilo_r(self):
        self.next_round()

    # ================================================================ Reaction Rush
    def rush_round(self):
        g = self.g
        left = [k for k in MINIS if k not in self.used["rush"]]
        if not left:
            self.used["rush"] = set()
            left = [k for k in MINIS if k != g.get("mini")]
        k = random.choice(left)
        self.used["rush"].add(k)
        kind = "double" if g["round"] == g["rounds"] else "normal"
        cfg = {}
        if k == "stop":
            cfg = dict(target=round(random.uniform(4, 8.5), 1))
        if k == "light":
            cfg = dict(delay=round(random.uniform(2, 5.5), 2))
        if k == "crowd":
            cfg = dict(n=random.randint(18, 90), e=random.choice(["🦆", "🐟", "🍁", "🥨", "🐝", "🧦", "🥔", "🐸"]), seed=random.randint(1, 10 ** 6))
        if k in ("memory", "odd", "stroop"):
            cfg = dict(seed=random.randint(1, 10 ** 6))
        g.update(mini=k, cfg=cfg, vals={}, live={}, kind=kind, rres=None)
        self.set_phase("rush_i", 5.5)

    def after_rush_i(self):
        g = self.g
        g["live"] = {}
        for pid in self.active():                              # bots play too, at believable human levels
            if self.players[pid]["bot"]:
                k = g["mini"]
                g["vals"][pid] = {"tap": lambda: random.randint(38, 66), "stop": lambda: random.randint(60, 1400), "light": lambda: random.randint(230, 480), "memory": lambda: random.randint(4, 9),
                                  "odd": lambda: random.randint(6, 13), "stroop": lambda: random.randint(8, 15), "crowd": lambda: max(1, round(g["cfg"].get("n", 40) * random.uniform(.65, 1.35)))}[k]()
        self.set_phase("rush_p", MINIS[g["mini"]][0] + 1.5)

    def rush_inputs_done(self):
        return self.phase == "rush_p" and self.g["mini"] in ("stop", "light", "crowd", "memory") and all(p in self.g["vals"] for p in self.humans())

    def after_rush_p(self):
        g = self.g
        k = g["mini"]
        low = MINIS[k][1]
        for pid, v in g["live"].items():
            if pid not in g["vals"] and k in ("tap", "odd", "stroop"):
                g["vals"][pid] = v
        show = dict(g["vals"])
        key = {p: abs(v - g["cfg"]["n"]) for p, v in show.items()} if k == "crowd" else show
        order = sorted(show, key=lambda p: key[p] if low else -key[p])
        pts, mult = {}, 2 if g["kind"] == "double" else 1
        for i, p in enumerate(order):
            rank = next(j for j, q in enumerate(order) if key[q] == key[p])
            bad = (k == "light" and show[p] >= 9999) or (not low and show[p] <= 0)
            pts[p] = 0 if bad else RANK_PTS[min(rank, len(RANK_PTS) - 1)] * mult
            self.award(p, pts[p])
            if rank == 0 and not bad:
                self.stat(p, "rushwins")
        g["rres"] = dict(order=order, vals=show, pts=pts)
        self.set_phase("rush_r", 6.5 + .4 * len(order))

    def after_rush_r(self):
        self.next_round()

    # ================================================================ Sketch & Guess
    def sketch_round(self):
        g = self.g
        if g["round"] == 1:
            who = self.humans()
            for p in who:
                DRAWINGS.pop((self.code, p), None)
            g["prompts"] = dict(zip(who, self.pick(P5.SKETCH, "sketch", len(who))))
            g.update(drawn={}, ready=set(), queue=None, art=None)
            return self.set_phase("sketch_d", 80)
        self.sketch_next()

    def after_sketch_d(self):
        g = self.g
        q = [p for p in g["prompts"] if g["drawn"].get(p) and p in self.players]
        random.shuffle(q)
        g["queue"] = q[:{"short": 4, "long": 12}.get(self.cfg["len"], 8)]
        g["rounds"] = max(1, len(g["queue"]))
        g["round"] = 0
        g["n"] = 0
        self.sketch_next(first=True)

    def sketch_next(self, first=False):
        g = self.g
        g["queue"] = [p for p in g["queue"] if p in self.players]
        if not g["queue"]:
            return self.end_game()
        g["art"] = g["queue"].pop(0)
        g["n"] += 1
        g["round"] = g["n"]
        g.update(titles={}, svotes={}, sopts=None)
        self.set_phase("sketch_w", 35)

    def sketch_inputs_done(self):
        g = self.g
        if self.phase == "sketch_d":
            return all(p in g["ready"] for p in g["prompts"] if p in self.players and not self.players[p]["bot"])
        others = [p for p in self.humans() if p != g["art"]]
        if self.phase == "sketch_w":
            return all(p in g["titles"] for p in others)
        if self.phase == "sketch_v":
            return all(p in g["svotes"] for p in others)
        return False

    def after_sketch_w(self):
        g = self.g
        bl = random.sample(P5.SKETCH_BOT, len(P5.SKETCH_BOT))
        decoys = random.sample([x for x in P5.SKETCH if x != g["prompts"][g["art"]]], 4)
        for p in self.active():
            if p != g["art"] and self.players[p]["bot"] and p not in g["titles"]:
                g["titles"][p] = (decoys or bl).pop()
        opts = {}
        for p, text in g["titles"].items():
            k = self.norm(text)
            opts.setdefault(k, dict(text=text, authors=[], truth=False))["authors"].append(p)
        opts["__t"] = dict(text=g["prompts"][g["art"]], authors=[], truth=True)
        while len(opts) < 4 and decoys:                        # small groups still get a real choice
            d = decoys.pop()
            opts.setdefault(self.norm(d), dict(text=d, authors=[], truth=False))
        o = list(opts.values())
        random.shuffle(o)
        for i, x in enumerate(o):
            x["i"] = i
        g["sopts"] = o
        self.set_phase("sketch_v", 25)

    def after_sketch_v(self):
        g = self.g
        for p in self.active():
            if p != g["art"] and self.players[p]["bot"] and p not in g["svotes"]:
                ch = [x for x in g["sopts"] if p not in x["authors"]]
                truth = next(x for x in g["sopts"] if x["truth"])
                g["svotes"][p] = truth["i"] if random.random() < .35 else random.choice(ch)["i"]
        right = 0
        for x in g["sopts"]:
            x["pickers"] = [v for v, i in g["svotes"].items() if i == x["i"]]
            if x["truth"]:
                right = len(x["pickers"])
                for v in x["pickers"]:
                    self.award(v, 200)
                    self.stat(v, "truths")
                self.award(g["art"], 75 * right)
                self.stat(g["art"], "artist", right)
            else:
                n = {a: len([v for v in x["pickers"] if v != a]) for a in x["authors"]}
                for a in x["authors"]:
                    self.award(a, 100 * n[a])
                    self.stat(a, "fooled", n[a])
        lies = sorted([x for x in g["sopts"] if not x["truth"] and x["pickers"]], key=lambda x: len(x["pickers"]))
        g["sreveal"] = [x["i"] for x in lies] + [next(x["i"] for x in g["sopts"] if x["truth"])]
        self.set_phase("sketch_r", 2 + 2.8 * (len(g["sreveal"]) - 1) + 6.5)

    def after_sketch_r(self):
        self.sketch_next()

    # ================================================================ state
    def public3(self, st):
        g, ph = self.g, self.phase
        if self.game == "scale" and ph.startswith("scale_"):
            t, r = g["tgt"], g["ref"]
            hide = {k: t[k] for k in ("id", "name", "dim", "axis", "cat")}
            sc = dict(tgt=hide, ref=r, lo=g["lo"], hi=g["hi"], kind=g["kind"], done=sorted(g["guesses"]))
            if ph == "scale_r":
                sc.update(tgt=t, ratio=g["ratio"], m=t["m"], guesses=g["guesses"], pts=g["pts"])
            st["scale"] = sc
        if ph in ("geo_v", "geo_vr"):
            st["geo"] = dict(voted=sorted(set(g["gvotes"]) | {p for p in self.active() if self.players[p]["bot"]}))
            if ph == "geo_vr":
                st["geo"].update(region=g["region"], tally=g["tally"], tie=g["tie"], tied=g["tied"], votes=g["gvotes"])
        elif self.game == "geo" and ph.startswith("geo_"):
            t, r = g["tgt"], g["ref"]
            x = dict(tgt={k: t[k] for k in ("id", "name", "the", "note")}, ref={k: r[k] for k in ("id", "name", "the", "note")}, lo=g["lo"], hi=g["hi"], start=g["start"], kind=g["kind"], done=sorted(g["guesses"]), region=g["region"])
            if ph == "geo_r":
                x.update(ratio=g["ratio"], ta=t["a"], ra=r["a"], guesses=g["guesses"], pts=g["pts"])
            st["geo"] = x
        if self.game == "price" and ph.startswith("price_"):
            pr = dict(items=[dict(e=i[0], name=i[1], detail=i[2]) for i in g["items"]], kind=g["kind"], done=sorted(g["guesses"]))
            if ph == "price_r":
                pr.update(price=g["total"], guesses=g["guesses"], res=g["res"])
                for d, i in zip(pr["items"], g["items"]):
                    d.update(p=i[3], ok=1, src=P4.SOURCES[i[4]])
            st["price"] = pr
        if self.game == "hilo" and ph.startswith("hilo_"):
            b = dict(g["b"])
            if ph == "hilo_q":
                b.pop("v")
            st["hilo"] = dict(cat=g["cat"], q=self.HCATS[g["cat"]], a=g["a"], b=b, alive=g["alive"], done=sorted(g["picks"]), ghost=g["ghost"], chain=g["chain"])
            if ph == "hilo_r":
                st["hilo"].update(picks=g["picks"], res=g["hres"])
        if self.game == "rush" and ph.startswith("rush_"):
            cfg = dict(g["cfg"])
            st["rush"] = dict(mini=g["mini"], cfg=cfg, kind=g["kind"], secs=MINIS[g["mini"]][0], done=sorted(g["vals"]))
            if ph == "rush_p" and g["mini"] in ("tap", "odd", "stroop"):
                st["rush"]["bots"] = {p: v for p, v in g["vals"].items() if self.players.get(p, {}).get("bot")}
            if ph == "rush_r":
                st["rush"].update(res=g["rres"])
        if self.game == "sketch" and ph.startswith("sketch_"):
            sk = dict(art=g["art"], drawn=g["drawn"], ready=sorted(g["ready"]))
            if ph != "sketch_d":
                sk.update(done=sorted(g["titles"]), voted=sorted(g["svotes"]))
            if ph in ("sketch_v", "sketch_r"):
                sk["opts"] = [dict(i=x["i"], text=x["text"]) for x in g["sopts"]]
            if ph == "sketch_r":
                sk["opts"] = [dict(i=x["i"], text=x["text"], truth=x["truth"], authors=x["authors"], pickers=x["pickers"]) for x in g["sopts"]]
                sk["reveal"] = g["sreveal"]
            st["sketch"] = sk

    def private3(self, pid, you):
        g, ph = self.g, self.phase
        if ph == "geo_v":
            you["region"] = g["gvotes"].get(pid)
        if ph in ("scale_q", "geo_q", "price_q"):
            you["guess"] = g["guesses"].get(pid)
        if ph == "hilo_q":
            you["pick"] = g["picks"].get(pid)
        if ph.startswith("hilo_"):
            you["alive"] = pid in g["alive"]
            you["ghost"] = g["ghost"].get(pid, 0)
        if ph == "rush_p":
            you["done"] = pid in g["vals"]
        if ph == "sketch_d":
            you["prompt"] = g["prompts"].get(pid)
            you["ready"] = pid in g["ready"]
        if ph in ("sketch_w", "sketch_v"):
            you["artist"] = pid == g["art"]
            you["title"] = g["titles"].get(pid)
        if ph == "sketch_v":
            you["mine"] = [x["i"] for x in g["sopts"] if pid in x["authors"]]
            you["voted"] = g["svotes"].get(pid)

    def input3(self, pid, t, m, clean):
        """player messages for these games -> True (changed), False (ignored), 'quiet' (saved, nothing to broadcast) or an error string"""
        g, ph = self.g, self.phase
        num = m.get("v") if isinstance(m.get("v"), (int, float)) and not isinstance(m.get("v"), bool) and math.isfinite(m.get("v")) else None
        if ph == "scale_q" and t == "scale" and num and num > 0:
            g["guesses"][pid] = max(1, min(99999, round(num))) if g["kind"] == "many" else 10 ** max(g["lo"], min(g["hi"], math.log10(num)))
            return True
        if ph == "geo_v" and t == "region" and m.get("r") in REGIONS:
            g["gvotes"][pid] = m["r"]
            return True
        if ph == "geo_q" and t == "geo" and num and num > 0:
            g["guesses"][pid] = 10 ** max(g["lo"], min(g["hi"], math.log10(num)))
            return True
        if ph == "price_q" and t == "price" and num is not None and 0 <= num <= 10_000_000:
            g["guesses"][pid] = round(num, 2)
            return True
        if ph == "hilo_q" and t == "pick" and m.get("v") in ("hi", "lo"):
            g["picks"][pid] = m["v"]
            return True
        if ph == "rush_p" and t == "rush" and num is not None and pid not in g["vals"]:
            g["vals"][pid] = max(0, min(MINIS[g["mini"]][2], round(num)))
            return True
        if ph == "rush_p" and t == "rl" and num is not None:
            g["live"][pid] = max(0, min(MINIS[g["mini"]][2], int(num)))
            return "live"
        if ph in ("sketch_d", "ms_d") and t == "draw" and pid in g["prompts"] and isinstance(m.get("s"), list):
            strokes, n = [], 0
            for s in m["s"][:600]:
                if not (isinstance(s, list) and len(s) == 3 and isinstance(s[2], list)):
                    continue
                pts = [max(0, min(1000, int(x))) for x in s[2][:3000] if isinstance(x, (int, float))]
                n += len(pts)
                if n > 40000:
                    break
                strokes.append([max(0, min(15, int(s[0]))), max(1, min(120, int(s[1]))), pts])
            DRAWINGS[(self.code, pid)] = json.dumps(strokes, separators=(",", ":"))
            first = pid not in g["drawn"]
            g["drawn"][pid] = g["drawn"].get(pid, 0) + 1 if strokes else 0
            if m.get("done") and strokes:
                g["ready"].add(pid)
                return True
            return True if first else "quiet"
        if ph == "sketch_w" and t == "title" and pid != g["art"]:
            text = clean(m.get("text"), 50)
            if not text:
                return False
            if self.norm(text) == self.norm(g["prompts"][g["art"]]):
                return "Wow, that IS the real title! Write a fake one to fool people. 🤫"
            g["titles"][pid] = text
            return True
        if ph == "sketch_v" and t == "vote" and isinstance(m.get("i"), int) and pid != g["art"]:
            o = next((x for x in g["sopts"] if x["i"] == m["i"]), None)
            if o and pid not in o["authors"]:
                g["svotes"][pid] = m["i"]
                return True
        return False
