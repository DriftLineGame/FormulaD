"""
Formula D rules engine (SCODE digital edition).

Everything that decides the race happens here, on the server: dice, legal moves, wear points,
corners, collisions, pit stops, slipstream, finishing order. The pages only show the state and
send the player's choices.

Rules follow the Formula D rulebooks (beginner and advanced) with the options the family chose:
build-your-own car, team race, 1-10 laps, adjustable pit stops, and the SCODE long-race rule
(+1 repair WP per lap beyond 3, usable at pit stops on any part except tires).
"""
import copy, hashlib, json, math, os, secrets

HERE = os.path.dirname(os.path.abspath(__file__))

# Faces of each gear die. Check against the real dice; change here if any differ.
GEAR_DICE = {
    1: [1, 1, 2, 2],
    2: [2, 3, 3, 4, 4, 4],
    3: [4, 5, 6, 6, 7, 7, 8, 8],
    4: [7, 8, 9, 9, 10, 10, 10, 11, 11, 11, 12, 12],
    5: [11, 12, 13, 13, 14, 14, 14, 15, 15, 15, 16, 16, 16, 17, 17, 17, 18, 18, 19, 20],
    6: [21, 22, 23, 23, 24, 24, 24, 25, 25, 25, 25, 26, 26, 26, 26, 27, 27, 27, 27, 28, 28, 28, 28, 29, 29, 29, 30, 30, 30, 30],
}
GEAR_RANGE = {g: (min(f), max(f)) for g, f in GEAR_DICE.items()}
PARTS = ["tires", "brakes", "gearbox", "body", "engine", "handling"]
ADV_WP = dict(tires=6, brakes=3, gearbox=3, body=3, engine=3, handling=2)
BUILD_LIMITS = dict(tires=(1, 14), brakes=(1, 7), gearbox=(1, 7), body=(1, 7), engine=(1, 7), handling=(1, 7))
BUILD_TOTAL = 20
BEGINNER_WP = 18
TEAM_POINTS = [10, 8, 6, 5, 4, 3, 2, 1, 0, 0]
BRAKE_TABLE = {1: (1, 0), 2: (2, 0), 3: (3, 0), 4: (3, 1), 5: (3, 2), 6: (3, 3)}    # spaces not moved -> (brake, tire)
DOWNSHIFT = {1: (1, 0, 0), 2: (1, 1, 0), 3: (1, 1, 1)}                                # gears skipped -> (gearbox, brake, engine)


