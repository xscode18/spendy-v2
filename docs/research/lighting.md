# Lighting for Sendy on phones

Researched 27 Dec 2026 against `game/world.js` and the installed three 0.180.0.

**How far to trust this**
- **[src]** read in package source or the repo. **[page]** page opened. **[snip]** seen only as a search extract (Arm, Meta, WebKit, Unity and ETASR hosts were blocked here), so open the link before quoting it.
- **[est]** my estimate for a mid phone (Adreno 6xx/7xx or Mali-G57/G610 class) at 780×1688 = 1.32 MP. No phone was available. Nobody seems to publish three.js pass timings for phones, so measure before locking tiers.
- The GLSL, contact blobs and bulb glow below were run on a copy of the game in headless Chrome (software GL) on three 0.180.0 and 0.186.1. They compiled on both and looked right. The Ultra post chain was **not** built.

## 1. What is wrong today

1. **Shadow softness is ignored.** `shadow.radius = 5` does nothing with `PCFSoftShadowMap` ([src] `LightShadow.js`). One texel is about 0.008–0.011 units, so edges are nearly hard.
2. **The stairs cannot shadow themselves.** The key points along (-0.35, 0.76, 0.55) from the camera side, so every riser faces it. No riser shades the tread below, and the board reads flat.
3. **It is lit like noon.** Key 2.7 + hemisphere 1.05 + environment 0.55 pushes white risers near clipping. In my test, bulb light and AO barely showed until these came down. **Rebalancing the lights matters more than any effect below.**
4. **AO alone will look weak.** Correct AO only dims indirect light, about 30% of a tread's light here (counting key and hemisphere only).
5. **Shadows cost 153 of 363 draws per frame** (4 players, board view), redrawn even when nothing moves.
6. **The canvas pass is split.** `render()` clears the canvas, then three draws the shadow map, then returns to the canvas. A tile GPU may store and reload the canvas for that. Fix: set `renderer.autoClear = true` for the main render, because three clears after the shadow pass ([src]), and `false` for the card overlay.

## 2. Version constraints

