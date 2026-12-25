# SCODE Party credits
Made and powered by SCODE.

- **Animal silhouettes in Scale It:** some are traced from [game-icons.net](https://game-icons.net) by Delapouite, Lorc and contributors, licensed [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). They were changed: retraced, rotated and stretched to real proportions. A few come from Microsoft [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) (MIT).
- **Country and island outlines:** [Natural Earth](https://www.naturalearthdata.com) (public domain), through world-atlas.
- **3D:** [three.js](https://threejs.org) (MIT, see `vendor/three-LICENSE.txt`). **QR code:** qrcodejs (MIT, see `vendor/qrcodejs-LICENSE.txt`).
- **Character and product art (`dm/`, `em/`):** Microsoft [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) 3D (MIT). **Lettering:** Staatliches, Abril Fatface, Limelight and Baloo 2 (SIL Open Font License).
- **Host voice:** [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M) (Apache 2.0) through [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx) (MIT). Every line was written for this game.
- **Sound effects:** all made from CC0 / public domain recordings, then layered, tuned and mixed for this game in `tools/sound_kit.py`. Brass, timpani, drums, cymbals and bells: [Versilian Studios](https://github.com/sgossner/VSCO-2-CE) VSCO 2 CE and [VCSL](https://github.com/sgossner/VCSL). Crowds, whooshes, pops and comedy sounds: [SoundKit](https://github.com/soundza/soundkit), [free-sfx-library](https://github.com/Robj1925/free-sfx-library), [SoundMonster](https://github.com/jonjonsson/SoundMonster) (its public domain folder only) and the CC0 clips in [karaoke-app](https://github.com/atrenal/karaoke-app). No credit is required, but thank you!
- **Monty Kazoo** is an original character: drawn, named and written for SCODE Party.
- **Fonts:** Rubik, Bungee, Luckiest Guy, Russo One, Alfa Slab One, Righteous, Lilita One (SIL OFL), Special Elite and Permanent Marker (Apache 2.0).
- Everything else (vehicles, buildings, whales, dinosaurs, characters, reaction stickers, 3D props) was drawn in code for this game. See `tools/`.

## Adding things
- **Prices:** edit `server/prompts4.py`, one line each. Every price needs a source; see [PRICES.md](PRICES.md).
- **New games (Loud Mouth, Act Natural, Past Lives, Sort It Out, Merch Madness):** edit `server/prompts6.py`.
- **Monty's recorded lines:** edit `voice/lines.json`, then run `tools/bake_voice.py`.
- **Monty's lines with names in them:** edit `voice/live.json` and refresh the TV. `{n}` is the star, `{m}` the other player, `{x}` something somebody wrote, `{k}` a number. No recording needed.
- **Drawing prompts and Higher or Lower facts:** edit `server/prompts5.py`.
- **Scale It shapes:** draw them in real metres in `tools/sil_things.py`, then run `tools/build_shapes.py`.
