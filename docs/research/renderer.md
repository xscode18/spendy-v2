# Renderer choice: WebGLRenderer or WebGPURenderer

Researched and tested 27 Dec 2026. Latest three is 0.188.0 (21 Dec); the repo pins 0.180.0.

## Answer

1. **Stay on `WebGLRenderer`.** Do not ship `WebGPURenderer`, not even with its WebGL 2 fallback.
2. **Stay pinned at `three` 0.180.0 for this overhaul.** The new shader code in `game/world/shade.js` does not compile on 0.182 or later: 22 of 44 programs fail and the board disappears.
3. **If you upgrade later, go to 0.187.0, as its own change**, using the small port in section 5. The picture comes out almost identical, so there is no visual gain to wait for. Do not take 0.188.0 yet.

`docs/research/lighting.md` recommends 0.186.1, mainly because `PCFShadowMap` became soft in r182. That was sound for the old `world.js`. The game now has its own soft shadows, so the reason is gone, and 0.186.1 comes after the change that breaks them.

**How far to trust this**
- **[page]** I opened the page. **[snip]** I saw only a search extract, because threejs.org, bugs.webkit.org and developer.chrome.com were blocked here. **[test]** I ran it. **[src]** I read it in the npm package.
- All timings are from headless Chromium with **software GL** on 4 shared CPU cores. Compare columns only; they say nothing about phone frame rates. **No iPhone, Android phone or web view was tested.**
- `game/` was being rewritten while I worked. "Live game" below means a snapshot taken at 08:20 UTC on 27 Dec.

## 1. What the sources say

