"""SCODE Party v4 games: Loud Mouth, Act Natural, Past Lives, Sort It Out, Merch Madness.
Same shape as games3: <game>_round() starts a round, after_<phase>() moves on, public4/private4 build the screens, input4 takes phone messages.
Fast-changing things (running to a side, sorting words) skip the full update: they go through self.out as (who, message), who = "host" or a player id."""
import random, time
import prompts6 as P6

GAMES4 = ("lm", "an", "pl", "so", "ms")
INPUTS4 = {"lm_w", "lm_e", "an_talk", "an_vote", "pl_w", "pl_v", "ms_d", "ms_s", "ms_c", "ms_b"}
FRESH4 = ("lm_i", "an_show", "pl_look", "so_i", "ms_d", "ms_f")           # phases that start a new score card on phones
LEN = {"short": 0, "normal": 1, "long": 2}
SHIRTS = ["#16131f", "#ffffff", "#ff3b4e", "#2468ff", "#19c37d", "#ffc21a", "#ff5fa2", "#8d5bff"]


class Games4:
    def start4(self, game):
        g, n, L = self.g, len(self.active()), LEN[self.cfg["len"]]
        self.out = []
        if game == "lm":
            g["half"] = max(1, min(3, (n + 3) // 4 + (L - 1 if n > 3 or L != 0 else 0)))
            g["rounds"] = g["half"] * 2
        if game == "an":
            g["rounds"] = [2, 3, 4][L]
        if game == "pl":
            g["rounds"] = [1, 2, 3][L]
        if game == "so":
            g["rounds"] = [2, 3, 4][L]
        if game == "ms":
            g["rounds"] = 1

    def real(self):
        """people who can play right now, bots only when there aren't enough"""
        h = self.humans()
        return h if len(h) >= 2 else self.active()

    # ================================================================ Loud Mouth
    def lm_round(self):
        g = self.g
        if g["round"] == 1:
            g.update(ops={}, deb={}, start=dict(zip(self.active(), self.pick(P6.LM_START, "lms", min(len(P6.LM_START), len(self.active()))))))
            return self.set_phase("lm_w", 55)
        if g["round"] == g["half"] + 1:
            pool = [o["text"] for o in g["seen"] + g["pool"]] or self.pick(P6.LM_BANK, "lmb", 3)
            who, g["edits"], g["todo"] = self.active(), {}, {}
            random.shuffle(pool)
            for i, p in enumerate(who):
                mine = (g["ops"].get(p) or "").lower()
                opts = [x for x in pool if x.lower() != mine] or pool
                g["todo"][p] = opts[i % len(opts)]
            return self.set_phase("lm_e", 40)
        self.lm_debate()

    def after_lm_w(self):
        g = self.g
        for p in self.active():
            if p not in g["ops"]:
                g["ops"][p] = self.pick(P6.LM_BANK, "lmb")[0]
        hs = set(self.humans())
        g["pool"] = [dict(text=t, by=p) for p, t in g["ops"].items() if p in self.players]
        random.shuffle(g["pool"])
        g["pool"].sort(key=lambda o: o["by"] not in hs)
        g["seen"] = []
        self.lm_debate()

    def after_lm_e(self):
        g = self.g
        for p in self.active():
            if p not in g["edits"] and self.players[p]["bot"]:
                w = g["todo"][p].split()
                i = max(range(len(w)), key=lambda k: len(w[k]) + random.random())
                g["edits"][p] = dict(i=i, w=random.choice(P6.LM_BOT_WORDS))
        out, hs = [], set(self.humans())
        for p, e in g["edits"].items():
            w = g["todo"][p].split()
            if p in self.players and 0 <= e["i"] < len(w):
                old = " ".join(w)
                w[e["i"]] = e["w"]
                out.append(dict(text=" ".join(w), by=p, old=old, at=e["i"]))
        random.shuffle(out)
        out.sort(key=lambda o: o["by"] not in hs)
        g["pool"] = out or [dict(text=t, by=None) for t in self.pick(P6.LM_BANK, "lmb", 3)]
        self.lm_debate()

    def lm_debate(self):
        g = self.g
        if len(self.active()) < 2:
            return self.end_game()
        op = g["pool"].pop(0) if g["pool"] else dict(text=self.pick(P6.LM_BANK, "lmb")[0], by=None)
        g["seen"].append(op)
        cand = self.real()[:]
        random.shuffle(cand)
        cand.sort(key=lambda p: g["deb"].get(p, 0))
        a, b = cand[0], cand[1]
        if random.random() < .5:
            a, b = b, a
        for p in (a, b):
            g["deb"][p] = g["deb"].get(p, 0) + 1
        g.update(op=op, A=a, B=b, side={}, tally=dict(A=0, B=0), swing=dict(A=0, B=0), shouts={}, lres=None, sec=0, secs=60)
        self.set_phase("lm_i", 9)

    def lm_crowd(self):
        return [p for p in self.active() if p not in (self.g["A"], self.g["B"])]

    def after_lm_i(self):
        self.g["sec"] = time.time()
        self.set_phase("lm_d", self.g["secs"])

    def lm_side(self, pid, v):
        g = self.g
        if g["side"].get(pid) == v:
            return
        if pid in g["side"]:
            g["swing"][v] += 1
        g["side"][pid] = v
        self.out.append(("host", dict(t="lmside", pid=pid, v=v)))

    def lm_shout(self, pid, text):
        self.out.append(("host", dict(t="lmshout", pid=pid, text=text)))

    def after_lm_d(self):
        g = self.g
        end = dict(A=0, B=0)
        for v in g["side"].values():
            end[v] += 1
        tot, mult, pts = max(1, g["tally"]["A"] + g["tally"]["B"]), 2 if g["round"] > g["half"] else 1, {}
        win = "A" if end["A"] > end["B"] else "B" if end["B"] > end["A"] else None
        for s in "AB":
            share = g["tally"][s] / tot if g["tally"]["A"] + g["tally"]["B"] else .5
            pts[g[s]] = (round(200 * share) + (150 if win == s else 75 if win is None else 0) + 25 * min(4, g["swing"][s])) * mult
        for p, v in g["side"].items():
            if win == v:
                pts[p] = pts.get(p, 0) + 40 * mult
        for p, n in pts.items():
            self.award(p, n)
        if win:
            self.stat(g[win], "debates")
        g["lres"] = dict(win=win, end=end, pts=pts, share=round(100 * g["tally"]["A"] / tot) if g["tally"]["A"] + g["tally"]["B"] else 50, swing=g["swing"])
        self.set_phase("lm_r", 10)

    def after_lm_r(self):
        self.next_round()

    def lm_inputs_done(self):
        g = self.g
        if self.phase == "lm_w":
            return all(p in g["ops"] for p in self.humans())
        if self.phase == "lm_e":
            return all(p in g["edits"] for p in self.humans())
        return False

    # ================================================================ Act Natural
    def an_round(self):
        g = self.g
        if len(self.active()) < 3:
            return self.end_game()
        pool = [p for p in self.humans() if p not in g.get("been", [])] or self.humans() or self.active()
        g["faker"] = random.choice(pool)
        g["been"] = (g.get("been", []) + [g["faker"]])[-max(1, len(self.humans()) - 1):]
        g.update(task=0, tasks=3, hits={}, kinds4=random.sample(list(P6.AN), 4))
        self.an_task()

    def an_task(self):
        g = self.g
        g["task"] += 1
        k = g["kinds4"][g["task"] - 1]
        g.update(akind=k, inst=self.pick(P6.AN[k], "an_" + k)[0], votes={}, rdy=set(), ares=None)
        self.set_phase("an_show", 10)

    def after_an_show(self):
        self.set_phase("an_go", 10)

    def after_an_go(self):
        self.set_phase("an_talk", 40)

    def after_an_talk(self):
        self.set_phase("an_vote", 25)

    def after_an_vote(self):
        g, act = self.g, self.active()
        for p in act:
            if self.players[p]["bot"] and p not in g["votes"]:
                g["votes"][p] = random.choice([x for x in act if x != p])
        if g["faker"] not in self.players:
            g["ares"] = dict(caught=False, over=True, left=True, votes=g["votes"], pts={}, faker=None)
            return self.set_phase("an_r", 6)
        real = [p for p in act if p != g["faker"]]
        hit = [p for p in real if g["votes"].get(p) == g["faker"]]
        caught = len(hit) * 2 > len(real)
        over = caught or g["task"] >= g["tasks"]
        pts = {}
        if caught:
            for p in hit:
                pts[p] = 250 - 50 * (g["task"] - 1)
                self.stat(p, "caught")
        else:
            for p in hit:
                g["hits"][p] = g["hits"].get(p, 0) + 1
        if over:                                                # points for lucky early votes wait until now, so nothing leaks
            for p, n in g["hits"].items():
                pts[p] = pts.get(p, 0) + 60 * n
            pts[g["faker"]] = 125 * (g["task"] - (1 if caught else 0)) + (0 if caught else 150)
            if not caught:
                self.stat(g["faker"], "escaped")
            for p, n in pts.items():
                self.award(p, n)
        g["ares"] = dict(caught=caught, over=over, votes=g["votes"], pts=pts if over else {}, faker=g["faker"] if over else None)
        self.set_phase("an_r", 14 if over else 9)

    def after_an_r(self):
        self.next_round() if self.g["ares"]["over"] else self.an_task()

    def an_inputs_done(self):
        g = self.g
        if self.phase == "an_talk":
            return all(p in g["rdy"] for p in self.humans())
        if self.phase == "an_vote":
            return all(p in g["votes"] for p in self.humans())
        return False

    # ================================================================ Past Lives
    def pl_round(self):
        g, act = self.g, self.active()[:]
        if len(act) < 3:
            return self.end_game()
        cats = self.pick(P6.PL, "pl", 2 if len(act) >= 7 else 1)
        hs = [p for p in self.humans() if p not in g.get("odds", [])] or self.humans() or act
        odd = random.choice(hs)
        g["odds"] = g.get("odds", []) + [odd]
        rest = [p for p in act if p != odd]
        random.shuffle(rest)
        ids, grp, bags = {}, {}, [random.sample(c[1], len(c[1])) for c in cats]
        for i, p in enumerate(rest):
            k = i % len(cats)
            ids[p], grp[p] = bags[k].pop() if bags[k] else random.choice(cats[k][1]), k
        used = set(ids.values())
        ids[odd] = random.choice([x for x in cats[0][2] if x not in used] or cats[0][2])
        grp[odd] = -1
        g.update(ids=ids, grp=grp, cats=[c[0] for c in cats], odd=odd, qn=0, qs=self.pick(P6.PL_Q, "plq", 3), log=[], votes={}, pres=None)
        self.set_phase("pl_look", 12)

    def after_pl_look(self):
        g = self.g
        g["qn"] += 1
        g["ans"] = {}
        self.set_phase("pl_w", 45)

    def after_pl_w(self):
        g = self.g
        bot = random.sample(P6.PL_BOT, len(P6.PL_BOT))
        for p in self.active():
            if p not in g["ans"]:
                g["ans"][p] = bot.pop() if self.players[p]["bot"] and bot else "…"
        o = [p for p in self.active() if p in g["ids"]]
        random.shuffle(o)
        g["log"].append(dict(q=g["qs"][g["qn"] - 1], a={p: g["ans"][p] for p in o}, order=o))
        self.set_phase("pl_a", 5 + 3.4 * len(o) + 9)

    def after_pl_a(self):
        if self.g["qn"] < 3:
            return self.after_pl_look()
        self.set_phase("pl_v", 50)

    def after_pl_v(self):
        g, act = self.g, self.active()
        ok = [p for p in act if p in g["ids"]]
        for p in act:
            if self.players[p]["bot"] and p not in g["votes"]:
                g["votes"][p] = random.choice(ok)
        pts, odd = {}, g["odd"]
        for p, v in g["votes"].items():
            if v == odd:
                pts[p] = 400 if p == odd else 200
                self.stat(p, "truths")
        wrong = [p for p, v in g["votes"].items() if v != odd and p != odd]
        if odd in self.players and wrong:
            pts[odd] = pts.get(odd, 0) + 60 * len(wrong)
        for p, n in pts.items():
            self.award(p, n)
        order = sorted([p for p in ok if p != odd], key=lambda p: g["grp"][p]) + ([odd] if odd in self.players else [])
        g["pres"] = dict(order=order, ids=g["ids"], grp=g["grp"], cats=g["cats"], odd=odd, votes=g["votes"], pts=pts)
        self.set_phase("pl_r", 8 + 1.7 * len(order) + 6)

    def after_pl_r(self):
        self.next_round()

    def pl_inputs_done(self):
        g = self.g
        if self.phase == "pl_w":
            return all(p in g["ans"] for p in self.humans() if p in g["ids"])
        if self.phase == "pl_v":
            return all(p in g["votes"] for p in self.humans())
        return False

    # ================================================================ Sort It Out
    def so_round(self):
        g, act = self.g, self.active()
        if len(act) < 2:
            return self.end_game()
        if "team" not in g:
            hs, bs = self.humans(), [p for p in act if self.players[p]["bot"]]
            random.shuffle(hs)
            g["team"], g["wins"], g["stot"] = {}, [0, 0], [0, 0]
            for i, p in enumerate(hs + bs):
                g["team"][p] = i % 2
        g["team"] = {p: t for p, t in g["team"].items() if p in self.players}
        for t in (0, 1):                                        # somebody left and emptied a team: move one over
            if not any(v == t for v in g["team"].values()) and len(g["team"]) > 1:
                g["team"][next(p for p, v in g["team"].items() if v != t)] = t
        names, used = list(P6.SO), self.used.setdefault("so", set())
        if len(used) >= len(names) - 6:
            used.clear()
        for _ in range(200):
            cats = random.sample([c for c in names if c not in used], 3)
            ws = [w for c in cats for w in P6.SO[c]]
            if len(set(ws)) == len(ws):
                break
        self.used["so"].update(cats)
        own = {}
        for t in (0, 1):
            m = [p for p, v in g["team"].items() if v == t]
            random.shuffle(m)
            for i, p in enumerate(m):
                own[p] = [0, 1, 2] if len(m) == 1 else ([[0, 1], [2]][i] if len(m) == 2 else [i % 3])
        bag = [(w, i) for i, c in enumerate(cats) for w in P6.SO[c]]
        g.update(cats=cats, own=own, q={p: [] for p in g["team"]}, bag={0: [], 1: []}, words=bag, sc=[0, 0], good={}, bad={}, kid=0, stun=[0, 0], boom=[0, 0], next={}, nb=[0, 0], bt={}, sres=None,
                 rate=[2.7, 2.2, 1.8, 1.5][min(3, g["round"] - 1)], end=0)
        self.set_phase("so_i", 11)

    def so_mates(self, pid):
        return [p for p, t in self.g["team"].items() if t == self.g["team"].get(pid) and p != pid and p in self.players]

    def after_so_i(self):
        g, t = self.g, time.time()
        for i, p in enumerate(g["team"]):
            g["next"][p] = t + .2 + .3 * (i % 4)
        g["nb"] = [t + random.uniform(8, 13), t + random.uniform(8, 13)]
        g["end"] = t + 45
        self.set_phase("so_p", 45)

    def so_send(self, pid):
        g = self.g
        self.out.append((pid, dict(t="soq", q=g["q"].get(pid, []), st=int(g["stun"][g["team"].get(pid, 0)] * 1000), good=g["good"].get(pid, 0))))

    def so_host(self, **ev):
        self.out.append(("host", dict(t="sot", sc=self.g["sc"], boom=self.g["boom"], **ev)))

    def so_word(self, pid, bomb=False):
        g = self.g
        t = g["team"][pid]
        g["kid"] += 1
        if bomb:
            it = dict(k=g["kid"], w="BOMB", b=int((time.time() + 8) * 1000))
            g["q"][pid].insert(0, it)
            self.so_host(ev="bomb", pid=pid)
        else:
            if not g["bag"][t]:
                g["bag"][t] = random.sample(g["words"], len(g["words"]))
            w, c = g["bag"][t].pop()
            g["q"][pid].append(dict(k=g["kid"], w=w, c=c))
        self.so_send(pid)

    def so_boom(self, pid):
        g = self.g
        t = g["team"][pid]
        g["q"][pid] = [x for x in g["q"][pid] if not x.get("b")]
        g["boom"][t] += 1
        g["sc"][t] = max(0, g["sc"][t] - 2)
        g["stun"][t] = time.time() + 2.5
        for p, v in g["team"].items():
            if v == t:
                self.so_send(p)
        self.so_host(ev="boom", pid=pid)

    def so_act(self, pid, a, k, c=None, to=None):
        g = self.g
        if pid not in g["team"] or time.time() < g["stun"][g["team"][pid]]:
            return
        it = next((x for x in g["q"][pid] if x["k"] == k), None)
        if not it:
            return
        t = g["team"][pid]
        if a == "put" and c in g["own"][pid]:
            if it.get("b"):
                return self.so_boom(pid)
            g["q"][pid].remove(it)
            ok = it["c"] == c
            g["sc"][t] = max(0, g["sc"][t] + (1 if ok else -1))
            d = g["good"] if ok else g["bad"]
            d[pid] = d.get(pid, 0) + 1
            self.so_send(pid)
            self.so_host(ev="ok" if ok else "no", pid=pid, w=it["w"], c=c)
        elif a == "pass" and to in self.so_mates(pid) and not it.get("b"):
            g["q"][pid].remove(it)
            g["q"][to].insert(1 if g["q"][to] else 0, it)
            self.so_send(pid)
            self.so_send(to)
        elif a == "throw" and it.get("b"):
            foe = [p for p, v in g["team"].items() if v != t and p in self.players]
            if foe:
                g["q"][pid].remove(it)
                x = random.choice(foe)
                it["b"] = int(max(it["b"] / 1000, time.time() + 4) * 1000)
                g["q"][x].insert(0, it)
                self.so_send(pid)
                self.so_send(x)
                self.so_host(ev="throw", pid=pid, to=x)

    def after_so_p(self):
        g = self.g
        size = [max(1, sum(1 for v in g["team"].values() if v == t)) for t in (0, 1)]
        avg = [g["sc"][t] / size[t] for t in (0, 1)]
        win = 0 if avg[0] > avg[1] else 1 if avg[1] > avg[0] else None
        mult, pts = 2 if g["round"] == g["rounds"] else 1, {}
        for p, t in g["team"].items():
            pts[p] = (10 * g["good"].get(p, 0) + (150 if win == t else 75 if win is None else 0)) * mult
            self.award(p, pts[p])
        if win is not None:
            g["wins"][win] += 1
        top = max(g["good"], key=g["good"].get, default=None)
        if top:
            self.stat(top, "sorted", g["good"][top])
        g["sres"] = dict(win=win, sc=g["sc"], avg=[round(x, 1) for x in avg], good=g["good"], bad=g["bad"], pts=pts, top=top, wins=g["wins"], boom=g["boom"])
        self.set_phase("so_r", 12)

    def after_so_r(self):
        self.next_round()

    def so_inputs_done(self):
        return False

    # ================================================================ Merch Madness
    def ms_round(self):
        g = self.g
        who = self.humans() or self.active()
        ideas = self.pick(P6.MS_DRAW, "msd", min(len(who), len(P6.MS_DRAW)))
        g.update(prompts={p: ideas[i % len(ideas)] for i, p in enumerate(who)}, drawn={}, ready=set(), slog={}, made={}, shirts=[], fight=None, fn=0)
        self.set_phase("ms_d", 85)

    def after_ms_d(self):
        g = self.g
        ideas = self.pick(P6.MS_IDEA, "msi", min(len(P6.MS_IDEA), max(1, len(self.active()))))
        g["idea"] = {p: ideas[i % len(ideas)] for i, p in enumerate(self.active())}
        self.set_phase("ms_s", 50)

    def after_ms_s(self):
        g = self.g
        arts = [p for p in g["prompts"] if g["drawn"].get(p)]
        lines = [dict(by=p, text=t) for p, d in g["slog"].items() for t in d.values()]
        g["opt"] = {}
        for p in self.active():
            a = random.sample([x for x in arts if x != p], min(3, len([x for x in arts if x != p]))) or arts[:1]
            l = [x for x in lines if x["by"] != p]
            l = random.sample(l, min(3, len(l)))
            for t in random.sample(P6.MS_BOT, 3 - len(l)):
                l.append(dict(by=None, text=t))
            g["opt"][p] = dict(arts=a, lines=l)
        if not arts:
            return self.end_game()
        self.set_phase("ms_c", 45)

    def after_ms_c(self):
        g, hs = self.g, self.humans()
        for p in self.active():
            o = g["opt"].get(p)
            if not o or p in g["made"] or (self.players[p]["bot"] and len(hs) >= 4):
                continue
            g["made"][p] = dict(a=0, l=random.randrange(len(o["lines"])), col=random.choice(SHIRTS), st=random.randrange(3), f=random.randrange(4))
        sh = []
        for p, m in g["made"].items():
            o = g["opt"][p]
            ln = o["lines"][m["l"]]
            sh.append(dict(i=len(sh), by=p, art=o["arts"][m["a"]], text=ln["text"], sby=ln["by"], col=m["col"], st=m["st"], f=m["f"], wins=0))
        random.shuffle(sh)
        g["shirts"], g["queue4"] = sh, [s["i"] for s in sh]
        g["champ"] = g["queue4"].pop(0)
        g["fn"], g["fights"] = 0, len(sh) - 1
        self.ms_next()

    def shirt(self, i):
        return next(s for s in self.g["shirts"] if s["i"] == i)

    def ms_next(self):
        g = self.g
        if not g["queue4"]:
            return self.end_game()
        g["fn"] += 1
        g["fight"], g["bv"], g["mash"], g["bres"] = [g["champ"], g["queue4"].pop(0)], {}, {}, None
        self.set_phase("ms_f" if not g["queue4"] else "ms_b", 17 if not g["queue4"] else 16)

    def ms_makers(self):
        return {self.shirt(i)["by"] for i in self.g["fight"]}

    def ms_finish(self, cnt):
        g = self.g
        final = self.phase == "ms_f"
        a, b = g["fight"]
        w = 0 if cnt[0] > cnt[1] else 1 if cnt[1] > cnt[0] else random.randint(0, 1)
        pts = {}
        def give(p, n):
            if p in self.players and n:
                pts[p] = pts.get(p, 0) + n
                self.award(p, n)
        tot = max(1, sum(cnt))
        for k, i in enumerate((a, b)):
            s = self.shirt(i)
            v = round(6 * cnt[k] / tot) if final else cnt[k]
            give(s["by"], 50 * v + ((300 if final else 100) if k == w else 0))
            give(s["art"], 20 * v)
            give(s["sby"], 20 * v)
        win = self.shirt(g["fight"][w])
        win["wins"] += 1
        g["champ"] = win["i"]
        if final:
            self.stat(win["by"], "champs")
        g["bres"] = dict(w=w, cnt=cnt, pts=pts, final=final, votes=g["bv"], mash=g["mash"])
        self.set_phase("ms_fr" if final else "ms_br", 13 if final else 8)

    def after_ms_b(self):
        g = self.g
        for p in self.active():
            if self.players[p]["bot"] and p not in g["bv"] and p not in self.ms_makers():
                g["bv"][p] = random.randint(0, 1)
        self.ms_finish([sum(1 for v in g["bv"].values() if v == k) for k in (0, 1)])

    def after_ms_f(self):
        g = self.g
        for p in self.active():
            if self.players[p]["bot"] and p not in g["mash"]:
                g["mash"][p] = [random.randint(0, 1), random.randint(25, 50)]
        self.ms_finish([sum(n for s, n in g["mash"].values() if s == k) for k in (0, 1)])

    def after_ms_br(self):
        self.ms_next()

    def after_ms_fr(self):
        self.end_game()

    def ms_inputs_done(self):
        g, hs = self.g, self.humans()
        if self.phase == "ms_d":
            return all(p in g["ready"] for p in g["prompts"] if p in self.players and not self.players[p]["bot"])
        if self.phase == "ms_s":
            return all(len(g["slog"].get(p, {})) >= 2 for p in hs)
        if self.phase == "ms_c":
            return all(p in g["made"] for p in hs)
        if self.phase == "ms_b":
            v = [p for p in hs if p not in self.ms_makers()]
            return bool(v) and all(p in g["bv"] for p in v)
        return False

    # ================================================================ clock work (four times a second)
    def tick4(self):
        g, ph, t = self.g, self.phase, time.time()
        if ph == "lm_d":
            if t - g["sec"] >= 1:
                g["sec"] = t
                for v in g["side"].values():
                    g["tally"][v] += 1
                self.out.append(("host", dict(t="lmtally", a=g["tally"]["A"], b=g["tally"]["B"])))
            for p in self.lm_crowd():
                if self.players[p]["bot"]:
                    if random.random() < (.2 if p not in g["side"] else .02):
                        self.lm_side(p, random.choice("AB"))
                    if random.random() < .012:
                        self.lm_shout(p, random.choice(P6.LM_BOT_SHOUT))
        elif ph == "so_p":
            for p, team in g["team"].items():
                if p not in self.players:
                    continue
                if t >= g["next"][p]:
                    g["next"][p] = t + g["rate"] * random.uniform(.85, 1.15)
                    if len(g["q"][p]) < 6 and t < g["end"] - .5:
                        self.so_word(p)
                b = next((x for x in g["q"][p] if x.get("b")), None)
                if b and t * 1000 >= b["b"]:
                    self.so_boom(p)
                if self.players[p]["bot"] and g["q"][p] and t >= g["bt"].get(p, 0) and t >= g["stun"][team]:
                    g["bt"][p] = t + random.uniform(1.2, 2.4)
                    it = g["q"][p][0]
                    if it.get("b"):
                        self.so_act(p, "throw", it["k"])
                    elif it["c"] in g["own"][p]:
                        self.so_act(p, "put", it["k"], it["c"] if random.random() < .88 else g["own"][p][0])
                    else:
                        to = next((m for m in self.so_mates(p) if it["c"] in g["own"][m]), None)
                        self.so_act(p, "pass", it["k"], to=to) if to else self.so_act(p, "put", it["k"], g["own"][p][0])
            for k in (0, 1):
                if t >= g["nb"][k] and t < g["end"] - 10:
                    g["nb"][k] = t + random.uniform(10, 15)
                    m = [p for p, v in g["team"].items() if v == k and p in self.players]
                    if m:
                        self.so_word(random.choice(m), bomb=True)

    # ================================================================ screens
    def public4(self, st):
        g, ph = self.g, self.phase
        if self.game == "lm" and ph.startswith("lm_"):
            x = dict(half=g["half"])
            if ph in ("lm_w", "lm_e"):
                x["done"] = sorted(g["ops"] if ph == "lm_w" else g["edits"])
            else:
                x.update(op=g["op"], A=g["A"], B=g["B"], side=g["side"], tally=g["tally"], secs=g["secs"], crowd=self.lm_crowd(), res=g["lres"])
            st["lm"] = x
        if self.game == "an" and ph.startswith("an_"):
            st["an"] = dict(kind=g["akind"], task=g["task"], tasks=g["tasks"], done=sorted(g["votes"]), ready=sorted(g["rdy"]), inst=g["inst"] if ph in ("an_talk", "an_vote", "an_r") else None, res=g["ares"])
        if self.game == "pl" and ph.startswith("pl_"):
            x = dict(qn=g["qn"], q=g["qs"][g["qn"] - 1] if g["qn"] else None, done=sorted(g["ans"] if ph == "pl_w" else g["votes"]), log=g["log"] if ph in ("pl_a", "pl_v") else [], res=g["pres"], groups=len(g["cats"]))
            st["pl"] = x
        if self.game == "so" and ph.startswith("so_"):
            st["so"] = dict(cats=g["cats"], team=g["team"], own=g["own"], sc=g["sc"], boom=g["boom"], wins=g["wins"], res=g["sres"], size=[max(1, sum(1 for v in g["team"].values() if v == t)) for t in (0, 1)])
        if self.game == "ms" and ph.startswith("ms_"):
            x = dict(drawn=g["drawn"], ready=sorted(g["ready"]), fn=g["fn"], colors=SHIRTS)
            if ph == "ms_s":
                x["done"] = sorted(p for p, d in g["slog"].items() if len(d) >= 2)
            if ph == "ms_c":
                x["done"] = sorted(g["made"])
            if ph in ("ms_b", "ms_br", "ms_f", "ms_fr"):
                x.update(fight=[self.shirt(i) for i in g["fight"]], done=sorted(g["bv"]), res=g["bres"], fights=g["fights"], left=len(g["queue4"]))
            st["ms"] = x

    def private4(self, pid, you):
        g, ph = self.g, self.phase
        if ph == "lm_w":
            you.update(start=g["start"].get(pid, P6.LM_START[0]), op=g["ops"].get(pid))
        if ph == "lm_e":
            you.update(todo=g["todo"].get(pid), edit=g["edits"].get(pid))
        if ph in ("lm_i", "lm_d", "lm_r"):
            you["role"] = "A" if pid == g["A"] else "B" if pid == g["B"] else None
        if ph.startswith("an_"):
            you["faker"] = pid == g["faker"]
            you["ready"] = pid in g["rdy"]
            you["voted"] = g["votes"].get(pid)
            if pid != g["faker"]:
                you["inst"] = g["inst"]
        if ph.startswith("pl_"):
            you.update(id=g["ids"].get(pid), ans=g.get("ans", {}).get(pid) if ph == "pl_w" else None, voted=g["votes"].get(pid))
        if ph.startswith("so_") and pid in g["team"]:
            you.update(team=g["team"][pid], own=g["own"].get(pid, []), mates=self.so_mates(pid))
            if ph == "so_p":
                you["q0"] = 1
        if ph == "ms_d":
            you.update(prompt=g["prompts"].get(pid), ready=pid in g["ready"])
        if ph == "ms_s":
            you.update(idea=g["idea"].get(pid), slog=g["slog"].get(pid, {}))
        if ph == "ms_c":
            you.update(opt=g["opt"].get(pid), made=g["made"].get(pid))
        if ph in ("ms_b", "ms_f"):
            you.update(maker=pid in self.ms_makers(), voted=g["bv"].get(pid), mine=next((k for k, i in enumerate(g["fight"]) if self.shirt(i)["by"] == pid), None))

    # ================================================================ phones
    def input4(self, pid, t, m, clean):
        g, ph = self.g, self.phase
        if ph == "lm_w" and t == "op":
            x = clean(m.get("text"), 80)
            if x and len(x.split()) < 4:            # "Hot dogs" can't be argued about, "Hot dogs are sandwiches" can
                return "Write a full sentence, like: Hot dogs are sandwiches."
            if x:
                g["ops"][pid] = x
                return True
        if ph == "lm_e" and t == "edit" and isinstance(m.get("i"), int) and pid in g["todo"]:
            w = clean(m.get("w"), 24)
            if w and 0 <= m["i"] < len(g["todo"][pid].split()):
                g["edits"][pid] = dict(i=m["i"], w=w)
                return True
        if ph == "lm_d" and pid not in (g["A"], g["B"]):
            if t == "side" and m.get("v") in ("A", "B"):
                self.lm_side(pid, m["v"])
                return "out"
            if t == "shout":
                x, now = clean(m.get("text"), 42), time.time()
                if x and now - g["shouts"].get(pid, 0) > 2.5:
                    g["shouts"][pid] = now
                    self.lm_shout(pid, x)
                return "out"
        if ph == "an_talk" and t == "ready":
            g["rdy"].add(pid)
            return True
        if ph == "an_vote" and t == "vote" and m.get("pid") in self.players and m["pid"] != pid:
            g["votes"][pid] = m["pid"]
            return True
        if ph == "pl_w" and t == "ans" and pid in g["ids"]:
            x = clean(m.get("text"), 70)
            if x:
                if self.norm(g["ids"][pid]) in self.norm(x):
                    return "Don't say who you are! Give a clue instead."
                g["ans"][pid] = x
                return True
        if ph == "pl_v" and t == "vote" and m.get("pid") in g["ids"]:
            g["votes"][pid] = m["pid"]
            return True
        if ph == "so_p" and t == "so" and isinstance(m.get("k"), int):
            self.so_act(pid, m.get("a"), m["k"], m.get("c"), m.get("to"))
            return "out"
        if ph == "so_p" and t == "soq":
            self.so_send(pid)
            return "out"
        if ph == "ms_s" and t == "slog" and m.get("i") in (0, 1):
            x = clean(m.get("text"), 40)
            if x:
                g["slog"].setdefault(pid, {})[m["i"]] = x.upper()
                return True
        if ph == "ms_c" and t == "shirt" and pid in g["opt"]:
            o = g["opt"][pid]
            try:
                d = dict(a=int(m["a"]), l=int(m["l"]), col=str(m["col"]), st=int(m["st"]), f=int(m["f"]))
            except (KeyError, TypeError, ValueError):
                return False
            if 0 <= d["a"] < len(o["arts"]) and 0 <= d["l"] < len(o["lines"]) and d["col"] in SHIRTS and 0 <= d["st"] < 3 and 0 <= d["f"] < 4:
                g["made"][pid] = d
                return True
        if ph == "ms_b" and t == "vote" and m.get("v") in (0, 1) and pid not in self.ms_makers():
            g["bv"][pid] = m["v"]
            return True
        if ph == "ms_f" and t == "mash" and m.get("s") in (0, 1) and isinstance(m.get("n"), int):
            mk = next((k for k, i in enumerate(g["fight"]) if self.shirt(i)["by"] == pid), None)
            g["mash"][pid] = [mk if mk is not None else m["s"], max(0, min(260, m["n"]))]
            c = [sum(n for s, n in g["mash"].values() if s == k) for k in (0, 1)]
            self.out.append(("host", dict(t="mash", c=c)))
            return "out"
        return False
