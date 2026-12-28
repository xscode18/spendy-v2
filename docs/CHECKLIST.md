# Checklist

The brief, line by line. First checked on 27 December 2026 by an inspector who built none of it, by opening the code, running the tests and looking at pictures. Brought up to date on 28 December, after the new ending was built and every test was run again, on the version that ships: commit `6bb537a`, build `1330633187`. Rounds 1 to 9 of the look are from before the new ending; round 10 looked at the ending only. **No real phone was used, and no frame rate was measured.**

**202 requirements:** 162 done, 26 partly done, 2 not done, 10 dropped by the owner, 2 given to the owner in chat.

**The game does not pass the brief's own look bar yet.** The bar is 8 or more for every item, an average of 9, and no automatic fail. The last round gave an average of about 8.6, a lowest mark of 7, and found one automatic fail (section 11).

Final pictures are in `docs/after/`. Pictures named without a folder are in `docs/checklist/`; they are from before the last look rounds, so details can differ. Files named without a folder are in `game/`, `docs/` or `tests/`. "Final run" means the last test run on the build above: in headless Chromium with software drawing, most of it on Low with drawing switched off.

## What can still be closed on this machine

1. **The outline of the cup whose turn it is, on a shared tile,** breaks into dashes that change every frame. This is the automatic fail.
2. **Marks of 7:** snow on the cabin steps looks painted on; initials on shared tiles are only 5 to 6 px tall and cups hide the picture on their tile; while the die lies, the board is pushed against the right edge and its top row goes under the score bar; with 16 players the ending is crowded.
3. **The cup whose turn it is can be hidden** in a very low, wide window: at 568x320 on 2 of 34 tiles, on none at the seven other sizes tried. On short phones it hops out of the top of the picture for up to 0.2 s.
4. **Table ready behind the lobby** later than 4 s when the processor is slowed 4 times. Painting the textures in a worker is the next step (`PERFORMANCE.md`).

Two more are partly done by choice or by nature: no benchmark at the start, and some garbage in the frame loop. Everything else marked partly done needs a real phone, a person's ears, or Xcode and Android Studio.

## 1. Why it looked basic: fix all of it

| Requirement | State | Evidence |
|---|---|---|
| Ambient occlusion and contact shadows, nothing floats | done | `world/bake.js`, `world/contacts.js`; `before-now.jpg`, `themes.jpg` |
| Shadows not washed out by the fill light | done | Sun carries the scene (`world/sky.js`); clear long cup shadows in `motion.jpg` |
| Post-processing: bloom, grade, depth of field | done | `world/post.js`; soft background behind every card, `cards-b.jpg` |
| Bulbs light what is around them | done | Baked per bulb colour (`bake.js`, `shade.js`); night board in `win-winnercard-chug-16-replay-night.jpg` |
| No flat painted cylinder and disc for a backdrop | done | Modelled pool, garden, houses (`themes/pool.js`); `before-now.jpg` |
| Liquid with depth, foam and bubbles | done | `world/cups.js` lines 55 to 70; `motion-2.jpg` (drink) |
| More than a colour map and one roughness value per material | done | Scans with normal and roughness maps in `public/tex`, wear in `stairs.js`, `die.js`, `hero.js` |
| Fine detail on cups, cans and die | done | `die-now-before.jpg`, `win-winnercard-chug-16-replay-night.jpg` |
| Music and ambient sound exist | done | `game/audio/songs.js`, `ambience.js`; `audio.test.js` |
| Vibration on iPhone | **partly done** | Native calls written (`audio/haptics.js`, test "uses the browser, the native plugin, or nothing"). The iPhone app has never been compiled. In Safari it cannot work |
| Fonts bundled | done | `app/game.ts` imports `@fontsource`; no Google address left in `game` or `app`; offline test passes |
| No `latest` versions | done | `package.json`: every version exact |

## 2. What must not change

