# Who owns what, and how the parts talk

Read `docs/ART_BIBLE.md`, `docs/DECISIONS.md` and the research notes for your area first. Edit **only the files you own**. Need a change elsewhere? Say so in your final report, exactly.

| Owner | Files |
|---|---|
| pool | `game/world/themes/pool-props.js`, `game/world/themes/pool.js`, `game/world/props.js`, `game/world/sky.js` |
| themes | `game/world/themes/kit.js`, `tools/build-theme-textures.py`, `tools/bake-pines.mjs`, `game/world/themes/{rooftop,beach,cabin}.js`, new files in `public/tex` and `public/mdl`, `tools/build-textures.py` |
| pieces | `game/world/{cardart,shapes}.js`, `game/world/{stairs,table,cups,die,cards,hero}.js`, `game/textures.js` |
| motion | `game/world/{moves,fx,camera,contacts}.js` |
| interface | `game/ui.js`, `game/ui/*`, `game/sendy.css` |
| audio | `game/audio.js`, `game/audio/*` |
| features | `game/main.js`, `game/features/*` (not `catalog.js` ids), `tests/features.test.js` |
| engine | `game/world/shadow.js`, `game/world.js`, `game/world/{shade,bake,post,tiers,meter,assets,common}.js`, `tools/*.mjs` |
| packaging | `app/*`, `public/` root files, `scripts/*`, `capacitor.config.ts`, `next.config.ts`, `package.json`, `docs/BUILD.md` |

Never edit `game/board.js`, `tests/rules.test.js`, `tests/driver.js`, `tests/golden.mjs` or `tests/fixtures`. All 104 rules tests must pass at the end. No git commits: the lead commits.

## Settings: `prefs`, saved as `sendy_prefs`
`{ sound: true, shake: true, shakeSet: false, music: 0.6, fx: 0.9, haptics: 0.8, tilt: false, theme: 'pool', tier: undefined | 'low'|'medium'|'high'|'ultra', die: 'classic', dares: [], rules: [], seen: false }`. Missing keys take these defaults. `sound: false` mutes everything (it existed before). `shake: false` means less motion. `tilt` only matters on iPhones, which ask before they send any (`features/tilt.js`). Without a choice of ours (`shakeSet`) the phone's Reduce Motion decides, and then `shake` is not saved. UI changes a key on the object, then calls `on.prefs(key)`.

Two tabs: every write goes through `features/tabs.js` (settings, the running game) or re-reads first (`badges.js`, `saveStyle`). Never write a whole in-memory copy with `write()`. The saved game is the one played last; each tab also keeps its own in `sessionStorage`, and a tab with an old copy of the same game catches up instead of saving it.

## Player style
`style = { pattern, lid, straw, hat, sticker, trail }` with ids from `features/catalog.js`. Stored per lower-case name in `sendy_styles` with `color`. Copied onto the player as `p.style` and into the save. The world receives `opts.style(p)` returning `{ pattern?(g, w, h, color), dress?(group, p), trail? }`; `features/styles.js` implements it. Changing a style removes and re-adds the cup with `drop = false`.

## `on` callbacks the UI may call (features implements in main.js, besides the existing ones)
`on.color(id, hex)` · `on.style(id, style)` · `on.theme(id)` returns a promise, and may turn the choice down: read `prefs.theme` afterwards · `on.dieSkin(id)` · `on.prefs(key)` · `on.customs({ dares, rules })` · `on.share()` returns a promise · `on.replay()` · `on.photo()` · `on.tier(id | undefined)`.

## UI functions main.js may call (interface implements, besides the existing ones)
- `ui.ask(player, order, answer)`: someone is out. `answer('go')` plays on, `answer('stop')` ends the game.
- `ui.finish(winner, order, { awards, rundown, canReplay })`: two pages, the places and then `rundown` (`rundown()` in `stats.js`: `totals`, `sips`, `facts`). `awards` are the five on the shared picture. Buttons: Rematch, Share, Replay, Change players.
- `ui.cinema(on)`: hides every control for replay and shows a small "tap to skip" hint.
- `ui.photo({ onShot, onClose })`: photo mode overlay. `ui.closePhoto()`.
- `ui.unlock({ title, note })`: small achievement banner, just above the turn tape during play (`--tape`, set in `ui.js`), so it never covers the name; it makes way when the die is thrown. On the win screen it hangs as one more plate in the awards row instead.
- `ui.targets(players, pick)`: the grid of people to swap with; scrolls past two and a half rows.
- `ui.menu(S, prefs, focus, { badges })`: `badges` is `[{ id, title, note, got }]`, listed under How it works. `ui.say(text)` speaks through the screen-reader line; rolls, jumps and swaps use it.
- `ui.lobby(S, saved, prefs)`: `prefs` is new, needed for theme and settings.
- `ui.wipe(on)`: a full-screen branded wipe used while a theme loads. Returns a promise that resolves once the screen is covered or clear.
The rules tests rely on: `.s-turn`, `#sendy-go`, `.s-win`, `.s-sr`, `.s-dock`, `#sendy-name`, `.s-add`, `.s-err`, `#sendy-rule`, `#sendy-join`, `.s-sheet`, `.s-count`, `.s-credit`, the exact button texts (`Roll`, `Skip this one`, `Suggest one`, `Give us an idea`, `Rematch`, `Continue last game (...)`, `Start with N players`, `Add 2 players to start`, `Add 1 more player`), mode names as button text, aria-labels `Menu` and `Remove NAME from the game`, and a click on a control acting at once.

