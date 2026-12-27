# Assets used by the pool setting

Everything downloaded is CC0 (public domain) from [Poly Haven](https://polyhaven.com). No credit is required; it is recorded here so it can be traced.

| File | Source | What was done |
|---|---|---|
| `public/tex/sky_pool_front.webp` | [The Sky Is On Fire](https://polyhaven.com/a/the_sky_is_on_fire), 8K HDR | The 120 by 52 degrees facing the sunset, tone mapped with the same curve as `sky.webp`, clipped yellow brought back to pale gold, dithered, 2048 x 896, 38 KB |
| `public/tex/sky.webp` | The same panorama | Built by `tools/build-textures.py`; used for the rest of the dome |
| `mosaic`, `plaster`, `cracks`, `coping`, `patio`, `table` | See `docs/ASSETS.md` | Shared scans |
| `public/mdl/` plastic_monobloc_chair_01, plastic_crate_02, boombox, rubber_duck_toy, lifebuoy, WetFloorSign_01, potted_plant_04, football | Poly Haven models of the same names | Shared, converted earlier |

Built in code (`game/world/themes/pool-props.js`): garden hose, skateboard, kettle grill and smoke, pool lamps, moth, dry leaves, depth signs, chalk scoreboard, chalk and skate marks, painted floor shadows, lit windows. In `pool.js`: pool shell, ladder, fence, hedges, palms, houses, trees, string lights.

## Rebuilding the sky crop
The panorama centre used is 0.665 of its width. `sky.js` expects the crop to start at 0.4983 of the panorama, span 0.33325 of it, and run from 2 degrees below the horizon to 50 above.

1. Download `the_sky_is_on_fire_8k.hdr` and the 4K version.
2. Exposure: `0.9 /` the 72nd percentile of luminance over rows 0 to 1063 of the 4K file, times 0.62.
3. Curve per channel: `x * (1 + x / 9) / (1 + x)`, then sRGB.
4. Above 0.55 luminance, blend up to 55% towards luminance times (1.06, 0.93, 0.70). Keep blue at or above 0.46 of luminance, and green at or below 0.93 of red plus 0.05.
5. Resize to 2048 x 896, add under one step of noise, save as WebP quality 84.