| Requirement | State | Evidence |
|---|---|---|
| 35 tiles in order, 5 by 7 snake, Start 0, Win 34 | done | `rules.test.js`: "keeps the board shape"; `game/board.js` is byte for byte the imported one |
| Card titles, texts, buttons, dares, suggested rules word for word | done | `rules.test.js`: "matches the original word for word" |
| Three modes with exact amounts and swaps | done | `rules.test.js`: "every tile in every mode", "drinks the same amount" |
| Exact landing on Win, bounce on overshoot | done | `rules.test.js`: "lands exactly on Win or bounces back, from every tile and roll" |
| Boost and Back 5 resolve the tile they land on | done | `rules.test.js`: two tests by that name |
| Swap, Make a rule, Dare ideas, Chug with Stop, Snap 10 min, TikTok 60 min | done | `rules.test.js`: "special cards" |
| Water round after every 4 full rounds | done | `rules.test.js`: "has a water round after every 4 full rounds" |
| "Skip this one" on every card that had it | done | `rules.test.js`: the list is checked for every card in every mode |
| 2 to 16 players, unique names, join level with last, remove, last place rolls first in a rematch | done | `rules.test.js`: "rounds and players" |
| Tap Roll or flick up to throw | done | Code: `main.js` lines 304 to 312. Flick tried in the real game today: it threw, with the direction and strength of the flick |
| Drag to look around, tap a tile to read it | done | `main.js` lines 305 to 311; both tried in the real game today |
| Save and resume; an old `sendy_v3` save loads | done | `rules.test.js`: "loads a sendy_v3 save with everything intact"; `features.test.js` "upgrades a v3 save" |
| Die from `crypto.getRandomValues`, decided before the animation | done | `rules.test.js`: "comes from crypto", "is decided before the animation" |
| The die always lands on that number | done | `engine.test.js`: "shows the number the game decided, in 1,000 simulated throws". Final run: 1,000 fresh random throws, mean 1.40 s, longest 1.84 s, 0 wrong, 0 not flat, 0 outside the tray |
| Nothing changes the odds in Classic | done | `rules.test.js`: "is fair" (60,000 rolls); no feature touches `rollDie` |
| "made by Xavier.balls" in the lobby | done | `rules.test.js`: "shows the credit"; `before-now.jpg` |
| Sendy name, solo cup, red, white, blue and gold kept | done | `before-now.jpg` |
| Classic plays exactly as before | done | All 104 tests in `rules.test.js` pass; the other files bring it to 416. Final run: 27 whole games in the real game, 2,277 turns, 0 differences from the rules. What happens after the first Win is new, because the owner asked for it (section 13) |
| Party+ switch in the lobby | **dropped by the owner** | Owner: Classic only (`DECISIONS.md`, Scope) |

## 3. Plan and working method

| Requirement | State | Evidence |
|---|---|---|
| Work on a branch, never on main | done | `git branch`: `claude/sendy-overhaul`; no remote copy of it |
| Pinned, builds, runs | done | A clean copy of the earlier commit `73969e5`: `npm install`, `npm run build`, `npm run dev` and `npm run preview` all work, no build warnings. `npm run build` repeated on `6bb537a`: no errors |
| Rules tests before any visual change | done | Commit `62e2914` comes before `f87c38e` |
| Before pictures at 390x844 and 360x740, every scene | done | `docs/before`: 26 pictures in each size |
| Baseline draw calls, triangles, texture memory, frame time | done | `docs/before/stats-*.json`; memory in `research/mobile.md` section 1 |
| Five research files with sources and a recommendation | done | `docs/research`: 17 to 32 links each |
| A small test of both renderers | done | `research/renderer.md` sections 2 and 5 |
| Timing table for every action | done | `research/game-feel.md` section 4 |
| Art bible: palette, light, materials, camera, timing, effects, type, what bad looks like | done | `ART_BIBLE.md`, with its own effects table (17 rows). Exact timings are in `research/game-feel.md` section 4 |
| Vertical slice before the wide build | done | Commit `f87c38e` before `7760ab1`; `docs/progress/first-look.jpg` |
| `world.js` split, public functions kept | done | `game/world/` (27 files), `CONTRACTS.md` |
| At least 3 review rounds with fresh reviewers | done | Nine look rounds, each followed by fixes except the last, plus separate play and speed rounds. Marks in section 11 |
| Keep going until everything passes | **partly done** | Nine look rounds were done, but the bar was not reached. See section 11, rubric |

## 4. Lighting, shadows, rendering

