// Turns a song, a bar number and the mood of the game into the notes of that bar. Pure: no audio here.
import { SONGS, chord } from './songs.js';
import { rng, clamp } from './dsp.js';
import { isDrum, root } from './voices.js';

export const STEPS = 16, BARS = 32, WIN_INTRO = 1, WIN_LOUD = 17;
// How many musicians join in: 0 quiet table, 3 somebody is about to win.
export const energy = (t) => (t < 0.28 ? 0 : t < 0.55 ? 1 : t < 0.8 ? 2 : 3);
export const tempo = (id, t) => SONGS[id].bpm * (1 + 0.05 * clamp(t));
export const barSeconds = (id, t) => 240 / tempo(id, t);
// Swing: stretches the first half of every pair and squeezes the second.
export function warp(s, [unit, amt]) { const pair = unit * 2, b = Math.floor(s / pair) * pair, p = s - b; return b + (p < unit ? p * (1 + amt) : unit * (1 + amt) + (p - unit) * (1 - amt)); }

// Chord voicings that move as little as possible from one bar to the next. Worked out once per song.
const cache = new Map();
export function harmony(id) {
  if (cache.has(id)) return cache.get(id);
  const S = SONGS[id], [lo, hi] = S.range, out = []; let prev = null;
  for (let pass = 0; pass < 2; pass++) S.form.forEach((name, bar) => {
    const c = chord(name), pcs = [...new Set(c.tones.map((t) => (t + c.root) % 12))]; let best, score = 1e9;
    for (let k = 0; k < pcs.length; k++) for (let base = lo; base <= hi + 4; base++) {
      if (base % 12 !== pcs[k]) continue; const v = [base], left = pcs.filter((_, j) => j !== k); let cur = base;
      while (left.length) { left.sort((a, b) => ((a - cur) % 12 + 12) % 12 - ((b - cur) % 12 + 12) % 12); const n = left.shift(); cur += (((n - cur) % 12 + 12) % 12) || 12; v.push(cur); }
      let s = Math.max(0, base - hi) * 2; for (let j = 1; j < v.length; j++) if (v[j] - v[j - 1] === 1) s += j === 1 || j === v.length - 1 ? 9 : 3;
      if (prev) for (let j = 0; j < v.length; j++) s += Math.abs(v[j] - prev[Math.min(j, prev.length - 1)]); else s += Math.abs(base - (lo + hi) / 2);
      if (s < score) { score = s; best = v; }
    }
    prev = best; if (pass) out[bar] = { ...c, voicing: best, bass: 28 + (c.root - 4 + 12) % 12 };
  });
  cache.set(id, out); return out;
}
const near = (from, pc) => { let n = from + ((pc - from) % 12 + 12) % 12; if (n - from > 6) n -= 12; return n; };
function approach(from, to) { return to > from ? to - 1 : to < from ? to + 1 : to + 7 > 45 ? to - 5 : to + 7; }