### three.js itself
| Fact | Source |
|---|---|
| The r188 manual calls `WebGPURenderer` "still in an experimental state" and says you may find missing features or better performance with `WebGLRenderer` | [manual source, r188](https://raw.githubusercontent.com/mrdoob/three.js/r188/manual/pages/webgpurenderer.html) [page] |
| It calls `WebGLRenderer` "still maintained and the recommended choice for pure WebGL 2 applications", with no large new features planned | same [page] |
| `ShaderMaterial`, `RawShaderMaterial`, `onBeforeCompile` and `EffectComposer` are **not supported** in `WebGPURenderer` | same [page], confirmed [test] |
| Per-object uniform cost is an open, high-priority issue. A maintainer measured about 12 fps against 60 in Chrome, and 19 against 57 on Android, in a worst-case scene with many objects. In Sept 2026 a user reported +31% CPU on the WebGL 2 fallback (r186) | [#30560](https://github.com/mrdoob/three.js/issues/30560) [page] |
| r188 deleted the WebGL `GTAOPass`, `SAOPass`, `SSAOPass`, `SSRPass` and `TAARenderPass`. New effects go to the node renderer only | [#36077](https://github.com/mrdoob/three.js/pull/36077), [r188 notes](https://github.com/mrdoob/three.js/releases/tag/r188) [page] |

The direction is clear: three's effort is going into WebGPU. That is a reason to plan a move one day, not to make it in this overhaul.

### iPhone Safari and WKWebView
| Fact | Source |
|---|---|
| WebGPU is on by default from iOS 26. Older versions would use the fallback | [gpuweb status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status) [page] |
| End of Oct 2026: iOS 26 55%, iOS 27 36%, iOS 18 7% (one analytics firm's sample) | [TelemetryDeck](https://telemetrydeck.com/survey/apple/iOS/majorSystemVersions/) [snip] |
| Shadow-map texture throws "Texture already initialized" in about 2 of 4 loads, iPhone 15 Plus, iOS 27.0, r186.1. Closed as a likely WebKit bug, **not fixed in three** | [#35069](https://github.com/mrdoob/three.js/issues/35069) [page] |
| `compileAsync()` took **93 s** on an iPhone (iOS 27.2), and 86 s on WebGL 2. A fix landed in r188; closed without a repeat test on Safari | [#35932](https://github.com/mrdoob/three.js/issues/35932) [page] |
| Safari 26 rejects shaders that output f16, while three requests every feature including `shader-f16`. This hit a library sharing three's device, not three's own shaders | [jsui #213](https://github.com/orktes/jsui/pull/213) [page] |
| WebGPU canvas flicker on Safari 26.2, traced to a crash with instanced vertex buffers. The reporter turned WebGPU off on iOS. Fixed later, but I could not confirm the release | [301627](https://bugs.webkit.org/show_bug.cgi?id=301627), [302711](https://bugs.webkit.org/show_bug.cgi?id=302711) [snip] |
| WebGL 2 works on recent iOS hardware from Safari 15, which is also Capacitor 8's lowest iOS version | [Khronos wiki](https://wikis.khronos.org/webgl/Implementations/SafariiOS), [Capacitor 8](https://capacitorjs.com/docs/v8/updating/8-0) [snip] |

### Android Chrome and WebView
| Fact | Source |
|---|---|
| WebGPU needs Android 12+ on ARM, Qualcomm or Intel GPUs, and Android 16+ on Imagination. Samsung Xclipse is still "TBD" | [gpuweb status](https://github.com/gpuweb/gpuweb/wiki/Implementation-Status) [page] |
| Android WebView 154 exposed WebGPU on a Pixel Tablet, and three 0.185.1 ran on it. The team saw "no gain" and changed nothing | [onyourleft #680](https://github.com/openzigs/onyourleft/issues/680) [page] |
| Sources disagree on which WebView version turned it on. I found no official figure | [search result example](https://openpwa.net/compatibility/webgpu/) [snip] |

I found no first-hand report of a three.js WebGPU game inside Capacitor on iOS.

**What this means:** `WebGPURenderer` gives players two graphics backends, chosen by device, each needing its own testing and tuning. `WebGLRenderer` gives everyone the same one.

## 2. Test scene

Code is in `/tmp/claude-0/s/482237028964/scratchpad/renderer-test/` (temporary). The scene has 7 stairs, 35 bevelled tiles, cups, a die, 320 instanced confetti, 84 bulbs, 800 glow particles, an environment map and a 2048 soft shadow. Post is AO, depth of field, bloom, tone map, grade and vignette, with 4x MSAA.

### Bundle size (esbuild, tree-shaken, minified)
| Contents | 0.180 gzip | 0.187 gzip | 0.188 gzip |
|---|---|---|---|
| Renderer + the classes the game uses: **WebGL** | **130 KB** | 141 KB | 144 KB |
| Same: **WebGPU** (includes the fallback) | 190 KB | 228 KB | **235 KB** |
| Test scene, WebGL + three's own passes | 191 KB | 202 KB | passes removed |
| Test scene, WebGL + `postprocessing` + `n8ao` | 300 KB | 311 KB | 314 KB |
| Test scene, WebGPU + node post | not built | 307 KB | 317 KB |
| **Live game** (own post code, no libraries) | **207 KB** | 220 KB | 222 KB |

- WebGPU adds about 60 KB gzip on 0.180 and 90 KB on 0.188.
- `n8ao` alone is 103 KB gzip, because its neural-denoise weights are bundled. The effects used from `postprocessing` are 21 KB. The live game avoids both.

### Speed at 390x844, pixel ratio 1 (software GL, median of 15 frames)
| Variant | First pixels | Frame, no post | Frame, full post | CPU per frame, no post / post |
|---|---|---|---|---|
| WebGL 0.180, three's passes | 0.85-0.89 s | 121-128 ms | 419-427 ms | 1.1 / 2.2 ms |
| WebGL 0.180, postprocessing + n8ao | 0.86-0.89 s | 120-128 ms | 319-322 ms | 1.1 / 2.5 ms |
| WebGL 0.187, postprocessing + n8ao | 1.49-1.51 s | 105-110 ms | 292-299 ms | 1.1 / 2.3 ms |
| WebGL 0.188, postprocessing + n8ao | 1.44-1.49 s | 104-105 ms | 292-295 ms | 1.0 / 2.3 ms |
| WebGPURenderer 0.188, **WebGL 2 fallback** | 1.46-1.47 s | 84-88 ms | 269-278 ms | **2.0 / 3.4-4.5 ms** |
| WebGPURenderer 0.188, **WebGPU** | 1.98 s | 234 ms | 472 ms | 1.7 / 5.7 ms |

- "First pixels" is for the scene without post, from script start.
- The fallback used **1.5 to 2 times the CPU** of `WebGLRenderer`, which fits issue #30560. Its lower total frame time comes from different, not identical, AO and blur settings, so do not read it as a win.
- The WebGPU row is unfair to WebGPU: software WebGPU is slower than software WebGL, and it had to draw off-screen (below).
- First pixels got about 0.6 s slower after 0.180. The cause is mostly environment-map filtering: 236 ms per map on 0.180, 760-940 ms on 0.185-0.188. One project reports [a stall on iOS from this with 0.187](https://github.com/RaymandooMoon/Ainventory/pull/12) [page].

### Errors
| Case | Result |
|---|---|
| WebGL variants on 0.180, 0.186.1, 0.187 and 0.188 | No errors. `onBeforeCompile` and GLSL points worked on 0.180 and on 0.186.1-0.188 |
| `WebGPURenderer` drawing to a canvas, WebGPU backend | GPU process lost, **even with an empty scene**. Most likely a limit of software WebGPU here, not a three bug, but it means our automated screenshots could not cover that path |
| Same, drawn to an off-screen target | No errors |
| Current GLSL points under `WebGPURenderer`, both backends | `Material "ShaderMaterial" is not compatible`, and they are not drawn |
| `onBeforeCompile` under `WebGPURenderer` | Never called, and **no warning** |

### Look
With matched settings all the renderers reach the same quality. AO, bloom, blur and grade differences came from my settings, not the renderer. There is no visual reason to switch.

## 3. What a WebGPU port would cost here

- Custom GLSL is now the core of the game's look. `onBeforeCompile` is used in `shade.js`, `stairs.js`, `cups.js`, `cards.js`, `table.js` and the pool theme. `ShaderMaterial` is used for particles, sky, baking and the whole post chain. `shade.js` also rewrites two of three's shader chunks. **All of it would need rewriting in TSL.**
- WebGPU has no `gl_PointSize`. Particles must become instanced sprites, and their size maths differs: I had to scale by `1 / tan(fov / 2)` to match.
- `renderer.init()` is asynchronous, and node passes update once per animation frame. The manual `step()` and `render()` used for tests would need care.
- In return you would get compute particles, better AO that dims only indirect light, and SSGI. None is needed for this scene.

## 4. How WebGLRenderer covers each need

| Need | Approach | State in the live game |
|---|---|---|
| Layered AO | Baked height/AO map + contact blobs + half-res screen AO on High and Ultra | Built |
| Soft shadows | Custom contact-hardening filter in the shadow chunk | Built, tied to 0.180 |
| Bloom, grade, depth of field | One HDR target and a merged final pass | Built |
| Particles | GLSL points and instances | Built |
| Quality tiers | `tiers.js`: ratio, MSAA, AO, blur, taps, shadow size | Built |

Things to watch:
- **Do not add `n8ao` 2.1.0.** It [loses the WebGL context on A13/A14 iPads](https://github.com/N8python/n8ao/issues/59), with iPhone 12 Pro Max reports too [page]. 2.0.2 did not.
- **Do not build on `GTAOPass`.** It was the slowest WebGL chain here and is gone in r188.
- **Additive particles write alpha.** `AdditiveBlending` on an HDR target adds up alpha across the whole square, and `postprocessing`'s blur then drew visible squares [test]. Setting `blendSrcAlpha: ZeroFactor, blendDstAlpha: OneFactor` with `CustomBlending` fixed it. The live post chain ignores alpha, so this only matters if a library is added.
- **Context loss is the main iOS risk for WebGL.** Phones drop contexts in the background or under memory pressure ([example](https://github.com/tnecio/wesnothweb2/pull/60) [snip]). The live game now handles lost and restored contexts. Test it on a device, in Safari and in WKWebView, including on Ultra (3072 shadow map, ratio 2.5, 4x MSAA in half float), which uses the most memory.

## 5. Version: 0.180.0 now, 0.187.0 later

Live game snapshot, High tier, board view (the cup view also matched on the 0.187.0 port):

| three | Failed programs | Picture |
|---|---|---|
| 0.180.0 | 0 of 44 | Correct |
| 0.181.2 | 0 of 44 | Matches (average difference 0.3-0.5 out of 255) |
| 0.182.0, 0.187.0, 0.188.0 | **22 of 44** | Board, table and cups missing |
| 0.187.0 with the port below | 0 of 45 | Matches 0.180 (average difference 1.1-1.9 out of 255) |
| 0.188.0 with the port below | 0 of 45 | Matches 0.180 (1.1-1.9 out of 255) |

### Breaking changes that matter here
Release facts are from the [migration guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide) [page] or the packages [src].

| Release | Change | Effect on Sendy |
|---|---|---|
| r181 | Rough PBR materials get brighter; new environment filter | Small look change, slower start |
| **r182** | Shadow maps become real depth textures. With `PCFShadowMap` the shader gets a `sampler2DShadow`; `texture2DCompare` is gone | **Breaks `getShadow` in `shade.js`** |
| r182 | `PCFSoftShadowMap` deprecated, `PCFShadowMap` is soft | None; the game filters its own |
| **r183-r185** | `vColor` is always `vec4` | **Breaks `vec3 painted = vColor * ...` in `stairs.js`, and the cup material** |
| by r187 | `renderer.info` also counts shadow draws (old scene: 171 calls became 321) | Any draw-call budget reads higher, with no extra work done |
| r187 | Environment maps become cube maps; `CubeUVReflectionMapping` removed | None found; any future patch to that chunk would break |
| r188 | WebGL AO passes removed; hemisphere lights add specular; `iblIrradiance` removed | Paler wood in my test scene. Barely visible in the live game |
| r188 | `postprocessing` 6.39.6 requires three below 0.188 | Only if that library is added |

### The port, tested on 0.187.0 and 0.188.0
1. `world.js`: use `THREE.BasicShadowMap`, so the shader receives a plain `sampler2D` of depth. The blocker search needs raw depth, which `sampler2DShadow` cannot give.
2. `shade.js`: rename three's `float getShadow( sampler2D ` to an unused name and put the custom `getShadow` before the chunk, inside `#if NUM_DIR_LIGHT_SHADOWS > 0 || NUM_SPOT_LIGHT_SHADOWS > 0`.
3. `shade.js`: add `float texture2DCompare(sampler2D m, vec2 uv, float z){ return step(z, texture2D(m, uv).r); }` and read depth with `.r` in place of `unpackRGBAToDepth(...)`.
4. `stairs.js` and `cups.js`: use `vColor.rgb`.

It is about ten changed lines. A working copy is in `renderer-test/gameport/`.

### Why not upgrade now
- **No visible gain:** the ported picture matches 0.180.
- **Costs:** about 13 KB gzip, and environment maps that take 3 to 4 times longer to filter in this test. The game rebuilds its map in `bakeAll()`, including after a lost context.
- I found no iOS or Android fix in 0.181-0.188 that the game needs. That was a search, not a full read of every changelog.
- **Why 0.187.0 later, not 0.188.0:** 0.188.0 is six days old, changes ambient light and rules out `postprocessing`.

## 6. Rules to keep

1. Keep the exact pin: `"three": "0.180.0"`, with no `^`.
2. `shade.js` replaces text inside three's shaders, and a failed `.replace()` is silent. Add a test that runs `renderer.compile()` and fails if any entry in `renderer.info.programs` has `diagnostics.runnable === false`. That check caught every break above.
3. Prefer hooks in your own materials to edits of `THREE.ShaderChunk`, which affect every material.
4. Look at WebGPU again when three drops the "experimental" label, #30560 closes, and iOS 26+ covers nearly all your players.

## 7. Still open

- Real-device runs: an A13 or A14 iPhone, a recent iPhone, a mid-range Adreno and a Mali phone, each in the browser and in the Capacitor shell.
- Phone frame rates, memory use and heat for every tier.
- The Next.js production build. I bundled with esbuild, so its sizes will differ a little.
