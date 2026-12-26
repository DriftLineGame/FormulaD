"""
SCODE game launcher (copied from Driftline's, which has run for weeks on LJ's PC).
Starts the game server AND a Cloudflare quick tunnel, then publishes the new tunnel link.

What it does:
  1. starts game_server.py (restarts it if it ever crashes)
  2. starts `cloudflared tunnel --url http://localhost:PORT` (restarts it if it dies)
  3. when the tunnel prints its https://….trycloudflare.com link it:
       - writes server.json in the repo folder: {"server": "https://…"}
       - copies the link to the clipboard
       - commits and pushes server.json so the website finds the server
  4. watchdog: every 5 minutes it opens the public link from outside; if it has been dead for
     2 minutes (while the server and the internet work) it starts a fresh tunnel, which
     publishes a new link the same way
Stop everything with Ctrl+C or by closing the window.
Change GAME_NAME and PORT below (PORT must match GAME_PORT in game_server.py).
"""
import datetime, json, os, re, shutil, subprocess, sys, threading, time, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
cfg_path = os.path.join(HERE, "config.json")
CFG = {"game_name": "SCODE Party", "port": 8768, "repo_dir": "../..", "json_path": "party/server.json", "auto_push_server_json": True, "cloudflared_path": ""}
if os.path.exists(cfg_path):
    CFG.update(json.load(open(cfg_path, encoding="utf-8")))
PORT = CFG["port"]
GAME = CFG["game_name"]
REPO = os.path.abspath(os.path.join(HERE, CFG.get("repo_dir") or ".."))
URL_RE = re.compile(r"https://[a-z0-9-]+\.trycloudflare\.com")
stop = threading.Event()


def say(msg):
    print(time.strftime("[%H:%M:%S] ") + msg, flush=True)


def find_cloudflared():
    home = os.environ.get("USERPROFILE", "")
    cands = [CFG.get("cloudflared_path") or "",
             # the copy Tic-Tac-Toe³ already uses on this computer
             os.path.join(home, "tictactoe3", "server", "cloudflared.exe") if home else "",
             os.path.abspath(os.path.join(HERE, "..", "..", "..", "tictactoe3", "server", "cloudflared.exe")),
             os.path.abspath(os.path.join(HERE, "..", "..", "server", "cloudflared.exe")),
             os.path.join(HERE, "cloudflared.exe"), shutil.which("cloudflared") or "",
             r"C:\Program Files (x86)\cloudflared\cloudflared.exe", r"C:\Program Files\cloudflared\cloudflared.exe"]
    for c in cands:
        if c and os.path.exists(c):
            return c
    # not on this computer yet (e.g. a laptop): download Cloudflare's tunnel program once, next to this file
    if os.name == "nt":
        dest = os.path.join(HERE, "cloudflared.exe")
        url = "https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe"
        try:
            say("Downloading cloudflared (one time only, about 60 MB)...")
            urllib.request.urlretrieve(url, dest + ".part")
            os.replace(dest + ".part", dest)
            say("cloudflared downloaded.")
            return dest
        except Exception as e:
            say(f"Couldn't download cloudflared: {e}")
    return None


def git(*a):
    return subprocess.run(["git", "-C", REPO, *a], capture_output=True, text=True, timeout=120)


