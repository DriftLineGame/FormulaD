"""The host's live voice. Runs on this computer for free: names, answers and anything players write are read out loud.
First start downloads the voice model once (about 120 MB). If anything is missing, the game simply plays with the recorded lines only."""
import asyncio, io, os, re, subprocess, sys, threading, time, urllib.request, wave

# Monty Kazoo's voice: a bright voice pushed 1.5x away from a calm one, which makes the pitch jump around like a real game show host
PUSH, SPEED = 1.5, 1.05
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
        a, sr = ENGINE.create(speakable(text), voice=STYLE, speed=SPEED, lang="en-us")
        import numpy as np
        a = np.clip(a / max(.05, float(np.abs(a).max())) * .92, -1, 1)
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