| Requirement | State | Evidence |
|---|---|---|
| Golden hour sliding into dusk, rich, never muddy, like a miniature | done | `before-now.jpg`; night board |
| Warm low key light, less fill, cool shadows | done | `before-now.jpg`, `die-now-before.jpg` |
| Bounce light: red risers on tiles, wood under cups | done | `bake.js` target B, used in `shade.js`; subtle in pictures |
| Bulbs light steps and table without dozens of lights | done | One sun, one rim, one hemisphere light in `sky.js`; night board |
| Baked AO on everything static, every tier | done | `bake.js`; Low picture in `nobooze-low-320.jpg` |
| Contact shadow that tightens on landing and fades on rising | done | `contacts.js` `add(... h ...)`; `motion.jpg` |
| Screen-space AO on High and Ultra, reduced size, denoised | done | `tiers.js` `ao`, `post.js`; no dirty halo seen |
| Soft, stable shadows, sharp at contact | **partly done** | Round 9: no speckles and no crawling shadow in seven motion strips, lowest mark 8. All drawn in software, in the pool, on Medium. A phone has to confirm it |
| Shadow camera tight to the screen | done | `sky.js` fits it to the table, about 23 units wide; by choice not to the screen, so it never shimmers |
| Better environment map with sunset, bulbs, soft overhead | done | `sky.js` lines 58 to 67 |
| Tone mapping, bloom on lights only, grade, vignette, anti-aliasing | done | `post.js`, `GRADE` in `shade.js`; no chromatic aberration |
| Depth of field in close-ups only | done | `post.js`; used behind cards and in close shots |
| Haze, dust and pollen, a few fireflies at dark | done | `fx.js` lines 253 to 262. Off on Low by design |
| Sky moves to night as the leader nears Win | done | `HOURS` in `world.js`; day and night boards differ clearly |
| Colour textures sRGB, data textures linear | done | `srgb: false` on roughness and normal maps in `textures.js`, `die.js`, `stairs.js`, `table.js` |

## 5. Materials and models

| Requirement | State | Evidence |
|---|---|---|
| Every source and licence recorded, all compressed | done | `ASSETS.md`, `ASSETS-pool.md`, `ASSETS-themes.md`; webp and compressed glb |
| Cups: rolled lip, ridges, stepped base, light through the wall, scuffs | done | `cups.js`; close cups in `themes.jpg` win row |
| Initials readable from the board view | **partly done** | Alone on a tile, yes, about 10 px high. On a shared tile they are 5 to 6 px, and the R on Rosa's cup can be read as H or B: `docs/after/390x844/board-16.jpg` |
| Liquid: depth, curved edge, foam, sloshes and settles | done | `cups.js`, `surface()` in `moves.js`; `motion.jpg` |
| Amber, and bright punch in No booze | done | `nobooze-low-320.jpg`: pink in every cup |
| Board: painted wood, worn edges, brush marks, screws, rounded edges | done | `stairs.js`; `before-now.jpg`. Screws are on some boards only, on purpose |
| Tiles: thick, rounded, raised icons | done | `die-now-before.jpg` |
| Each tile type its own character: gold Win, enamel sips, warning Shotgun and Finish | done | Hazard stripes, checks, scalloped red, brass Win in `before-now.jpg` |
| Icons and words readable at arm's length | **partly done** | Readable in the pictures. A cup hides the top right of its own tile and touches the row above. Arm's length needs a phone |
| Die: rounded resin, recessed pips, clearcoat, inner depth, edge wear, opposite faces 7 | done | `die.js`; replay close-ups in `win-winnercard-chug-16-replay-night.jpg`; `FACE` in `physics.js` |
| Tray: felt fibre, stitched border, polished rim | done | `die-now-before.jpg` |
| Cards: thick stock, foil that shifts, embossing, edge, bend | done | `cards.js`; bend in `motion.jpg` (deal) |
| Every card type its own picture, frame colour and small animation | done | 20 scenes in `cardart.js`, each returns a moving pose; `cards-a.jpg`, `cards-b.jpg` |
| Cans: brushed aluminium, condensation, tab, own label | done | `hero.js`, `canPrint` in `textures.js`; shotgun strip in `motion.jpg` |
| Table: gaps, knots, water rings, crumbs, spills | done | `table.js`; `die-now-before.jpg` |
| Real layered depth instead of a flat backdrop | done | Pool, coping, fence, hedges, palms, houses, trees: `before-now.jpg` |
| Grass by the table | **dropped by the owner** | Owner asked for something in place of grass; the drained pool is the default |
| Plants with wind, houses with lit windows, chairs, grill with smoke, speaker that pulses to the music | done | `themes/pool.js`: `win`, `CHAIRS`, `grill`, `smoke`, `boombox` reads `sound.beat` |
| A cooler | done | Under the boombox in the pool (`cooler` in `pool-props.js`), right edge of `small-touch-cooler.jpg`, last picture. Replaced the crate: one draw call less |
| Background quieter than the board | done | `before-now.jpg` |
| Giant cup and letters as hero props | done | `hero.js`; `themes.jpg` |

