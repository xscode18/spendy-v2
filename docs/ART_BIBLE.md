# Sendy art bible

**The idea:** a homemade board on a beer pong table, set up at the bottom of a drained swimming pool, golden hour sliding into night. It should look like a photographed miniature: real, worn, handled things.

**The test for everything:** would someone believe it was built and photographed? If it looks typed in, redo it.

## Palette
Red `#C8172C` · Cream `#F3EAD9` · Blue `#1B46C9` · Navy `#0B1A47` · Gold `#F3B52E` · Oak `#FFEACB` tint on scan · Pool turquoise `#1F7F9C` to `#6CC3CF` · Ink on cream `#131F4A`.
Never pure white or pure grey. "White" is always cream. Shadows lean blue-violet.

## Light (four beats, blended as the leader climbs; values live in `game/world/sky.js`)
| Beat | Key | Fill | Bulbs |
|---|---|---|---|
| Golden | low warm sun from the left, long shadows | cool blue sky at about a tenth of the key | dim |
| Low sun | deeper orange | same | half |
| Dusk | pink, half strength | violet | full |
| Night | soft moon | blue | the string bulbs carry the scene |

Rules: the key is always several times the fill. Only lights and glints may exceed 1.0 and bloom. Bulbs are warm white; red, white and blue is saved for parties and wins.

## Shading, in layers
1. Baked AO, bulb light and bounce light (`bake.js`), all tiers. 2. Contact shadows under everything that moves (`contacts.js`), all tiers. 3. Soft sun shadows that widen with distance. 4. Screen-space AO on High and Ultra only.

## Materials
Every solid surface goes through `std()`, `phys()` or `lit()` in `shade.js`. Start from a scan in `public/tex`, then add wear.
| Surface | Rough | Metal | Clearcoat | Notes |
|---|---|---|---|---|
| Cup plastic | .32 + scuffs | 0 | .55 | slight light through the walls |
| Beer / punch | .12 | 0 | 1 | meniscus, foam at the edge |
| Tiles: enamel | .30 to .42 | 0 | 0 | raised icons, edges worn to timber |
| Win tile | .27 | 1 | 0 | the only large metal |
| Oak treads, paint, table | .6 to .95 | 0 | 0 | scans |
| Tray rim | .6 | 0 | .9 | polished mahogany |
| Felt | .97 | 0 | 0 | fibre plus edge fuzz |
| Die | .34 | 0 | 1 | recessed pips |
| Card stock / foil | .6 / .27 | 0 / 1 | .35 | foil shifts with tilt |
| Can | .3 | 1 | .5 | condensation beads |
| Puddles | .035 | 0 | 0 | reflect sky and bulbs |

## Camera
33 degree lens; 46 in the lobby, so the whole name, the board and the sky fit above the panel. Shots: lobby, board, cup, close, dice, win. Springs only, never linear. Push in for suspense, pull back for scale.

## Motion
Anticipate, act, overshoot, settle. Exact timings: `docs/research/game-feel.md` section 4. Nothing slower than the original.

## Type
Alfa Slab One for anything shouted (names, titles, buttons, numbers). Barlow 600 for sentences. Screen sizes: titles 30 to 36, buttons 22 to 24, body 16 to 18, never under 14.

## Interface
Pieces of the same party: painted wood, enamel, cream card stock, brass, tape, cup plastic. Buttons are chunky and press down. No flat white web panels, no default controls, no emoji.

## What bad looks like
Flat white panels. Even lighting. Grey shadows. Perfectly clean surfaces. Visible repeats. Floating objects. Glow on things that are not lights. One material reused everywhere. Hexagonal spheres. Text sitting on busy detail. Anything that moves at constant speed.
