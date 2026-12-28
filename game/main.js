// Sendy: game flow. Ties the rules, the 3D world and the interface together.
// A turn is committed and saved the moment it is decided, then acted out. Whatever interrupts the show
// (a refresh, a call, someone leaving), the game picks up at the right step.
import { TILES, WIN, MAX_PLAYERS, DARES, RULES, card, path, rollDie } from './board.js';
import { createWorld } from './world.js';
import { createUI } from './ui.js';
import { sound, sfx, buzz } from './audio.js';
import { createMeter } from './world/meter.js';
import { guessTier } from './world/tiers.js';
import { COLORS, DICE, PLAIN, THEMES } from './features/catalog.js';
import { KEYS, chars, cleanList, cleanPrefs, cleanStyle, isColor, line, loadGroup, read, saveGroup, saveStyle, styleFor } from './features/saves.js';
import { sharedGame, sharedPrefs } from './features/tabs.js';
import { awards, countBack, countCard, countPlaces, countRoll, newStats, ranked, roundOver, rundown, still as playing } from './features/stats.js';
import { createBadges } from './features/badges.js';
import { lookOf } from './features/styles.js';
import { createReplay, seat, seeded } from './features/replay.js';
import { askTilt, tiltAsks } from './features/tilt.js';
import { createPhoto } from './features/photo.js';
import { photo as takePhoto, send, winnerCard } from './features/share.js';

const uid = () => Math.random().toString(36).slice(2, 10);

// One clock drives every animation, so pausing or ending a game stops everything cleanly.
// Leftover frame time carries into the next step of a chain, `hold` freezes the action for a beat,
// and `rate` fast-forwards when someone taps to skip.
export function makeClock() {
  const jobs = new Set(); let frame = 0, over = 0, overAt = -1;
  const c = {
    rate: 1, stop: 0,
    tween(d, fn, e = (k) => k) { return new Promise((res) => { let t = overAt === frame ? over : 0; const j = (dt) => { t += dt; const k = t >= d - 1e-4 ? 1 : t / d; fn(e(k), k); if (k === 1) { jobs.delete(j); over = Math.max(0, t - d); overAt = frame; res(); } }; jobs.add(j); }); },
    wait(s) { return c.tween(s, () => {}); },
    hold(ms) { if (c.rate === 1) c.stop = Math.max(c.stop, ms / 1000); },
    step(real) { const f = Math.min(c.stop, real); c.stop -= f; frame++; const g = (real - f) * c.rate; for (const j of [...jobs]) j(g); return g; },
    clear() { jobs.clear(); c.stop = 0; c.rate = 1; }, get busy() { return jobs.size > 0; },
  };
  return c;
}

