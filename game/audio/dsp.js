// Small sample-level synthesis kit. Everything is drawn into Float32Arrays once, then played back
// as ordinary buffers, so a note costs two audio nodes however rich it sounds. No Web Audio in here.
export const TAU = Math.PI * 2;
export const hz = (m) => 440 * 2 ** ((m - 69) / 12);
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
// Own random source: repeatable for tests, and never disturbs Math.random used by the visuals.
export function rng(seed = 1) {
  let a = (seed * 2654435761) >>> 0;
  const r = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.in = (lo, hi) => lo + (hi - lo) * r(); r.pick = (l) => l[Math.floor(r() * l.length)]; r.n = () => r() * 2 - 1;
  return r;
}
export const HI = 44100, MID = 32000, LO = 24000;
export const make = (sec, sr = HI) => { const b = new Float32Array(Math.max(8, Math.round(sec * sr))); b.sr = sr; return b; };

// State variable filter that may sweep: run(x, hz, q) then read lp, bp, hp.
export class Svf {
  constructor(sr) { this.sr = sr; this.a = 0; this.b = 0; this.lp = 0; this.bp = 0; this.hp = 0; this.f = -1; this.q = -1; }
  run(x, f, q = 0.7) {
    if (f !== this.f || q !== this.q) { this.f = f; this.q = q; const g = Math.tan(Math.PI * Math.min(f, this.sr * 0.46) / this.sr), k = 1 / q; this.k = k; this.g = g; this.n = 1 / (1 + g * (g + k)); }
    const v3 = x - this.b, v1 = this.n * (this.a + this.g * v3), v2 = this.b + this.g * v1;
    this.a = 2 * v1 - this.a; this.b = 2 * v2 - this.b; this.lp = v2; this.bp = v1 * this.k; this.hp = x - this.k * v1 - v2;
    return this;
  }
}
// Ringing modes of a struck thing: [hz, level, seconds to fall 60 dB].
export function modes(o, list, { at = 0, gain = 1, strike = 0.0004 } = {}) {
  const sr = o.sr, s0 = Math.round(at * sr), rise = Math.max(1, Math.round(strike * sr));
  for (const [f, a, t] of list) {
    if (f > sr * 0.45 || f < 15) continue;
    const w = TAU * f / sr, r = 10 ** (-3 / (t * sr)), c = 2 * r * Math.cos(w), r2 = r * r, end = Math.min(o.length, s0 + Math.ceil(t * 1.25 * sr));
    let y1 = 0, y2 = -Math.sin(w) / r * a * gain;
    for (let i = s0; i < end; i++) { const y = c * y1 - r2 * y2; y2 = y1; y1 = y; if (i >= 0) o[i] += y * (i - s0 < rise ? (i - s0) / rise : 1); }
  }
  return o;
}
// Filtered noise with a decay. `to` sweeps the filter; `pow` shapes the fall (higher is snappier).
export function air(o, r, { at = 0, len = 0.1, f = 2000, to = f, q = 0.8, a = 0.5, type = 'bp', atk = 0.001, pow = 3, flutter = 0, rate = 30 } = {}) {
  const sr = o.sr, s0 = Math.round(at * sr), n = Math.round(len * sr), v = new Svf(sr), k = Math.log(to / f), na = Math.max(1, atk * sr); let ff = f, fl = 1, ft = 1, nx = 0;
  for (let i = 0; i < n && s0 + i < o.length; i++) {
    if ((i & 15) === 0) ff = f * Math.exp(k * i / n);
    if (flutter && i >= nx) { ft = 1 - flutter * r(); nx = i + sr / rate * r.in(0.5, 1.5); } fl += (ft - fl) * 0.02;
    v.run(r.n(), ff, q); const u = i / n, e = (i < na ? i / na : 1) * (1 - u) ** pow;
    o[s0 + i] += v[type] * e * a * (flutter ? fl : 1);
  }
  return o;
}
// Dry friction: a cloud of tiny scrapes, for paper, cloth and creaking wood.
export function scrape(o, r, { at = 0, len = 0.2, f = 3000, to = f, q = 1.2, a = 0.5, rate = 700, bite = 0.004, shape = (u) => Math.sin(Math.PI * u) } = {}) {
  const sr = o.sr, s0 = Math.round(at * sr), n = Math.round(len * sr), v = new Svf(sr), k = Math.log(to / f), d = Math.exp(-1 / (bite * sr)); let e = 0, ff = f;
  for (let i = 0; i < n && s0 + i < o.length; i++) {
    if ((i & 15) === 0) ff = f * Math.exp(k * i / n);
    if (r() < rate / sr) e = Math.max(e, r() ** 1.6); e *= d;
    o[s0 + i] += v.run(r.n() * (e + 0.12), ff, q).bp * a * shape(i / n);
  }
  return o;
}
// One air bubble in liquid: a sine that rises as it shrinks.
export function bubble(o, { at = 0, f = 500, rise = 0.6, t = 0.06, a = 0.4 } = {}) {
  const sr = o.sr, s0 = Math.round(at * sr), n = Math.round(t * 1.6 * sr); let p = 0;
  for (let i = 0; i < n && s0 + i < o.length; i++) { const u = i / sr / t; p += TAU * f * (1 + rise * u) / sr; o[s0 + i] += Math.sin(p) * a * Math.min(1, i / 40) * Math.exp(-4.2 * u) * (1 - i / n); }
  return o;
}
// A thump: sine falling from f to `to`.
export function thump(o, { at = 0, f = 160, to = 50, bend = 0.03, t = 0.25, a = 0.8, atk = 0.0015 } = {}) {
  const sr = o.sr, s0 = Math.round(at * sr), n = Math.round(t * sr); let p = 0;
  for (let i = 0; i < n && s0 + i < o.length; i++) { const s = i / sr; p += TAU * (to + (f - to) * Math.exp(-s / bend)) / sr; o[s0 + i] += Math.sin(p) * a * Math.min(1, s / atk) * Math.exp(-5 * s / t) * (1 - i / n); }
  return o;
}
export const drive = (o, k = 1.5) => { const m = Math.tanh(k); for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i] * k) / m; return o; };
export function filter(o, type, f, q = 0.7, mix = 1) { const v = new Svf(o.sr); for (let i = 0; i < o.length; i++) { v.run(o[i], f, q); o[i] = o[i] * (1 - mix) + v[type] * mix; } return o; }
// Adds resonances of a wooden body without losing the direct sound.
export function body(o, list) { const vs = list.map(([f, q, a]) => [new Svf(o.sr), f, q, a]); for (let i = 0; i < o.length; i++) { const x = o[i]; let y = x; for (const b of vs) y += b[0].run(x, b[1], b[2]).bp * b[3]; o[i] = y; } return o; }
// Removes any offset, sets the peak, and fades both ends so nothing can click.
export function finish(o, { peak = 0.9, head = 0.0006, tail = 0.02, cut = 22 } = {}) {
  const sr = o.sr, k = 1 - TAU * cut / sr; let x1 = 0, y = 0, m = 1e-9;
  for (let i = 0; i < o.length; i++) { const x = o[i]; y = x - x1 + k * y; x1 = x; o[i] = y; }
  const h = Math.max(2, Math.round(head * sr)), t = Math.min(o.length >> 1, Math.round(tail * sr)), n = o.length;
  for (let i = 0; i < h; i++) o[i] *= i / h; for (let i = 0; i < t; i++) o[n - 1 - i] *= (i / t) ** 1.5;
  for (let i = 0; i < n; i++) { const v = Math.abs(o[i]); if (v > m) m = v; }
  const g = peak / m; for (let i = 0; i < n; i++) o[i] *= g; return o;
}
// Turns a take that runs `xf` seconds long into a seamless loop.
export function loop(o, xf) {
  const sr = o.sr, x = Math.round(xf * sr), n = o.length - x, b = new Float32Array(n); b.sr = sr; b.set(o.subarray(0, n));
  for (let i = 0; i < x; i++) { const u = i / x * Math.PI / 2; b[i] = o[i] * Math.sin(u) + o[n + i] * Math.cos(u); }
  let m = 0; for (let i = 0; i < n; i++) m += b[i]; m /= n; let p = 1e-9; for (let i = 0; i < n; i++) { b[i] -= m; p = Math.max(p, Math.abs(b[i])); } for (let i = 0; i < n; i++) b[i] *= 0.9 / p; return b;
}
// Room or plate impulse: early slaps, then noise that darkens as it fades. Two sides differ, so it is wide.
export function* impulse(sec, { sr = 44100, bright = 6000, dark = 1500, pre = 0.008, early = 8, seed = 5, low = 180 } = {}) {
  const both = []; for (const ch of [0, 1]) { yield;
    const r = rng(seed * 31 + ch * 7 + 1), o = make(sec, sr), v = new Svf(sr), h = new Svf(sr), p = Math.round(pre * sr); let fc = bright;
    for (let i = p; i < o.length; i++) { const u = (i - p) / (o.length - p); if (i % 16384 === 0) yield; if ((i & 31) === 0) fc = bright * (dark / bright) ** Math.min(1, u * 1.6); v.run(r.n(), fc, 0.6); o[i] = h.run(v.lp, low, 0.6).hp * Math.exp(-6.2 * u) * Math.min(1, (i - p) / (0.004 * sr)); }
    for (let i = 0; i < early; i++) o[Math.round((pre * 0.4 + r() ** 1.3 * 0.045) * sr)] += r.n() * 1.6 * (1 - i / early);
    let e = 0; for (const x of o) e += x * x; const g = 1 / Math.sqrt(e); for (let i = 0; i < o.length; i++) o[i] *= g; both.push(o);
  }
  return both;
}
// Pitch by autocorrelation around a guess, in cents away from it. Used by the tests.
export function cents(o, f, from = 0.12, len = 0.25) {
  const sr = o.sr, a = Math.round(from * sr), n = Math.round(len * sr), P = sr / f, lo = Math.floor(P * 0.94), hi = Math.ceil(P * 1.06), c = [];
  for (let L = lo - 1; L <= hi + 1; L++) { let s = 0, e1 = 0, e2 = 0; for (let i = 0; i < n; i++) { const x = o[a + i] || 0, y = o[a + i + L] || 0; s += x * y; e1 += x * x; e2 += y * y; } c.push(s / Math.sqrt(e1 * e2 + 1e-12)); }
  let b = 1; for (let i = 1; i < c.length - 1; i++) if (c[i] > c[b]) b = i;
  const d = (c[b - 1] - c[b + 1]) / (2 * (c[b - 1] - 2 * c[b] + c[b + 1]) || 1e-9); return 1200 * Math.log2(P / (lo - 1 + b + d));
}
