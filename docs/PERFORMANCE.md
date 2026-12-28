# Performance

Measured 27 and 28 Dec 2026 on a 4-core machine with **no graphics chip** (software renderer, shared with other jobs). **No phone was tested, and no frame rate was measured.** Memory is counted from what the game asks of WebGL, at 390x844 and pixel ratio 2.

| Kind of number | What it is worth |
|---|---|
| Draw calls, triangles, graphics memory, shaders, file sizes | Counted by software. They depend on the game, not on this machine's speed |
| Loading times, freezes, worker time | Timed here, without a graphics chip. Not phone times |
| Frames a second in "Adaptive quality" | Simulated phones, not measured |
| Real frame rate, heat, start-up on a phone | **Not known. Needs real phones**, see the end |

"Final" means commit `6bb537a` (build `1330633187`), the version that ships, with the new ending. Everything else was measured on earlier builds and not repeated.

## Against the targets (High)
| | Target | At audit 2 | Final | |
|---|---|---|---|---|
| Draw calls, worst frame of a whole game, **16 dressed cups** | < 150 | 156 (beach) | **144** (pool), 142 or less elsewhere | met, little room left |
| Triangles, same | < 300,000 | 334,000 (cabin) | **279,000** (pool), 277,000 cabin, 256,000 or less elsewhere | met |
| GPU memory, same | < 200 MB | 223 MB (pool, first seconds of a continued game) | **199.9 MB** (pool, playing on after the first Win), 191 to 194 elsewhere | met by 0.1 MB, needs ASTC |
| GPU memory while a photo is taken | < 200 MB | 343 MB | **183 MB**, the same as before the photo (earlier build) | met |
| Download, everything for offline play | < 15 MB | 10.1 MB | **10.3 MB**, 4.6 of it only on Wi-Fi or when chosen | met |
| Names can be typed in, 4G, processor not slowed, level not forced | < 4 s | - | **1.4 s** | met here, no phone tested |
| The same, processor slowed 4 times | < 4 s | 8.0 s | 1.9 s | met here, no phone tested |
| The finished table behind the names, slowed 4 times | - | 7.5 to 8.2 s | 7.3 s | see Loading |
| Frames a second, High and Medium 60, Low 30 | 60 / 30 | - | **not measured** | needs phones |
| Memory growth over 10 games | none | - | script +0.8 MB from game 2 to 10; graphics moves between 114 and 139 MB and does not climb | met |

`node tools/peaks.mjs` steps through **every frame** of a game and reports the worst one. `tools/party.mjs` looks at one frame per scene and forces the whole shadow map to be drawn in it, which the game no longer does in one frame, so its call counts are higher than anything a player meets.

The first four rows are final and include the new ending, up to the rundown. No shader was built late and there was no error in any of them.

| Worst frame of a whole game | Calls | Triangles | GPU memory |
|---|---|---|---|
| **High, pool, 16 dressed** | 144 | 278,957 | 199.9 MB |
| **High, cabin, 16 dressed** | 138 | 277,465 | 192.4 MB |
| **High, beach, 16 dressed** | 142 | 248,083 | 191.1 MB |
| **High, rooftop, 16 dressed** | 142 | 256,103 | 193.7 MB |
| *Earlier builds, not repeated:* | | | |
| High, pool, 5 plain cups | 120 | 206,000 | 188.6 MB |
| Medium, pool, 16 dressed | 145 | 260,000 | 175.2 MB |
| Low, pool, 16 dressed | 135 | 168,000 | 132.3 MB |
| Ultra, pool, 16 dressed (start, turn, board and one card only) | 148 | 250,000 | 245 MB, or 233 at pixel ratio 3 (was 285 in the same scenes) |

What brought the peaks down:
- **Still shadows are drawn again over three frames**, a third in each (`shadow.js`). The peak was the frame in which something started or stopped moving and all of them were drawn at once. Compared in 14 moments of a throw: no visible difference. The loose card on the deck throws no shadow of its own any more, because it comes and goes with every card.
- **At most about six cups in full detail**: the five largest, and whoever's turn it is. While the picture is soft behind a card, none. A photo has everybody in full detail.
- **No corner shading behind a card**, where the soft picture hides it completely: two calls less.
- **A saved game** puts its cups on the board with half-width prints for the moment until the packed ones are ready.
- **Photos and the winner card** are drawn in pieces the size of the screen and joined (`world.picture`). Next to the same photo drawn in one go no seam is visible. On Low a photo is 1080 pixels wide instead of 1440.

