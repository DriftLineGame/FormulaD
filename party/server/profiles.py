"""Saved player profiles: a random key on each phone -> name, XP, level and lifetime stats. Kept in data/profiles.json (never uploaded)."""
import hashlib, json, os, re, time
DIR = os.environ.get("PARTY_DATA") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
FILE = os.path.join(DIR, "profiles.json")
TITLES = [(1, "Rookie"), (3, "Regular"), (5, "Party Starter"), (8, "Crowd Pleaser"), (12, "Show Stopper"), (16, "Headliner"), (20, "Superstar"), (30, "Icon"), (40, "Legend")]
try:
    DB = json.load(open(FILE, encoding="utf-8"))
except (OSError, ValueError):
    DB = {}
_dirty = False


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


def finish_game(k, points, won, bulls=0):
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
    _dirty = False