## 6. Animation and camera

| Requirement | State | Evidence |
|---|---|---|
| Anticipation, action, overshoot, settle on every move | done | `moves.js`: crouch, flight, squash springs in each move; `motion.jpg`. Weight in motion is judged again in section 11 |
| Turns not slower than before | done | Code times (hop .24, last .29, swap 1.1, win 1.6 s) are at or under the measured old ones in `game-feel.md` section 2 |
| Anything over 1 s can be skipped with a tap | done | `main.js` line 304: a tap runs the clock 8 times faster |
| Hop: squash, stretch, tile dips, slosh, dust, contact shadow, rising pitch | done | `hop`, `land` in `moves.js`; `audio.test.js` "climbs a scale as a cup hops" |
| Throw: follows the flick, real tumble, camera tracks, shake, slow-down, number pops | done | `createShow.roll`; `motion.jpg` (throw) |
| A 6 and a 1 have their own moment | done | `roll()`: confetti and jump, or flop and a tipped cap. Read in code |
| Card: bends, flips, catches light, soft bounce | done | `motion.jpg` (deal) |
| Card flies from a visible deck | done | A deck rises at the bottom edge, the top card leaves it, then it drops away (`cards.js`); frames in `plate-water-deck.jpg`, bottom row. Why it is not the one on the table: `DECISIONS.md` |
| Card tilts with the finger | done | `world.tilt` on pointer move |
| Card tilts with the phone | **partly done** | Finger tilt works. iPhones now ask through a switch in Settings that only shows there, and once per visit on Start or Continue (`features/tilt.js`, `gaps.test.js` "tilting cards on an iPhone"). Never tried on a real iPhone or Android phone |
| Drink: lift, tip, level drops per gulp, wobble | done | `drink()`; `motion-2.jpg` (drink), taken earlier the same day |
| Shotgun: shake, puncture, spray, crumple, toss | done | `motion.jpg` (shotgun) |
| Push-ups by the cup in No booze | done | `pushups()`; read in code |
| Boost: tile compresses, launch with a trail | done | `launch()`; `motion-2.jpg` (boost), taken earlier the same day |
| Back 5: tumbles down, bonks on each step | done | `motion.jpg` (back5): cup now stays in frame |
| Swap: orbit with ribbons | done | `swap()`; `motion-2.jpg` (swap), taken earlier the same day |
| Social: gather, clink, splash | done | `motion.jpg` (social) |
| Water round: all cups gather, clink, splash | done | After the card all cups fly in, clink and splash clear water (`gather` in `moves.js`); frames in `plate-water-deck.jpg`; `gaps.test.js` "water round" |
| Bounce off Win: light flickers, cup skids back | done | `wobbleEdge()`, `fx.flicker`; read in code |
| Win: sweep, spotlight, podium, fireworks, confetti, ping-pong fountain | done | `celebrate()`; `themes.jpg` win column |
| Idle life: look at the roller, ripples, bulbs, plants, moth | done | `moves.js` `step`, `fidget`; `moth` in `pool-props.js` |
| Personality: proud leader, drooping last, flinching neighbours | done | `ranks`, `droop`, `nudge` in `moves.js` |
| Camera: spring framing per moment, never clips, never hides the active cup | **partly done** | At rest, upright and on tablets: cup and name plate free on all 34 tiles at 6 sizes. **But** in a low, wide window it is behind the tape or Roll on some tiles (844x390: 6 of 34, tile 24 hidden completely), and on short phones it hops out of the top of the picture for up to 12 frames in the upper rows. A rougher check also flagged 390x844 on a bounce off Win; nobody followed that up. Both faults stay with the last camera change switched off |
| Camera never causes nausea | **partly done** | Only people with a phone in hand can say |
| Hit-stop and shake small, Camera shake setting respected | done | `clock.hold` 30 to 100 ms; `shake`, `kick` do nothing when calm |
| Reduce Motion: calm cuts, no shake, flashes or spins | done | `features.test.js`, `qa.test.js` "less motion"; `nameplate-cut-and-reduced-motion.jpg`, right: no fireworks |

