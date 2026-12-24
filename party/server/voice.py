"""The host's live voice. Runs on this computer for free: names, answers and anything players write are read out loud.
First start downloads the voice model once (about 120 MB). If anything is missing, the game simply plays with the recorded lines only."""
import asyncio, io, os, re, subprocess, sys, threading, time, urllib.request, wave

# Monty Kazoo's voice: a bright voice pushed 1.5x away from a calm one, which makes the pitch jump around like a real game show host
PUSH, SPEED = 1.3, .95
LOUD = {"ARE", "YOU", "AND", "IS", "ONE", "NOT", "OUT", "ALL", "THE", "HAD", "SO", "TOO", "MY", "NO", "YES", "GO", "NOW"}
HERE = os.path.dirname(os.path.abspath(__file__))
DIR = os.path.join(os.environ.get("PARTY_DATA") or os.path.join(HERE, "data"), "voice")
BASE = "https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/"
FILES = [("kokoro-v1.0.int8.onnx", 92361271), ("voices-v1.0.bin", 28214398)]
ENGINE, STYLE, STATE, CACHE, LOCK = None, None, "off", {}, threading.Lock()


def key(s):
    """same little hash as the TV page, so both agree on file names"""
    h = 2166136261
    for b in s.encode("utf-8"):
        h = ((h ^ b) * 16777619) & 0xffffffff
    return f"{h:08x}{len(s.encode('utf-8')) & 0xfff:03x}"


def style(k, push=PUSH):
    import numpy as np
    return (k.get_voice_style("am_fenrir") * push - k.get_voice_style("am_michael") * (push - 1)).astype(np.float32)


def speakable(s):
    s = re.sub(r"_{2,}", " blank ", s)
    s = re.sub(r"[^\w\s.,!?'’:;%$&()\-é/]", " ", s)
    s = s.replace("SCODE", "Ess Code").replace("’", "'").replace("LJ", "L J").replace("T. rex", "T rex")
    s = re.sub(r"\b[A-Z]{2,}\b", lambda m: m[0].lower() if m[0] in LOUD or len(m[0]) > 3 else m[0], s)      # shouting is for the eyes: capitals get spelled out otherwise
    return re.sub(r"\s+", " ", s).strip()[:260]


# ---- timing: every phrase is performed on its own, so commas, full stops and punchlines can be heard
PAUSE = {",": .2, ";": .28, ":": .3, ".": .44, "!": .36, "?": .46, "…": .62}
ABBR = re.compile(r"(?:\b(?:St|Mr|Mrs|Ms|Dr|vs|Mt)|\b[A-Za-z])$")


def phrases(text):
    """[(words, mark)]: cuts at , ; : . ! ? and ... but not inside 4,514 or 2.5 or St. Lucia"""
    out, cur, text = [], "", re.sub(r"\.{2,}", "…", text)
    for m in re.finditer(r"([^,;:.!?…]*)([,;:.!?…]*)", text):
        cur += m[1]
        if not m[2]:
            continue
        nxt = text[m.end():m.end() + 1]
        if (nxt and nxt not in " \"'") or (m[2] == "." and nxt and ABBR.search(cur) and not re.search(r"\bI$", cur)):
            cur += m[2]
            continue
        mark = next((c for c in "…?!.;:," if c in m[2]), ",")
        if re.search(r"\w", cur):
            out.append((cur.strip(" \"'"), mark))
        cur = ""
    if re.search(r"\w", cur):
        out.append((cur.strip(), "."))
    return out


