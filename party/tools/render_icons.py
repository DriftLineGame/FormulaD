"""Renders the 3D props to party/icons/*.webp (serve the repo root on port 8000 first)."""
import base64, sys
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"]); pg = b.new_page()
    pg.on("pageerror", lambda e: print("ERR", e)); pg.on("console", lambda m: print(m.text) if m.type == "error" else None)
    pg.goto("http://localhost:8000/party/tools/icons.html"); pg.wait_for_function("window.ready", timeout=30000)
    for n in (sys.argv[1:] or pg.evaluate("names")):
        open(f"icons/{n}.webp", "wb").write(base64.b64decode(pg.evaluate(f"shot('{n}')").split(",")[1])); print(n, end=" ")
    b.close()
