# SCODE Party credits
Made and powered by SCODE.

- **Animal silhouettes in Scale It:** some are traced from [game-icons.net](https://game-icons.net) by Delapouite, Lorc and contributors, licensed [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). They were changed: retraced, rotated and stretched to real proportions. A few come from Microsoft [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) (MIT).
- **Country and island outlines:** [Natural Earth](https://www.naturalearthdata.com) (public domain), through world-atlas.
- **3D:** [three.js](https://threejs.org) (MIT, see `vendor/three-LICENSE.txt`). **QR code:** qrcodejs (MIT, see `vendor/qrcodejs-LICENSE.txt`).
- **Host voice:** [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0) through [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) (MIT). Every line was written for this game.
- **Fonts:** Rubik, Bungee, Luckiest Guy, Russo One, Alfa Slab One, Righteous, Lilita One (SIL OFL), Special Elite and Permanent Marker (Apache 2.0).
- Everything else (vehicles, buildings, whales, dinosaurs, characters, reaction stickers, 3D props) was drawn in code for this game. See `tools/`.

## Adding things
- **Prices:** edit `server/prompts4.py`, one line each. Every price needs a source; see [PRICES.md](PRICES.md).
- **New games (Loud Mouth, Act Natural, Past Lives, Sort It Out, Merch Madness):** edit `server/prompts6.py`.
- **Host lines:** edit `voice/lines.json`, then run `tools/bake_voice.py`.
- **Drawing prompts and Higher or Lower facts:** edit `server/prompts5.py`.
- **Scale It shapes:** draw them in real metres in `tools/sil_things.py`, then run `tools/build_shapes.py`.
