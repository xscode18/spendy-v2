// Sendy: game flow. Ties the rules, the 3D world and the interface together.
import { TILES, WIN, MAX_PLAYERS, DARES, RULES, card, face, path, rollDie } from './board.js';
import { createWorld } from './world.js';
import { createUI } from './ui.js';
import { sound, sfx, buzz } from './audio.js';

const KEY = 'sendy_v3', PREF = 'sendy_prefs';
const COLORS = ['#e3203b', '#2468f2', '#14a05a', '#f5a800', '#7c3aed', '#ff6b1a', '#e83e9c', '#0aa3a3', '#0c1f5c', '#8bbf1f', '#8a4b22', '#4fb4f5', '#a3123f', '#5b6b8c', '#c77dff', '#1d6b4a'];
const read = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const write = (k, v) => { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); } catch {} };
const uid = () => Math.random().toString(36).slice(2, 10);

// One clock drives every animation, so pausing or ending a game stops everything cleanly.
function makeClock() {
  const jobs = new Set();
  return {
    tween(d, fn, e = (k) => k) { return new Promise((res) => { let t = 0; const j = (dt) => { t += dt; const k = Math.min(1, t / d); fn(e(k), k); if (k >= 1) { jobs.delete(j); res(); } }; jobs.add(j); }); },
    wait(s) { return this.tween(s, () => {}); },
    step(dt) { for (const j of [...jobs]) j(dt); }, clear() { jobs.clear(); }, get busy() { return jobs.size > 0; },
  };
}

