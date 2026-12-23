# SCODE Party credits
Made and powered by SCODE.

- **Animal silhouettes in Scale It:** some are traced from [game-icons.net](https://game-icons.net) by Delapouite, Lorc and contributors, licensed [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). They were changed: retraced, rotated and stretched to real proportions. A few come from Microsoft [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) (MIT).
- **Country and island outlines:** [Natural Earth](https://www.naturalearthdata.com) (public domain), through world-atlas.
- **3D:** [three.js](https://threejs.org) (MIT, see `vendor/three-LICENSE.txt`). **QR code:** qrcodejs (MIT, see `vendor/qrcodejs-LICENSE.txt`).
- Everything else (vehicles, buildings, whales, dinosaurs, characters, reaction stickers, 3D props) was drawn in code for this game. See `tools/`.

## Adding things
- **Prices:** edit `server/prompts4.py`, one line each. Every price needs a source; see [PRICES.md](PRICES.md).
- **Drawing prompts and Higher or Lower facts:** edit `server/prompts5.py`.
- **Scale It shapes:** draw them in real metres in `tools/sil_things.py`, then run `tools/build_shapes.py`.