## 7. Interface, sound, touch

| Requirement | State | Evidence |
|---|---|---|
| Every screen redesigned as one set | done | `swap-social-water-menu-win.jpg`, `settings-editor-places.jpg` |
| Custom icons, buttons that press, transitions, no browser styling | done | `ui/icons.js`, `sendy.css`; no default control in any picture |
| New cup drops in and reacts; players pick a colour | done | `dropIn` in `moves.js`; colour page in `settings-editor-places.jpg` |
| Touch targets at least 48 px | done | Reach probed in the browser at 390x844 and 320x568 after the change: every control that is fully in view reaches 48 or more in the lobby, the cup editor and a turn. A chip half scrolled out of the list has less until it is scrolled in |
| Correct around notches and home bars | **partly done** | `env(safe-area-inset-*)` throughout `sendy.css`; no real notch was tried |
| Small phones, 320x568 | done | Make a rule went from 167 to 214 px wide and Swap from 165 to 209, text about 16 px high instead of 12; other cards 259 (`small-touch-cooler.jpg`). Final run with 16 of the longest names: no control off screen. Achievements earned by the last move now hang in the rundown and no longer cover the winner. Small fault left: the initial "Wm" is 4 px wider than its dot |
| Tall phones and tablets | done | 390x844 and 820x1180 looked at: `tablet.jpg` |
| Landscape without breaking | **partly done** | Cards and buttons do not overlap (`landscape.jpg`), 1180x820 is fine, and touch phones show a "turn upright" sign. In a low desktop window the cup whose turn it is, or its plate, is covered on 6 of 34 tiles at 844x390, 15 at 667x375 and 19 at 568x320 |
| Never colour alone | done | Initials on every dot, outlines per tile family, ticks on choices |
| Text contrast 4.5 to 1 | done | Measured on 233 texts, pool and rooftop: lowest 5.02, apart from lines fading out at a scroll edge |
| Works with screen readers | **partly done** | Labels, live line, focus moves (`qa.test.js`). VoiceOver and TalkBack not tried |
| Fonts local | done | See section 1 |
| Original adaptive music that builds and drops out for suspense | **partly done** | Logic done (`audio.test.js` "adds players as somebody nears the end", "drops to a heartbeat"). How it sounds needs ears |
| Crickets, chatter, breeze | **partly done** | `PLACES.pool` in `ambience.js`. Needs ears |
| Several variations per effect, matched to the material | **partly done** | `audio.test.js` "come in three or more variations". Needs ears |
| Sliders for music, effects, vibration | done | `settings-editor-places.jpg` |
| No sound before a tap; all paused in the background | done | `audio.test.js` "makes nothing before a tap", "stops fully when hidden and comes back" |
| Different vibration for hop, dice, landing, card, win | **partly done** | All five called and all different (`audio.test.js`). Not felt on a phone |
| The heartbeat vibration is used | done | Three beats when a turn starts within six tiles of Win, none after the throw (`main.js`, `gaps.test.js` "heartbeat in the hand"). Not felt on a phone |
| Native haptics in the app wrapper | **partly done** | Plugin and code in place. Compiled into the Android app, never run on a phone. The iPhone app has not been compiled |

## 8. Performance