Double taps: `oneTap` (`game/ui/dom.js`) drops a second pointer tap within 0.6 s and 40 px of the last button press if something else is now under the finger. So a button that asks "are you sure" must be a new element, not the same one with new words. Script and keyboard clicks are never dropped.

## Cards and their buttons
The main button sits at the same height on every card: the row below it (`.s-links`) is always there, empty or not. Extra controls go above the button in `.s-extra`. `world.showCard(type, text, bottom, lift)` and `world.moveCard(bottom, lift)` take the height of the controls and, in `lift`, the part of it that is extra; the card keeps its centre and shrinks by up to a tenth before it moves.

## Small things that are easy to break
- `world.lead(id, to)` opens the camera up for Back 5. Call it before the card leaves, then `world.slideBack(id, to)`, which puts the framing back.
- `world.cheers('water')` is the clink of a water round: clear splashes, and the cups end full. Without an argument it is Social.
- Labels (`label` in `world.js`) share one shader. `material.userData.tail.value` slides the pointed part of a plate.
- Big additive sprites (`fx.emit` with size 3 or more) cover the whole picture on Low, which has no bloom pass. Use under 3 for a glint.
- `trim(body, pane)` in `game/ui/dom.js` spaces the rows of a scrolling page so the bottom edge falls just under a whole row, heading or paragraph. It runs when a menu page opens. `.s-below` is the brass mark that shows while there is more.
- `--k-wood` to `--k-wood6` are six painted edges. Things that sit side by side must not share one. Rebuild with `python3 game/ui/build-skins.py`.

## Audio: `sound`, `sfx`, `buzz`
`sound.set({ on, music, fx, haptics })` · `sound.unlock()` · `sound.pause(bool)` · `sound.music({ theme, tension: 0..1, scene: 'lobby'|'play'|'card'|'win'|'suspense' })` · `sound.beat` = 0..1 pulse of the kick, for the speaker prop. `buzz(name)` with names from `PATTERNS`; uses `window.Capacitor?.Plugins?.Haptics` when present. Every existing `sfx.*` name keeps working and keeps its arguments.

## Theme module
`createX(scene, { quality })` returns `{ group, bulbs: Vector3[] (string lights, max 80), light (see POOL_LIGHT in sky.js), felt, envFloor, bounce, motes, ready, step(dt, time, sky, bulbK), dispose?, weather?, music?, skyline?, shells? }`. `skyline: [y, z]` is the top edge of what stands along the horizon: fireworks fade out above it. `shells` is how deep they burst (default -47; a setting with tall trees puts them in front). Table top is y = 0, ground is y = -5, table is 9.8 wide (x) and z from -15 to 8.8. 1 unit is about 15 cm. The camera sits at +z looking to -z: from above in play (about 44 degrees down, so the ground right around the table fills the screen edges), and nearly level in the lobby and win shots (so the backdrop past z = -20 matters). Nothing may stand between camera and board: keep x within ±5.5 clear above y = 0 for z > -14, and hang nothing above y = 8 in front of z = -16. Budget per theme: 45 draw calls, 90,000 triangles, 45 MB of textures, 2.5 MB download.

## Cheap by design (engine)
- What a cup wears is built in `features/styles.js` as `[shape, look]` parts and drawn by `world/batch.js`. A new hat needs a `LOOK`, uses `few()` for its number of sides, and no material of its own.
- `castBy(mesh, simpleShape)` in `shadow.js` lets a simple shape throw the shadow of a detailed one.
- Until the scene is finished `world` in `main.js` is an empty stage that does nothing (`ready` is false). Whatever the lobby lets people do before that must live in `S` or `prefs`; it is handed over at the end of `mount()`. `opts.manual` (tests, tools) waits for the scene as before.
- `world.picture(w, h, context)` draws a picture of any size without growing anything on the graphics chip. New full-screen effects must use `win` (see `post.js`), or they show the seams.
- Shaders: use three's `tonemapping_fragment` and `colorspace_fragment` as usual. To tell the canvas from the HDR target ask `toneMappingExposure > 0.`; there is no `TONE_MAPPING` define any more.
- `world.rest(true)` stops drawing while the last picture stays up (`meter.js`). `world.warm()` returns a promise.
- `LITE.v` in `common.js` is set while Low builds: `softBox` and `lathe` then use fewer sides by themselves.
- `window.sendyPlace(id)` (`app/offline.ts`) answers whether a setting can be opened, and saves it.

## Looking at your work (no GPU here, so renders are slow: about 15 s each; run at most 2 at a time)
- `node tools/probe.mjs out.png "<js>" <cup|board|lobby> <tier> [w h]`: `g` is the game, `w` the world, `T` is three. Step time with `for (let i=0;i<60;i++) g.step(1/60)`. Queue a roll with `dice.push(5)`. Hide the interface with `document.querySelectorAll('.s-top,.s-dock').forEach(e=>e.style.display='none')`.
- `node tools/scenes.mjs game <outdir> 390 844 '<scene regex>'`: standard scenes (lobby, board, cup, die-air, die-tray, card-TYPE, card-water, menu, win, board-16).
- Put images in your own folder under the scratchpad, then open them with Read and judge them honestly against the art bible. Iterate until you would defend every pixel.