def publish(url):
    data = {"server": url, "updated": datetime.datetime.now().isoformat(timespec="seconds")}
    path = os.path.join(REPO, CFG.get("json_path") or "server.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)
    bar = "=" * 64
    print(f"\n{bar}\n  {GAME.upper()} SERVER LINK:  {url}\n  Saved to {path}\n{bar}\n", flush=True)
    if os.name == "nt":
        try:
            subprocess.run("clip", input=url.encode(), shell=True, check=False)
            say("Link copied to the clipboard.")
        except Exception:
            pass
    if CFG.get("auto_push_server_json") and os.path.isdir(os.path.join(REPO, ".git")) and shutil.which("git"):
        try:
            git("pull", "--rebase", "--autostash", "-q")
            git("add", CFG.get("json_path") or "server.json")
            c = git("-c", "user.name=SCODE", "-c", "user.email=scodeai2026@gmail.com", "commit", "-q", "-m", f"Update {GAME} server link")
            if c.returncode != 0 and "nothing to commit" not in (c.stdout + c.stderr):
                say("Couldn't save server.json to git: " + (c.stderr.strip() or c.stdout.strip())[:300])
            r = git("push", "-q")
            if r.returncode == 0:
                branch = git("rev-parse", "--abbrev-ref", "HEAD").stdout.strip()
                say(f"server.json pushed to GitHub ({branch}). The website will find the server in about a minute.")
            else:
                say("Couldn't push server.json: " + (r.stderr.strip()[:300] or "unknown error"))
                say("Upload server.json to the repo yourself (GitHub website → server.json → edit → paste the link).")
        except Exception as e:
            say(f"git push failed: {e}")
    else:
        say("Not a git folder, so update server.json on GitHub yourself with the link above.")


def run_server():
    while not stop.is_set():
        say(f"Starting {GAME} game server…")
        p = subprocess.Popen([sys.executable, "-u", os.path.join(HERE, "party_server.py")], cwd=HERE)
        while p.poll() is None and not stop.is_set():
            time.sleep(1)
        if stop.is_set():
            p.terminate()
            return
        say(f"Game server stopped (code {p.returncode}). Restarting in 5 s…")
        time.sleep(5)


def run_tunnel():
    exe = find_cloudflared()
    if not exe:
        say("!! Couldn't find cloudflared.exe. Put its full path in config.json as \"cloudflared_path\", then start again.")
        say("   The server still runs locally at http://localhost:%d" % PORT)
        return
    say(f"Using {exe}")
    modes, turn = ["http2", "quic"], 0                              # http2 first: it copes with home wifi much better than quic
    while not stop.is_set():
        mode = modes[turn % 2]
        say("Starting Cloudflare tunnel…")
        p = subprocess.Popen([exe, "tunnel", "--no-autoupdate", "--protocol", mode, "--url", f"http://localhost:{PORT}"],
                             stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace", bufsize=1)
        TUNNEL["proc"], TUNNEL["url"] = p, None
        st = {"url": None, "live": False, "pub": False, "down": False, "slow": False}

        def check(p=p, st=st):
            """no working link after 45 seconds: stop this try, so the next one starts the other way"""
            for _ in range(45):
                time.sleep(1)
                if st["pub"] or p.poll() is not None or stop.is_set():
                    return
            if st["url"] and reachable(st["url"] + "/api/health"):
                return
            st["slow"] = True
            p.terminate()

        threading.Thread(target=check, daemon=True).start()
        last = []
        for line in p.stdout:
            if stop.is_set():
                break
            last = (last + [line.strip()[:200]])[-6:]
            m = URL_RE.search(line)
            if m and not st["url"] and "api.trycloudflare" not in line:
                st["url"] = m.group(0)
            if "registered tunnel connection" in line.lower() and "unregistered" not in line.lower():
                st["live"] = True
                if st["down"]:
                    st["down"] = False
                    say("The connection is back. Same link, nothing to do.")
            elif st["pub"] and " ERR " in line and not st["down"]:
                st["down"] = True
                say("The internet connection dropped for a moment. Reconnecting by itself…")
            if st["url"] and st["live"] and not st["pub"]:
                st["pub"] = True
                TUNNEL["url"], TUNNEL["since"] = st["url"], time.time()
                publish(st["url"])
        if stop.is_set():
            p.terminate()
            return
        if not st["pub"]:
            turn += 1
            say("No link yet" + (" after 45 seconds" if st["slow"] else "") + ". Trying again another way…")
            for x in last:
                print("   tunnel: " + x, flush=True)
            time.sleep(4)
            continue
        say("Tunnel stopped. Restarting in 5 s (a new link will be published)…")
        time.sleep(5)


TUNNEL = {"proc": None, "url": None, "since": 0}


def reachable(url, timeout=15):
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "SCODE-watchdog"})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return 200 <= r.status < 400
    except Exception:
        return False


def run_watchdog():
    """Every 30 seconds, check the public link from outside. If it stays dead for 2 minutes while the game
    server and the internet both work, start a fresh tunnel (which publishes a new link the game finds by itself)."""
    fails = 0
    while not stop.is_set():
        time.sleep(30)
        url, p = TUNNEL["url"], TUNNEL["proc"]
        if not url or not p or p.poll() is not None or time.time() - TUNNEL["since"] < 90:
            fails = 0
            continue
        if not reachable(f"http://localhost:{PORT}/api/health", 5):
            fails = 0  # the game server itself is restarting; the other loop handles that
            continue
        if reachable(url + "/api/health"):
            if fails > 1:
                say("The public link works again.")
            fails = 0
            continue
        fails += 1
        if fails < 4:
            continue
        if not (reachable("https://www.cloudflare.com/cdn-cgi/trace") or reachable("https://www.google.com/generate_204")):
            say("The internet looks down. The game reconnects by itself when it's back.")
            fails = 2
            continue
        say("The public link has been dead for 2 minutes. Getting a fresh one…")
        fails = 0
        try:
            p.terminate()
        except Exception:
            pass


if __name__ == "__main__":
    print(f"{GAME} server launcher · Powered by SCODE\n", flush=True)
    threads = [threading.Thread(target=run_server, daemon=True), threading.Thread(target=run_tunnel, daemon=True),
               threading.Thread(target=run_watchdog, daemon=True)]
    for t in threads:
        t.start()
        time.sleep(2)
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        say("Shutting down…")
        stop.set()
        time.sleep(2)