| Requirement | State | Evidence |
|---|---|---|
| Four tiers with the listed features | done | `tiers.js` |
| 60, 60, 60 (never under 45) and 30 frames a second | **partly done** | No phone and no graphics chip here, so no frame rate is claimed |
| Under 150 draw calls | done | `peaks.mjs`, a whole game with 16 dressed cups on High, final code: pool 144, beach 142, cabin 138, rooftop 142 |
| Under 300,000 triangles | done | Same runs: pool 278,957, beach 248,083, cabin 277,465, rooftop 256,103 |
| Under 200 MB of graphics memory | done | Same runs: pool 199.9, beach 191.1, cabin 192.4, rooftop 193.7 MB. **The pool has only 0.1 MB to spare.** Needs ASTC, which phones have. Ultra is over on purpose |
| First playable screen in under 4 s on 4G | **partly done** | Final build, 4G: lobby 1.4 s, table 2.7 s with drawing left out, 12.7 s with this machine's software drawing. Processor slowed 4 times: lobby 1.9 s, table 7.3 s. Slow 4G: lobby 6.8 s. No phone timed |
| Download under 15 MB | done | Final build prints 10.3 MB, 4.6 of it later |
| No memory growth over 10 games | done | `soak.mjs 10 high` on the final build: script memory +0.8 MB from game 2 to 10. Graphics memory moves between 114 and 139 MB, because up to three printed cards are kept ready at 12 MB each and dropped again. Followed over 260 steps of play: it goes up and down between the same values and does not climb. Shapes and shaders flat |
| Tier picked by itself, steps down when slow, manual choice | done | `engine.test.js` "adaptive quality" |
| Quick benchmark at the start | **partly done** | On purpose there is none: a chip and screen table first, then the real frames of the first seconds correct it. Reason in `DECISIONS.md` |
| Instancing, merging, shared materials, packed textures, pooled particles | done | `batch.js`, `pack.js`, `fx.js`; `astc.test.js` |
| No garbage in the frame loop | **partly done** | Final build: 103 KB a frame in a quiet turn with 16 dressed cups, 109 in a throw. Most of it is inside three.js. It does not pile up |
| Idle mode kept, slower when nothing happens | done | `main.js` `IDLE`: 30 then 15 frames a second |
| Shaders ready before the first card or splash | done | `peaks.mjs` on the final code: 0 built late in all four settings |
| Recovers when the graphics are lost | done | Forced today on High: picture before and after differ by 0.1 of 255 |
| Low clearly better than the old game | done | `nobooze-low-320.jpg` next to `before-now.jpg` |

## 9. New features

| Requirement | State | Evidence |
|---|---|---|
| 1. Party+ switch | **dropped by the owner** | Classic only |
| 2. Cup customizing, saved per name | done | `settings-editor-places.jpg`; `features.test.js` "cup styles" |
| 3. Four settings with own light, props, weather, music, tray | done | `themes.jpg`, `docs/after/hero.jpg`; the pool replaces the backyard; `audio.test.js` one song per setting. The snow on the cabin steps is the weakest surface (mark 7, section 11) |
| 4. Awards on a podium | done | `win-winnercard-chug-16-replay-night.jpg`; `features.test.js` "stats and awards" |
| 5. Winner card with the share sheet | done | Final run: 1080x1920 PNG by download and by share sheet; a cancelled share leaves nothing behind. `features.test.js` "uses the share sheet, respects a cancel". Real share sheet not tried |
| 6. Slow-motion replay of the winning move | done | `features.test.js` "replay". Final run: about 7 s, ends on the places, no cup moved by it, a tap skips it |
| 7. Chaos events | **dropped by the owner** | Classic only |
| 8. Power-ups | **dropped by the owner** | Classic only |
| 9. Mini-games | **dropped by the owner** | Classic only |
| 10. Teams | **dropped by the owner** | Classic only |
| 11. Final stretch | **dropped by the owner** | Dropped as a mode. Music, light and camera still tighten near Win (`world.js`, `camera.js`) |
| 12. Own dares and rules | done | `features.test.js` "the group’s own dares and rules" |
| 13. Dice skins | done | Four in `die.js`, picked in Settings |
| 14. Photo mode with a free camera | done | `photo-mode.jpg`: screen and the saved photo |
| 15. Achievements on the device | done | 12 in `badges.js`; list in the menu (`settings-editor-places.jpg`, left; the page is pushed up there by my own scroll command); `qa.test.js` "lists achievements" |
| No added drinks | done | Drink amounts tested in section 2; no feature gives any |
| No booze alcohol-free in words | done | `features.test.js` "never mentions alcohol in No booze mode"; card texts are the original ones |
| No booze alcohol-free in pictures | done | All 18 cards in `nobooze-cards.jpg`: "5 sips" is a lemonade stand, every drink is pink punch. `gaps.test.js` "cards in No booze" checks every colour painted |
| Water rounds and Skip kept | done | Section 2 |
| "Drink responsibly, never drive" line | done | Lobby, `before-now.jpg`; left out in No booze |
| No accounts, tracking, ads, purchases | done | The only network calls in `game` load its own pictures |
| New save version that loads old saves | done | `saves.js`: version 4 under the same key; `features.test.js` "saves" |