export async function mount(root, opts = {}) {
  root.classList.add('sendy');
  const boot = document.createElement('div'); boot.className = 's-boot'; boot.innerHTML = '<b>SENDY</b><span>Setting the table</span>'; root.append(boot);
  try { await Promise.race([Promise.all([document.fonts.load('80px "Alfa Slab One"', 'SENDY 123'), document.fonts.load('600 40px Barlow', 'abc')]), new Promise((r) => setTimeout(r, 3500))]); } catch {}
  await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));

  const clock = makeClock(), prefs = { sound: true, shake: !matchMedia('(prefers-reduced-motion: reduce)').matches, ...read(PREF) };
  const fresh = () => ({ v: 3, mode: 'full', players: [], turn: 0, round: 1, pending: false, timers: [], rules: [] });
  let S = fresh(), world, phase = 'lobby', saved = null, throwIt = null, game = 0, raf = 0, dead = false;
  sound.on = prefs.sound;

  const ui = createUI(root, {
    layout: (t, b) => { if (root.querySelector('.s-turn,.s-card-dock')) b -= 42; if (world) world.setSafe(phase === 'lobby' ? 18 : Math.max(64, t + 14), b + 10); if (phase === 'card') world.moveCard(b + 26); },
    add: (n) => addPlayer(n), remove: (id) => { S.players = S.players.filter((p) => p.id !== id); world.removeCup(id); sfx.tap(); }, mode: (m) => { S.mode = m; world.setMode(m); },
    start, resume, roll: () => throwIt && throwIt({ x: 0, z: 0 }), board: (v) => world.look(v ? 'board' : 'cup', S.players[S.turn].id, 0.4),
    menu: (f) => ui.menu(S, prefs, f), menuClosed: () => {}, prefs: () => { sound.on = prefs.sound; if (prefs.sound) sound.unlock(); world.setCalm(!prefs.shake); write(PREF, prefs); },
    clearTimer: (id) => { S.timers = S.timers.filter((t) => t.id !== id); save(); ui.timers(S.timers); }, dropRule: (r) => { S.rules = S.rules.filter((x) => x !== r); save(); },
    kick, join, rematch, lobby: toLobby,
  });
  try { world = createWorld(ui.canvas, clock, { manual: opts.manual, calm: !prefs.shake }); } catch (e) {
    console.error(e); boot.innerHTML = '<b>SENDY</b><span>This browser can’t show 3D graphics. Try the latest Chrome or Safari, or turn on hardware acceleration.</span>'; return { dispose() { root.replaceChildren(); } };
  }

  const save = () => write(KEY, phase === 'lobby' ? null : S);
  const cur = () => S.players[S.turn];

  function checkName(raw) {
    const name = raw.trim().replace(/\s+/g, ' '); if (!name) return 'Type a name first.';
    if (S.players.length >= MAX_PLAYERS) return `That’s the max: ${MAX_PLAYERS} players.`;
    if (S.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) return `There’s already a ${name}. Add an initial?`;
    return '';
  }
  // One initial if it's free, two if someone already has it.
  function initials(n) { const taken = new Set(S.players.map((p) => p.tag)), a = [...n], one = a[0].toUpperCase(); return !taken.has(one) ? one : a.slice(1).map((c) => one + c.toLowerCase()).find((t) => t.trim().length > 1 && !taken.has(t)) || one; }
  function newPlayer(raw, pos = 0) { const name = raw.trim().replace(/\s+/g, ' '), used = new Set(S.players.map((p) => p.color)), p = { id: uid(), name, tag: initials(name), pos, color: COLORS.find((c) => !used.has(c)) || COLORS[0], rolls: 0 }; S.players.push(p); world.addCup(p); return p; }
  function addPlayer(raw) { const e = checkName(raw); if (!e) newPlayer(raw); return e; }
  function join(raw) { const e = checkName(raw); if (e) return e; const p = newPlayer(raw, Math.min(...S.players.map((q) => q.pos))); save(); ui.bar(S); ui.toast(`${p.name} joins at tile ${p.pos}, level with last place`); return ''; }
  function kick(id) {
    const i = S.players.findIndex((p) => p.id === id), was = i === S.turn; S.players.splice(i, 1); world.removeCup(id);
    if (i < S.turn) S.turn--; S.turn %= S.players.length; if (was) { S.pending = false; restart(); } else { save(); ui.bar(S); }
  }

  /* ----- starting and stopping ----- */
  function halt() { game++; clock.clear(); throwIt = null; ui.ringOff(); world.clearDie(); world.mark(-1); world.target(-1); world.tag(null); }
  async function toLobby() {
    halt(); await world.hideCard(); phase = 'lobby'; write(KEY, null); saved = null; const keep = S.players.map((p) => ({ ...p, pos: 0, rolls: 0 })), mode = S.mode; S = { ...fresh(), players: keep, mode };
    world.calmDown(); world.setLobby(true); rebuild(); world.look('lobby', null, 0.8); world.moveSign(false); ui.lobby(S, null);
  }
  function rebuild() { ids.forEach((id) => world.removeCup(id)); ids.clear(); S.players.forEach((p) => { world.addCup(p, false); ids.add(p.id); }); }
  const ids = { set: new Set(), forEach(f) { [...this.set].forEach(f); }, clear() { this.set.clear(); }, add(i) { this.set.add(i); } };
  { const a = world.addCup, r = world.removeCup; world.addCup = (p, d) => { ids.add(p.id); return a(p, d); }; world.removeCup = (i) => { ids.set.delete(i); r(i); }; }

  async function start() {
    if (S.players.length < 2) return; sound.unlock(); keepAwake(); const g = ++game; phase = 'play'; document.activeElement?.blur?.();
    S.turn = 0; S.round = 1; S.timers = []; S.rules = []; save(); ui.clearDock(); ui.bar(S); world.look('board', null, 0.95); world.moveSign(true); await clock.wait(0.35); if (g !== game) return;
    world.setLobby(false); await Promise.all(S.players.map((p, i) => clock.wait(i * 0.07).then(() => world.hop(p.id, 0, i, { h: 3.6, t: 0.7 })))); await clock.wait(0.55); if (g !== game) return;
    run(g);
  }
  async function resume() {
    if (!saved) return; sound.unlock(); keepAwake(); halt(); const g = ++game; S = saved; saved = null; phase = 'play'; world.setMode(S.mode); world.setLobby(false); rebuild(); ui.clearDock(); ui.bar(S); world.look('board', null, 0.9); world.moveSign(true); await clock.wait(1.5); if (g !== game) return; run(g);
  }
  function restart() { halt(); const g = game; phase = 'play'; world.hideCard(); save(); clock.wait(0.35).then(() => g === game && run(g)); }
  async function rematch() {
    const order = ranking(), last = order[order.length - 1]; halt(); const g = game; phase = 'play'; world.calmDown(); S.players.forEach((p) => { p.pos = 0; p.rolls = 0; }); S.turn = S.players.indexOf(last); S.round = 1; S.pending = false; S.rules = []; save();
    ui.clearDock(); ui.bar(S); world.look('board', null, 0.9); await Promise.all(S.players.map((p, i) => clock.wait(i * 0.06).then(() => world.hop(p.id, 0, i, { h: 4, t: 0.9 })))); S.players.forEach((p) => world.refill(p.id)); await clock.wait(0.4); if (g === game) run(g);
  }
  const ranking = () => [...S.players].sort((a, b) => b.pos - a.pos || a.rolls - b.rolls);

  /* ----- the turn loop ----- */
  let rolled = 0;
  async function run(g) {
    while (g === game) {
      const p = cur();
      if (!S.pending) {
        const aim = await waitForRoll(p); if (g !== game) return;
        await move(p, aim); if (g !== game) return;
      }
      if (await land(p, g)) return; if (g !== game) return;
      S.pending = false; S.turn = (S.turn + 1) % S.players.length;
      if (S.turn === 0) { S.round++; if (S.round % 4 === 1) { save(); await waterRound(); if (g !== game) return; } }
      save();
    }
  }
  function waitForRoll(p) {
    phase = 'play'; ui.bar(S); world.look('cup', p.id, 0.5); world.mark(p.pos); world.tag(p.id); world.refill(p.id); buzz(10); ui.turn(p, rolled < 2);
    return new Promise((r) => { throwIt = (aim) => { throwIt = null; sound.unlock(); r(aim); }; });
  }
  async function move(p, aim) {
    ui.clearDock(); rolled++; p.rolls++; world.look('dice', null, 0.3); world.tag(null); await clock.wait(0.16);
    const n = rollDie(), steps = path(p.pos, n), end = steps[steps.length - 1];
    await world.roll(n, aim); world.look('cup', p.id, 0.36); world.target(end); await clock.wait(0.3); world.clearDie(); world.mark(-1);
    let i = 0, bounced = false; for (const t of steps) { p.pos = t; await world.hop(p.id, t, i++); if (t === WIN && i < steps.length) { bounced = true; ui.toast('Too far. Bouncing back.'); sfx.oops(); world.shake(0.3); await clock.wait(0.2); } }
    world.target(-1); S.pending = true; save(); ui.bar(S); if (!bounced) sfx.land(); world.shake(0.12);
  }

  const DRINK = { sip2: 0.16, sip3: 0.24, sip5: 0.42, sip10: 0.7, chug: 0.8, shotgun: 0.9, finish: 1 };
  // Plays out whatever tile the player is on. Returns true when the game is over.
  async function land(p, g) {
    for (;;) {
      const type = TILES[p.pos], info = card(type, S.mode);
      world.mark(p.pos); world.glow(p.pos, 1);
      if (type === 'win') { await win(p); return true; }
      if (type === 'safe') world.burst('safe', p.id); else if (type === 'shotgun' && S.mode === 'full') world.burst('can', p.id); else if (type === 'snap') world.burst('camera', p.id); else if (type === 'dare' || type === 'rule' || type === 'swap') world.burst('spark', p.id); else if (type === 'tiktok' || type === 'social') world.burst('party', p.id);
      await clock.wait(type === 'shotgun' ? 0.62 : 0.4); if (g !== game) return true;

      let pick;
      if (type === 'rule') pick = await ruleCard(p, info);
      else if (type === 'swap') pick = await swapCard(p, info);
      else if (type === 'dare') pick = await dareCard(info);
      else if (type === 'chug') pick = await chugCard(info);
      else pick = await show(type, info, { skip: DRINK[type] || info.timer });
      if (g !== game) return true;

      if (info.timer && pick === 'go') { S.timers.push({ id: uid(), label: `${p.name}’s ${info.title}`, endsAt: Date.now() + info.timer * 60000 }); ui.timers(S.timers); }
      S.pending = !['start', 'safe'].includes(type); 
      await close(); if (g !== game) return true;
      if (type === 'boost') { world.look('board', null, 0.5); await world.launch(p.id, (p.pos += 3)); ui.bar(S); save(); world.look('cup', p.id, 0.4); continue; }
      if (type === 'back5') { world.mark(-1); await world.slideBack(p.id, (p.pos -= 5)); ui.bar(S); save(); continue; }
      if (type === 'swap' && pick !== 'go') { const o = S.players.find((q) => q.id === pick); world.mark(-1); world.look('board', null, 0.5); await clock.wait(0.35); [p.pos, o.pos] = [o.pos, p.pos]; await world.swap(p.id, o.id); ui.bar(S); await clock.wait(0.5); }
      if (type === 'social' && pick === 'go') { world.look('board', null, 0.5); await clock.wait(0.3); world.cheers(); await clock.wait(0.8); }
      if (DRINK[type] && pick === 'go' && !(type === 'shotgun' && S.mode === 'dry')) await world.drink(p.id, DRINK[type]);
      world.mark(-1); return false;
    }
  }

  // Shows a card and waits for a button.
  async function show(type, info, o = {}) {
    ui.clearDock(); phase = 'card'; const r = ui.choose(info, { ...o, color: 'red' });
    const dock = root.querySelector('.s-dock'); dock.classList.add('hold'); world.showCard(type, o.text, dock.offsetHeight - 16).then(() => dock.classList.remove('hold')); return r;
  }
  async function close() { phase = 'play'; ui.clearDock(); await world.hideCard(); }
  const another = (list) => { let i = -1; return () => list[(i = i < 0 ? Math.floor(Math.random() * list.length) : (i + 1) % list.length)]; };
  let flipping = false; const flip = async (t, x) => { if (flipping) return; flipping = true; await world.flipCard(t, x); flipping = false; };
  function dareCard(info) { const next = another(DARES); return show('dare', info, { skip: true, idea: 'Give us an idea', onIdea: () => { if (!flipping) flip('dare', next()); } }); }
  async function ruleCard(p, info) {
    const next = another(RULES), box = ui.h('input', { id: 'sendy-rule', type: 'text', maxlength: 70, placeholder: 'Write it down so no one argues', 'aria-label': 'Your rule', autocomplete: 'off', enterkeyhint: 'done', onkeydown: (e) => { if (e.key === 'Enter') box.blur(); } });
    const r = await show('rule', info, { idea: 'Suggest one', onIdea: () => { box.value = next(); }, extra: () => box });
    const text = box.value.trim(); if (text) { S.rules.push({ by: p.name, text }); ui.toast('Rule saved in the menu'); } return r;
  }
  function swapCard(p, info) {
    return show('swap', info, { extra: (res) => ui.h('div', { class: 's-swap', role: 'group', 'aria-label': 'Who to swap with' }, ranking().filter((q) => q !== p).map((q) => ui.h('button', { type: 'button', onclick: () => { sfx.tap(); res(q.id); } }, ui.dot(q), ui.h('span', {}, q.name), ui.h('small', {}, `tile ${q.pos}`)))) });
  }
  async function chugCard(info) {
    const r = await show('chug', info, { skip: true }); if (r !== 'go') return r;
    let left = info.chug, stop; const early = new Promise((res) => { stop = () => res('stop'); }); const draw = ui.ring(world.cardRect()); draw(left, info.chug); sfx.tick(true); let last = left;
    ui.choose({ ...info, go: 'Stop' }).then(stop);
    const done = clock.tween(info.chug, (k) => { if (left < 0) return; left = info.chug * (1 - k); draw(Math.max(0.01, left), info.chug); const s = Math.ceil(left); if (s !== last && s > 0) { last = s; sfx.tick(s <= 3); buzz(8); } }).then(() => 'done');
    const how = await Promise.race([early, done]); left = -1; ui.ringOff(); if (how === 'done') { sfx.safe(); buzz([20, 40, 20]); } return 'go';
  }
  async function waterRound() { world.look('board', null, 0.6); world.mark(-1); world.tag(null); await clock.wait(0.5); await show('water', card('water', S.mode)); await close(); }

  async function win(p) {
    phase = 'win'; ui.clearDock(); world.mark(-1); write(KEY, null); const g = game; await world.celebrate(p.id); if (g !== game) return; await clock.wait(0.7); if (g !== game) return; ui.finish(p, ranking());
  }

  /* ----- touch: drag to look around, flick up to throw, tap a tile to read it ----- */
  let d = null; const el = ui.canvas, off = new AbortController(), sig = { signal: off.signal };
  el.addEventListener('pointerdown', (e) => { sound.unlock(); el.setPointerCapture?.(e.pointerId); d = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: e.timeStamp, far: 0 }; }, sig);
  el.addEventListener('pointermove', (e) => { world.tilt(e.clientX, e.clientY); if (!d) return; const dx = e.clientX - d.lx, dy = e.clientY - d.ly; d.lx = e.clientX; d.ly = e.clientY; d.far = Math.max(d.far, Math.hypot(e.clientX - d.x, e.clientY - d.y)); if (phase !== 'card' && d.far > 8) world.peek(dx, dy); }, sig);
  el.addEventListener('pointerup', (e) => {
    if (!d) return; const dx = e.clientX - d.x, dy = e.clientY - d.y, ms = Math.max(16, e.timeStamp - d.t), far = d.far; d = null;
    if (throwIt && dy < -55 && -dy > Math.abs(dx) * 0.8 && ms < 650) { const v = Math.min(1, -dy / ms / 2.2); throwIt({ x: Math.max(-1, Math.min(1, dx / 160)), z: v }); return; }
    if (far > 10 || phase === 'card') return;
    if (phase === 'lobby') { world.pokeSign(e.clientX, e.clientY); return; }
    const i = world.pickTile(e.clientX, e.clientY); if (i >= 0) { sfx.tap(); const c = card(TILES[i], S.mode); ui.toast(i === WIN ? 'Win: land here exactly' : i === 0 ? 'Start' : `${c.title}: ${c.text}`, 3400); }
  }, sig);
  el.addEventListener('pointercancel', () => { d = null; }, sig);
  addEventListener('deviceorientation', (e) => { if (e.gamma != null && phase === 'card') world.tilt(innerWidth * (0.5 + e.gamma / 60), innerHeight * (0.5 + (e.beta - 40) / 80)); }, sig);

  /* ----- timers run on real time ----- */
  const beat = setInterval(() => { const now = Date.now(); for (const t of S.timers) if (!t.rang && t.endsAt <= now) { t.rang = true; sfx.alarm(); buzz([80, 60, 80]); ui.toast(`${t.label} timer is up`, 5000); save(); } S.timers = S.timers.filter((t) => t.endsAt > now - 120000); ui.timers(S.timers); if (ui.menuOpen) ui.tickMenu(); }, 500);
  let lock = null; async function keepAwake() { try { lock = await navigator.wakeLock?.request('screen'); } catch {} }
  document.addEventListener('visibilitychange', () => { if (!document.hidden && lock) keepAwake(); }, sig);

  /* ----- frame loop: lowers resolution on slow phones, idles gently on a quiet board ----- */
  const size = () => world.resize(root.clientWidth || innerWidth, root.clientHeight || innerHeight);
  const ro = new ResizeObserver(size); ro.observe(root); size();
  let last = 0, slow = 0, frames = 0, idle = 0; const wake = () => { idle = 0; }; for (const n of ['pointerdown', 'pointermove', 'keydown']) addEventListener(n, wake, { ...sig, passive: true });
  function frame(now) {
    if (dead) return; raf = requestAnimationFrame(frame); const gap = now - last; idle = clock.busy ? 0 : idle + gap / 1000; if (idle > 8 && phase !== 'win' && gap < 30) return; last = now; if (gap > 400) return;
    if (idle < 8) { slow += gap; if (++frames === 45) { const a = slow / 45; if (a > 27 && world.ratio > 1) world.setRatio(Math.max(1, world.ratio - 0.35)); slow = frames = 0; } }
    const dt = Math.min(0.05, gap / 1000); clock.step(dt); world.step(dt); world.render();
  }

  // Pick up where the last game left off, if there was one.
  const old = read(KEY); if (old && old.v === 3 && Array.isArray(old.players) && old.players.length > 1) saved = old;
  if (opts.players) opts.players.forEach((n) => addPlayer(n));
  if (saved) S.mode = saved.mode; world.setMode(S.mode); ui.lobby(S, saved); await new Promise((r) => setTimeout(r, 0)); world.snap(); world.step(0.016); world.render();
  boot.classList.add('out'); setTimeout(() => boot.remove(), 600);
  if (!opts.manual) raf = requestAnimationFrame(frame);

  return {
    world, clock, ui, test: { land() { halt(); S.pending = true; run(game); } }, get S() { return S; }, get phase() { return phase; }, step(dt) { clock.step(dt); world.step(dt); }, render: () => world.render(),
    dispose() { dead = true; game++; cancelAnimationFrame(raf); clearInterval(beat); off.abort(); ro.disconnect(); clock.clear(); lock?.release?.(); world.dispose(); root.replaceChildren(); },
  };
}