**Ultra is over 200 MB on purpose.** It is now offered in the settings only where the chip would start on High and the phone does not report less than 8 GB (iPhones report nothing). A player who had already chosen it keeps it.

**All of this needs ASTC**, which phones from about 2015 on have. A browser without it (most Windows PCs) keeps plain textures and far higher numbers.

## Many cups (`world/batch.js`)
- Drinks, lids, straws, hats and stickers are drawn as instances: one call per kind of thing, not one per cup. Only the printed body is still one call each.
- Everything solid a cup can wear shares **one** material. Roughness, metal, coat and weave are written into the shape, and printed parts share one picture. All stickers in use share another.
- Cups, drinks and accessories have a light version, used when a cup is under about 150 pixels tall (200 on Low), as from the board view. Side by side at board size no difference was visible, and close up the parts look the same as before.
- Shadows are thrown by simple stand-ins (`castBy` in `shadow.js`). Glass, stickers and sunglasses throw none. Models spread around a setting only cast if their shadow can reach the table.
- Merged shapes keep their index, which halved vertex memory (8.8 to 4.6 MB).
- **Low** also has fewer sides on boxes and turned parts, simplified models, plainer bulbs, and no shadow from things smaller than a fist. This is chosen when the scene is built, so a phone that drops to Low during a game gets the lighter props after a restart or a change of setting.

## Packed textures (`world/pack.js`, `world/astc.js`)
Scans, painted canvases and model textures are turned into ASTC 4x4 blocks **on the device**, in two background workers: 1 byte a pixel instead of 4, normal maps 1 instead of 2. Nothing extra is downloaded, and webp stays the fallback.

**Why not KTX2.** It was tried first and the encoder runs here (`ktx2-encoder` from npm), but it works against the other targets:
| | webp | KTX2 | packed here |
|---|---|---|---|
| Seven colour scans, file size | 1.25 MB | 1.66 MB (ETC1S) | same webp |
| `mosaic_n` + `paint_n`, file size | 277 KB | 1,715 KB (UASTC) | same webp |
| Decoder to download on the first visit | - | 211 KB | less than 8 KB of code |
| Quality, `table` / `mosaic` / `oak` | - | 32 / 30 / 38 dB | 41 / 39 / 48 dB |
| Pictures the game paints itself | - | not possible | yes |

Keeping webp next to KTX2 as a fallback would also have broken the limit of 1.5 MB extra.

- Compared with packing off in all four settings: the mean difference is under 1 step of 255 in every scene shot. By eye, in the pool and the cabin, none is visible. On the dealt card, foil edges showed faint steps, so its front, foil and cut-outs stay exact (`keep: true`). That costs 13 MB while a card is up.
- Scans and normal maps come first because nothing can be drawn without them; the rest is swapped in when ready.
- A canvas that is painted again must get a **new** texture (`stairs.js` does). A shader that reads a normal map itself must use `sNrm(texture2D(map, uv))`.
- **Blocks leave ordinary memory** about 2.5 seconds after they reach the graphics chip. If the browser takes the graphics away, scans are fetched and packed again and painted pictures are unpacked from a squeezed copy. A setting that is put away takes its scans along, so going back to it loads them again behind the wipe.
- Survives a lost context: High looks the same afterwards (mean difference 0.7 of 255, 0.5 on Low).
- Costs about 0.1 s of worker time per million pixels here. Not timed on a phone.

## Loading
**The lobby opens before the table is finished.** Names, mode, cups and settings work about two seconds in, in front of the loading screen, whose cup and name move up into the free part. The 3D scene is built behind it in small steps and fades in when it is done, and the cups of everyone typed in so far drop onto the table. Start or Continue pressed too early closes the painted boards, which open on the finished table. In code: `mount()` in `main.js` (`ready`, `soon`), `stepBack` in `app/boot.mjs`. Marks: `sendy-lobby`, `sendy-needs`.

**Final build**, empty cache, processor not slowed, at the level the game picks by itself on this machine (`tools/load.mjs`, no level forced):
| | No limit | 4G (9 Mbps, 60 ms) | Slow 4G (1.6 Mbps, 150 ms) |
|---|---|---|---|
| Lobby usable | 0.3 s | 1.4 s | 6.8 s |
| Table finished, drawing left out | 2.4 s | 2.7 s | 8.2 s |
| Table finished, drawn in software | 11.5 s | 12.7 s | 18.2 s |

