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

## Effects
All of them live in `game/world/fx.js`, are pooled, and are lit like everything else. Only the ones marked * give off light.
| Effect | What it looks like | When |
|---|---|---|
| Dust ring | low billows with a lit and a shaded side, hugging the tile | every landing, larger the harder it is |
| Splash | first a few tongues of liquid leaving the rim together, then round drops, clear in the middle, dark at the rim | hard landings, drinking, Boost, the clink, the win. Amber, pink in No booze, clear in a water round |
| Wet marks | thin glossy spots that dry in 3.5 to 6 s | where a drop comes down |
| Rope | a round rope of liquid or of the player's colour that sags, thins and breaks into beads, 0.2 to 0.5 s | pouring, Boost, Swap, the jump onto the letters |
| Can spray | a jet and flecks of foam from the hole, then a pour | Shotgun |
| Puff | a breath of tinted mist with a few hot flecks | someone joins or leaves, Boost, Dare, Make a rule, the win |
| Smoke | soft billows, slow | the grill, a one, the skid off Win |
| Sparks * | thin streaks that cool as they die, never a round blob | Safe, the clink, fireworks |
| Glint * | one short flash where things touch, under size 3 | each pair of lips in the clink; larger only for the camera on Snap |
| Bulbs * | dim amber with a filament, bright all light, a halo by bloom | always; they chase in red, white and blue at parties |
| Spotlight * | a beam, or a lamp that stutters and dies | the winner; the near miss on Win |
| Fireworks * | a shell climbs, breaks and lights the table, gone before it meets the skyline | the win |
| Confetti, ping-pong balls | curled paper that glitters as it turns; balls that bounce off the table | the win |
| Trails | sparks, bubbles, confetti or smoke behind a cup | whoever picked one |
| Air | pollen in the sun, fireflies after dark, a moth round one bulb | always, few |
| Card foil | a band of light that moves with the tilt | every card |

One hero effect at a time, and never over a word someone has to read. With less motion: no flashes, no chasing bulbs, no firework show, no shake, and small splashes.

## Type
Alfa Slab One for anything shouted (names, titles, buttons, numbers). Barlow 600 for sentences. Screen sizes: titles 30 to 36, buttons 22 to 24, body 16 to 18, never under 14.

## Interface
Pieces of the same party: painted wood, enamel, cream card stock, brass, tape, cup plastic. Buttons are chunky and press down. No flat white web panels, no default controls, no emoji.

## What bad looks like
Flat white panels. Even lighting. Grey shadows. Perfectly clean surfaces. Visible repeats. Floating objects. Glow on things that are not lights. One material reused everywhere. Hexagonal spheres. Text sitting on busy detail. Anything that moves at constant speed.
