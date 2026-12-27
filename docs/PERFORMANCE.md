# Performance

Measured 27 Dec 2026 on a 4-core machine with **no graphics chip** (software renderer, shared with other jobs). Counts, sizes and memory are exact. **Times are not phone times, and no phone was tested.** Memory is counted from what the game asks of WebGL, at 390x844 and pixel ratio 2.

## Against the targets (High, board view, pool)
| | Target | First pass | Now | |
|---|---|---|---|---|
| Draw calls, worst frame | < 150 | 118 | 108 (89 when nothing moves) | met |
| Triangles, worst frame | < 300,000 | 392,907 | 262,434 (about 197,000 when nothing moves) | met |
| GPU memory | < 200 MB | 381 MB | 318 MB | **missed** |
| Download, whole site | < 15 MB | - | 12.0 MB for offline play, 3.7 MB on first visit | met |
| First playable on 4G | < 4 s | - | not proven, see below | **open** |
| Growth over 10 games | none | - | heap +0.9 MB, GPU 0, textures 0 | met |

The worst frame is one where the sun has moved and the whole shadow map is redrawn. All themes: 101 to 112 calls, 219,000 to 284,000 triangles, 73 to 87 programs. Memory was last measured for all four before the final cuts: 334 to 370 MB in the board view, with pool the highest. Pool has since fallen by 52 MB; the others were not measured again.

| Level | GPU memory, board | Notes |
|---|---|---|
| Ultra | 413 MB | only entered when the chip timer shows room |
| High | 318 MB | 2x MSAA; 4x looked the same at this pixel density and cost 30 MB more |
| Medium | 277 MB | scans limited to 768 |
| Low | 224 MB | no post chain, scans limited to 512 |

**Where the memory is:** about 190 MB of it is textures stored uncompressed. The tile atlas alone is 21 MB, the table markings 13 MB. The real fix is compressed textures (KTX2 with ASTC or ETC2) for the scans and models; that needs an encoder in the asset build.

## Loading
Finished website, brotli, empty cache, `node tools/load.mjs`:
| Connection | Last byte needed | Playable here (software renderer) |
|---|---|---|
| no limit | 2.7 s | 7.6 s |
| 4G, 9 Mbps, 60 ms | 4.9 s | 12.5 s |
| slow 4G, 1.6 Mbps, 150 ms | 23.6 s | 27.6 s |

3.7 MB at 9 Mbps is 3.4 s of pure download, so 4 s is tight before any work is done. The game now starts once its surfaces are in and adds the models (1.2 MB) when they arrive. On this machine everything had arrived before the start-up work finished, so that saving does not show in the table. To gain more: a smaller `paint.webp` (402 KB) and `table.webp` (267 KB).

## How it stays cheap
- **Shadows** (`world/shadow.js`). Still things are drawn once and kept; only moving things are redrawn, on a copy. Nothing moves, nothing is drawn. What moves is learned by watching, so new props need no setup.
- **Shaders.** The first pass built 78: every material twice, once for the canvas and once for the HDR target. They are now built for the target they are used with, plain materials share programs, and quality is a uniform instead of a define. It is 73 now with every card, effect and full-screen pass built behind the loading screen; colleagues' new materials are included in that. One small shadow shader is still built late, at a win.
- **Frame loop.** Allocates about 15 KB a second (sampled).
- **Card overlay** reuses the HDR target, so the canvas needs no antialiasing or depth buffer of its own (30 MB saved).
- **Normal maps** are stored in two channels and roughness scans in one.

## Adaptive quality (`world/meter.js`)
Resolution drops in steps of 0.25, then the level. A steady slow rate with little work is checked before anything is blamed: by the chip timer where there is one, otherwise by lowering the resolution for one second to see if it helps. If not, the display is capped (Low Power Mode) and the picture is put back. It moves up once if there is room, and back if that was too much. The result is remembered for a week. A level picked by the player is never changed. Limits: a phone needing 32 to 33 ms a frame can be taken for a capped one.

## Checked
- Context loss and restore: Low is identical pixel for pixel. High differs no more than two renders of the same scene do.
- 1,000 simulated throws: the die lands flat, in the tray, on the number the game chose.
- Eight theme switches and four level switches: no growth, no errors.

## Tools
| | |
|---|---|
| `node tools/scenes.mjs game out 390 844 '<regex>' <tier> <theme>` | standard shots; `SHOTS=n` at once. Took 3 min for all 26 while the machine was busy, about 1 min for a handful |
| `node tools/measure.mjs <tier> <theme> <regex>` | calls, triangles, memory, programs. `TEX=1` lists the largest textures, `PASSES=1` splits by pass |
| `node tools/load.mjs <out dir>` | load time on throttled connections |
| `node tools/soak.mjs 10` | ten full games, memory and allocation |
| `node tools/themes.mjs` | every theme and level, leaks and late shaders |

## Still to do on real phones
Frame rate and heat over 30 minutes, memory on an older iPhone, and start-up time. One A14 iPhone, one recent iPhone, one Mali and one Adreno 6xx phone would cover it.
