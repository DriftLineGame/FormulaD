"""Bakes the host's voice: every fixed line and prompt becomes a small audio file in party/voice/. Run: python bake_voice.py model.onnx voices.bin
Free, offline voice: Kokoro (Apache 2.0). Only new or changed lines are made again."""
import json, os, re, subprocess, sys
HERE = os.path.dirname(os.path.abspath(__file__)); P = os.path.join(HERE, ".."); V = os.path.join(P, "voice"); sys.path.insert(0, os.path.join(P, "server"))
from voice import key, speakable, style, SPEED
def best(k, t):
    """Monty's own lines get two takes, and the one with the most life in it wins (needs praat-parselmouth)"""
    import numpy as np, parselmouth
    out = []
    for push, sp in ((1.45, 1.04), (1.75, 1.05)):
        a, sr = k.create(speakable(t), voice=style(k, push), speed=sp, lang="en-us"); f = parselmouth.Sound(a.astype(float), sr).to_pitch(.01, 75, 420).selected_array["frequency"]; f = f[f > 0]
        out.append((float((12 * np.log2(f / np.median(f))).clip(-14, 14).std()) if len(f) else 0, a, sr))
    return max(out, key=lambda x: x[0])[1:]
def lines():
    import prompts, prompts2, prompts3, prompts6
    for v in json.load(open(os.path.join(V, "lines.json"), encoding="utf-8")).values(): yield from v
    yield "Scale It 2.0!"
    for r in ("The whole world", "Africa", "Asia", "Europe", "North America", "South America", "Oceania"): yield r + " it is!"
    for c in json.load(open(os.path.join(P, "countries.json"), encoding="utf-8")): yield f"How big is {'the ' if c['the'] else ''}{c['name']}?"
    for a, v in prompts6.AN.items():
        for x in v: yield {"hand": "Raise your hand if ", "point": "Point at the person who ", "count": "Hold up fingers for ", "face": "Make the face you'd make when "}[a] + x + "."
    yield from prompts6.PL_Q
    yield from prompts.MLT
    yield from prompts3.HOT
    for x in prompts2.FIB: yield x[0]
    yield from prompts.QUIPS
    yield from prompts.FINAL_QUIPS
if __name__ == "__main__":
    import numpy as np
    from kokoro_onnx import Kokoro
    k = Kokoro(sys.argv[1], sys.argv[2]); n = 0; todo = list(dict.fromkeys(lines())); show = {x for v in json.load(open(os.path.join(V, "lines.json"), encoding="utf-8")).values() for x in v}; part, of = (int(sys.argv[3]), int(sys.argv[4])) if len(sys.argv) > 4 else (0, 1)
    for i, t in enumerate(todo):
        f = os.path.join(V, key(t) + ".ogg")
        if i % of != part or os.path.exists(f): continue
        a, sr = best(k, t) if t in show else k.create(speakable(t), voice=style(k), speed=SPEED, lang="en-us"); a = np.clip(a / max(.05, np.abs(a).max()) * .92, -1, 1)
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "f32le", "-ar", str(sr), "-ac", "1", "-i", "-", "-c:a", "libopus", "-b:a", "28k", "-application", "voip", f + ".tmp.ogg"], input=a.astype("float32").tobytes(), check=True); os.replace(f + ".tmp.ogg", f); n += 1
        if n % 25 == 0: print(n, "made", i, "/", len(todo), flush=True)
    json.dump(sorted(x[:-4] for x in os.listdir(V) if x.endswith(".ogg") and ".tmp" not in x), open(os.path.join(V, "have.json"), "w"), separators=(",", ":")); print("done", len(todo), flush=True)
