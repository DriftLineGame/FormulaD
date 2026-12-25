"""Saved player profiles: a random key on each phone -> name, XP, level and lifetime stats. Kept in data/profiles.json (never uploaded)."""
import hashlib, json, os, re, time
DIR = os.environ.get("PARTY_DATA") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
FILE = os.path.join(DIR, "profiles.json")
TITLES = [(1, "Rookie"), (3, "Regular"), (5, "Party Starter"), (8, "Crowd Pleaser"), (12, "Show Stopper"), (16, "Headliner"), (20, "Superstar"), (30, "Icon"), (40, "Legend")]
try:
    DB = json.load(open(FILE, encoding="utf-8"))
except (OSError, ValueError):
    DB = {}
META = os.path.join(DIR, "records.json")            # who beats who, and names hidden from the leaderboard
try:
    REC = json.load(open(META, encoding="utf-8"))
except (OSError, ValueError):
    REC = {}
REC.setdefault("vs", {})
REC.setdefault("hidden", [])
_dirty = False
_champ = None


def key(dev):
    dev = str(dev or "")
    return hashlib.sha256(dev.encode()).hexdigest()[:24] if re.fullmatch(r"[a-zA-Z0-9-]{16,64}", dev) else None


def get(k, name=None):
    global _dirty
    if not k:
        return None
    p = DB.get(k)
    if not p:
        p = DB[k] = dict(name=name or "", xp=0, games=0, wins=0, best=0, bulls=0, since=int(time.time()))
        _dirty = True
    if name and p["name"] != name:
        p["name"] = name
        _dirty = True
    return p


def level(xp):
    """-> (level, xp into this level, xp needed for the next)"""
    n, need = 1, 200
    while xp >= need:
        xp -= need
        n += 1
        need = 150 + 50 * n
    return n, xp, need


def title(lv):
    return [t for n, t in TITLES if lv >= n][-1]


def card(k):
    p = DB.get(k) if k else None
    if not p:
        return None
    lv, into, need = level(p["xp"])
    return dict(xp=p["xp"], lv=lv, into=into, need=need, title=title(lv), games=p["games"], wins=p["wins"], best=p["best"], bulls=p.get("bulls", 0))


def finish_game(k, points, won, bulls=0, game=None):
    """-> (xp gained, level before, level after)"""
    global _dirty
    p = DB.get(k) if k else None
    if not p:
        return None
    a = level(p["xp"])[0]
    gain = 60 + min(200, max(0, points) // 10) + (100 if won else 0)
    p["xp"] += gain
    p["games"] += 1
    p["wins"] += 1 if won else 0
    p["best"] = max(p["best"], points)
    p["bulls"] = p.get("bulls", 0) + bulls
    p["seen"] = int(time.time())
    p["pts"] = p.get("pts", 0) + max(0, points)
    if game:
        n, w, b = p.setdefault("by", {}).get(game, (0, 0, 0))
        p["by"][game] = [n + 1, w + (1 if won else 0), max(b, points)]
    _dirty = True
    return gain, a, level(p["xp"])[0]


def save():
    global _dirty
    if not _dirty:
        return
    os.makedirs(DIR, exist_ok=True)
    with open(FILE + ".tmp", "w", encoding="utf-8") as f:
        json.dump(DB, f, ensure_ascii=False)
    os.replace(FILE + ".tmp", FILE)
    with open(META + ".tmp", "w", encoding="utf-8") as f:
        json.dump(REC, f, ensure_ascii=False)
    os.replace(META + ".tmp", META)
    _dirty = False


# ---------------------------------------------------------------- the all-time leaderboard
def who(k):
    return " ".join(str((DB.get(k) or {}).get("name") or "").split()).casefold()


def rivals(scores):
    """after every game: who finished ahead of who. Kept by name, so a new phone doesn't start from zero."""
    global _dirty, _champ
    _champ = None
    l = [(who(k), n) for k, n in scores if who(k)]
    REC["hidden"] = [n for n in REC["hidden"] if n not in {a for a, _ in l}]         # playing again brings a hidden name back
    for i, (a, x) in enumerate(l):
        for b, y in l[i + 1:]:
            if a != b and x != y:
                p, q = sorted((a, b))
                r = REC["vs"].setdefault(p + "|" + q, [0, 0])
                r[0 if (x > y) == (a == p) else 1] += 1
                _dirty = True


def people():
    """one line per name: somebody with two phones still counts once"""
    out = {}
    for k, p in DB.items():
        n = who(k)
        if not n or n in REC["hidden"] or not p.get("games"):
            continue
        o = out.setdefault(n, dict(name=p["name"], games=0, wins=0, best=0, xp=0, pts=0, by={}, seen=0))
        if p.get("seen", 0) >= o["seen"]:
            o["name"], o["seen"] = p["name"], p.get("seen", 0)
        for f in ("games", "wins", "xp", "pts"):
            o[f] += p.get(f, 0)
        o["best"] = max(o["best"], p.get("best", 0))
        for g, (a, w, b) in p.get("by", {}).items():
            q = o["by"].get(g, [0, 0, 0])
            o["by"][g] = [q[0] + a, q[1] + w, max(q[2], b)]
    return out


def ranked(P):
    return sorted(P, key=lambda n: (-P[n]["wins"], -P[n]["wins"] / max(1, P[n]["games"]), -P[n]["best"], n))


def is_champ(k):
    global _champ
    if not k:
        return False
    if _champ is None:
        P = people()
        r = ranked(P)
        _champ = r[0] if r and P[r[0]]["wins"] and (len(r) == 1 or P[r[0]]["wins"] > P[r[1]]["wins"]) else ""
    return bool(_champ) and who(k) == _champ


def board():
    P = people()
    rows = []
    for n in ranked(P)[:12]:
        p = P[n]
        fav = max(p["by"].items(), key=lambda x: (x[1][1], x[1][0]), default=None)
        lv = level(p["xp"])[0]
        rows.append(dict(name=p["name"], wins=p["wins"], games=p["games"], best=p["best"], lv=lv, title=title(lv), fav=fav[0] if fav and fav[1][1] else None))
    vs = []
    for k, (a, b) in REC["vs"].items():
        x, y = k.split("|", 1)
        if x in P and y in P and a + b >= 3:
            vs.append((min(a, b) * 2 + (a + b) * .5, dict(a=P[x]["name"], b=P[y]["name"], x=a, y=b)))
    vs.sort(key=lambda q: -q[0])
    rec = {}
    for n, p in P.items():
        for g, (_, _, b) in p["by"].items():
            if b > rec.get(g, dict(best=0))["best"]:
                rec[g] = dict(best=b, name=p["name"])
    return dict(rows=rows, vs=[q[1] for q in vs[:3]], rec=rec, crown=bool(rows) and rows[0]["wins"] > 0 and (len(rows) == 1 or rows[0]["wins"] > rows[1]["wins"]))


def hide(name):
    global _dirty, _champ
    n = " ".join(name.split()).casefold()
    if n and n not in REC["hidden"]:
        REC["hidden"].append(n)
        _dirty, _champ = True, None
        save()