## 10. App packaging

| Requirement | State | Evidence |
|---|---|---|
| Installable: manifest, icons, splash, offline | done | `manifest.webmanifest`, 21 launch images; `npm run test:offline` passed on the final build. Not installed on a phone |
| Portrait lock where supported | done | Manifest, `offline.ts`, Android manifest, `Info.plist` |
| Screen stays awake in a game | done | `keepAwake` in `main.js`; needs https on the web |
| Capacitor projects with haptics, share, status bar | **partly done** | Android: test and store versions both compile (Gradle 9.8.2, SDK 37), not run on a phone. iPhone: never compiled, it needs a Mac with Xcode |
| Exact build steps, Windows commands, what needs a Mac | done | `BUILD.md`; says itself that the Windows steps were not tried |
| Store rules and rejection risks | done | `STORE_NOTES.md`: Apple rejection likely. Google quotes come from search results |
| No deploy, publish, store upload or push to main | done | No remote copy of the branch, `main` is the same as `origin/main`, no store upload. `tools/page.mjs` packs a private test page; whether one was put online is not something this list checked |

## 11. Checks

| Requirement | State | Evidence |
|---|---|---|
| Rubric: every item 8 or more, average 9 | **not done** | **Round 9, the whole game before the new ending: about 8.6, lowest 7. Round 10, the ending only, two fresh reviewers: 7.55 and 7.7, lowest 7.** Three things they marked down were fixed afterwards and not scored again. Tables below |
| No automatic fail: clipped text | done | None seen in round 9. Name plates slide in at the side and keep their tail over the cup: `plate-water-deck.jpg`, first picture. Final run: plates inside the picture on all tiles at six sizes, also with 14 letters at the three smallest |
| No automatic fail: the other twelve | **not done** | **One confirmed: shimmer.** On a shared tile the pale outline of the cup whose turn it is breaks into dashes at the rim, different in every frame: `docs/after/390x844/board-16.jpg`. The other eleven: none seen in round 9, and no page errors in 27 games on the final build. Cabin motion was not looked at |
| Rules tests pass | done | Final run: `npx vitest run`, 416 of 416, 104 of them the rules and 49 the new ending |
| Full games: 2, 3, 8, 16 players, 3 modes | done | `rules.test.js` "whole games": all 12. Final run: 27 games on the finished build, 2,277 turns, 0 rule differences, 0 stuck, 0 errors. Several were played on until everybody was home |
| Full games in all settings | done | The 27 games cover all four settings, on Low. On the earlier build `78fb2c0bb9` also two on Medium and two on Ultra. High was played with `peaks.mjs` and `soak.mjs` |
| Full games in Party+ | **dropped by the owner** | Classic only |
| Every tile and card triggered and pictured | done | 18 card pictures in two sizes in `docs/after`; every card type came up in all three modes in the full games. The Easy night shotgun card has no picture of its own |
| Every event, power-up and mini-game pictured | **dropped by the owner** | Classic only |
| Refresh in the middle of a roll and a card | done | Final run: 135 of 135 interruptions (15 moments, 9 kinds: refresh, hide, rotate, join, remove the active or another player, menu, change of setting, graphics taken away), each played on to the end; 30 of 30 changes of setting or level in the middle of a move; `features.test.js` "refresh at every step" |
| Lock, call, app switch, rotate | **partly done** | Hiding, showing and rotating at 15 moments worked in the final run, but hiding was simulated. A real call, lock screen or app switch was not tried |
| Join and remove at awkward moments, active player too | done | `features.test.js` "removing people at every step". Final run: part of the 135 above, and the winner or others removed while the question or the results are up |
| Longest names, 16 on one tile, very small and large screens | done | Final run: 16 longest names at 320x568, 390x844, 844x390 and 820x1180, no control off screen; 16 on one tile at 6 places, all left one by one correctly |
| Old save loads; 1,000 throws | done | Final run: 4 of 4 old `sendy_v3` saves went on and were won, 5 of 5 damaged ones were refused. Throws: section 2 |
| Production build without errors, offline works | done | Final run: `npm run build` and `npm run test:offline` both exit 0; first visit, update and broken download over a real server too |
| This checklist | done | You are reading it |
| Fix what is not done, then run every test again | **partly done** | Every test was run again after the last code change, nothing failed. The list at the top was not all fixed |
| Honest about real hardware | done | `PERFORMANCE.md` says no phone was tested; so does this list |