export async function mount(root, opts = {}) {
  root.classList.add('sendy');
  const boot = document.createElement('div'); boot.className = 's-boot'; boot.innerHTML = '<b>SENDY</b><span>Setting the table</span>'; root.append(boot);
  try { await Promise.race([Promise.all([document.fonts.load('80px "Alfa Slab One"', 'SENDY 123'), document.fonts.load('600 40px Barlow', 'abc')]), new Promise((r) => setTimeout(r, 3500))]); } catch {}
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

  const clock = makeClock(), still = matchMedia('(prefers-reduced-motion: reduce)'), prefs = cleanPrefs(read(KEYS.prefs), still.matches), stored = sharedPrefs(prefs), savePrefs = stored.save, slot = sharedGame();
  const fresh = () => ({ v: 4, mode: 'full', players: [], turn: 0, round: 1, pending: false, passed: false, water: false, last: null, won: null, ask: false, rose: false, timers: [], rules: [] });
  // `phase` is what is on screen. During photo mode and replays, `under` remembers what they cover.
  let S = fresh(), world, phase = 'lobby', under = null, frozen = false, saved = null, throwIt = null, game = 0, raf = 0, dead = false, over = null, sixes = 0, safeArea = null, ringAgain = null, onCard = '', redraw = null, staged = null;
  // After someone reaches Win the phase is `ask` until the others say whether they play on, and `win` once the game is over for everyone.
  const real = () => under || phase, party = () => real() === 'win' || real() === 'ask', active = () => playing(S.players);

  /* ----- settings ----- */
  const setSound = () => { sound.on = prefs.sound; sound.set?.({ on: prefs.sound, music: prefs.music, fx: prefs.fx, haptics: prefs.haptics }); };
  const leader = () => active().reduce((m, p) => Math.max(m, p.pos), 0);
  const music = (scene) => { sound.music?.({ theme: prefs.theme, tension: scene === 'lobby' ? 0 : leader() / WIN, scene }); };
  let scene = 'lobby'; const playMusic = (s) => { scene = s; music(s); };
  function prefsChanged(key) {
    if (!key || ['sound', 'music', 'fx', 'haptics'].includes(key)) { setSound(); if (prefs.sound) sound.unlock(); }
    if (key === 'shake') prefs.shakeSet = !prefs.shake || still.matches; if (!key || key === 'shake') world.setCalm(!prefs.shake); if (key === 'theme') setTheme(prefs.theme); if (key === 'die') setDie(prefs.die); if (key === 'tier') setTier(prefs.tier); savePrefs();
    if (key === 'tilt' && prefs.tilt) return askTilt().then((ok) => { if (ok || dead) return; prefs.tilt = false; savePrefs(); ui.toast('The phone said no to tilting'); });
  }
  // Reduce Motion can be switched on or off while the game is open.
  const stillChanged = () => { if (prefs.shakeSet || dead) return; prefs.shake = !still.matches; world?.setCalm(!prefs.shake); ui.sync(); };
  let wanted = prefs.theme, changing = null, asked = 0;
  function setTheme(id) {
    if (!THEMES.some((t) => t.id === id)) return Promise.resolve(); const n = ++asked;
    // Not every setting is saved on the phone (app/offline.ts). Without a connection the ones that are missing stay shut.
    if (navigator.onLine === false && window.sendyPlace && id !== world.theme) return window.sendyPlace(id).then((have) => { if (dead || n !== asked) return changing; if (have) return openTheme(id); prefs.theme = changing ? wanted : world.theme; savePrefs(); if (real() === 'lobby') ui.placeTop?.(); ui.toast('Go online once to open that spot'); });
    return openTheme(id);
  }
  function openTheme(id) {
    wanted = prefs.theme = id; savePrefs(); if (!ready) return Promise.resolve(); changing ||= (async () => {
      try { await ui.wipe?.(true); let done; do { done = wanted; await world.setTheme?.(done); } while (done !== wanted && !dead); if (over) over.card = null; await new Promise((r) => setTimeout(r, 60)); if (!dead) music(scene); }
      catch (e) { console.error(e); } finally { changing = null; if (!dead) await ui.wipe?.(false); }
    })(); return changing;
  }
  // Whoever switched tilting on gets the iPhone's question once per visit, on the way into a game.
  let asking = false; const retilt = () => { if (asking || !prefs.tilt || !tiltAsks()) return; asking = true; askTilt(); };
  function setDie(id) { if (!DICE.some(([d]) => d === id)) return; prefs.die = id; world.die?.skin?.(id); savePrefs(); }
  function setTier(t) { prefs.tier = ['low', 'medium', 'high', 'ultra'].includes(t) ? t : undefined; savePrefs(); let to = prefs.tier; if (!to) try { to = guessTier(world.renderer); } catch {} if (to) { world.setTier(to); resized(); } }

  const ui = createUI(root, {
    layout: (t, b, side = 0) => { safeArea = [t, b, side]; layout(); if (root.classList.contains('s-empty')) opts.onLobby?.(t, b); },
    add: (n) => addPlayer(n), remove: (id) => { S.players = S.players.filter((p) => p.id !== id); world.removeCup(id); sfx.tap(); save(); }, mode: (m) => { S.mode = m; world.setMode(m); save(); }, tier: setTier,
    start: () => { retilt(); return soon(start); }, resume: () => { retilt(); return soon(resume); }, roll: () => throwIt && throwIt({ x: 0, z: 0 }), board: (v) => S.players[S.turn] && world.look(v ? 'board' : 'cup', S.players[S.turn].id, 0.4),
    menu: (f) => ui.menu(S, prefs, f, { badges: badges.list, results: S.players.some((p) => p.done) && !['win', 'lobby'].includes(real()) }), menuClosed: () => {}, prefs: prefsChanged,
    clearTimer: (id) => { S.timers = S.timers.filter((t) => t.id !== id); save(); ui.timers(S.timers); }, dropRule: (r) => { S.rules = S.rules.filter((x) => x !== r); save(); },
    kick, join, rematch, lobby: toLobby, finish: callIt, color: setColor, style: setStyle, theme: setTheme, dieSkin: setDie,
    customs: (c = {}) => { for (const k of ['dares', 'rules']) if (c[k]) prefs[k] = cleanList(c[k]); savePrefs(); }, share, replay: playReplay, photo: openPhoto,
  });
  const badges = createBadges((b) => { ui.unlock?.(b); });
  const build = () => createWorld(ui.canvas, clock, { manual: opts.manual, size: [root.clientWidth || innerWidth, root.clientHeight || innerHeight], calm: !prefs.shake, tier: opts.tier || prefs.tier, theme: opts.theme || prefs.theme, mode: S.mode, style: lookOf });
  const failed = (e) => { console.error(e); boot.innerHTML = '<b>SENDY</b><span>This browser can’t show 3D graphics. Try the latest Chrome or Safari, or turn on hardware acceleration.</span>'; if (!boot.isConnected) root.append(boot); return { dispose() { root.replaceChildren(); } }; };
  // The lobby opens before the table behind it is finished, so names can be typed in meanwhile. Until then `world` is an empty
  // stage that does nothing; what was chosen is in S and prefs, and the finished one is told at the end of mount().
  let ready = false, arrive; const arrived = new Promise((r) => { arrive = r; }), stage = { on: null }, bare = { cups: new Map(), theme: prefs.theme, tier: opts.tier || prefs.tier, ratio: 1, lost: false, async setTheme() {} };
  if (opts.manual) { try { world = await build(); ready = true; } catch (e) { return failed(e); } }
  else world = new Proxy(bare, { get: (_, k) => (stage.on ? stage.on[k] : k in bare ? bare[k] : () => {}), set: (_, k, v) => { (stage.on || bare)[k] = v; return true; } });
  // Start can be pressed before the table is there: the boards close, and open on the finished one.
  let waiting = false; async function soon(go) { if (ready) return go(); if (waiting || (go === start && S.players.length < 2)) return; waiting = true; sound.unlock(); await Promise.all([ui.wipe?.(true), arrived]); waiting = false; go(); await ui.wipe?.(false); }
  setSound(); sound.pause?.(document.hidden); if (prefs.die !== 'classic') world.die?.skin?.(prefs.die);
  const replay = createReplay({ world, clock, ui, layout }), shots = createPhoto({ world, ui, root });

  // The lobby never writes the game, so one waiting to be continued is safe until a new one starts.
  // With no game running, only who is playing is kept.
  let listed = false;
  const save = (take) => {
    const p = real(); if (p === 'win') slot.end(); else if (p !== 'lobby' && !slot.save(S, take)) setTimeout(catchUp, 0);
    if ((p === 'lobby' || p === 'win') && (S.players.length || listed)) { saveGroup(S.players, S.mode); listed = S.players.length > 0; } // an empty lobby in a second tab forgets nobody
  };
  // The same game was played on in another tab. Go on from there instead of from the old copy on this screen.
  function catchUp() {
    if (dead || document.hidden || !['play', 'card', 'ask'].includes(real())) return; const now = slot.newer(S); if (!now) { if (slot.empty && !slot.over(S)) save(); return; } // wiped storage is filled again, a game that was finished in the other tab stays finished
    if (ui.menuOpen) ui.closeMenu(); halt(); S = now; world.setMode(S.mode); rebuild(); world.progress(S.players, true); restart(); ui.toast('Caught up with your other tab');
  }
  const cur = () => S.players[S.turn]; let jump = true; // after a resize the picture takes its place at once instead of sliding there
  function layout() {
    if (!safeArea || !world) return; let [t, b, side] = safeArea, up = real() === 'lobby' ? Math.max(18, t + 6) : Math.max(64, t + 14); if (!party() && root.querySelector('.s-turn,.s-card-dock')) b -= 42; // at the end those can only be the old controls, still on their way out
    // Over a tall win panel the picture also takes the height of the Menu button: the winner stands at the other side of it.
    if (party() && !side) up = Math.min(up, Math.max(40, root.clientHeight - b - 235)); world.setSafe(up, b + 10);
    world.setShift(['photo', 'replay'].includes(phase) ? 0 : side / 2, jump); jump = false; if (phase === 'card') world.moveCard(b + gap(), lift()); }
  // Air between a card and the buttons under it. A very short screen has none to give away.
  const gap = () => (root.clientHeight > 0 && root.clientHeight < 661 && !root.classList.contains('s-side') ? 0 : 26);
  // How much of the space under a card is taken by its own extra controls. The card gives way to those by getting a touch smaller, not by moving.
  const lift = () => { const e = root.classList.contains('s-side') ? null : root.querySelector('.s-dock:not(.s-leaving) .s-extra'); return e ? e.offsetHeight + 15 : 0; };

  function checkName(raw) {
    const name = line(raw, 24); if (!name) return 'Type a name first.';
    if (S.players.length >= MAX_PLAYERS) return `That’s the max: ${MAX_PLAYERS} players.`;
    if (S.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) return `There’s already a ${name}. Add an initial?`;
    return '';
  }
  // One initial if it's free, two if someone already has it.
  function initials(n) { const taken = new Set(S.players.map((p) => p.tag)), a = chars(n), one = a[0].toUpperCase(); return !taken.has(one) ? one : a.slice(1).map((c) => one + c.toLowerCase()).find((t) => t.trim().length > 1 && !taken.has(t)) || one; }
  function newPlayer(raw, pos = 0, want = null) {
    const name = line(raw, 24), used = new Set(S.players.map((p) => p.color)), old = styleFor(name), { color, ...style } = old || PLAIN;
    const p = { id: uid(), name, tag: initials(name), pos, color: [want, color].find((c) => c && !used.has(c)) || COLORS.find((c) => !used.has(c)) || COLORS[0], rolls: 0, style: cleanStyle(style), stats: newStats(), done: 0 }; S.players.push(p); world.addCup(p); return p;
  }
  function addPlayer(raw) { const e = checkName(raw); if (!e) { newPlayer(raw); save(); } return e; }
  function join(raw) { const e = checkName(raw); if (e) return e; const p = newPlayer(raw, Math.min(...(active().length ? active() : S.players).map((q) => q.pos))); save(); ui.bar(S); if (real() === 'win' && over?.shown) finish(); ui.toast(real() === 'win' ? `${p.name} is in for the next one` : `${p.name} joins at tile ${p.pos}, level with last place`); if (phase === 'card' && onCard === 'swap') restart(); redraw?.(); return ''; }
  function kick(id) {
    const i = S.players.findIndex((p) => p.id === id); if (i < 0 || S.players.length <= 2) return; const was = i === S.turn, asked = latest()?.id === id; S.players.splice(i, 1); world.removeCup(id);
    if (i < S.turn) S.turn--; S.turn %= S.players.length; if (S.last?.id === id) S.last = null; if (S.won?.id === id) S.won = null;
    if (real() === 'win') { save(); ui.bar(S); if (over?.shown) finish(); return; }
    if (active().length < 2) { callIt(); return; }
    if (real() === 'ask') { if (asked) S.ask = false; /* the table has answered about everybody else */ if (S.passed) pass(was ? i : S.turn + 1); /* still cheering: the turn was not handed on yet */ else while (cur().done) S.turn = (S.turn + 1) % S.players.length; S.pending = S.passed = false; restart(); return; }
    while (was && cur().done) S.turn = (S.turn + 1) % S.players.length;
    if (was) { S.pending = S.passed = false; restart(); } else if (phase === 'card' && onCard === 'swap') restart(); else { save(); ui.bar(S); }
  }

  /* ----- cups: colour and style ----- */
  function setColor(id, hex) {
    const p = S.players.find((q) => q.id === id); if (!p || !isColor(hex) || !COLORS.includes(hex.toLowerCase()) || p.color === hex) return; const o = S.players.find((q) => q.color === hex.toLowerCase());
    // Two cups never share a colour: whoever had it takes the old one.
    if (o) { o.color = p.color; redress(o); } p.color = hex.toLowerCase(); redress(p); saveStyle(p.name, p.style, p.color);
  }
  function setStyle(id, style) { const p = S.players.find((q) => q.id === id); if (!p) return; p.style = cleanStyle({ ...p.style, ...style }); saveStyle(p.name, p.style, p.color); redress(p); }
  function redress(p) {
    const m = world.cups instanceof Map ? world.cups : null, a = m?.get(p.id); world.removeCup(p.id, true); world.addCup(p, false); const b = m?.get(p.id); save(); if (real() !== 'lobby') ui.bar(S); if (!a || !b) return;
    for (const k of ['level', 'want', 'stand', 'cheer', 'party', 'tagOn', 'tile', 'dest', 'out']) b[k] = a[k]; if (!a.busy) { b.root.position.copy(a.root.position); b.root.scale.copy(a.root.scale); } b.sv = -5;
    for (const q of S.players) { const c = m.get(q.id); if (c) { m.delete(q.id); m.set(q.id, c); } } // the lobby lines cups up in this order
    if (throwIt && p === cur()) world.look('cup', p.id, 0.3);
  }

  /* ----- starting and stopping ----- */
  function halt() { game++; redraw = staged = null; replay.cancel(); if (phase === 'replay') { phase = under; under = null; } closePhoto(); clock.clear(); throwIt = null; ringAgain = null; flipping = false; ui.ringOff(); world.halt(); world.mark(-1); world.target(-1); world.tag(null); }
  async function toLobby() {
    halt(); const g = game; phase = 'lobby'; over = null; saved = null; slot.end(); save(); await world.hideCard(); if (g !== game) return; const keep = S.players.map((p) => ({ ...p, pos: 0, rolls: 0, done: 0, stats: newStats() })), mode = S.mode; S = { ...fresh(), players: keep, mode };
    world.calmDown(); world.setLobby(true); rebuild(); world.look('lobby', null, 0.8); world.moveSign(false); ui.lobby(S, null, prefs); playMusic('lobby');
  }
  function rebuild() { [...ids].forEach((id) => world.removeCup(id)); ids.clear(); world.hurry = S.players.length > 4; S.players.forEach((p) => { world.addCup(p, false); }); world.hurry = false; }
  const ids = new Set(), count = () => { const a = world.addCup, r = world.removeCup; world.addCup = (p, d) => { ids.add(p.id); return a(p, d); }; world.removeCup = (i, now) => { ids.delete(i); r(i, now); }; }; if (ready) count();

  function begin() { badges.visit(prefs.theme); if (S.players.length >= 8) badges.earn('crowd'); sixes = 0; }
  async function start() {
    if (S.players.length < 2 || phase !== 'lobby') return; sound.unlock(); keepAwake(); const g = ++game; phase = 'play'; saved = null; document.activeElement?.blur?.();
    Object.assign(S, { turn: 0, round: 1, timers: [], rules: [], pending: false, passed: false, water: false, last: null, won: null, ask: false, rose: false }); S.players.forEach((p) => { p.done = 0; }); save(true); begin(); ui.clearDock(); ui.bar(S); playMusic('play'); world.look('board', null, 0.8); world.moveSign(true); await clock.wait(0.25); if (g !== game) return;
    world.setLobby(false); await Promise.all(S.players.map((p, i) => clock.wait(i * Math.min(0.06, 0.42 / Math.max(1, S.players.length - 1))).then(() => world.hop(p.id, 0, i, { h: 3.6, t: 0.7 })))); await clock.wait(0.22); if (g !== game) return;
    run(g);
  }
  async function resume() {
    if (!saved || phase !== 'lobby') return; sound.unlock(); keepAwake(); halt(); const g = game; S = slot.newer(saved) || saved; saved = null; phase = 'play'; begin(); world.setMode(S.mode); world.setLobby(false); rebuild(); world.progress(S.players, true); ui.clearDock(); ui.bar(S); playMusic('play'); world.look('board', null, 0.9); world.moveSign(true); await clock.wait(1.5); if (g !== game) return; run(g);
  }
  // Picks the turn up again from the saved state, with every cup on the tile it belongs on.
  function restart() { halt(); const g = game; phase = 'play'; world.hideCard(); world.setLobby(false); S.players.forEach((p) => seat(world, p.id, p.pos)); world.progress(S.players); save(); ui.clearDock(); ui.bar(S); clock.wait(0.35).then(() => g === game && run(g)); }
  async function rematch() {
    if (real() !== 'win') return; const last = (over?.order || []).filter((p) => S.players.includes(p)).at(-1) || ranking().at(-1); halt(); const g = game; phase = 'play'; over = null; world.calmDown(); S.players.forEach((p) => { p.pos = 0; p.rolls = 0; p.done = 0; p.stats = newStats(); }); Object.assign(S, { turn: S.players.indexOf(last), round: 1, pending: false, passed: false, water: false, last: null, won: null, ask: false, rose: false, rules: [] }); save(true); begin();
    ui.clearDock(); ui.bar(S); playMusic('play'); world.look('board', null, 0.9); await Promise.all(S.players.map((p, i) => clock.wait(i * 0.06).then(() => world.hop(p.id, 0, i, { h: 4, t: 0.9 })))); if (g !== game) return; S.players.forEach((p) => world.refill(p.id)); await clock.wait(0.4); if (g === game) run(g);
  }
  const ranking = () => ranked(S.players);

  /* ----- the turn loop ----- */
  let rolled = 0;
  // The save says how far the turn got: `pending` means the tile still has to be played, `passed` that only
  // the hand-over is left, `ask` that someone has just reached Win, `water` that the round break is still to come.
  async function run(g) {
    while (g === game) {
      if (S.ask) { if (!(await question(g))) return; }
      if (S.water) { await waterRound(); if (g !== game) return; S.water = false; save(); }
      const p = cur();
      if (!S.passed && !p.done) {
        if (!S.pending) { const aim = await waitForRoll(p); if (g !== game) return; await move(p, aim); if (g !== game) return; }
        if (await land(p, g)) return; if (g !== game) return;
      }
      S.pending = S.passed = false; pass(); save();
    }
  }
  // On to the next one who is still playing. A round is over each time the turn comes past the first seat.
  function pass(next = S.turn + 1) {
    const n = S.players.length; while (S.players[next % n].done) next++; const lap = next >= n; S.turn = next % n; if (roundOver(S.players, S.turn)) countPlaces(S.players);
    if (lap) { S.round++; S.water = S.round % 4 === 1; }
  }
  function waitForRoll(p) {
    phase = 'play'; clock.rate = 1; ui.bar(S); world.progress(S.players); world.look('cup', p.id, 0.5); world.mark(p.pos); world.tag(p.id); world.refill(p.id); const near = p.pos >= WIN - 6; buzz(near ? 'heart' : 'turn'); ui.turn(p, rolled < 2); playMusic(near ? 'suspense' : 'play');
    const thrown = new Promise((r) => { throwIt = (aim) => { throwIt = null; sound.unlock(); r(aim); }; }), mine = throwIt;
    // Close to Win the phone beats like a heart in the hand, with the one in the music: three times, then it lets go.
    if (near) (async () => { for (let i = 0; i < 2; i++) { await clock.wait(1.05); if (throwIt !== mine) return; buzz('heart'); } })();
    return thrown;
  }
  async function move(p, aim) {
    const g = game; ui.clearDock(); rolled++; p.rolls++; world.look('dice', null, 0.3); world.tag(null); await clock.wait(0.1);
    // Decided here, by the secure generator, and written down before anything moves.
    const from = p.pos, n = rollDie(), steps = path(from, n), end = steps[steps.length - 1], seed = (Math.random() * 4294967296) >>> 0;
    p.pos = end; S.pending = true; S.last = { id: p.id, n, from, seed, aim }; countRoll(p, n, from, end); save(); sixes = n === 6 ? sixes + 1 : 0;
    world.cards?.prep?.(TILES[end]); await seeded(seed, () => world.roll(n, aim)); ui.say(`${p.name} rolled ${n}. ${from + n > WIN ? `Too far, so back to tile ${end}` : end === WIN ? 'That is Win' : `Now on tile ${end}`}.`); if (sixes === 3) badges.earn('sixes'); world.look('cup', p.id, 0.34); world.target(end); world.clearDie(); world.mark(-1); await clock.wait(0.06);
    for (let i = 0; i < steps.length; i++) { const last = i === steps.length - 1; await world.hop(p.id, steps[i], i, { last }); if (steps[i] === WIN && !last) { ui.toast('Too far. Bouncing back.'); sfx.oops(); buzz('bounce'); badges.earn('bounce'); await world.bounce(p.id); } }
    if (g !== game) return; world.target(-1); ui.bar(S); world.progress(S.players);
  }

  const DRINK = { sip2: 0.16, sip3: 0.24, sip5: 0.42, sip10: 0.7, chug: 0.8, shotgun: 0.9, finish: 1 };
  // Plays out whatever tile the player is on. Returns true when the game is over.
  async function land(p, g) {
    for (;;) {
      const type = TILES[p.pos], info = card(type, S.mode);
      world.playing?.(p.id); world.mark(p.pos); world.glow(p.pos, 1);
      if (type === 'win') return win(p);
      if (type === 'safe') world.burst('safe', p.id); else if (type === 'shotgun' && S.mode === 'full') world.burst('can', p.id); else if (type === 'snap') world.burst('camera', p.id); else if (type === 'shotgun' && S.mode === 'dry') world.burst('pushups', p.id); else if (type === 'dare' || type === 'rule' || type === 'swap') world.burst('spark', p.id); else if (type === 'tiktok' || type === 'social') world.burst('party', p.id);
      await clock.wait(type === 'shotgun' ? (S.mode === 'full' ? 0.6 : 0.5) : 0.2); if (g !== game) return true;

      let pick;
      if (type === 'rule') pick = await ruleCard(p, info);
      else if (type === 'swap') pick = await swapCard(p, info);
      else if (type === 'dare') pick = await dareCard(info);
      else if (type === 'chug') pick = await chugCard(info);
      else pick = await show(type, info, { skip: DRINK[type] || info.timer });
      if (g !== game) return true;

      if (type === 'boost') { p.pos += 3; save(); await close(); if (g !== game) return true; ui.say(`${p.name} jumps ahead to tile ${p.pos}.`); world.look('board', null, 0.5); await world.launch(p.id, p.pos); if (g !== game) return true; ui.bar(S); world.look('cup', p.id, 0.4); continue; }
      if (type === 'back5') { p.pos -= 5; countBack(p); save(); world.lead?.(p.id, p.pos); await close(); if (g !== game) return true; ui.say(`${p.name} slides back to tile ${p.pos}.`); world.mark(-1); await world.slideBack(p.id, p.pos); if (g !== game) return true; ui.bar(S); continue; }

      const o = type === 'swap' && pick !== 'go' ? S.players.find((q) => q.id === pick) : null;
      if (info.timer && pick === 'go') { S.timers.push({ id: uid(), label: `${p.name}’s ${info.title}`, endsAt: Date.now() + info.timer * 60000 }); ui.timers(S.timers); }
      if (o) { [p.pos, o.pos] = [o.pos, p.pos]; if (p.pos !== o.pos) countBack(p.pos < o.pos ? p : o); }
      countCard(p, type, pick, S.mode, S.players); S.passed = true; save(); if (pick === 'skip') badges.earn('skip'); if (type === 'dare' && pick === 'go') badges.earn('dare'); if (type === 'rule' && S.rules.length >= 3) badges.earn('rules');
      if (o) world.look('pair', [p.id, o.id], 0.16); // while the card is still in the way, so the camera is at rest when they leave
      await close(); if (g !== game) return true;
      if (o) { ui.say(`${p.name} is now on tile ${p.pos}, ${o.name} on tile ${o.pos}.`); world.mark(-1); await clock.wait(0.1); await world.swap(p.id, o.id); if (g !== game) return true; ui.bar(S); }
      if (type === 'social' && pick === 'go') { world.look('board', null, 0.5); await clock.wait(0.05); await world.cheers(); }
      if (DRINK[type] && pick === 'go' && !(type === 'shotgun' && S.mode === 'dry')) await world.drink(p.id, DRINK[type]);
      world.mark(-1); return false;
    }
  }

  // Shows a card and waits for a button.
  async function show(type, info, o = {}) {
    ui.clearDock(); clock.rate = 1; phase = 'card'; onCard = type; music('card'); const r = ui.choose(info, { ...o, color: 'red' });
    const dock = root.querySelector('.s-dock'); dock.classList.add('hold'); world.showCard(type, o.text, dock.offsetHeight - 42 + gap(), lift()).then(() => dock.classList.remove('hold')); return r;
  }
  async function close() { phase = 'play'; onCard = ''; ui.clearDock(); music(scene); await world.hideCard(); }
  const another = (list) => { let i = -1; return () => list[(i = i < 0 ? Math.floor(Math.random() * list.length) : (i + 1) % list.length)]; };
  // The group's own ideas are spread through the list, so they turn up as often as ours.
  const mixed = (list, own) => { const out = [...list], n = own.length; own.forEach((t, i) => out.splice(Math.round(((i + 0.5) * (list.length + n)) / n), 0, t)); return out; };
  let flipping = false; const flip = async (t, x) => { if (flipping) return; flipping = true; await world.flipCard(t, x); flipping = false; };
  function dareCard(info) { const next = another(mixed(DARES, prefs.dares)); return show('dare', info, { skip: true, idea: 'Give us an idea', onIdea: () => { if (!flipping) flip('dare', next()); } }); }
  async function ruleCard(p, info) {
    const g = game, next = another(mixed(RULES, prefs.rules)), box = ui.h('input', { id: 'sendy-rule', type: 'text', maxlength: 80, placeholder: 'Write it down so no one argues', 'aria-label': 'Your rule', autocomplete: 'off', enterkeyhint: 'done', onkeydown: (e) => { if (e.key === 'Enter') box.blur(); } });
    const r = await show('rule', info, { idea: 'Suggest one', onIdea: () => { box.value = next(); }, extra: () => box });
    const text = line(box.value, 80); if (g === game && text) { S.rules.push({ by: p.name, text }); ui.toast('Rule saved in the menu'); } return r;
  }
  function swapCard(p, info) {
    return show('swap', info, { extra: (res) => ui.targets(ranking().filter((q) => q !== p && !q.done), res) });
  }
  async function chugCard(info) {
    const g = game, r = await show('chug', info, { skip: true }); if (r !== 'go' || g !== game) return r;
    let left = info.chug, stop, draw; const early = new Promise((res) => { stop = () => res('stop'); }); ringAgain = () => { draw = ui.ring(world.cardRect()); draw(Math.max(0.01, left), info.chug); }; ringAgain(); sfx.tick(true); let last = left;
    ui.choose({ ...info, go: 'Stop' }).then(stop);
    const done = clock.tween(info.chug, (k) => { if (left < 0) return; left = info.chug * (1 - k); draw(Math.max(0.01, left), info.chug); const s = Math.ceil(left); if (s !== last && s > 0) { last = s; sfx.tick(s <= 3); buzz('tap'); } }).then(() => 'done');
    const how = await Promise.race([early, done]); left = -1; if (g !== game) return 'go'; ringAgain = null; ui.ringOff(); if (how === 'done') { sfx.safe(); buzz('result'); } return 'go';
  }
  async function waterRound() { const g = game; world.look('board', null, 0.5); world.mark(-1); world.tag(null); sfx.drips?.(); world.waterRound?.(); await clock.wait(0.2); if (g !== game) return; await show('water', card('water', S.mode)); if (g !== game) return; S.water = false; save(); world.look('board', null, 0.5); await close(); if (g === game) await world.cheers('water'); badges.earn('water'); }

  /* ----- the end ----- */
  // Someone reached Win. They are out and keep their place; the others are asked whether they play on for the next one.
  // With a single player left there is nobody to play against, so then the game is over. Returns true in that case.
  async function win(p) {
    const g = game, first = !S.players.some((q) => q.done); p.done = 1 + Math.max(...S.players.map((q) => q.done || 0)); countPlaces(S.players, p); if (first) S.rose = S.players.length > 2 && p.stats.worst === S.players.length - 1; if (first) S.won = S.last?.id === p.id && path(S.last.from, S.last.n).at(-1) === WIN ? S.last : null;
    Object.assign(S, { pending: false, passed: true, ask: true }); if (active().length < 2) { await ending(p); return true; }
    phase = 'ask'; ui.clearDock(); world.mark(-1); world.progress(S.players); save(); playMusic('win'); staged = p; await world.celebrate(p.id); return g !== game;
  }
  const latest = () => S.players.reduce((m, p) => (p.done > (m?.done || 0) ? p : m), null), up = (id) => world.cups instanceof Map && !!world.cups.get(id)?.stand;
  // Keep going or finish? Resolves true when the game goes on.
  async function question(g) {
    const p = latest(); if (!p) { S.ask = false; save(); return true; } if (active().length < 2) { await ending(); return false; } phase = 'ask'; clock.rate = 1;
    if (staged !== p) { staged = p; replay.stage(S.players, p); playMusic('win'); } // picked up from a save: the party is already going
    const go = await new Promise((res) => { redraw = () => ui.ask(p, ranking(), res); redraw(); }); if (g !== game) return false; redraw = null;
    if (go !== 'go') { await ending(); return false; }
    S.ask = false; phase = 'play'; save(); await down(); return g === game;
  }
  // Everybody who hopped onto the letters goes back to their own tile.
  async function down() {
    ui.clearDock(); ui.bar(S); playMusic('play'); world.look('board', null, 0.8); await home(); await clock.wait(0.15);
  }
  async function home() { staged = null; const high = S.players.filter((p) => up(p.id)); world.calmDown(); await Promise.all(high.map((p, i) => world.hop(p.id, p.pos, i, { h: 2.6 + (i % 3) * 0.4, t: 0.62 + i * 0.05 }))); }
  // The table calls it a night: from the menu, or because so many left that nobody is there to play against.
  function callIt() { if (real() === 'win' || real() === 'lobby' || !S.players.some((p) => p.done)) return; halt(); const p = cur(); if (S.pending && p.pos === WIN && !p.done) p.done = 1 + latest().done; /* that throw was already on its way to Win */ world.hideCard(); world.setLobby(false); S.players.forEach((p) => seat(world, p.id, p.pos)); return ending(); }
  // Over for everyone: the winner on the letters, then the places from last to first, then the night in numbers.
  async function ending(late) {
    phase = 'win'; redraw = null; S.ask = false; const g = game, n = S.players.length, order = ranking(), winner = order[0]; /* the question turns into the results on the same panel */ if (staged !== winner || !root.querySelector('.s-dock:not(.s-leaving)>.s-ask')) ui.clearDock(); world.mark(-1); world.target(-1); world.tag(null); world.progress(S.players); save(); playMusic('win');
    const most = Math.max(...S.players.map((p) => p.rolls)), rounds = most === S.round - 1 ? most : S.round, night = rundown(S.players, S.mode, rounds); // a round that was only opened is not counted
    over = { winner, awards: night.best, last: S.won, count: n, rounds, order, rundown: night, shown: false, card: null };
    // The first one home gets the stage. If somebody else is standing there, or came in last just now, that one is cheered and makes room.
    if (staged !== winner) { if (late && late !== winner) { world.burst('party', late.id); await clock.wait(0.7); if (g !== game) return; } await home(); if (g !== game) return; staged = winner; await world.celebrate(winner.id); await clock.wait(0.7); if (g !== game) return; } // the camera has pulled back to the whole name before the panel comes up
    clock.rate = 1; over.shown = true; world.tag(winner.id, true); finish(); badges.earn('first'); if (S.mode === 'dry') badges.earn('dry'); if (S.rose) badges.earn('comeback');
  }
  function finish() { const here = new Set(S.players); ui.finish(over.winner, over.order.filter((p) => p === over.winner || here.has(p)), { awards: over.awards, rundown: over.rundown, mode: S.mode, canReplay: canReplay(), onPage: (k) => world.tag(k === 'places' ? over?.winner.id : null, true), onFirst: (k) => { if (phase === 'win' && over) world.burst(k, over.winner.id); } }); }
  const canReplay = () => !!over?.last && over.last.id === over.winner.id && S.players.includes(over.winner);
  // Made when someone presses Share, so the party on screen never stops for a picture nobody asked for. It takes well
  // under the five seconds a browser allows between a tap and the share sheet.
  const winnerPicture = () => (over.card ||= winnerCard(world, over, resized));
  async function share() {
    if (!over || phase !== 'win') return 'failed'; let blob = null; if (!over.card) ui.toast('Making your picture'); try { blob = await winnerPicture(); } catch (e) { console.error(e); } if (!blob && over) over.card = null;
    const how = await send(blob, 'sendy-winner.png'); if (how === 'saved') ui.toast('Picture saved'); else if (how === 'failed') ui.toast('That picture didn’t work. Try again.'); return how;
  }
  async function playReplay() {
    if (phase !== 'win' || !over?.shown || !canReplay()) return; const g = game; under = 'win'; phase = 'replay'; layout(); try { await replay.play(over.last, S.players, over.winner, !prefs.shake); } catch (e) { console.error(e); } if (g === game) { phase = 'win'; under = null; layout(); }
  }
  function openPhoto() {
    if (!ready) { ui.toast('Still setting the table'); return; } if (!['lobby', 'play', 'win'].includes(phase) || (phase === 'win' && !over?.shown)) { ui.toast('Finish this first, then take the picture'); return; } if (ui.menuOpen) ui.closeMenu(); under = phase; phase = 'photo'; layout(); frozen = under === 'play' && !throwIt; world.mark(-1); world.target(-1); if (under !== 'win') world.tag(null);
    let busy = false; shots.open({ onClose: closePhoto, onShot: async () => {
      if (busy) return 'busy'; busy = true; sfx.camera(); buzz('tap'); let how = 'failed'; try { how = await send(await takePhoto(world, root.clientWidth || innerWidth, root.clientHeight || innerHeight, resized), 'sendy-photo.jpg'); } catch (e) { console.error(e); } busy = false;
      if (how === 'saved') ui.toast('Picture saved'); else if (how === 'failed') ui.toast('That picture didn’t work. Try again.'); if (how === 'saved' || how === 'shared') badges.earn('photo'); return how;
    } });
  }
  function closePhoto() {
    if (phase !== 'photo') return; const shot = world.cam?.shot; phase = under; under = null; frozen = false; shots.close(); if (shot?.name) world.look(shot.name, shot.id, 0.6); if (throwIt) { world.mark(cur().pos); world.tag(cur().id); } layout();
  }

  /* ----- touch: drag to look around, flick up to throw, tap a tile to read it ----- */
  let d = null, skipped = false; const el = ui.canvas, off = new AbortController(), sig = { signal: off.signal };
  let lastBtn = 0; root.addEventListener('click', () => { lastBtn = performance.now(); }, { ...sig, capture: true });
  root.addEventListener('pointerdown', () => { if (phase === 'replay') { d = null; skipped = true; replay.skip(); } }, { ...sig, capture: true }); addEventListener('keydown', (e) => { if (phase === 'replay' && ['Escape', 'Enter', ' '].includes(e.key)) { e.preventDefault(); replay.skip(); } }, sig);
  el.addEventListener('pointerdown', (e) => { sound.unlock(); if (phase === 'photo' || phase === 'replay') return; if ((phase === 'play' || party()) && !throwIt && clock.busy && performance.now() - lastBtn > 250) { clock.rate = 8; skipped = true; } else skipped = false; el.setPointerCapture?.(e.pointerId); d = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: e.timeStamp, far: 0 }; }, sig);
  el.addEventListener('pointermove', (e) => { if (phase === 'photo') return; world.tilt(e.clientX, e.clientY); if (!d) return; const dx = e.clientX - d.lx, dy = e.clientY - d.ly; d.lx = e.clientX; d.ly = e.clientY; d.far = Math.max(d.far, Math.hypot(e.clientX - d.x, e.clientY - d.y)); if (phase !== 'card' && d.far > 8) world.peek(dx, dy); }, sig);
  el.addEventListener('pointerup', (e) => {
    if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y, ms = Math.max(16, e.timeStamp - d.t), far = d.far; d = null; if (phase === 'photo' || phase === 'replay') return;
    if (throwIt && dy < -55 && -dy > Math.abs(dx) * 0.8 && ms < 650) { const v = Math.min(1, -dy / ms / 2.2); throwIt({ x: Math.max(-1, Math.min(1, dx / 160)), z: v }); return; }
    if (far > 10 || phase === 'card' || skipped) return;
    if (phase === 'lobby') { world.pokeSign(e.clientX, e.clientY); return; }
    const i = world.pickTile(e.clientX, e.clientY); if (i >= 0) { sfx.tap(); const c = card(TILES[i], S.mode); ui.toast(i === WIN ? 'Win: land here exactly' : i === 0 ? 'Start' : `${c.title}: ${c.text}`, 3400); }
  }, sig);
  el.addEventListener('pointercancel', () => { d = null; }, sig);
  still.addEventListener?.('change', stillChanged, sig);
  addEventListener('deviceorientation', (e) => { if (e.gamma != null && phase === 'card') world.tilt(innerWidth * (0.5 + e.gamma / 60), innerHeight * (0.5 + (e.beta - 40) / 80)); }, sig);

  /* ----- timers run on real time ----- */
  let gone = 0;
  function tick() {
    const now = Date.now(); let rang = false; for (const t of S.timers) if (!t.rang && t.endsAt <= now) { t.rang = rang = true; ui.toast(`${t.label} timer is up`, 5000); } if (rang) { sfx.alarm(); buzz('alarm'); save(); }
    if (S.timers.some((t) => t.endsAt <= now - 120000)) { S.timers = S.timers.filter((t) => t.endsAt > now - 120000); save(); } ui.timers(S.timers); if (ui.menuOpen) ui.tickMenu();
    // Phones can take the graphics away in the background. If they are not back soon, start over from the save.
    gone = world.lost === true && !document.hidden ? gone + 1 : 0; if (gone > 10) { gone = -1e9; try { if (Date.now() - (+sessionStorage.getItem('sendy_reload') || 0) > 60000) { sessionStorage.setItem('sendy_reload', String(Date.now())); location.reload(); } } catch {} }
  }
  const beat = setInterval(tick, 500);
  let lock = null; async function keepAwake() { try { lock = await navigator.wakeLock?.request('screen'); } catch {} }

  /* ----- frame loop: lowers resolution on slow phones, idles gently on a quiet board ----- */
  function resized() { jump = true; world.resize(root.clientWidth || innerWidth, root.clientHeight || innerHeight); layout(); if (ringAgain) ringAgain(); }
  const ro = new ResizeObserver(resized); ro.observe(root); resized();
  // Sixty frames a second is plenty for a board game, so a 120 Hz screen shows every second one. When nobody has touched
  // the phone for a while it drops to 30 and then 15. The podium has more going on, so it gets a little longer.
  const FASTEST = 10.5, IDLE = [8, 45], PODIUM = [20, 60];
  let last = -1, prev = 0, idle = 0, eased = false, away = document.hidden; const meter = createMeter(world, prefs, savePrefs), wake = () => { idle = 0; }; for (const n of ['pointerdown', 'pointermove', 'keydown']) addEventListener(n, wake, { ...sig, passive: true });
  const advance = (dt) => { const g = frozen ? 0 : clock.step(dt); world.step(g, dt); };
  function frame(now) {
    if (dead) return; raf = requestAnimationFrame(frame); if (last < 0 || away || world.lost) { last = prev = now; return; } const gap = now - last, busy = clock.busy && !frozen, [a, b] = party() ? PODIUM : IDLE; idle = busy ? 0 : idle + (now - prev) / 1000; prev = now;
    const slow = idle > a; if (gap < (idle > b ? 62 : slow ? 30 : FASTEST)) return; last = now;
    if (busy && meter.asking) meter.cancel(); const t0 = performance.now(); advance(Math.min(0.05, gap / 1000)); world.render(); if (!slow && !eased) meter.frame(gap, performance.now() - t0, !busy && phase !== 'card'); else if (meter.asking) meter.cancel(); eased = slow;
  }
  document.addEventListener('visibilitychange', () => { away = document.hidden; d = null; sound.pause?.(away); if (!away) { wake(); stored.sync(); catchUp(); tick(); if (lock) keepAwake(); } }, sig);
  addEventListener('storage', (e) => { if (e.key === KEYS.prefs) stored.sync(); else if (e.key === KEYS.badges) badges.join(); else if (e.key === KEYS.game) catchUp(); }, sig); // only other tabs send this

  // Pick up where the last game left off, if there was one.
  saved = slot.find();
  const group = !opts.players && !saved && loadGroup(read(KEYS.group));
  if (opts.players) opts.players.forEach((n) => addPlayer(n)); else if (group) { listed = true; S.mode = group.mode; group.players.forEach((q) => { if (!checkName(q.name)) newPlayer(q.name, 0, q.color); }); }
  if (saved) S.mode = saved.mode; world.setMode(S.mode); ui.lobby(S, saved, prefs); playMusic('lobby');
  if (!ready) {
    root.classList.add('s-empty'); boot.remove(); await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); opts.onLobby?.(...(safeArea || [0, 0])); performance.mark?.('sendy-lobby'); await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    try { stage.on = await build(); } catch (e) { return failed(e); }
    ready = true; count(); if (prefs.die !== 'classic') world.die?.skin?.(prefs.die); world.setCalm(!prefs.shake); world.setMode(S.mode); S.players.forEach((p) => world.addCup(p)); resized();
  } else await new Promise((r) => setTimeout(r, 0));
  world.progress(S.players); world.snap(); world.step(0.016); await world.warm(); world.render();
  boot.classList.add('out'); setTimeout(() => boot.remove(), 600); root.classList.remove('s-empty');
  if (!opts.manual) { raf = requestAnimationFrame(frame); if (prefs.tier && !opts.tier && prefs.tier !== world.tier) setTier(prefs.tier); if (!opts.theme && prefs.theme !== world.theme) setTheme(prefs.theme); } arrive();

  return {
    world, clock, ui, prefs, badges, share, replay: playReplay, photo: openPhoto, style: setStyle, color: setColor, theme: setTheme, card: () => over && winnerPicture(), snapshot: () => takePhoto(world, root.clientWidth, root.clientHeight, resized), test: { land() { halt(); S.pending = true; run(game); } }, get S() { return S; }, get phase() { return phase; }, get over() { return over; }, step: advance, render: () => world.render(),
    dispose() { dead = true; game++; replay.cancel(); shots.close(); cancelAnimationFrame(raf); clearInterval(beat); off.abort(); ro.disconnect(); clock.clear(); lock?.release?.(); sound.pause?.(true); world.dispose(); root.replaceChildren(); },
  };
}
