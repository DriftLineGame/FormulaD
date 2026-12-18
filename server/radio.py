"""
Team radio (optional add-on): preset questions answered from the car's exact situation.
Answers give facts and odds, never orders: the driver still makes the call.
"""
import math
from engine import GEAR_DICE, GEAR_RANGE, PARTS

QUESTIONS = [
    ("gears", "What can each gear do from here?"),
    ("safest", "Which gear has the best odds?"),
    ("corner", "How far to the next corner?"),
    ("stops", "Can I make my stops?"),
    ("car", "How's the car?"),
    ("ahead", "Gap to the car ahead?"),
    ("behind", "Who's behind me?"),
    ("pit", "Should I think about pitting?"),
    ("drs", "DRS status?"),
    ("race", "Race situation?"),
]
QIDS = {q for q, _ in QUESTIONS}
PART_NAME = dict(tires="tires", brakes="brakes", gearbox="gearbox", body="body", engine="engine", handling="road handling", all="WP")


def _outcome(race, c, n):
    """best result a car can get with a roll of n: 'clean', 'wear' or 'out' (with cars where they are now)"""
    reach, pit = race.explore(c, n)
    best = None
    for s, r in reach.items():
        ev = race.eval_path(c, r["path"])
        rem = 0 if ev["finish_at"] is not None else n - r["steps"]
        cost = race.brake_cost(c, rem)
        elim = ev["elim"] or (rem and (cost is None or not race._affordable(c, cost)))
        if not race.adv and not elim and (cost or {}).get("all", 0) + ev["penalty"] >= c.wp["all"]:
            elim = True
        wear = ev["penalty"] + sum((cost or {}).values())
        key = (1 if elim else 0, wear)
        if best is None or key < best:
            best = key
    if pit is not None:
        best = min(best or (1, 99), (0, 0))
    if best is None or best[0]:
        return "out"
    return "wear" if best[1] else "clean"


def gear_odds(race, c):
    out = []
    for ch in race.gear_choices(c):
        g = ch["g"]
        faces = GEAR_DICE[g]
        cache, tally = {}, {"clean": 0, "wear": 0, "out": 0}
        for v in faces:
            if v not in cache:
                cache[v] = _outcome(race, c, v)
            tally[cache[v]] += 1
        n = len(faces)
        out.append(dict(g=g, cost=ch["cost"], clean=round(100 * tally["clean"] / n), wear=round(100 * tally["wear"] / n),
                        out=round(100 * tally["out"] / n), lo=GEAR_RANGE[g][0], hi=GEAR_RANGE[g][1]))
    return out


def _cost_txt(cost):
    return ", ".join(f"-{v} {PART_NAME.get(k, k)}" for k, v in cost.items() if v)


def _next_corner(race, space):
    t = race.t
    sp = t.sp[space]
    if sp["corner"] is not None:
        k = sp["corner"]
        left, cur = 0, sp
        while cur["corner"] == k:
            cur = t.sp[cur["next"][0]]; left += 1
        return k, 0, left
    k, n = t.next_corner[space]
    cur = sp
    for _ in range(n):
        cur = t.sp[cur["next"][0]]
    inside = 0
    while cur["corner"] == k:
        cur = t.sp[cur["next"][0]]; inside += 1
    return k, n, inside