### Look rounds

| Round | Average | Lowest single mark |
|---|---|---|
| 1 | 6.4 | 4 |
| 2 | 7.0 | 5 |
| 3 | 7.3 | 5 |
| 4 | 7.8 to 7.9 | 6 |
| 5 | 8.2 | 5.5 |
| 6 | 7.93 | 6 |
| 7, two critics | 8.32 and 8.34 | 7.5 and 7 |
| 8 | 8.12 | 6.5 |
| 9, the whole game, before the new ending | about 8.6 | 7 |
| **10, the new ending only, two reviewers** | **7.55 and 7.7** | **7** |

Critics differ, so small differences between rounds mean little. Round 10 judged pictures taken before three last fixes: the board that was too short after a quick page turn, the sign cut by the board, and the "More" tag on top of a name.

| Round 9 | Average | Lowest | Where it was lowest |
|---|---|---|---|
| 1. First impression | 8.8 | 8 | 16 players on the board |
| 2. Light, depth, mood | 8.7 | 8 | Board: nearly black behind the buttons |
| 3. Contact, grounded | 8.7 | 8 | Small cups on shared tiles |
| 4. Shadows | 8.6 | 8 | Cabin board |
| 5. Materials | 8.4 | **7** | Snow on the cabin steps |
| 6. Colour | 8.7 | 8 | Cabin board |
| 7. Readable on a phone | 8.5 | **7** | Initials on shared tiles, 360x740 |
| 8. Framing | 8.4 | **7** | Rooftop, die in the tray |
| 9. Animation | 8.6 | 8 | Splash when cups clink |
| 10. Interface | 8.9 | 8 | 360x740: the fifth player hides behind "+1" |

Seen in round 9: all 26 pictures at 390x844, 10 of 26 at 360x740, and the pictures of the other settings, Low and the extras. Motion was judged only from strips drawn in software, in the pool, on Medium.

## 12. What the owner gets

| Requirement | State | Evidence |
|---|---|---|
| Finished game on its branch, clean build | **partly done** | On `claude/sendy-overhaul`, game code as of `6bb537a`, clean build. Not finished by the brief's own bar (section 11) |
| Before and after for every scene, short gameplay capture | done | All 26 scenes in two sizes in `docs/before` and `docs/after`, pairs in `docs/after/side-by-side`; the new ending in `docs/after/ending.jpg`; `docs/after/gameplay.mp4`, 50 s. The clip has no sound and was drawn frame by frame, so it says nothing about speed |
| Short summary: changed, added, cut and why | **given in chat** | Not in the repository |
| Performance table and what still needs a phone | done | `PERFORMANCE.md` |
| Steps to run on Windows and open on a phone over Wi-Fi | done | `BUILD.md` steps 1 to 3. Every `npm` command was run on Linux from a clean copy and the page answered at the computer's network address. Not tried on Windows or from a phone |
| The 5 things to improve next | **given in chat** | Not in the repository |

## 13. Asked for later: the new ending and the phone app

| Requirement | State | Evidence |
|---|---|---|
| When someone wins, the others can keep going or finish | done | Keep going / Finish game; `ending.test.js`, `docs/after/ending.jpg` |
| The question comes back every time a player gets home | done | Asked while two or more are left. With one left there is nobody to race, so the results open by themselves; a game of two is therefore never asked. Checked in the 27 games |
| Leaderboard animation at the end | done | Podium fills from the last place to the first; `docs/after/gameplay.mp4`, second half |
| Rundown: most sips and more | done | Totals, everyone's sips in order, awards for the rest. Sips are what the cards told people to drink; nobody can check what was really drunk |
| Old saves and saves in the middle of the question | done | 4 of 4 old `sendy_v3` saves, refresh on the question and on the results |
| An app for Android | **partly done** | The test app builds, installs and starts in an emulator, and starts again after a crash. **Its screen was never seen:** the emulator's own web engine crashes on every page, even an empty one. Not run on a phone |
| An app for iPhone | **partly done** | The project is there but was never compiled; that needs a Mac with Xcode. Until then: Add to Home Screen from a web address (`BUILD.md` step 6) |