def perform(k, text):
    """Monty's delivery: quick and bright when he shouts, slow and flat when he's deadpan, and a beat before the punchline"""
    import numpy as np
    ps, parts, sr = phrases(speakable(text)), [], 24000
    ends = [i for i, (_, m) in enumerate(ps) if m in ".!?…"]
    last = (ends[-2] + 1) if len(ends) > 1 else 0                     # where the final sentence starts
    turn = 0
    for i, (w, mark) in enumerate(ps):
        end = next((m for _, m in ps[i:] if m in ".!?…"), ".")        # how this whole sentence finishes
        n = len(w.split())
        push, sp, vol = {"!": ((1.5, .97, 1.0), (1.2, .92, .9))[turn % 2], "?": (1.45, .93, .95), ".": (1.0, .88, .8), "…": (1.05, .84, .8)}[end]
        if n <= 2:
            sp *= .9
            push = min(push, 1.25)                                # one-word shouts: clear beats wild
        elif n > 11:
            sp *= 1.05
        if last and i >= last:
            sp *= .97
        a, sr = k.create(w + ("..." if mark == "…" else mark), voice=style(k, push), speed=sp, lang="en-us")
        a = np.asarray(a, dtype=np.float32)
        h = sr // 100
        e = np.array([np.sqrt((a[j:j + h] ** 2).mean()) for j in range(0, max(1, len(a) - h), h)])
        on = np.where(e > e.max() * .018)[0]
        if len(on):
            a = a[max(0, on[0] - 1) * h:(on[-1] + 4) * h].copy()
        f = min(len(a) // 4, sr // 90)
        a[:f] *= np.linspace(0, 1, f); a[-f:] *= np.linspace(1, 0, f)
        loud = np.sqrt((a[np.abs(a) > .01] ** 2).mean()) if (np.abs(a) > .01).any() else .1
        parts.append(a * min(3, .11 / max(loud, .01)) * vol)
        if i < len(ps) - 1:
            gap = PAUSE[mark]
            if mark == "," and (n <= 2 or len(ps[i + 1][0].split()) <= 1):
                gap = .14                                             # "Oh, Dad" is one breath
            if last and i + 1 == last:
                gap += .2                                             # wait for it
            parts.append(np.zeros(int(gap * sr), dtype=np.float32))
        if mark in ".!?…":
            turn += 1
    if not parts:
        return np.zeros(2400, dtype=np.float32), sr
    a = np.concatenate(parts)
    return np.clip(a / max(.05, float(np.abs(a).max())) * .92, -1, 1), sr


def boot(log=print):
    threading.Thread(target=_boot, args=(log,), daemon=True).start()


def _boot(log):
    global ENGINE, STYLE, STATE
    try:
        STATE = "loading"
        os.makedirs(DIR, exist_ok=True)
        for f, size in FILES:
            p = os.path.join(DIR, f)
            if not (os.path.exists(p) and os.path.getsize(p) == size):
                log(f"Host voice: downloading {f} ({size // 1000000} MB, one time only)…")
                urllib.request.urlretrieve(BASE + f, p + ".part")
                if os.path.getsize(p + ".part") != size:
                    raise RuntimeError("the download was cut short")
                os.replace(p + ".part", p)
        try:
            import kokoro_onnx  # noqa: F401
        except ImportError:
            log("Host voice: installing the voice engine (one time only, a minute or two)…")
            subprocess.run([sys.executable, "-m", "pip", "install", "-q", "kokoro-onnx"], check=True, timeout=900)
        from kokoro_onnx import Kokoro
        e = Kokoro(os.path.join(DIR, FILES[0][0]), os.path.join(DIR, FILES[1][0]))
        t = time.time()
        STYLE = style(e)
        a, sr = e.create("Welcome to the party.", voice=STYLE, speed=SPEED)
        ENGINE, STATE = e, "ready"
        log(f"Host voice: ready ({(time.time() - t) / (len(a) / sr):.1f}x). The host can say names and answers.")
    except Exception as x:
        STATE = "off"
        log(f"Host voice: live speech is off ({x!r}). Recorded lines still play.")


def make(text, stale=None):
    k = key(text)
    if k in CACHE:
        return CACHE[k]
    with LOCK:
        if k in CACHE:
            return CACHE[k]
        if stale and stale():                  # the show has moved on: don't waste time on an old joke
            return None
        a, sr = perform(ENGINE, text)
        b = io.BytesIO()
        with wave.open(b, "wb") as w:
            w.setnchannels(1); w.setsampwidth(2); w.setframerate(sr); w.writeframes((a * 32767).astype("<i2").tobytes())
        if len(CACHE) > 300:
            CACHE.pop(next(iter(CACHE)))
        CACHE[k] = b.getvalue()
        return CACHE[k]


async def say(text, stale=None):
    if STATE != "ready" or not speakable(text):
        return None
    try:
        return await asyncio.wait_for(asyncio.get_running_loop().run_in_executor(None, make, text, stale), 20)
    except Exception:
        return None
