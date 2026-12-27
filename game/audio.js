// Sound and touch for the whole game. Everything is synthesised (see game/audio), so nothing is downloaded.
//   sound.set({ on, music, fx, haptics })   sound.unlock()   sound.pause(bool)
//   sound.music({ theme, tension, scene })  sound.beat       sfx.name(...)     buzz(name)
import { createEngine } from './audio/engine.js';
import { createBank } from './audio/bank.js';
import { CUES } from './audio/foley.js';
import { createHaptics, PATTERNS } from './audio/haptics.js';

const conf = { on: true, music: 0.6, fx: 0.9 }, haptics = createHaptics();
let ctx = null, engine = null, bank = null, timer = 0, paused = false, want = null, stuck = 0, seen = -1, seenAt = 0, lastTick = 0, lag = 0.03, sleep = 0; const watched = new WeakSet();
const clock = () => performance.now(), hidden = () => paused || (typeof document !== 'undefined' && document.hidden), awake = () => conf.on && !hidden();

function build() {
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return false;
  try { ctx = new A({ latencyHint: 'interactive' }); } catch { try { ctx = new A(); } catch { return false; } }
  bank ||= createBank(); engine = createEngine(ctx, bank); engine.levels(conf); if (want) engine.music(want); engine.warm(); const c = ctx; c.onstatechange = () => { if (c === ctx) settle(); }; stuck = 0; seen = -1; return true;
}
function scrap() { const e = engine, c = ctx; engine = ctx = null; stop(); try { e?.dispose(); } catch { /* already gone */ } c?.close?.().catch(() => {}); }
// Look-ahead grows when the page has been stalling, so a busy frame never leaves a hole in the music.
function tick() {
  if (!engine || ctx.state !== 'running') return; const now = clock(), gap = Math.min(1.4, (now - lastTick) / 1000); lastTick = now; lag = Math.max(gap, lag * 0.985);
  if (ctx.currentTime !== seen) { seen = ctx.currentTime; seenAt = now; } else if (now - seenAt > 2500) stuck = 9; // iOS sometimes says "running" while its clock is dead
  engine.pump(Math.min(1.6, 0.22 + lag * 1.5));
}
function go() { if (!timer) { lastTick = clock(); seenAt = lastTick; timer = setInterval(tick, 40); } engine.fade(1, 0.06); tick(); }
function stop() { clearInterval(timer); timer = 0; }
function settle() { if (!engine) return; if (ctx.state === 'running' && awake()) go(); else if (ctx.state !== 'running') { stop(); engine.fade(0, 0.001); } }
// Brings the context in line with what the player wants. `tap` is true inside a real touch.
function align(tap) {
  if (!ctx) return; clearTimeout(sleep);
  if (!awake()) { stop(); engine.fade(0, 0.02); const c = ctx, off = () => { if (c === ctx && !awake() && c.state === 'running') c.suspend().catch(() => {}); }; if (hidden()) off(); else sleep = setTimeout(off, 140); return; }
  if (ctx.state === 'running' && stuck < 9) { go(); return; }
  // 'suspended', or iOS 'interrupted' after a call or a locked screen. Two failed tries on a tap: start afresh.
  if (tap && stuck >= 2) { scrap(); if (!build()) return; }
  const c = ctx; c.resume().then(() => { if (c === ctx) settle(); }).catch(() => {}); if (tap) setTimeout(() => { if (c === ctx && awake() && c.state !== 'running') stuck++; }, 900);
}
const onTap = () => sound.unlock(), onShow = () => align(false);
function watch() { if (typeof document === 'undefined' || !document?.addEventListener || watched.has(document)) return; watched.add(document); for (const e of ['pointerup', 'touchend', 'click', 'keydown']) document.addEventListener(e, onTap, { capture: true, passive: true }); document.addEventListener('visibilitychange', onShow); }

export const sound = {
  get on() { return conf.on; }, set on(v) { v = v !== false; if (v === conf.on) return; conf.on = v; align(false); },
  get haptics() { return haptics.level; }, set haptics(v) { haptics.level = v; },
  set(o = {}) { watch(); if (o.haptics != null) haptics.level = o.haptics; if (Number.isFinite(o.music)) conf.music = o.music; if (Number.isFinite(o.fx)) conf.fx = o.fx; engine?.levels(conf); if (o.on != null) this.on = o.on; },
  // Call from a tap, which also means the game is on screen again. Browsers refuse sound before the first one, so nothing is even created until then.
  unlock() { watch(); if (!conf.on || typeof window === 'undefined' || typeof navigator === 'undefined' || navigator.userActivation?.hasBeenActive === false) return; paused = false; if (!ctx && !build()) return; align(true); },
  pause(v) { paused = !!v; align(false); },
  music(o = {}) { watch(); want = { ...want, ...o }; engine?.music(o); },
  get beat() { return engine && timer ? engine.beat() : 0; },
  stats: () => (engine ? { ...engine.stats(), state: ctx.state } : null),
};
const play = (name) => (...a) => { if (engine && ctx.state === 'running' && awake()) engine.fx(name, ...a); };
/** One function per event: sfx.hop(step), sfx.die(power), sfx.result(n), sfx.card(type), sfx.gulp(i), sfx.bonk(i), sfx.rep(i), sfx.add(i), sfx.tick(high), sfx.win() and so on. */
export const sfx = Object.fromEntries([...Object.keys(CUES), 'win'].map((k) => [k, play(k)]));
export const buzz = (name) => haptics.buzz(name);
export { PATTERNS };