function drums(S, e, bar, r, out, { fill, crash, thin }) {
  const kit = S.kit[e], cut = fill ? 8 : 16;
  for (const k in kit) { const row = kit[k]; for (let s = 0; s < 16; s++) { const v = +row[s] || 0; if (!v || (fill && s >= cut && k !== 'hat' && k !== 'shaker' && !(k in S.fill)) || (thin && k !== 'hat' && k !== 'shaker' && k !== 'ride' && k !== 'swish')) continue; if (fill && s >= cut && k in S.fill) continue; if (v <= 3 && r() < 0.14) continue; out.push({ s, i: k, v: v / 8 * r.in(0.88, 1.06), l: 'drums' }); } }
  if (fill) for (const k in S.fill) for (let s = 8; s < 16; s++) { const v = +S.fill[k][s] || 0; if (v) out.push({ s, i: k, v: v / 9 * (0.7 + 0.3 * (s - 8) / 7), l: 'drums' }); }
  if (crash && S.hit) out.push({ s: 0, i: S.hit, v: 0.55 + e * 0.12, l: 'drums' });
}
function bass(S, H, e, bar, r, out) {
  const c = H[bar % BARS], nx = H[(bar + 1) % BARS], b = c.bass;
  for (const w of S.bassline[e][0].split(' ')) {
    const m = /^(\d+)([A-Zn])(\d+)$/.exec(w), s = +m[1], k = m[2], len = +m[3]; let n = b;
    if (k === 'O') n = b + 12; else if (k === 'F') n = b + 7 > 43 ? b - 5 : b + 7; else if (k === 'S') n = b + 10; else if (k === 'T') n = b + c.third; else if (k === 'n') n = approach(b, nx.bass);
    if (n < 28) n += 12; if (k === 'n' && nx.root === c.root && r() < 0.5) continue;
    out.push({ s, i: S.bass, m: n, d: len * 0.92, v: (s === 0 ? 0.95 : k === 'n' ? 0.66 : len <= 1 ? 0.55 : 0.8) * r.in(0.94, 1.04), l: 'bass' });
  }
}
function comp(S, H, e, bar, r, out, soft = 1) {
  const c = H[bar % BARS], rows = S.comp[Math.min(e, S.comp.length - 1)];
  rows.forEach((w, j) => {
    const [s, len, v, dir] = w.split(':'), vo = dir === 'u' ? [...c.voicing].reverse().slice(0, 3) : c.voicing; if (j && r() < 0.1) return;
    if (dir) { const low = c.bass + 12; if (dir === 'd') out.push({ s: +s, i: S.keys, m: low < 43 ? low + 12 : low, d: +len, v: +v / 9 * 0.8 * soft, l: 'chords' }); }
    vo.forEach((m, k) => out.push({ s: +s, o: dir ? (k + (dir === 'd' ? 1 : 0)) * (dir === 'd' ? 0.013 : 0.009) : S.keys === 'felt' || S.keys === 'ep' ? k * 0.007 : k * 0.004, i: S.keys, m, d: +len, v: +v / 9 * r.in(0.88, 1.05) * (k === vo.length - 1 ? 1 : 0.86) * soft, l: 'chords' }));
  });
  if (S.wash && e > 0) c.voicing.forEach((m) => out.push({ s: 0, i: S.wash, m: S.wash === 'organ' ? m : m + 12, d: S.washHold, v: 0.55 + e * 0.13, l: 'chords' }));
}
const sings = (e, bar, cycle, r) => { const part = Math.floor((bar % BARS) / 8), half = Math.floor((bar % 8) / 4); return e >= 2 || part === 2 || (e === 1 ? (part + cycle) % 2 === 0 || half === 1 : part === cycle % 2 && half === 0); };
function lead(S, H, e, bar, cycle, r, out) {
  if (!sings(e, bar, cycle)) return; const notes = S.tune[bar % BARS]; if (!notes) return;
  const alt = cycle % 3 === 2 && S.lead !== 'glide' && S.lead !== 'surf' ? S.keys : S.lead;
  for (const [s, m, d] of notes) {
    const v = (s % 8 === 0 ? 0.86 : 0.72) * r.in(0.93, 1.05);
    out.push({ s, i: alt, m, d: d + 0.6, v: alt === S.keys ? v * 0.95 : v, l: 'lead' });
    // A lower harmony joins on long notes when the table heats up.
    if (e >= 2 && d >= 4 && S.lead !== 'glide') { const c = H[bar % BARS], below = [...c.voicing, c.bass + 24].map((x) => near(m - 5, x % 12)).filter((x) => m - x >= 3 && m - x <= 9).sort((a, b) => b - a)[0]; if (below) out.push({ s, i: S.lead, m: below, d: d + 0.4, v: v * 0.5, l: 'lead' }); }
  }
}
function sparkle(S, H, e, bar, cycle, r, out) {
  if (e < 2 && !(e === 1 && bar % 8 === 7)) return;
  const c = H[bar % BARS], up = c.voicing.map((m) => m + (S.spark === 'glock' ? 24 : 12)), all = [...up, ...up.map((m) => m + 12)].filter((m) => m < (S.spark === 'glock' ? 98 : 90)), busy = e === 3 || bar % 4 === 3, shape = (bar + cycle) % 4;
  const steps = busy ? [0, 2, 4, 6, 8, 10, 12, 14] : [6, 10, 14]; let k = shape;
  for (const s of steps) { if (busy && r() < 0.2) continue; k += shape % 2 ? 1 : r() < 0.7 ? 2 : -1; const m = all[((k % all.length) + all.length) % all.length]; out.push({ s, i: S.spark, m, d: 6, v: (0.5 + 0.2 * (s % 4 === 0)) * r.in(0.8, 1.05), l: 'sparkle' }); }
}
// Only a heartbeat and a held bass note, waiting for one roll.
function suspense(S, H, bar, out) {
  const c = H[bar % BARS]; for (const s of [0, 8]) { out.push({ s, i: 'heart', v: 0.9, l: 'pulse' }, { s: s + 1.1, i: 'heart', v: 0.62, l: 'pulse' }); }
  const b = (S.tonic + 7) % 12, m = 28 + (b - 4 + 12) % 12; out.push({ s: 0, i: S.bass, m, d: 7, v: 0.62, l: 'pulse' }, { s: 8, i: S.bass, m: bar % 2 ? m + 1 : m, d: 7, v: 0.56, l: 'pulse' }, { s: 0, i: 'drone', m: m + 12, d: 15, v: 0.8, l: 'pulse' }, { s: 0, i: 'drone', m: m + 19, d: 15, v: 0.55, l: 'pulse' });
}
// The payoff: three climbing chords, a long bright one, then straight into the full band.
function fanfare(S, out) {
  const t = S.tonic - 12 * (S.tonic > 66), I = [0, 4, 7], IV = [5, 9, 12], V = [7, 11, 14], hit = (s, ch, d, v, top) => { for (const x of ch) { out.push({ s, i: 'brass', m: t + x - (x > 9 ? 12 : 0), d, v: v * 0.62, l: 'fan' }); } out.push({ s, i: 'brass', m: t + top, d, v, l: 'fan' }, { s, i: 'brass', m: t - 12 + ch[0] - (ch[0] > 5 ? 12 : 0), d, v: v * 0.8, l: 'fan' }); };
  hit(0, I, 2.2, 0.8, 7); hit(3, I, 0.9, 0.62, 7); hit(4, IV, 1.8, 0.82, 9); hit(6, V, 1.8, 0.88, 11); hit(8, I, 9, 1, 16);
  for (const [s, v] of [[0, 0.8], [4, 0.6], [6, 0.7], [8, 1]]) out.push({ s, i: 'timp', v, l: 'fan' }); out.push({ s: 0, i: 'crash', v: 0.55, l: 'fan' }, { s: 8, i: 'crash', v: 0.9, l: 'fan' });
  [0, 4, 7, 12, 16, 19, 24].forEach((x, k) => out.push({ s: 8 + k * 0.75, i: 'glock', m: S.tonic + 12 + x - (S.tonic + 12 + x > 98 ? 12 : 0), d: 6, v: 0.5 - k * 0.03, l: 'fan' }));
}
/** Notes of one bar. mood = { scene, tension, cycle, first } ; returns [{ t (steps, swung), o (seconds), i, m, d, v, l }] in time order. */
export function arrange(id, bar, { scene = 'play', tension = 0, cycle = 0, first = false } = {}) {
  const S = SONGS[id], H = harmony(id), r = rng(bar * 97 + cycle * 1013 + S.tonic), out = []; let e = energy(tension);
  if (scene === 'suspense') suspense(S, H, bar, out);
  else if (scene === 'win' && bar < WIN_INTRO) { fanfare(S, out); for (const [s, k] of [[12, 0], [13, 1], [14, 0], [15, 1]]) out.push({ s, i: Object.keys(S.fill)[k], v: 0.5 + (s - 12) * 0.12, l: 'drums' }); }
  else {
    const win = scene === 'win'; let b = bar;
    if (win) { b = bar - WIN_INTRO + 16; e = bar < WIN_LOUD ? 3 : 1; if (bar < WIN_LOUD) for (const s of [4, 12]) out.push({ s, i: 'clap', v: 0.7, l: 'drums' }); }
    const last = b % 8 === 7, part = Math.floor((b % BARS) / 8), breather = part === 3 && b % 8 < 4 && e < 3 && !win;
    drums(S, e, b, r, out, { fill: last && e > 0, crash: (b % 8 === 0 && e > 1) || first, thin: breather && e < 2 && b % 8 < 2 });
    bass(S, H, e, b, r, out); comp(S, H, breather ? Math.max(0, e - 1) : e, b, r, out); lead(S, H, scene === 'lobby' ? Math.max(1, e) : e, b, win ? 0 : cycle, r, out); sparkle(S, H, e, b, cycle, r, out);
  }
  for (const n of out) { n.t = warp(n.s, n.l === 'fan' || n.l === 'pulse' ? [1, 0] : S.swing); n.o = (n.o || 0) + (n.l === 'fan' || n.l === 'pulse' ? 0 : r.in(0, 0.007)); }
  return out.sort((a, b) => a.t - b.t);
}
// Every take a song can ask for, so the bank can be filled before the first bar.
export function needs(id) {
  const first = new Map(), late = new Map(), add = (m, n) => { const k = isDrum(n.i) ? n.i : `${n.i}:${root(n.i, n.m)}`; if (!first.has(k)) m.set(k, n); };
  for (const [m, t, scene] of [[first, 0, 'play'], [first, 0.4, 'lobby'], [late, 0.65, 'play'], [late, 1, 'play'], [late, 1, 'suspense'], [late, 1, 'win']]) for (let c = 0; c < 3; c++) for (let b = 0; b < (scene === 'win' ? 34 : BARS); b++) for (const n of arrange(id, b, { scene, tension: t, cycle: c })) add(m, n);
  return { first: [...first.keys()], late: [...late.keys()].filter((k) => !first.has(k)) };
}
