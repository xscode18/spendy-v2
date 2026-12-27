# Decisions

- **Source.** The 3D game was not in the repo; it was in the owner's Claude artifact "Sendy". Imported unchanged as the first commit (tag `baseline-visuals`), hashes checked.
- **Scope.** Owner said "just classic": Party+ gameplay (chaos events, power-ups, mini-games, teams, final stretch as a mode) is left out. Everything that is visual, audio, comfort, customizing, themes, awards, sharing and replay stays in.
- **Default setting.** Owner asked for something more unusual than grass. The default is now a drained backyard pool instead of a lawn.
- **Textures.** Owner asked for many real textures. Surfaces use CC0 Poly Haven scans, recoloured to the palette (`tools/build-textures.py`), plus CC0 models for props. See `ASSETS.md`.
- **Renderer.** WebGLRenderer on three 0.180.0. It runs everywhere the game needs to, and the custom shading relies on GLSL hooks that WebGPURenderer does not support.
- **AO.** Baked from a top-down height map of the table instead of per-vertex or lightmaps: one small texture covers every static thing on the table and also shades moving cups.
- **Bulb light.** Baked per bulb colour into one texture, so the bulbs light the board, still twinkle and chase, and cost no real-time lights.
- **Post.** One custom chain instead of a library: MSAA HDR target, bloom, optional AO and depth of field, then tone curve, grade, vignette, grain and dither in a single pass. Low skips it and grades in the material.
- **Bulb colour.** Warm white by default; red, white and blue for parties and wins, so they do not tint the tiles during play.
- **Timing.** Follows the measured table in `research/game-feel.md`; a typical turn is about a second shorter than before.
- **Resolution.** The original read iPhone Low Power Mode (30 fps cap) as a slow phone and dropped resolution for good. The new meter ignores a steady capped rate.
- **three stays at exactly 0.180.0.** Tested on 0.182, 0.187 and 0.188: the custom shading fails to compile there and the board disappears (`research/renderer.md`). `lighting.md` suggested 0.186.1 for softer shadows; the game now has its own, so there is nothing to gain. Upgrading later needs a small shader port.