def fair_roll(n, entropy=""):
    """A uniform number 0..n-1. The phone's shake data is mixed in, but the server's secret
    randomness alone already makes every face exactly equally likely."""
    while True:
        h = hashlib.sha256(secrets.token_bytes(32) + str(entropy).encode()).digest()
        v = int.from_bytes(h[:8], "big")
        lim = (2 ** 64 // n) * n
        if v < lim:
            return v % n


def roll_black(entropy=""):
    return fair_roll(20, entropy) + 1


def roll_gear(g, entropy=""):
    f = GEAR_DICE[g]
    return f[fair_roll(len(f), entropy)]


class Track:
    def __init__(self, path=None):
        path = path or os.path.join(HERE, "..", "assets", "monaco.json")
        d = json.load(open(path, encoding="utf-8"))
        self.data = d
        self.sp = {s["id"]: s for s in d["spaces"]}
        self.corners = d["corners"]
        self.grid = [g["space"] for g in sorted(d["grid"], key=lambda g: g["pos"])]
        for c in self.corners:   # inside lane = the lane with the fewest spaces
            c["inside"] = int(min(c["lanes"], key=lambda k: c["lanes"][k]))
        # spaces beside each space (adjacent lane, about level)
        def dist(a, b):
            return math.hypot(a["c"][0] - b["c"][0], a["c"][1] - b["c"][1])
        self.side = {}
        for s in d["spaces"]:
            step = dist(s, self.sp[s["next"][0]])
            self.side[s["id"]] = [t["id"] for t in d["spaces"] if abs(t["lane"] - s["lane"]) == 1
                                  and dist(s, t) < max(18.0, step * 0.85) and t.get("pit") == s.get("pit")]
        # next corner for each space (walking straight ahead) and spaces to it
        self.next_corner = {}
        for s in d["spaces"]:
            cur, n = s, 0
            while cur["corner"] is None and n < 400:
                cur = self.sp[cur["next"][0]]; n += 1
            self.next_corner[s["id"]] = (cur["corner"], n)
        # pit boxes -> the pit-lane space beside each
        pits = [s for s in d["spaces"] if s.get("pit")]
        self.boxes = []
        for b in d["pit"]["boxes"]:
            best = min(pits, key=lambda s: math.hypot(s["c"][0] - b["center"][0], s["c"][1] - b["center"][1]))
            self.boxes.append(dict(team=b["team"], center=b["center"], space=best["id"]))

        self.drs = [dict(z, ids=set(z["ids"])) for z in d.get("drs", [])]
        mids = [s for s in d["spaces"] if s["lane"] == 0]
        self.lap_spaces = len(mids) or 168

    def drs_zone(self, space):
        """index of the DRS zone this space is in, or None"""
        for i, z in enumerate(self.drs):
            if space in z["ids"]:
                return i
        return None

    def corner_req(self, k):
        return self.corners[k]["stops"]


class Car:
    def __init__(self, pid, name, adv, build=None, start_wp=None):
        self.pid, self.name = pid, name
        self.space = None
        self.gear = 0
        self.crossings = 0
        self.status = "racing"          # racing | finished | out
        self.stop_corner, self.cstops = None, 0
        self.pits_used = 0
        self.in_box = False
        self.box = 0
        self.max_gear_next = 6          # pit exit: 4
        self.force_first = False        # stalled or spun: drive off in 1st
        self.started = False
        self.spun = False
        self.rank = None
        self.repair = 0
        self.drs_ok = False             # passed DRS detection (tunnel zone) with a car ahead in it
        self.radio_used = {}            # lap -> radio calls used
        self.slip_chain = 0
        if adv:
            self.wp = dict(build or ADV_WP)
            self.wp_start = dict(self.wp)
        else:
            self.wp = dict(all=BEGINNER_WP)
            self.wp_start = dict(self.wp)

    def to_dict(self):
        d = dict(self.__dict__)
        return d


class Race:
    """One race. Use from the room: setup, then feed player actions."""

    def __init__(self, track, settings, players):
        self.t = track
        self.s = settings
        self.adv = settings.get("mode") == "advanced"
        self.laps = int(settings.get("laps", 1))
        self.max_pits = int(settings.get("pits", max(0, self.laps - 1)))
        self.cars = {}
        for i, p in enumerate(players):
            build = p.get("build") if (self.adv and settings.get("buildCar") and valid_build(p.get("build"))) else None
            c = Car(p["pid"], p["name"], self.adv, build)
            c.box = p.get("box", i % 10)
            c.team = p.get("team")
            c.bot = p.get("bot", False)
            if self.adv:
                c.repair = max(0, self.laps - 3) if settings.get("longRepair", True) else 0
            self.cars[c.pid] = c
        self.drs_on = self.adv and bool(settings.get("drs"))
        self.team_pool = {}
        if settings.get("teams"):
            for c in self.cars.values():
                if c.team is not None:
                    self.team_pool[c.team] = 4
        self.debris = set()
        self.round = 0
        self.order = []
        self.turn_idx = -1
        self.phase = "grid"             # grid | start | gear | roll | move | slip | done
        self.grid_rolls = {pid: None for pid in self.cars}
        self.grid_tied = set(self.cars)
        self.grid_first = {}
        self.pending = None
        self.events = []
        self.ev_id = 0
        self.finish_count = 0
        self.out_count = 0

    # ------------------------------------------------------------------ helpers
    def ev(self, kind, **kw):
        self.ev_id += 1
        e = dict(id=self.ev_id, kind=kind, round=self.round, **kw)
        self.events.append(e)
        return e

    def active(self):
        return [c for c in self.cars.values() if c.status == "racing"]

    def occupied(self, exclude=None):
        return {c.space: c.pid for c in self.active() if c.pid != exclude and not c.in_box and c.space}

    def dist(self, c):
        """how far round the race a car is (laps + fraction)"""
        if c.status == "finished":
            return 1000 - c.rank
        if not c.space:
            return -1
        return c.crossings + self.t.sp[c.space]["prog"]

    def running(self):
        """cars in race order (finished first, then by distance)"""
        cars = [c for c in self.cars.values() if c.status in ("racing", "finished")]
        return sorted(cars, key=lambda c: -self.dist(c))

    def car_ahead(self, c):
        order = self.running()
        i = order.index(c) if c in order else -1
        return order[i - 1] if i > 0 else None

    # ------------------------------------------------------------------ DRS (optional rule, advanced only)
    def drs_bonus(self, c):
        return max(0, 3 - max(0, c.wp_start.get("body", 3) - c.wp.get("body", 3)))

    def drs_check(self, c):
        """DRS (LJ's house rule): start your move inside a DRS zone with any car ahead of you in the race
        (so not the leader) and DRS is yours for that move. Every zone checks again on its own."""
        c.drs_ok = False
        if not self.drs_on or c.in_box or not c.space:
            return False
        z = self.t.drs_zone(c.space)
        if z is None or self.car_ahead(c) is None:
            return False
        if self.t.drs[z].get("fromLap", 1) > 1 and c.crossings < 1:
            return False        # start straight: not off the grid
        ok = self.drs_bonus(c) > 0
        c.drs_ok = ok
        return ok

    def set_drs(self, pid, on):
        c = self.current()
        if not c or c.pid != pid or self.phase != "gear" or not self.pending.get("drs"):
            return
        on = bool(on)
        if self.pending["drs"]["on"] != on:
            self.pending["drs"]["on"] = on
            self.ev("drs_open" if on else "drs_close", pid=pid, bonus=self.pending["drs"]["bonus"])

    def total_wp(self, c):
        return sum(c.wp.values())

    def lose(self, c, part, n, why, where=None):
        """take WP from a car; returns True if this eliminated it"""
        if n <= 0 or c.status != "racing":
            return False
        key = "all" if not self.adv else part
        c.wp[key] = max(0, c.wp[key] - n) if key != "tires" else c.wp[key] - n
        self.ev("wear", pid=c.pid, part=key, n=n, why=why, left=c.wp[key])
        if self.adv and key in ("body", "engine"):
            self.debris.add(where or c.space)
        if not self.adv and c.wp["all"] <= 0:
            self.eliminate(c, why); return True
        if self.adv and key in ("body", "engine", "handling") and c.wp[key] <= 0:
            self.eliminate(c, why); return True
        return False

    def eliminate(self, c, why):
        if c.status != "racing":
            return
        c.status = "out"
        self.out_count += 1
        c.out_order = self.out_count
        c.out_dist = self.dist(c)
        if self.adv and c.space:
            self.debris.add(c.space)
        self.ev("out", pid=c.pid, why=why, space=c.space)

    # ------------------------------------------------------------------ grid (everyone shakes the black die)
    def grid_roll(self, pid, entropy=""):
        if self.phase != "grid" or pid not in self.grid_tied or self.grid_rolls.get(pid) is not None:
            return
        r = roll_black(entropy)
        self.grid_rolls[pid] = r
        self.grid_first = getattr(self, "grid_first", None) or {}
        self.grid_first.setdefault(pid, r)
        self.ev("grid_roll", pid=pid, roll=r)
        if all(self.grid_rolls[p] is not None for p in self.grid_tied):
            self._grid_resolve()

    def _grid_resolve(self):
        # ties among the current rollers re-roll; settled cars keep their rank
        if not hasattr(self, "grid_order"):
            self.grid_order = []
            self.grid_groups = [list(self.cars)]
        groups = []
        for g in self.grid_groups:
            if len(g) == 1:
                groups.append(g); continue
            by = {}
            for p in g:
                by.setdefault(self.grid_rolls[p], []).append(p)
            for r in sorted(by, reverse=True):
                groups.append(by[r])
        self.grid_groups = groups
        tied = {p for g in groups if len(g) > 1 for p in g}
        if tied:
            self.grid_tied = tied
            for p in tied:
                self.grid_rolls[p] = None
            self.ev("grid_tie", pids=sorted(tied))
            return
        order = [g[0] for g in groups]
        for i, pid in enumerate(order):
            self.cars[pid].space = self.t.grid[i]
            self.cars[pid].grid_pos = i + 1
        self.ev("grid", order=order, rolls=dict(self.grid_first or self.grid_rolls))
        self.round = 1
        self.order = order
        self.turn_idx = -1
        self.phase = "intro"            # qualifying results + fly-over on the TV; the room calls begin()

    def begin(self):
        if self.phase != "intro":
            return
        self.ev("lights_out")
        self._next_turn()

    # ------------------------------------------------------------------ turn flow
    def current(self):
        if 0 <= self.turn_idx < len(self.order):
            return self.cars[self.order[self.turn_idx]]
        return None

    def _round_order(self):
        cars = self.active()
        def key(c):
            sp = self.t.sp[c.space]
            nc, _ = self.t.next_corner[c.space]
            inside = self.t.corners[nc]["inside"] if nc is not None else 0
            return (-round(self.dist(c) * 2000) // 3, -c.gear, 0 if sp["lane"] == inside else abs(sp["lane"] - inside))
        return [c.pid for c in sorted(cars, key=key)]

    def _next_turn(self):
        self.pending = None
        if not self.active():
            return self._finish_race()
        while True:
            self.turn_idx += 1
            if self.turn_idx >= len(self.order):
                self.round += 1
                self.order = self._round_order()
                self.turn_idx = 0
                if not self.order:
                    return self._finish_race()
                self.ev("round", n=self.round)
            c = self.cars[self.order[self.turn_idx]]
            if c.status == "racing":
                break
        c.slip_chain = 0
        if not c.started:
            if c.force_first:              # stalled last round: off in 1st without the black die
                c.started, c.force_first, c.gear = True, False, 1
                self.phase = "roll"
                self.pending = dict(pid=c.pid, phase="roll", gear=1)
            else:
                self.phase = "start"
                self.pending = dict(pid=c.pid, phase="start")
        elif c.in_box and getattr(c, "pit_wait", False) is False and self.adv and getattr(c, "pit_ready", False):
            self._offer_gears(c)
        else:
            self._offer_gears(c)
        self.ev("turn", pid=c.pid, phase=self.phase)

    def gear_choices(self, c):
        cur = c.gear
        out = []
        top = min(6, cur + 1, c.max_gear_next)
        if c.force_first:
            return [dict(g=1, cost={}, range=list(GEAR_RANGE[1]))]
        lowest = max(1, cur - 4)
        if self.adv and c.wp.get("gearbox", 1) <= 0:
            lowest = max(1, cur - 1)
        for g in range(1, top + 1):
            if g < lowest:
                continue
            skip = cur - g - 1
            cost = {}
            if skip >= 1 and not c.in_box:
                if self.adv:
                    gb, br, en = DOWNSHIFT[skip]
                    cost = {k: v for k, v in (("gearbox", gb), ("brakes", br), ("engine", en)) if v}
                else:
                    cost = {"all": skip}
            out.append(dict(g=g, cost=cost, range=list(GEAR_RANGE[g])))
        return out

    def _offer_gears(self, c):
        self.phase = "gear"
        ch = self.gear_choices(c)
        pick = c.gear if any(x["g"] == c.gear for x in ch) else ch[-1]["g"]
        self.pending = dict(pid=c.pid, phase="gear", choices=ch, selected=pick)
        if self.drs_on:
            ok = self.drs_check(c)
            self.pending["drs"] = dict(available=ok, on=False, bonus=self.drs_bonus(c) if ok else 0,
                                       armed=c.drs_ok, zone=self.t.drs_zone(c.space) if c.space else None)

    def select_gear(self, pid, g):
        c = self.current()
        if self.phase != "gear" or not c or c.pid != pid:
            return
        if any(x["g"] == g for x in self.pending["choices"]):
            self.pending["selected"] = g

    def start_roll(self, pid, entropy=""):
        c = self.current()
        if self.phase != "start" or c.pid != pid:
            return
        r = roll_black(entropy)
        great = 20 if self.adv else 17
        c.started = True
        if r == 1:
            c.force_first = True
            c.started = False        # next round: off in 1st without rolling the black die
            c.gear = 0
            self.ev("start_roll", pid=pid, roll=r, result="stall")
            return self._next_turn()
        c.gear = 1
        if r >= great:
            self.ev("start_roll", pid=pid, roll=r, result="great")
            self._present_moves(c, 4, great_start=True)
        else:
            self.ev("start_roll", pid=pid, roll=r, result="normal")
            self.phase = "roll"
            self.pending = dict(pid=pid, phase="roll", gear=1)

    def roll(self, pid, entropy="", gear=None):
        """gear die (from the gear phase, or the roll phase after a normal start)"""
        c = self.current()
        if not c or c.pid != pid or self.phase not in ("gear", "roll"):
            return
        if self.phase == "gear":
            g = gear if gear is not None else self.pending["selected"]
            ch = {x["g"]: x for x in self.pending["choices"]}
            if g not in ch:
                return
            old = c.gear
            c.gear = g
            c.force_first = False
            c.max_gear_next = 6
            self.ev("gear", pid=pid, gear=g, old=old)
            for part, n in ch[g]["cost"].items():
                if self.lose(c, part, n, "downshift"):
                    return self._next_turn()
        drs = self.pending.get("drs") if self.pending else None
        bonus = drs["bonus"] if drs and drs.get("available") and drs.get("on") else 0
        g = c.gear
        n = roll_gear(g, entropy)
        self.ev("roll", pid=pid, gear=g, roll=n, drs=bonus)
        c.last_roll = n
        c.engine_strain = (g == 5 and n == 20) or (g == 6 and n == 30)
        if c.in_box:
            c.in_box_leaving = True
        self._present_moves(c, n + bonus)

    # ------------------------------------------------------------------ movement
    def pit_ok(self, c):
        return 1 <= c.crossings < self.laps and c.pits_used < self.max_pits

    def explore(self, c, N, start=None, allow_pit=True, slip=False):
        """every space the car can reach with exactly 0..N spaces, best path to each"""
        occ = self.occupied(exclude=c.pid)
        start = start or (self.t.boxes[c.box]["space"] if c.in_box else c.space)
        pit_ok = allow_pit and self.pit_ok(c) and not c.in_box and not self.t.sp[start].get("pit")
        frontier = {(start, 0, 0, False): [start]}
        reach = {start: dict(steps=0, path=[start])}
        pit_res = None
        for j in range(1, N + 1):
            new = {}
            for (s, ch, left, ot), path in frontier.items():
                S = self.t.sp[s]
                for n in S["next"]:
                    if n in occ:
                        continue
                    T = self.t.sp[n]
                    diag = T["lane"] != S["lane"]
                    if T.get("pit") and not S.get("pit"):
                        if not pit_ok:
                            continue
                        p2 = path + [n]
                        if pit_res is None or self._path_score(c, p2) < self._path_score(c, pit_res["path"]):
                            pit_res = dict(steps=j, path=p2)
                        continue
                    if S["corner"] is not None and T["corner"] != S["corner"] and diag:
                        continue     # leaving a corner: stay in the lane
                    ch2, left2, ot2 = ch, left, ot
                    if diag and S["corner"] is None and T["corner"] is None:
                        if S["next"][0] in occ:
                            ot2 = True
                        ch2 += 1
                        if ch2 > 2:
                            continue
                        left2 |= 1 << (S["lane"] + 1)
                        if (left2 >> (T["lane"] + 1)) & 1 and not ot2:
                            continue     # no zig-zag back into a lane unless overtaking
                    key = (n, ch2, left2, ot2)
                    p2 = path + [n]
                    if key not in new or self._path_score(c, p2) < self._path_score(c, new[key]):
                        new[key] = p2
            frontier = new
            for (n, *_), p in frontier.items():
                if n not in reach or self._path_score(c, p) < self._path_score(c, reach[n]["path"]):
                    reach[n] = dict(steps=j, path=p)
            if not frontier:
                break
        return reach, pit_res

    # ------------------------------------------------------------------ tap-your-own-route
    def _route_start(self, c):
        return self.t.boxes[c.box]["space"] if c.in_box else c.space

    def route_walk(self, c, path):
        """replay a hand-built route with exactly the rules explore() uses.
        Returns (ok, state) where state says what the next step may be."""
        occ = self.occupied(exclude=c.pid)
        if not path or path[0] != self._route_start(c):
            return False, None
        great = bool(self.pending.get("great_start"))
        pit_ok = (not great) and self.phase == "move" and self.pit_ok(c) and not c.in_box and not self.t.sp[path[0]].get("pit")
        ch, left, ot, pit = 0, 0, False, False
        for i in range(1, len(path)):
            a, b = path[i - 1], path[i]
            if pit or b not in self.t.sp or a not in self.t.sp:
                return False, None
            S, T = self.t.sp[a], self.t.sp[b]
            if b not in S["next"] or b in occ:
                return False, None
            diag = T["lane"] != S["lane"]
            if T.get("pit") and not S.get("pit"):
                if not pit_ok:
                    return False, None
                pit = True
                continue
            if S["corner"] is not None and T["corner"] != S["corner"] and diag:
                return False, None
            if diag and S["corner"] is None and T["corner"] is None:
                if S["next"][0] in occ:
                    ot = True
                ch += 1
                if ch > 2:
                    return False, None
                left |= 1 << (S["lane"] + 1)
                if (left >> (T["lane"] + 1)) & 1 and not ot:
                    return False, None
        return True, dict(ch=ch, left=left, ot=ot, pit=pit, pit_ok=pit_ok, occ=occ)

    def route_next(self, c, path):
        """the spaces the next tap may go to"""
        if self.phase not in ("move", "slip"):
            return []
        N = self.pending.get("roll", 0)
        ok, st = self.route_walk(c, path)
        if not ok or st["pit"] or len(path) - 1 >= N:
            return []
        if self.eval_path(c, path)["finish_at"] is not None:
            return []
        out = []
        for n in self.t.sp[path[-1]]["next"]:
            ok2, _ = self.route_walk(c, path + [n])
            if ok2:
                out.append(n)
        return out

    def route_option(self, c, path):
        """the option a finished hand-built route makes (same shape as _present_moves), or None if not allowed"""
        ok, st = self.route_walk(c, path)
        if not ok:
            return None
        N = self.pending.get("roll", 0)
        steps = len(path) - 1
        if steps > N:
            return None
        slip = self.phase == "slip"
        if slip and steps == 0:
            return None
        opts = self.pending.get("options") or []
        full = any(o["steps"] == N and o["to"] != "PIT" for o in opts)
        if st["pit"]:
            ev = self.eval_path(c, path)
            return dict(to="PIT", steps=steps, path=path, brake={}, penalty=ev["penalty"], elim=ev["elim"],
                        debris=ev["debris"], spin=False, over=ev["over"], corner_entry=False, finish=False)
        if self.pending.get("great_start") and steps != N and full:
            return None
        ev = self.eval_path(c, path)
        rem = N - steps
        if ev["finish_at"] is not None:
            rem = 0
        cost = self.brake_cost(c, rem)
        if rem and full and not slip and (cost is None or not self._affordable(c, cost)):
            return None
        elim = ev["elim"]
        if rem and (cost is None or not self._affordable(c, cost)):
            elim = True
        if not self.adv and not elim and (cost or {}).get("all", 0) + ev["penalty"] >= c.wp["all"]:
            elim = True
        return dict(to=path[-1], steps=steps, path=path, brake=cost or {}, penalty=ev["penalty"], elim=elim,
                    debris=ev["debris"], spin=ev["spin"], over=ev["over"], corner_entry=self._enters_corner(path),
                    finish=ev["finish_at"] is not None, collide=self._collision_count(c, path[-1], path))

    def choose_path(self, pid, path):
        c = self.current()
        if not c or c.pid != pid or self.phase not in ("move", "slip") or not isinstance(path, list):
            return False
        path = [str(x) for x in path[:40]]
        o = self.route_option(c, path)
        if not o:
            return False
        self._apply_move(c, o, slip=self.phase == "slip")
        return True

    def _path_score(self, c, path):
        r = self.eval_path(c, path)
        return (1 if r["elim"] else 0, r["penalty"], r["debris"])

    def eval_path(self, c, path):
        """what driving this path does: overshoot penalties, elimination, laps, debris"""
        sp = self.t.sp
        stop_corner, cstops = c.stop_corner, c.cstops
        start_corner = sp[path[0]]["corner"]
        if start_corner != stop_corner:
            stop_corner, cstops = start_corner, 0
        penalty, elim, debris, crossings = 0, False, 0, 0
        left_corner = False
        over = []          # (corner, spaces overshot)
        finish_at = None
        for i in range(1, len(path)):
            a, b = sp[path[i - 1]], sp[path[i]]
            if b["prog"] + 0.5 < a["prog"]:
                crossings += 1
                if c.crossings + crossings >= self.laps + 1 and finish_at is None:
                    finish_at = i
            if path[i] in self.debris:
                debris += 1
            if a["corner"] is not None and b["corner"] != a["corner"]:
                k = a["corner"]
                left_corner = True
                need = self.t.corner_req(k)
                have = cstops if stop_corner == k else 0
                if have < need:
                    o = len(path) - i
                    over.append((k, o))
                    if (need == 2 and have == 0) or (need == 3 and have <= 1):
                        elim = True
                stop_corner, cstops = None, 0
        end_c = sp[path[-1]]["corner"]
        stop_counts = end_c is not None and not (over and end_c != start_corner)
        # overshoot cost
        tires = c.wp.get("tires", 0)
        spin = False
        for k, o in over:
            if self.adv:
                if tires <= 0:
                    if o > 1:
                        elim = True
                    else:
                        spin = True
                else:
                    tires -= o
                    if tires < 0:
                        elim = True
                    elif tires == 0:
                        spin = True
            penalty += o
        if not self.adv and penalty >= c.wp["all"]:
            elim = True
        return dict(penalty=penalty, over=over, elim=elim, debris=debris, crossings=crossings,
                    stop_counts=stop_counts, spin=spin, finish_at=finish_at)

    def brake_cost(self, c, remaining):
        """WP to stop `remaining` spaces short; None if the car can't afford it"""
        if remaining <= 0:
            return {}
        if not self.adv:
            return {"all": remaining}
        if remaining >= 7:
            return None
        b, t = BRAKE_TABLE[remaining]
        return {"brakes": b, "tires": t}

    def _affordable(self, c, cost):
        if not self.adv:
            return c.wp["all"] > cost.get("all", 0)
        return c.wp["brakes"] >= cost.get("brakes", 0) and c.wp["tires"] >= cost.get("tires", 0)

    def _present_moves(self, c, N, great_start=False, slip=False):
        reach, pit = self.explore(c, N, allow_pit=not great_start, slip=slip)
        opts = []
        full = [s for s, r in reach.items() if r["steps"] == N]
        for s, r in reach.items():
            if slip and r["steps"] == 0:
                continue       # staying put is "No slipstream"
            if great_start and r["steps"] != N and full:
                continue
            ev = self.eval_path(c, r["path"])
            rem = N - r["steps"]
            if ev["finish_at"] is not None:
                rem = 0        # crossing the line ends the move
            cost = self.brake_cost(c, rem)
            if rem and full and not slip:
                if cost is None or not self._affordable(c, cost):
                    continue      # voluntary braking only if the car can pay for it
            elim = ev["elim"]
            if rem and (cost is None or not self._affordable(c, cost)):
                elim = True
            if not self.adv and not elim and (cost or {}).get("all", 0) + ev["penalty"] >= c.wp["all"]:
                elim = True
            opts.append(dict(to=s, steps=r["steps"], path=r["path"], brake=cost or {}, penalty=ev["penalty"],
                             elim=elim, debris=ev["debris"], spin=ev["spin"], over=ev["over"],
                             corner_entry=self._enters_corner(r["path"]), finish=ev["finish_at"] is not None))
        if pit and not great_start:
            ev = self.eval_path(c, pit["path"])
            opts.append(dict(to="PIT", steps=pit["steps"], path=pit["path"], brake={}, penalty=ev["penalty"],
                             elim=ev["elim"], debris=ev["debris"], spin=False, over=ev["over"], corner_entry=False, finish=False))
        if opts and not full and not any(o["to"] == "PIT" for o in opts):
            # blocked: only the furthest reachable spaces are real choices
            best = max(o["steps"] for o in opts)
            opts = [o for o in opts if o["steps"] == best] or opts
        opts.sort(key=lambda o: (-o["steps"], o["elim"], o["penalty"]))
        for o in opts:
            o["collide"] = self._collision_count(c, o["to"], o["path"])
            o["slip"] = self._slip_possible(c, o["to"]) if not o["finish"] else False
        self.phase = "slip" if slip else "move"
        self.pending = dict(pid=c.pid, phase=self.phase, roll=N, options=opts, great_start=great_start)

    def _enters_corner(self, path):
        sp = self.t.sp
        return any(sp[path[i]]["corner"] is not None and sp[path[i]]["corner"] != sp[path[i - 1]]["corner"] for i in range(1, len(path)))

    def neighbours(self, c, space):
        occ = self.occupied(exclude=c.pid)
        s = self.t.sp[space]
        near = set(self.t.side[space]) | set(s["next"])
        return sorted({occ[x] for x in near if x in occ})

    def _collision_count(self, c, to, path):
        if to == "PIT":
            return 0
        return len(self.neighbours(c, to))

    def _slip_possible(self, c, to):
        if not self.adv or to == "PIT" or c.gear < 4:
            return False
        ahead = self.t.sp[to]["next"][0]
        occ = self.occupied(exclude=c.pid)
        if ahead not in occ:
            return False
        other = self.cars[occ[ahead]]
        return other.gear >= 4 and c.gear >= other.gear

    def choose(self, pid, to):
        c = self.current()
        if not c or c.pid != pid or self.phase not in ("move", "slip"):
            return False
        if to == "SKIP" and self.phase == "slip":
            self.ev("slip_no", pid=pid)
            self._after_move(c)
            return True
        opt = next((o for o in self.pending["options"] if o["to"] == to), None)
        if not opt:
            return False
        self._apply_move(c, opt, slip=self.phase == "slip")
        return True

    def _apply_move(self, c, o, slip=False):
        N = self.pending["roll"]
        path = list(o["path"])
        ev = self.eval_path(c, path)
        if ev["finish_at"] is not None:
            path = path[:ev["finish_at"] + 1]
        was_box = c.in_box
        c.in_box = False
        c.spun = False                  # a spun car turns back round when it drives off
        if was_box:
            c.space = path[0]
        self.ev("move", pid=c.pid, path=path, steps=len(path) - 1, roll=N, to=o["to"], slip=slip)
        # brake
        for part, n in (o["brake"] or {}).items():
            if not o["elim"] and self.lose(c, part, n, "brake"):
                return self._next_turn()
        if o["elim"] and not o["penalty"] and not ev["elim"]:
            c.space = path[-1]
            self.eliminate(c, "could not stop"); return self._next_turn()
        # debris on the way (advanced): one black-die roll per dangerous space
        for s in path[1:]:
            if s in self.debris:
                r = roll_black()
                self.ev("debris_roll", pid=c.pid, roll=r, space=s, hit=r <= 4)
                if r <= 4 and self.lose(c, "handling", 1, "debris"):
                    c.space = s
                    return self._next_turn()
        # laps
        c.crossings += ev["crossings"]
        c.drs_ok = False
        # slipstream into a corner costs a brake WP
        if slip and self._enters_corner(path) and self.adv:
            if self.lose(c, "brakes", 1, "slip into corner"):
                return self._next_turn()
        # overshoot
        for k, over in ev["over"]:
            name = self.t.corners[k]["name"]
            if ev["elim"]:
                c.space = path[-1]
                self.ev("overshoot", pid=c.pid, corner=name, n=over, elim=True)
                self.eliminate(c, f"overshot {name}")
                return self._next_turn()
            self.ev("overshoot", pid=c.pid, corner=name, n=over)
            if self.adv:
                if c.wp["tires"] <= 0:
                    pass
                else:
                    c.wp["tires"] -= over
                    self.ev("wear", pid=c.pid, part="tires", n=over, why="overshoot", left=max(0, c.wp["tires"]))
                    c.wp["tires"] = max(0, c.wp["tires"])
            else:
                if self.lose(c, "all", over, "overshoot"):
                    c.space = path[-1]; return self._next_turn()
        if ev["spin"]:
            c.gear, c.force_first, c.spun = 1, True, True
            self.ev("spin", pid=c.pid)
        # pit stop
        if o["to"] == "PIT":
            c.space = path[-2] if len(path) > 1 else path[0]
            return self._pit_stop(c)
        c.space = path[-1]
        # corner stops
        k = self.t.sp[c.space]["corner"]
        if ev["stop_counts"] and k is not None:
            if c.stop_corner == k:
                c.cstops += 1
            else:
                c.stop_corner, c.cstops = k, 1
        elif k is None or k != c.stop_corner:
            c.stop_corner, c.cstops = k, 0
        # finish
        if ev["finish_at"] is not None:
            self.finish_count += 1
            c.status, c.rank = "finished", self.finish_count
            self.ev("finish", pid=c.pid, rank=c.rank)
            return self._after_move(c, finished=True)
        # slipstream (advanced)
        if self._slip_possible(c, c.space) and c.status == "racing" and c.slip_chain < 6:
            c.slip_chain += 1
            self.ev("slip_offer", pid=c.pid)
            self._present_moves(c, 3, slip=True)
            # only full 3-space moves or braked shorter ones
            if not self.pending["options"]:
                return self._after_move(c)
            return
        return self._after_move(c)

    def _after_move(self, c, finished=False):
        # collisions
        if not finished and c.status == "racing":
            others = self.neighbours(c, c.space)
            for opid in others:
                o = self.cars[opid]
                if self.adv:
                    r = roll_black()
                    self.ev("collision_roll", pid=opid, vs=c.pid, roll=r, hit=r == 1)
                    if r == 1:
                        self.lose(o, "body", 1, "collision")
                r = roll_black()
                self.ev("collision_roll", pid=c.pid, vs=opid, roll=r, hit=r == 1)
                if r == 1 and self.lose(c, "body", 1, "collision"):
                    break
                if not self.adv:
                    break       # beginner: one roll
        # engine strain
        if getattr(c, "engine_strain", False):
            c.engine_strain = False
            self.ev("engine_strain", pid=c.pid)
            for o in list(self.active()):
                if o.gear >= 5:
                    r = roll_black()
                    self.ev("engine_roll", pid=o.pid, roll=r, hit=r <= 4)
                    if r <= 4:
                        self.lose(o, "engine" if self.adv else "all", 1, "engine")
        self._next_turn()

    def _pit_stop(self, c):
        c.pits_used += 1
        c.in_box = True
        c.space = self.t.boxes[c.box]["space"]
        c.stop_corner, c.cstops = None, 0
        if not self.adv:
            c.wp = dict(c.wp_start)
            c.max_gear_next = 4
            self.ev("pit", pid=c.pid, result="all WP back")
            return self._after_pit(c)
        c.wp["tires"] = c.wp_start["tires"]
        fixed = self._repairs(c)
        r = roll_black()
        if r <= 10:
            n = math.ceil(r / 2)
            self.ev("pit", pid=c.pid, roll=r, result="quick", spaces=n, fixed=fixed)
            c.gear = 4
            c.max_gear_next = 6
            reach, _ = self.explore(c, n, allow_pit=False)
            far = max(reach.values(), key=lambda x: x["steps"])
            c.in_box = False
            path = far["path"]
            self.ev("move", pid=c.pid, path=path, steps=len(path) - 1, roll=n, to=path[-1], pit_exit=True)
            ev = self.eval_path(c, path)
            c.crossings += ev["crossings"]
            c.space = path[-1]
            return self._after_pit(c)
        c.max_gear_next = 4
        self.ev("pit", pid=c.pid, roll=r, result="slow", fixed=fixed)
        return self._after_pit(c)

    def _after_pit(self, c):
        self._next_turn()

    def _repairs(self, c):
        """spend repair points (team pool, long-race rule) on the most worn parts except tires"""
        fixed = []
        pools = []
        if c.team is not None and c.team in self.team_pool:
            pools.append("team")
        if c.repair > 0:
            pools.append("own")
        for pool in pools:
            while True:
                avail = self.team_pool[c.team] if pool == "team" else c.repair
                worn = sorted((c.wp_start[p] - c.wp[p], p) for p in PARTS if p != "tires" and c.wp[p] < c.wp_start[p])
                if avail <= 0 or not worn:
                    break
                p = worn[-1][1]
                c.wp[p] += 1
                fixed.append(p)
                if pool == "team":
                    self.team_pool[c.team] -= 1
                else:
                    c.repair -= 1
        return fixed

    # ------------------------------------------------------------------ results
    def _finish_race(self):
        self.phase = "done"
        self.pending = None
        out = sorted([c for c in self.cars.values() if c.status == "out"], key=lambda c: -c.out_dist)
        fin = sorted([c for c in self.cars.values() if c.status == "finished"], key=lambda c: c.rank)
        results = [c.pid for c in fin] + [c.pid for c in out]
        teams = {}
        for i, pid in enumerate(results):
            c = self.cars[pid]
            c.place = i + 1
            c.points = TEAM_POINTS[i] if i < len(TEAM_POINTS) else 0
            if c.team is not None:
                teams[c.team] = teams.get(c.team, 0) + c.points
        self.results = results
        self.team_results = sorted(teams.items(), key=lambda kv: -kv[1])
        self.ev("race_over", results=results, teams=self.team_results)

    def remove_player(self, pid):
        c = self.cars.get(pid)
        if c:
            c.bot = True

    # ------------------------------------------------------------------ bot driver (also used when the turn timer runs out)
    def bot_gear(self, c):
        ch = self.pending["choices"]
        space = self.t.boxes[c.box]["space"] if c.in_box else c.space
        sp = self.t.sp[space]
        best = ch[0]["g"]
        k = sp["corner"]
        need = self.t.corner_req(k) if k is not None else 0
        if k is not None and (c.stop_corner != k or c.cstops < need):
            # still need stops here: stay inside the corner
            left = 0
            cur = sp
            while cur["corner"] == k:
                cur = self.t.sp[cur["next"][0]]; left += 1
            have = c.cstops if c.stop_corner == k else 0
            room = left - (need - have)          # leave a space for each stop still to make
        else:
            cur = sp
            while cur["corner"] is not None and cur["corner"] == k:
                cur = self.t.sp[cur["next"][0]]
            room = self._room_after(cur["id"]) + (0 if cur is sp else self._steps_between(space, cur["id"]))
        in_need = k is not None and (c.stop_corner != k or c.cstops < need)
        if in_need:
            fits = [x for x in ch if x["range"][1] <= room and not self._costs_too_much(c, x["cost"])]
            if fits:
                return max(fits, key=lambda x: x["g"])["g"]
        def score(x):
            f = GEAR_DICE[x["g"]]
            mean = sum(f) / len(f)
            over = sum(max(0, v - room) for v in f) / len(f)
            elim_risk = sum(1 for v in f if v > room) / len(f) if need >= 2 and k is not None else 0
            cost = sum(x["cost"].values())
            after = room - mean                       # room left next turn
            nxt_need = next((g for g in range(6, 0, -1) if GEAR_RANGE[g][1] <= max(after, 0)), 1)
            skip = max(0, x["g"] - nxt_need - 1)
            return over * 2.2 + elim_risk * 30 + cost * 2.5 + skip * 1.2 - mean * 0.35
        if self._costs_too_much(c, {}):
            pass
        return min(ch, key=score)["g"]

    def _steps_between(self, a, b):
        n, cur = 0, self.t.sp[a]
        while cur["id"] != b and n < 400:
            cur = self.t.sp[cur["next"][0]]; n += 1
        return n

    def _room_after(self, space):
        """spaces the car can drive from here and still stop inside the next corner"""
        k, n = self.t.next_corner[space]
        if k is None:
            return 30
        cur, m = self.t.sp[space], 0
        while cur["corner"] is None:
            cur = self.t.sp[cur["next"][0]]; m += 1
        inside = 0
        while cur["corner"] == k:
            cur = self.t.sp[cur["next"][0]]; inside += 1
        return m + inside - self.t.corner_req(k) * 2 + 1 if self.t.corner_req(k) > 1 else m + inside - 1

    def _costs_too_much(self, c, cost):
        return any(c.wp.get(p, 0) - n <= (0 if p in ("all", "body", "engine", "handling") else -1) for p, n in cost.items()) or \
            (cost and c.wp.get("all", 99) < 6)

    def bot_choice(self, c):
        opts = self.pending["options"]
        if not opts:
            return "SKIP"
        want_pit = any(o["to"] == "PIT" for o in opts) and self._wants_pit(c)
        seek_pit = (not want_pit and c.space and self.pit_ok(c) and self._wants_pit(c)
                    and self.t.sp[c.space]["prog"] > 0.82)
        def score(o):
            if o["to"] == "PIT":
                return (-1, 0, 0, 0) if want_pit else (2, 0, 0, 0)
            brake = sum(o["brake"].values()) if o["brake"] else 0
            lane_bonus = 0
            if seek_pit:
                lane_bonus = -1.5 if self.t.sp[o["to"]]["lane"] == 1 else 0
            return (1 if o["elim"] else 0, o["penalty"] * 2 + brake + o["debris"] + o["collide"] * 0.3 + lane_bonus, -o["steps"], 0)
        best = min(opts, key=score)
        if self.phase == "slip" and (best["elim"] or best["penalty"] or best["brake"]):
            return "SKIP"
        return best["to"]

    def _wants_pit(self, c):
        if self.adv:
            return c.wp["tires"] <= c.wp_start["tires"] // 2
        return c.wp["all"] <= BEGINNER_WP - 6


def valid_build(b):
    if not isinstance(b, dict):
        return False
    try:
        vals = {p: int(b.get(p, 0)) for p in PARTS}
    except (TypeError, ValueError):
        return False
    return sum(vals.values()) == BUILD_TOTAL and all(BUILD_LIMITS[p][0] <= vals[p] <= BUILD_LIMITS[p][1] for p in PARTS)


def autoplay_step(race):
    """let a bot (or the timer) make the current decision"""
    if race.phase == "intro":
        race.begin()
        return
    c = race.current()
    if race.phase == "grid":
        for pid in sorted(race.grid_tied):
            if race.grid_rolls.get(pid) is None:
                race.grid_roll(pid)
                return
    if not c:
        return
    if race.phase == "start":
        race.start_roll(c.pid)
    elif race.phase == "gear":
        g = race.bot_gear(c)
        race.select_gear(c.pid, g)
        d = race.pending.get("drs")
        if d and d.get("available"):
            space = race.t.boxes[c.box]["space"] if c.in_box else c.space
            if GEAR_RANGE[g][1] + d["bonus"] <= race._room_after(space):
                race.set_drs(c.pid, True)
        race.roll(c.pid)
    elif race.phase == "roll":
        race.roll(c.pid)
    elif race.phase in ("move", "slip"):
        race.choose(c.pid, race.bot_choice(c))