First visit 2.34 MB in 69 requests. On 4G with the processor slowed 4 times (High, drawing left out): lobby 1.9 s, table 7.3 s. The last row is this machine drawing without a graphics chip; a phone does not do that, but how long it does take is not known. On slow 4G the lobby misses 4 seconds.

**Earlier build**, 9 Mbps / 60 ms, empty cache, drawing left out, old and new measured in turn on a quiet machine:
| | Before | Now |
|---|---|---|
| Lobby usable, High, processor slowed 4 times | 7.5 / 7.9 / 8.1 / 8.2 s | 1.8 / 1.8 / 1.9 / 2.0 s |
| Table finished, High, slowed 4 times | the same moment | 6.7 / 7.0 / 7.1 / 7.4 s |
| Lobby usable, Medium / Low, slowed 4 times | 8.1 / 8.6 s | 2.2 / 1.9 s |
| Table finished, Medium / Low, slowed 4 times | the same moment | 7.6 / 7.8 s |
| Lobby / table, High, not slowed | 3.9 s | 1.4 / 3.2 s |
| Longest freeze while names are typed in, slowed 4 times | - | 0.4 to 0.5 s |
| Longest freeze after the table appears, slowed 4 times | 1.2 to 1.5 s | 0.1 to 0.2 s |

Four times slower is a stand-in, not a phone. The table itself is only about a second sooner: what is left is painting (about 1.6 s of the 4 s of work when slowed), and about 0.6 s of waiting for shaders, which this browser cannot build in the background and phones can. Painting in a worker would be the next step.

- Every first start uses half-size copies of the 11 largest scans (285 KB instead of 1.6 MB, `tools/build-first-textures.py`), **unpacked**, so no first picture waits for a worker. Returning visitors do the same now. Then, with the game on screen: models, the shaders of what is still hidden, the full scans, and packing. Low never fetches the full ones.
- Scans are decoded away from the main thread (`decoded` in `assets.js`), the setting starts loading before the table is painted, and bumps arrive a moment after the first picture instead of holding it up.
- Where a browser can build shaders in the background, they are all ordered before the wait for files begins. This path could not be measured here.
- Pixels of pictures with holes are read back without waiting for the chip (`pixels` in `pack.js`); that was the freeze after the table appeared.

**Offline copy.** On a phone without known Wi-Fi the worker saves 5.7 MB (the game and the pool) of 10.3. Another setting is added when it is chosen. Everything comes along on Wi-Fi, on a computer, or once the game is on the home screen, but never when the phone asks to save data. iPhones do not say whether they are on Wi-Fi, so there it is the chosen settings only, until the game is on the home screen. A setting that was never saved stays shut without a connection and says so. Five models that no code uses (1.3 MB) are left out of the copy.

## How it stays cheap
- **Shadows** (`world/shadow.js`). Still things are drawn once and kept; only moving things are redrawn, on a copy. Nothing moves, nothing is drawn. What moves is learned by watching, so new props need no setup.
- **Shaders.** Each one works both for the canvas and for the HDR target (`toneMappingExposure` is 0 for a target, see `shade.js`), plain materials share programs, and everything a quality level changes is a number or a size. **69 to 73** live in the pool on every level, 82 to 89 in the other settings. None was built late in whole games on High (all four settings), Medium and Low. If someone starts a game within a second or two of the lobby appearing, the last few may still be on their way.
- **Changing level during play** builds no shader. A phone that starts on Low and moves up to Medium used to build 52 to 56 at once (freezes of 0.7 and 0.2 s here); now the switch takes about 30 ms here, with no long task. Its canvas keeps its own antialiasing, so Medium reached this way uses 187 MB with 16 dressed cups instead of 158, until the next start, which begins on Medium.
- **Frame loop.** Never above 60 frames a second on a 120 Hz screen (a 90 Hz one runs at 90). With no touch it drops to 30 after 8 s and 15 after 45 s, counted from when the game appears; the podium does so after 20 and 60 s (it used to stay at 60). Checked in the real loop: lobby 51 at first, then 30, then 15; podium 15 after a minute.
- **Memory thrown away.** On the final build a quiet turn with 16 dressed cups creates and drops about 98 KB a frame (5.7 MB a second at 60 frames), a throw with its card about 117 KB. An earlier build gave 89 and 112; why the quiet turn went up was not looked into. It was 125 and 163 before two changes: instanced things have a shadow material of their own (`DEPTH` in `shadow.js`; sharing one made three work out its shader again four to eight times a frame), and the springs of a cup run in a small function of their own. Most of it is three.js handing numbers to shaders. Earlier figures of 12 to 16 KB a second were wrong: they left out everything already cleaned up. Nothing piles up: over ten games on High script memory goes from 16.5 MB (game 2) to 17.3. Graphics memory reads 114.3, 126.5 or 138.6 MB at the end of a game, depending on how many printed cards are ready at that moment (12 MB each, at most three). Followed over 260 steps of play it goes up and down between the same values.
- **Winner picture.** Made when Share is pressed, not during the party. Longest freeze 66 ms, about 0.9 s in all here with drawing left out.
- **Card overlay** reuses the HDR target, so the canvas needs no antialiasing or depth buffer of its own (30 MB saved).
- **Normal maps** that are not packed are stored in two channels, roughness scans in one.

