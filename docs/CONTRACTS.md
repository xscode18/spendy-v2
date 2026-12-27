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
`{ sound: true, shake: true, music: 0.6, fx: 0.9, haptics: 0.8, theme: 'pool', tier: undefined | 'low'|'medium'|'high'|'ultra', die: 'classic', dares: [], rules: [], seen: false }`. Missing keys take these defaults. `sound: false` mutes everything (it existed before). `shake: false` means less motion. UI changes a key on the object, then calls `on.prefs(key)`.

## Player style
`style = { pattern, lid, straw, hat, sticker, trail }` with ids from `features/catalog.js`. Stored per lower-case name in `sendy_styles` with `color`. Copied onto the player as `p.style` and into the save. The world receives `opts.style(p)` returning `{ pattern?(g, w, h, color), dress?(group, p), trail? }`; `features/styles.js` implements it. Changing a style removes and re-adds the cup with `drop = false`.

## `on` callbacks the UI may call (features implements in main.js, besides the existing ones)
`on.color(id, hex)` · `on.style(id, style)` · `on.theme(id)` · `on.dieSkin(id)` · `on.prefs(key)` · `on.customs({ dares, rules })` · `on.share()` returns a promise · `on.replay()` · `on.photo()` · `on.tier(id | undefined)`.

## UI functions main.js may call (interface implements, besides the existing ones)
- `ui.finish(winner, order, { awards, canReplay })`: `awards` is `[{ id, title, note, player, value }]`, shown on a podium. Buttons: Rematch, Share, Replay, Change players.
- `ui.cinema(on)`: hides every control for replay and shows a small "tap to skip" hint.
- `ui.photo({ onShot, onClose })`: photo mode overlay. `ui.closePhoto()`.
- `ui.unlock({ title, note })`: small achievement banner.
- `ui.lobby(S, saved, prefs)`: `prefs` is new, needed for theme and settings.
- `ui.wipe(on)`: a full-screen branded wipe used while a theme loads. Returns a promise that resolves once the screen is covered or clear.
The rules tests rely on: `.s-turn`, `#sendy-go`, `.s-win`, `.s-sr`, `.s-dock`, `#sendy-name`, `.s-add`, `.s-err`, `#sendy-rule`, `#sendy-join`, `.s-sheet`, `.s-count`, `.s-credit`, the exact button texts (`Roll`, `Skip this one`, `Suggest one`, `Give us an idea`, `Rematch`, `Continue last game (...)`, `Start with N players`, `Add 2 players to start`, `Add 1 more player`), mode names as button text, aria-labels `Menu` and `Remove NAME from the game`, and a click on a control acting at once.

## Audio: `sound`, `sfx`, `buzz`
`sound.set({ on, music, fx, haptics })` · `sound.unlock()` · `sound.pause(bool)` · `sound.music({ theme, tension: 0..1, scene: 'lobby'|'play'|'card'|'win'|'suspense' })` · `sound.beat` = 0..1 pulse of the kick, for the speaker prop. `buzz(name)` with names from `PATTERNS`; uses `window.Capacitor?.Plugins?.Haptics` when present. Every existing `sfx.*` name keeps working and keeps its arguments.

## Theme module
`createX(scene, { quality })` returns `{ group, bulbs: Vector3[] (string lights, max 80), light (see POOL_LIGHT in sky.js), felt, envFloor, bounce, motes, ready, step(dt, time, sky, bulbK), dispose?, weather?, music? }`. Table top is y = 0, ground is y = -5, table is 9.8 wide (x) and z from -15 to 8.8. 1 unit is about 15 cm. The camera sits at +z looking to -z: from above in play (about 44 degrees down, so the ground right around the table fills the screen edges), and nearly level in the lobby and win shots (so the backdrop past z = -20 matters). Nothing may stand between camera and board: keep x within ±5.5 clear above y = 0 for z > -14, and hang nothing above y = 8 in front of z = -16. Budget per theme: 45 draw calls, 90,000 triangles, 45 MB of textures, 2.5 MB download.

## Looking at your work (no GPU here, so renders are slow: about 15 s each; run at most 2 at a time)
- `node tools/probe.mjs out.png "<js>" <cup|board|lobby> <tier> [w h]`: `g` is the game, `w` the world, `T` is three. Step time with `for (let i=0;i<60;i++) g.step(1/60)`. Queue a roll with `dice.push(5)`. Hide the interface with `document.querySelectorAll('.s-top,.s-dock').forEach(e=>e.style.display='none')`.
- `node tools/scenes.mjs game <outdir> 390 844 '<scene regex>'`: standard scenes (lobby, board, cup, die-air, die-tray, card-TYPE, card-water, menu, win, board-16).
- Put images in your own folder under the scratchpad, then open them with Read and judge them honestly against the art bible. Iterate until you would defend every pixel.