| Fact | Consequence |
|---|---|
| npm latest is 0.188.0; the [migration guide](https://github.com/mrdoob/three.js/wiki/Migration-Guide) already lists r189 [page] | We are 8 releases behind |
| r182 deprecates `PCFSoftShadowMap`; `PCFShadowMap` becomes soft: 5 hardware-filtered taps, per-pixel rotation, and `radius` works [page][src] | Best reason to upgrade |
| **r188 removes `GTAOPass`, `SAOPass`, `SSAOPass`** from the WebGL add-ons [page][src] | Do not build on GTAOPass |
| `postprocessing` 6.39.6 needs three `>=0.168 <0.188` [src] | r188 breaks its peer range |
| r187 rebuilds PMREM; r188 changes ambient specular and AO strength [page] | Look must be re-tuned there |
| n8ao 2.1.0 [loses the WebGL context on A13/A14](https://github.com/N8python/n8ao/issues/59) (iPads, reported on iPhone 12 Pro Max); 2.0.2 does not [page] | Pin 2.0.2, or use 2.1.2 with `depthMips = false` only after testing on an A14 |

**Recommendation:** move to three **0.186.1**, then tune. Expect small brightness changes (r181 altered rough specular).

## 3. Options compared

### Ambient occlusion

| Option | Work | Mid-phone cost [est] | Verdict |
|---|---|---|---|
| **Analytic, in the material** | ~40 ALU ops, 0 textures, 0 passes | 0.3–0.8 ms | **All tiers.** Exact for stairs, no noise, follows moving tiles |
| **Planar AO texture for the table** (canvas, at load) | 1 tap | <0.1 ms | **All tiers**, under tray, cans, stacks, board edge |
| Vertex AO by raycast | Free at run time | ~0 | Skip. Stair boxes only have corner vertices, so they cannot hold a crease; needs subdivision. [three-mesh-bvh](https://github.com/gkjohnson/three-mesh-bvh) speeds the rays if ever wanted |
| Generated lightmap | 1 tap + second UVs | <0.2 ms | Skip. Bulbs animate and the board is simple enough for formulas |
| **N8AO, half-res, "Performance"** | 8 AO + 2×4 denoise taps at ¼ of the pixels, plus composite | 3–6 ms plus the HDR target | **Ultra only** |
| three `GTAOPass` | Second full scene draw for normals, then 16 AO + 16 denoise taps at full res [src] | 10+ ms | **No**: slow and removed in r188 |

- N8AO's own numbers are 0.70 ms for Medium at 1080p on an **M5 Max**; half-res is 2–4× faster; it suggests Performance for mobile ([README](https://github.com/N8python/n8ao)) [page].
- Best phone evidence: Unity's tracker lists a Pixel 4 (Adreno 640) at [37 fps with URP SSAO, 60 without](https://issuetracker.unity3d.com/issues/android-urp-the-player-frame-rate-is-25-50-percent-lower-than-60-when-on-android) [snip]. That is at least 10 ms, though it is a bug report about a different SSAO.
- **So High should not have screen-space AO.** The formulas already cover the stairs, tiles and cups.

### Shadows

| Option | Taps per lit pixel | Notes |
|---|---|---|
| PCFSoft, r180 (now) | 16 | Fixed, narrow blur |
| PCF, r180 | 17 | `radius` works; bands when wide |
| **PCF, r182+** | **5** (each hardware-filtered) | Soft, slight grain. **Pick this** |
| VSM | 1, plus a 2-pass blur of the whole map | 2048² × 16 taps ≈ 67M fetches/frame. Light bleeds where cups meet tiles. Skip |
| PCSS | 17, then +34 in penumbra ([r180 example](https://raw.githubusercontent.com/mrdoob/three.js/r180/examples/webgl_shadowmap_pcss.html)) [page] | Skip; blobs give the "sharp at contact, soft when high" cue |

Arm's 2016 shadow talk also says 2×2 PCF is too little, larger kernels are expensive, and VSM bleeds ([slides](https://community.arm.com/cfs-file/__key/communityserver-blogs-components-weblogfiles/00-00-00-20-66/3_2D00_mmg_2D00_siggraph2016_2D00_shadows_2D00_marius.pdf)) [snip].

Stability: the light and its frustum are fixed, so there is no shimmer. Keep it that way: never fit the frustum to the camera. Set `shadowMap.autoUpdate = false` and `needsUpdate = true` only on frames where a caster moves.

### Bloom

| Option | Work | Cost [est] | Verdict |
|---|---|---|---|
| Existing halo sprites | Small overdraw | ~0.1 ms | Low, Medium |
| **Glow-only bloom** (§6) | Bulbs at ¼ res, 4 tiny blurs, one full-screen blend | 0.3–0.7 ms | **High.** No HDR target, no tone-mapping change |
| `UnrealBloomPass` r180 | 13 target switches, ~6.7 half-float taps/px; allocates unused depth buffers (fixed by r188) [src] | 1.5–3 ms + HDR target | Ultra, if on three's composer |
| pmndrs `BloomEffect` | 13-tap down, 10-tap up, 8 levels ≈ 7.6 taps/px [src] | 1.5–3 ms + HDR target | Ultra. Similar cost; gain is merging with tone mapping in one pass |

- A 2026 study on one tile-based phone GPU put whole-frame time at 10.29 ms for mipmap bloom, 11.49 Kawase, 14.12 Gaussian ([ETASR](https://etasr.com/index.php/ETASR/article/download/19101/6940)) [snip]. three's pass is already a mip chain, so do not expect that gap by switching library.
- Arm's dual filter, used in §6, comes from [SIGGRAPH 2015](https://community.arm.com/cfs-file/__key/communityserver-blogs-components-weblogfiles/00-00-00-20-66/siggraph2015_2D00_mmg_2D00_marius_2D00_slides.pdf) [snip].

### Anti-aliasing

- **Canvas MSAA (`antialias: true`) is the best deal.** Samples can stay in tile memory. A Pixel 6 test showed about 650 µs without and 800 µs with it ([article](https://medium.com/p/21794c479cb9)) [snip].
- **MSAA on a render target is not the same in three.** three only calls `invalidateFramebuffer` on Oculus Browser, in 0.180 through 0.188 ([src] `WebGLTextures.js`). Elsewhere the samples may be written to memory: 4 × (8 + 4) bytes × 1.32 MP ≈ **63 MB per frame**, unless the driver avoids it.
- RGBA16F at 4× is 256 bits per pixel. Arm's guidance has been [128](https://community.arm.com/support-forums/f/graphics-gaming-and-vr-forum/8530/multiple-render-targets-and-tilebuffer), now [256](https://documentation-service.arm.com/static/67a62b17091bfc3e0a947695) [snip], so it sits at or over budget and may shrink tiles.
- **SMAA** is three passes, 1–2 ms [est]. Use it on Ultra: N8AO's README says hardware AA does not work with its AO [page].

### Half-float on iOS

- Render to **RGBA16F**. WebKit engineers say `EXT_color_buffer_half_float` is exposed for WebGL 2 on iOS and to use 16-bit targets ([241399](https://bugs.webkit.org/show_bug.cgi?id=241399)); 32-bit float blending is missing on iPhone GPUs ([247240](https://bugs.webkit.org/show_bug.cgi?id=247240)) [snip]. These reports are from 2022–23.
- `R11F_G11F_B10F` halves bandwidth but needs [`EXT_color_buffer_float`](https://developer.mozilla.org/en-US/docs/Web/API/EXT_color_buffer_float) [snip]. Treat as optional.
- At start, make a 4×4 target and check `checkFramebufferStatus`. If it fails, drop to High.

## 4. Order and colour-space traps

three applies tone mapping and sRGB **only when drawing to the canvas**. In a render target both are off ([src] `WebGLPrograms.js`), so moving to a composer changes the picture:

1. **Correct Ultra order:** scene (linear HDR) → AO → bloom → tone map → sRGB → SMAA → dither → card overlay.
2. **Tone map once.** pmndrs: set `renderer.toneMapping = NoToneMapping` and add a Neutral `ToneMappingEffect` last. three's composer: leave it set and end with `OutputPass`.
3. **`toneMapped: false` stops working.** Bulbs, name tags and rings get tone mapped with everything else.
4. **Fog changes.** On canvas, fog mixes after tone mapping and sRGB (chunk order: tonemapping, colorspace, fog). In HDR it mixes before. Re-tune it.
5. **Halos and sparks brighten.** Their shader writes raw values. In HDR, use `pow(c, vec3(2.2))`.
6. **Transparent blends change.** The card's 0.62 black dim looks much lighter in linear; matching needs about 0.88. Draw the card to the canvas **after** post so its colours never change.
7. **N8AO gamma:** set `configuration.gammaCorrection = false` when tone mapping follows, or it encodes twice.
8. **N8AO half-res paints the sky black with a `scene.background` texture** ([#51](https://github.com/N8python/n8ao/issues/51)) [page]. Our sky is a dome mesh, so we are safe. Keep the dome.
9. **Bloom threshold must exceed lit white**, or white tiles glow. Use 1.0–1.2, and bulbs at 3–4× in HDR.
10. **Render targets before the canvas.** Leaving the canvas and coming back can force a store and reload.
11. **Dusk gradients band** in 8 bits. Add ±0.5/255 noise last.

## 5. Shader patch, all tiers

One function shared by every `MeshStandardMaterial`, so programs are still shared. It uses world position, so moving tiles stay correct. Constants mirror `PX, PZ, RISE, TH`.

**Crease formula.** For a wall of height `h` at distance `d`, open sky fraction is exactly `V = ½ + ½·d/√(d²+h²)`. On a tread (h = 0.45): 0.52 at d = 0.02, 0.61 at 0.1, 0.90 at 0.6. For the gap between tiles, use both walls: `V = V₁ + V₂ − 1`, which gives 0.37 mid-gap.

**Bulb formula.** A row of point bulbs with spacing `P` sums to `π/(P·ρ)·(1 + 2e^(−2πρ/P)·cos(2πx/P))`. So a row fades as **1/ρ, not 1/ρ²**, with bright pools close in. Colours repeat every 3 bulbs and blend to an average as `e^(−2πρ/3P)`. One evaluation replaces 96 point lights.

```glsl
varying vec3 vSP;                       // world position
uniform vec3 uBulb[3], uShadowTint;     // red, white, blue in linear × brightness; tint (0.80, 0.92, 1.25)
uniform float uAO, uGlow, uBounce;      // 1.0, 0.16–0.20, 0.35
float sSun = 1.0;
const float S_PX = 1.2, S_PZ = 1.25, S_RISE = 0.45, S_TH = 0.15, S_HALF = 0.54;
float sWall(float d, float h) { d = max(d, 0.0); h = max(h, 0.0); return 0.5 + 0.5 * d / sqrt(d*d + h*h + 1e-5); }

vec4 sStairs(vec3 p, vec3 n) {          // x = visibility, yzw = colour of the blocker (for bounce)
  float ax = abs(p.x), r = max(floor((S_PZ*0.5 - p.z + (n.z > 0.7 ? 0.02 : 0.0)) / S_PZ), -1.0);
  if (ax > 3.26) return vec4(n.y > 0.7 && r >= 0.0 ? sWall(ax - 3.25, min(r + 1.0, 8.0)*S_RISE*smoothstep(0.0, 0.6, S_PZ*0.5 - p.z) - p.y) : 1.0, 0.78, 0.55, 0.32);
  if (r > 6.5 && n.y > 0.7) return vec4(1.0);
  vec3 paint = mod(r + 1.0, 2.0) < 0.5 ? vec3(0.64, 0.02, 0.04) : vec3(0.9);
  float yT = (r + 1.0)*S_RISE, v = 1.0;
  if (n.y > 0.7) {                      // tread or tile top: the riser behind
    v = sWall(p.z + (r + 0.5)*S_PZ, yT + S_RISE - p.y);
    if (r >= 0.0 && p.y < yT + 0.03) {  // wood between the tiles
      float dx = abs(fract(p.x/S_PX + 0.5) - 0.5)*S_PX - S_HALF, dz = abs(p.z + r*S_PZ) - S_HALF;
      if (ax > 2.94) v *= sWall(ax - 2.94, S_TH);
      else if (dx > 0.0) v *= sWall(dx, S_TH) + sWall(S_PX - 2.0*S_HALF - dx, S_TH) - 1.0;
      if (dz > 0.0 && ax < 2.94) v *= sWall(dz, S_TH);
    }
  } else if (n.z > 0.7) { v = sWall(p.y - r*S_RISE, 0.5); paint = vec3(0.72, 0.45, 0.22); } // riser foot
  return vec4(v, paint);
}
vec3 sBulbs(vec3 p, vec3 n) {
  float r = floor((S_PZ*0.5 - p.z + (n.z > 0.7 ? 0.02 : 0.0)) / S_PZ), b = clamp(n.z > 0.7 ? r : r + 1.0, 0.0, 7.0);
  vec2 L = vec2((b + 1.0)*S_RISE - 0.10, S_PZ*0.5 + 0.03 - b*S_PZ) - p.yz;
  float rho = length(L) + 1e-4;
  float wrap = clamp((dot(n.yz, L/rho) + 0.5) / 2.25, 0.0, 1.0);     // w = 0.5, divided by (1+w)² to conserve energy
  float win = clamp(1.0 - pow(rho/1.4, 4.0), 0.0, 1.0);              // reaches zero at 1.4 units
  float fall = 5.70 * win*win / (rho + 0.10);                        // π/P = 5.70, P = 0.551
  float k = (p.x + 3.03) / 0.551, pool = 1.0 + 2.0*exp(-11.40*(rho + 0.06))*cos(6.28319*k);
  vec3 h = uBulb[0]*cos(2.0944*k) + uBulb[1]*cos(2.0944*(k - 1.0)) + uBulb[2]*cos(2.0944*(k - 2.0));
  vec3 c = max((uBulb[0] + uBulb[1] + uBulb[2])/3.0 + 0.6667*exp(-3.80*rho)*h, 0.0);
  return c * wrap * fall * pool * uGlow * clamp(1.0 - (abs(p.x) - 3.25)/1.5, 0.0, 1.0);
}
vec3 sMulti(float v, vec3 a) {          // multi-bounce AO: pale surfaces darken less. Same fit three adopted in r188
  return max(vec3(v), ((v*(2.0404*a - 0.3324) + (-4.7951*a + 0.6417))*v + (2.7552*a + 0.6903))*v);
}
```

Insert after `#include <lights_fragment_maps>`:

```glsl
{ vec3 wn = inverseTransformDirection(nonPerturbedNormal, viewMatrix);
  vec4 st = sStairs(vSP, wn); float vis = mix(1.0, st.x, uAO);
  float lit = sSun * smoothstep(-0.1, 0.5, dot(nonPerturbedNormal, directionalLights[0].direction));
  vec3 fill = sMulti(vis, diffuseColor.rgb) * mix(uShadowTint, vec3(1.0), lit);      // cool-blue shadow
  irradiance = irradiance*fill + (1.0 - vis)*st.yzw*uBounce*1.5 + sBulbs(vSP, wn);   // AO, bounce, bulbs
  iblIrradiance *= fill;
  radiance *= clamp(pow(saturate(dot(normal, geometryViewDir)) + vis, exp2(-16.0*material.roughness - 1.0)) - 1.0 + vis, 0.0, 1.0);
  reflectedLight.directDiffuse *= mix(1.0, vis, 0.35); }                             // artistic: AO on key light too
```

```js
const A = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]';
const src = THREE.ShaderChunk.lights_fragment_begin; if (!src.includes(A)) throw new Error('three chunk changed');
const BEGIN = src.replace(A, A.replace('directLight.color *=', 'sSun =')).replace(/(sSun = [^;]*;)/, '$1 directLight.color *= sSun;');
function patch(sh) {                                   // material.onBeforeCompile = patch (one shared function)
  Object.assign(sh.uniforms, U);
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSP;').replace('#include <worldpos_vertex>',
    '#include <worldpos_vertex>\n{ vec4 q = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\nq = instanceMatrix * q;\n#endif\nvSP = (modelMatrix * q).xyz; }');
  sh.fragmentShader = sh.fragmentShader.replace('#include <lights_pars_begin>', '#include <lights_pars_begin>\n' + PARS)
    .replace('#include <lights_fragment_begin>', BEGIN).replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\n' + BODY);
}
```

- **Party mode:** the chase in `step()` flashes whole colour groups, so set `uBulb[j] = BC[j] * brightness` per frame. Light then matches the bulbs exactly.
- **Bounce** is the same `1 − V` times the neighbour's paint: red risers tint tile backs, pine warms risers. No extra lights.
- **Apply AO to stairs, tiles and table only.** Cups need a variant without `sStairs`, or tests on world position will catch cup walls.
- **Shadow tint:** (0.80, 0.92, 1.25) keeps about 92% of luminance, so shadows turn blue rather than darker. Do not go past about (0.7, 0.9, 1.4) or white tiles look dyed.
- `iblIrradiance` is gone in r188; delete that line if you upgrade that far.

## 6. Contact blobs, bulb glow, reflections

**Blob sizing.** For a base of radius `R` at height `h` above the ground: `halfWidth = 1.9R + 1.23h`, `opacity = 0.85·R²/(R²+h²)`. Both follow from sphere-over-plane occlusion ([Quilez](https://iquilezles.org/articles/sphereao)), whose half-strength radius is 0.77h.

| Cup height | 0 | 0.15 | 0.3 | 0.6 | 0.95 (hop peak) |
|---|---|---|---|---|---|
| Half-width | 0.43 | 0.62 | 0.80 | 1.17 | 1.60 |
| Opacity | 0.85 | 0.59 | 0.31 | 0.11 | 0.05 |

- `R` = 0.206 × cup scale; 0.35 for the die; 0.16 for balls. Skip any below 0.02 opacity.
- One `InstancedMesh` of flat quads for everything, 0.004 above the surface: tile top (`tilePos().y` + tile offset), otherwise `groundAt()`. Quads do not bend over steps, which is hidden because they fade as cups rise.
- Fragment: `a = opacity*(1-r²)²; rgb = pow(mix(vec3(1), vec3(0.10,0.13,0.24), a), vec3(enc))`. Blend with `blendSrc: ZeroFactor, blendDst: SrcColorFactor`, `depthWrite: false`. `enc` = 1/2.2 on canvas, 1 in HDR.

**Glow-only bloom (High).** All targets are RGBA8, drawn **before** the main scene:
1. ¼-res target with depth: draw cups and sign in flat black (layer 2), then bulbs (layer 1). About 20 extra draws.
2. Dual filter ¼ → ⅛ → 1/16 → ⅛ → ¼. Down: `(4·c + 4 corners)/8`. Up: `(4 axis taps at 2h + 2·4 diagonal taps at h)/12`, with `h` = half a source texel.
3. Last draw in the canvas pass, before the card: full-screen triangle × 0.6, `blendSrc: One, blendDst: OneMinusSrcColor`. This screen blend cannot clip. Hide the halo sprites when it is on.

My test drew the glow after the scene: same image, wrong order for tile GPUs. Use the order above.

**Generated reflections.** Keep the PMREM scene; it costs nothing per frame. Add the string bulbs as emissive dots **1.5–2° wide at 8–15× brightness**, since the 256-pixel cube has about 0.35° per texel and smaller dots drop out. Add a warm lower band for the table and a pink-to-navy dusk gradient, and cut the white panels (now 4–9×) by about half. Rebuild only at load.

## 7. Recommended stack

**Light rig for every tier** (tested start point, tune by eye): key `#ffd9b0` at **1.7** from (-9, 11, -8), target unchanged; hemisphere `#b9c8ff` / `#8a6a55` at **0.55**; `environmentIntensity` **0.40**; `uGlow` 0.20. The key now comes from behind, so stairs and tiles cast short shadows toward the camera. Trade-off: cup fronts and the sign go darker. If names get hard to read, move the key to z ≈ -4 or add an unshadowed front fill at about 0.4.

| | Ultra | High | Medium | Low |
|---|---|---|---|---|
| Aimed at | Recent flagships | Good phones, **default** | Mid phones | Old or hot phones |
| Pixel ratio cap | 2 | 2 | 1.5 | 1.0–1.25 |
| Analytic AO, bounce, blue tint | Yes | Yes | Yes | AO + tint |
| Bulb wrap light | Yes | Yes | Yes | Average colour only (drop `h`, `pool`) |
| Table AO texture, contact blobs | Yes | Yes | Yes | Yes, blobs replace cup shadows |
| Sun shadow (PCF, r182+) | 2048, radius 3 | 2048, radius 3 | 1024, radius 2 | Off, or 1024 drawn once for static props |
| Shadow updates | When casters move | When casters move | When casters move | Once |
| Screen-space AO | N8AO half-res, Performance, radius 0.5, intensity ~1.5 | No | No | No |
| Bloom | HDR mip bloom, threshold 1.1, strength 0.25 | Glow-only | Halo sprites | Halo sprites |
| Anti-aliasing | SMAA | Canvas MSAA | Canvas MSAA | Canvas MSAA |
| Main target | RGBA16F, no MSAA | Canvas | Canvas | Canvas |
| Extra GPU over a plain scene [est] | 8–14 ms | 2–4 ms | 1–2 ms | <1 ms |

- Keep `antialias: true` on every tier. It is fixed at context creation, the card overlay needs it, and tiers can then switch live.
- On Ultra lower `uAO` to about 0.7, so N8AO does not darken the same creases twice.
- Start on High. Offer Ultra only after a second or two of steady frames. The governor in `main.js` only lowers resolution; have it step the tier down first, then resolution, and never climb mid-game.

## 8. Build order

1. Light rig, `autoClear` fix, shadow updates on demand. Biggest gain, least risk.
2. three 0.186.1 with `PCFShadowMap`.
3. Shader patch and contact blobs.
4. Environment bulbs and table AO texture.
5. Glow-only bloom for High.
6. Ultra chain last, and only if High still looks short of the goal.

**Measure on phones before locking tiers:** one A13/A14 iPhone, one recent iPhone, one Mali-G57/G610 phone, one Adreno 6xx phone. Check a 10-minute session for heat, context loss on Ultra, and tile text legibility with the key behind.