## Adaptive quality (`world/meter.js`)
Resolution drops in steps of 0.25, then the level. The hard part is that a phone needing 18 ms a picture and a display held at 30 (Low Power Mode) look the same from outside. So the meter **draws nothing for about a dozen frames** (under half a second), while nobody is moving. If frames come faster then, our picture was the limit and it goes down until 60 is reached. If not, it leaves the picture alone and asks again after 90 s, then ever less often.

- After two calm minutes at full speed it takes one step back up, then further ones every 15 s. A step that was too much is undone and the wait doubles.
- With a chip timer, a chip that needs the whole frame costs one step at once; before a second one the pause is asked for. Without that a slow phone on a display held at 30 went all the way down to Low 1.00 for nothing. Simulated at 45 ms a picture it now stops at Medium 1.50, at 60 and 75 ms at Low 1.25, all at 30 fps.
- When our own script is the slow part, the picture is left as it was.
- A phone slower than four frames a second goes straight to Low.
- iPhones: Safari hides the chip and the core count, so the first guess uses the screen size. Sizes that only A14 and newer phones have start on High; older sizes and the SE start on Medium and move up after ten calm seconds.
- The result is remembered for a week. A level picked by the player is never changed.

Simulated phones, 60 Hz, 18 to 100 ms a picture on High, with and without a chip timer, steady and uneven frames: 59 to 60 fps in every case (before: 20 or 30 in most from 28 ms up). A slow spell of 40 s: full picture back 2 to 3 minutes later. **Simulated only.** The pause itself was seen working in a real browser, but no phone was tested.

## Checked
- Context loss and restore on High: no visible change.
- 1,000 simulated throws, repeated at the end with fresh random ones: the die lands flat, in the tray, on the number the game chose. Mean 1.40 s, longest 1.84 s of game time.
- Six theme switches: no growth in graphics or ordinary memory, no late shaders, no errors.
- `npm run test:offline`, final build: first visit, play without a server, update, broken update.
- Final build: 27 whole games on Low (2,277 turns), 135 interruptions, 30 changes of setting or level during a move, 12 rematches in a row, no page errors. Calls and memory on Medium, Low and Ultra were not measured again.

## Tools
| | |
|---|---|
| `node tools/scenes.mjs game out 390 844 '<regex>' <tier> <theme>` | standard shots; `SHOTS=n` at once. Took 3 min for all 26 while the machine was busy, about 1 min for a handful |
| `node tools/measure.mjs <tier> <theme> <regex>` | calls, triangles, memory, programs. `TEX=1` lists the largest textures, `PASSES=1` splits by pass |
| `node tools/peaks.mjs <tier> <theme> <16d, 5p> [card regex]` | the worst frame of a whole game, late shaders, highest memory. About 1 min for one card |
| `node tools/party.mjs <tier> <theme> 16d,5p <board, cup, card, win>` | a full party, dressed or plain. `LIST=1` names what is drawn |
| `node tools/load.mjs <out dir> [tier]` | load time on throttled connections. `NET='^4G'` picks one, `CPU=4` slows the page, `NODRAW=1` leaves drawing out, `PLAIN=1` turns packing off |
| `node tools/soak.mjs 10` | ten full games, memory, and what the frame loop throws away |
| `node tools/themes.mjs` | every theme and level, leaks and late shaders |

## Still to do on real phones
Frame rate and heat over 30 minutes, memory on an older iPhone, start-up time, how long packing takes, and that packed textures look right on real chips (only a software decoder was checked). One A14 iPhone, one recent iPhone, one Mali and one Adreno 6xx phone would cover it.
