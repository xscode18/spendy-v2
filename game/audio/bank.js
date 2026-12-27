// Draws every take once and keeps it as an AudioBuffer. Work is queued and done in short slices so the
// picture never stutters; anything asked for before its turn is drawn on the spot.
import { hz, impulse, rng } from './dsp.js';
import { VOICES, isDrum } from './voices.js';
import { FOLEY } from './foley.js';
import { PLACES, SPOTS } from './ambience.js';
import { needs } from './arrange.js';

const hash = (s) => { let h = 7; for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; return h >>> 0; };
const toBuffer = (list) => { const o = list[0], b = new AudioBuffer({ numberOfChannels: list.length, length: o.length, sampleRate: o.sr }); list.forEach((c, i) => b.getChannelData(i).set(c)); return b; };
const count = (k) => { const [kind, name] = k.split('/'); return kind === 'v' ? VOICES[name.split(':')[0]].n : kind === 'f' ? FOLEY[name].n : kind === 's' ? SPOTS[name].n : 1; };
export function* sketch(k, i) {
  const [kind, name, idx] = k.split('/'), r = rng(hash(k) % 99991 + i * 101 + 1);
  if (kind === 'v') { const [v, m] = name.split(':'); return [isDrum(v) ? VOICES[v].make(r) : VOICES[v].make(hz(+m), r)]; }
  if (kind === 'f') return [FOLEY[name].make(r)];
  if (kind === 's') return [SPOTS[name].make(r)];
  // Echo impulses have to match the rate of the context, unlike every other buffer.
  if (kind === 'ir') return name === 'room' ? yield* impulse(0.42, { sr: +idx, bright: 5200, dark: 1700, pre: 0.004, early: 12, seed: 3, low: 220 }) : yield* impulse(2.1, { sr: +idx, bright: 6400, dark: 1300, pre: 0.018, early: 9, seed: 9, low: 240 });
  const wide = []; for (const ch of [0, 1]) wide.push(yield* PLACES[name].loops[+idx][0](ch)); return wide;
}
export function draw(k, i) { const g = sketch(k, i); for (;;) { const s = g.next(); if (s.done) return s.value; } }
export const fxKeys = () => [...Object.keys(FOLEY).map((k) => `f/${k}`), ...['marimba', 'kalimba', 'vibes', 'glock'].flatMap((v) => (v === 'glock' ? [84, 87, 90, 93, 96] : [60, 63, 66, 69, 72, 75, 78, 81, 84]).map((m) => `v/${v}:${m}`))];
export const placeKeys = (id) => [...PLACES[id].loops.map((_, i) => `a/${id}/${i}`), ...PLACES[id].spots.map(([s]) => `s/${s}`)];
const songs = new Map();
export function songKeys(id) { if (!songs.has(id)) { const n = needs(id), v = (k) => `v/${k}`; songs.set(id, { first: n.first.map(v), late: n.late.map(v) }); } return songs.get(id); }

export function createBank() {
  const map = new Map(), queue = [], last = new Map(), r = rng(4242); let busy = false, waiting = [];
  const slot = (k) => { let s = map.get(k); if (!s) map.set(k, (s = new Array(count(k)).fill(null))); return s; };
  const fill = (k, i) => { const s = slot(k); return s[i] || (s[i] = toBuffer(draw(k, i))); };
  function slice(ms) { const end = performance.now() + ms; while (queue.length && performance.now() < end) { const j = queue[0]; if (j.done) { queue.shift(); j.done(); continue; } if (slot(j.k)[j.i]) { queue.shift(); continue; } j.g ||= sketch(j.k, j.i); const s = j.g.next(); if (s.done) { if (queue[0] === j) queue.shift(); slot(j.k)[j.i] ||= toBuffer(s.value); } } return queue.length; }
  function run() { if (busy) return; busy = true; const go = () => { if (slice(5)) setTimeout(go, 6); else { busy = false; const w = waiting; waiting = []; w.forEach((f) => f()); } }; setTimeout(go, 0); }
  return {
    // A take, never the same one twice running.
    get(k) { const s = slot(k); let i = 0; if (s.length > 1) { i = Math.floor(r() * s.length); if (i === last.get(k)) i = (i + 1) % s.length; last.set(k, i); if (!s[i]) { const have = s.findIndex(Boolean); if (have >= 0) i = have; } } return s[i] || fill(k, i); },
    want(keys, done) { for (const k of keys) { const s = slot(k); for (let i = 0; i < s.length; i++) if (!s[i]) queue.push({ k, i }); } if (done) queue.push({ done }); run(); },
    all(keys) { for (const k of keys) slot(k).forEach((_, i) => fill(k, i)); },
    keep(keys) { const k = new Set(keys); for (const x of [...map.keys()]) if (!k.has(x) && !x.startsWith('ir/')) map.delete(x); for (let i = queue.length - 1; i >= 0; i--) if (queue[i].k && !k.has(queue[i].k) && !queue[i].k.startsWith('ir/')) queue.splice(i, 1); },
    bytes() { let n = 0; for (const s of map.values()) for (const b of s) if (b) n += b.length * b.numberOfChannels * 4; return n; }, get pending() { return queue.length; },
  };
}