def answer(race, pid, q):
    c = race.cars[pid]
    t = race.t
    if c.status != "racing":
        return ["You're not racing any more. Enjoy the show."]
    space = t.boxes[c.box]["space"] if c.in_box else c.space
    order = race.running()
    pos = order.index(c) + 1 if c in order else len(order)
    lap = max(1, min(race.laps, c.crossings))
    gap = lambda a, b: max(0, round((race.dist(a) - race.dist(b)) * t.lap_spaces))

    if q in ("gears", "safest"):
        odds = gear_odds(race, c)
        if q == "gears":
            lines = [f"From here, with the cars where they are now:"]
            for o in odds:
                extra = f" (shifting down costs {_cost_txt(o['cost'])})" if o["cost"] else ""
                lines.append(f"Gear {o['g']} ({o['lo']}-{o['hi']}): {o['clean']}% clean, {o['wear']}% costs WP, {o['out']}% out{extra}.")
            return lines
        best = max(odds, key=lambda o: (o["clean"] - o["out"] * 2 - (5 if o["cost"] else 0), o["g"]))
        fast = [o for o in odds if o["clean"] >= 80]
        lines = [f"Best odds: gear {best['g']}, {best['clean']}% clean, {best['out']}% out."]
        if fast:
            f = max(fast, key=lambda o: o["g"])
            if f["g"] != best["g"]:
                lines.append(f"Fastest gear that's still 80%+ clean: gear {f['g']} ({f['clean']}%).")
        lines.append("Your call, driver.")
        return lines

    if q == "corner":
        k, n, inside = _next_corner(race, space)
        cn = t.corners[k]
        if n == 0:
            have = c.cstops if c.stop_corner == k else 0
            return [f"You're in {cn['name']}: {have}/{cn['stops']} stops made.", f"{inside} spaces left in this lane before the exit."]
        lane_counts = []
        for L in (-1, 0, 1):
            pass
        return [f"{n} spaces to {cn['name']} in your lane.", f"It needs {cn['stops']} stop{'s' if cn['stops'] > 1 else ''}; your lane has about {inside} spaces inside it.",
                f"To stop inside it this move you need {n + 1} to {n + inside}."]

    if q == "stops":
        k, n, inside = _next_corner(race, space)
        cn = t.corners[k]
        have = c.cstops if (c.stop_corner == k and n == 0) else 0
        need = cn["stops"] - have
        if need <= 0:
            return [f"Stops done in {cn['name']}. You're free to drive out."]
        lines = [f"{cn['name']}: {need} more stop{'s' if need > 1 else ''} needed."]
        if n == 0:
            lines.append(f"{inside} spaces left in your lane. Each move must end inside the corner.")
            fits = [g for g, (lo, hi) in GEAR_RANGE.items() if hi <= inside - (need - 1)]
        else:
            lines.append(f"{n} spaces to the entry, about {inside} inside.")
            fits = [g for g, (lo, hi) in GEAR_RANGE.items() if lo > n and hi <= n + inside - (need - 1)]
        lines.append(f"Gears whose whole range lands inside: {', '.join(map(str, fits)) or 'none'}.")
        if cn["stops"] >= 2:
            lines.append("Careful: overshooting with too few stops here puts you out.")
        return lines

    if q == "car":
        if not race.adv:
            return [f"{c.wp['all']} of {c.wp_start['all']} WP left."]
        lines = []
        for p in PARTS:
            v, m = max(0, c.wp[p]), c.wp_start[p]
            warn = " (last one!)" if v == 1 and p in ("body", "engine", "handling") else (" (none left)" if v <= 0 else "")
            lines.append(f"{PART_NAME[p].capitalize()}: {v}/{m}{warn}")
        return lines

    if q == "ahead":
        a = race.car_ahead(c)
        if not a:
            return ["Nobody ahead. You're leading the race."]
        if a.status == "finished":
            return [f"{a.name} has already finished."]
        g = gap(a, c)
        lines = [f"{a.name} is {g} space{'s' if g != 1 else ''} ahead, in gear {a.gear}."]
        if race.adv and c.gear >= 4:
            lines.append("Finish directly behind them in 4th or higher, at their gear or more, for a slipstream.")
        return lines

    if q == "behind":
        idx = order.index(c)
        if idx + 1 >= len(order):
            return ["Nobody behind you. You're last on the road."]
        b = order[idx + 1]
        g = gap(c, b)
        return [f"{b.name} is {g} space{'s' if g != 1 else ''} behind, in gear {b.gear}."]

    if q == "pit":
        lines = [f"Lap {lap} of {race.laps}. Pit stops used {c.pits_used}/{race.max_pits}."]
        if race.max_pits <= c.pits_used or race.laps <= 1:
            return lines + ["No pit stops left in this race."]
        if race.adv:
            lines.append(f"Tires {max(0, c.wp['tires'])}/{c.wp_start['tires']}. A stop refills tires, then the crew roll: 1-10 quick, 11-20 you wait a round.")
        else:
            lines.append(f"{c.wp['all']}/{c.wp_start['all']} WP. A stop gives all WP back; you leave next turn in 4th or lower.")
        if c.crossings < 1:
            lines.append("The pit lane opens from the end of lap 1.")
        else:
            lines.append("Pit entry is the right lane, first space after Anthony Noghes.")
        return lines

    if q == "drs":
        if not race.drs_on:
            return ["DRS isn't on in this race."]
        if not race.car_ahead(c):
            return ["You're leading, so no DRS for you."]
        z = t.drs_zone(space) if space else None
        if z is not None and race.drs_check(c):
            lines = [f"DRS is available right now: flip the switch for +{race.drs_bonus(c)} spaces."]
        else:
            lines = [f"Start your move inside a DRS zone (tunnel straight or start straight) with anyone ahead of you, and you get +{race.drs_bonus(c)} spaces."]
        if c.wp_start.get("body", 3) > c.wp.get("body", 3):
            lines.append(f"Body damage costs you {c.wp_start['body'] - c.wp['body']} of the 3 DRS spaces.")
        if z is not None:
            lines.append("You're in a DRS zone right now.")
        return lines

    if q == "race":
        lead = order[0]
        lines = [f"P{pos} of {len(order)}, lap {lap} of {race.laps}."]
        if lead is not c and lead.status == "racing":
            lines.append(f"Leader {lead.name} is {gap(lead, c)} spaces up the road.")
        out = [x.name for x in race.cars.values() if x.status == "out"]
        if out:
            lines.append(f"Out of the race: {', '.join(out)}.")
        return lines
    return ["Say again?"]
