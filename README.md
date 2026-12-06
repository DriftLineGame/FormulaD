# Formula D · SCODE (Beta 1.0)

The Formula D board game as a party game: the laptop hosts, the TV shows the race, everyone drives from their phone.
Family beta. Formula D © Éric Randall & Laurent Lavaur · Asmodee · Schulz Design Group. Made and powered by SCODE.

## How a race works
1. On the laptop open `https://driftlinegame.github.io/FormulaD/#host`, pick the rules and make the room.
2. Click **Open TV window**, drag it onto the TV, press F11, click once to turn on the sound.
3. Everyone (the host too) scans the QR code on the TV or enters the 4-letter code on the site.
4. The host presses **Start the race**. Phones shake for the grid, then take turns: pick a gear, shake the die, tap a space, confirm.

## Server (LJ's laptop)
- Runs on the laptop that's plugged into the TV. `start-server.bat` installs aiohttp and downloads cloudflared the first time.
- Game port **8767**, admin port **5052** (127.0.0.1 only). `server/start-server.bat` starts the server, the tunnel and the server.json push.
- Rooms live in memory: restarting the server ends any race in progress. Profile photos are deleted with the room.
- Race results are saved in `server/data/game.db`.

## Admin routes (SCODE Hub)
| Route | What it does |
|---|---|
| `GET /api/overview` | `rooms`, `racing`, `drivers_online`, `races_today`, `races_total`, recent phone errors |
| `GET /api/rooms` | live rooms: code, phase, round, drivers |
| `GET /api/races` | last 50 finished races |
| `POST /api/room/end` `{"code":"ABCD"}` | close a room |
| `POST /api/restart` | restart the server |

## Files
- `server/engine.py`: every rule (dice, moves, corners, wear, pits, slipstream, collisions, bots). `GEAR_DICE` at the top lists each die's faces.
- `server/game_server.py`: rooms over a WebSocket (`/ws`), turn timer, undo, photos, admin API.
- `js/board.js`: board drawing and camera; `js/app.js`: home, phone, host and TV screens; `js/rules.js`: Learn the rules and cheat sheet.
- `assets/monaco.json`: every space on the board (built from the board photos; the build tools are in the project doc `formula-d-board-source.md`).

## Versions
- **Beta 1.0**: first family beta.
