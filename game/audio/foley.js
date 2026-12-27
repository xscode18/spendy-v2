// The things on the table: cup plastic, timber, felt, card stock, beer, tin. Each `make` draws one take from
// small physical parts (what rings, what scrapes, what thumps); `n` takes exist and never repeat back to back.
// CUES then says which parts play for each game event. A layer is { s, t, g, r, p, w, lp }:
// sample, delay in s, gain, playback rate, pan, room amount, and an optional low-pass.
import { HI, MID, TAU, Svf, air, bubble, clamp, drive, filter, finish, make, modes, scrape, thump } from './dsp.js';

const jit = (r, list, k = 0.03) => list.map(([f, a, t]) => [f * r.in(1 - k, 1 + k), a * r.in(0.8, 1.15), t * r.in(0.88, 1.1)]);
const CUP = [[405, 0.42, 0.06], [905, 0.6, 0.05], [1640, 0.42, 0.034], [2780, 0.25, 0.02], [4150, 0.14, 0.012]];
const WOOD = [[168, 0.7, 0.07], [262, 0.45, 0.055], [417, 0.25, 0.04]];
const fizz = (o, r, at, len, a, rate = 900) => { const sr = o.sr, v = new Svf(sr), s0 = at * sr, n = len * sr; let e = 0; for (let i = 0; i < n && s0 + i < o.length; i++) { const u = i / n; if (r() < rate * (1 - u) / sr) e = r.in(0.3, 1); e *= 0.955; o[Math.round(s0 + i)] += v.run(r.n() * e, 6800, 0.7).bp * a * (1 - u); } };

export const FOLEY = {
  press: { n: 4, make(r) { const o = make(0.12); modes(o, jit(r, [[1480, 0.42, 0.022], [2350, 0.3, 0.015], [3900, 0.16, 0.008], [520, 0.4, 0.03]])); air(o, r, { len: 0.005, f: 3200, a: 0.28 }); modes(o, jit(r, [[1850, 0.14, 0.014], [2900, 0.1, 0.009]]), { at: 0.048 }); return finish(o); } },
  cup: { n: 5, make(r) { const o = make(0.22); modes(o, jit(r, CUP)); modes(o, jit(r, WOOD), { gain: 0.8 }); air(o, r, { len: 0.03, f: 1300, q: 0.6, a: 0.42, pow: 3 }); return finish(o); } },
  thud: { n: 4, make(r) { const o = make(0.42); thump(o, { f: 178 * r.in(0.96, 1.04), to: 74, bend: 0.028, t: 0.3, a: 0.95 }); modes(o, jit(r, WOOD), { gain: 0.8 }); modes(o, jit(r, CUP), { gain: 0.5 }); air(o, r, { len: 0.05, f: 720, q: 0.5, a: 0.5, pow: 3 }); return finish(drive(o, 1.4)); } },
  slosh: { n: 4, make(r) { const o = make(0.42, MID); for (let i = 0; i < 9; i++) bubble(o, { at: 0.02 + r() * 0.26, f: r.in(320, 1050), rise: r.in(0.2, 0.7), t: r.in(0.03, 0.07), a: r.in(0.12, 0.4) }); air(o, r, { len: 0.3, f: 620, to: 1100, q: 0.9, a: 0.35, pow: 1.6, atk: 0.05, flutter: 0.7, rate: 26 }); return finish(o, { head: 0.004 }); } },
  dieFelt: { n: 5, make(r) { const o = make(0.13); modes(o, jit(r, [[215, 0.7, 0.05], [390, 0.4, 0.035], [1180, 0.3, 0.018], [2250, 0.14, 0.01]], 0.06)); air(o, r, { len: 0.03, f: 760, q: 0.5, a: 0.6, pow: 3 }); return finish(o); } },
  dieHard: { n: 6, make(r) { const o = make(0.14); modes(o, jit(r, [[2320, 0.6, 0.026], [3870, 0.42, 0.016], [6050, 0.24, 0.009], [980, 0.42, 0.034], [246, 0.6, 0.055], [420, 0.35, 0.04]], 0.06)); air(o, r, { len: 0.006, f: 3400, a: 0.45 }); return finish(o); } },
  shake: { n: 3, make(r) { const o = make(0.3); for (let i = 0; i < 6; i++) modes(o, jit(r, [[1900, 0.3, 0.018], [3100, 0.2, 0.012], [620, 0.35, 0.03]], 0.12), { at: 0.012 + i * r.in(0.026, 0.04), gain: 1 - i * 0.11 }); return finish(o); } },
  whoosh: { n: 4, make(r) { const o = make(0.42), v = new Svf(HI), w = new Svf(HI), top = r.in(1500, 2100), pk = r.in(0.4, 0.55); for (let i = 0; i < o.length; i++) { const u = i / o.length, e = u < pk ? (u / pk) ** 2.2 : ((1 - u) / (1 - pk)) ** 1.6, x = r.n(); o[i] = (v.run(x, 260 + top * e, 1.1).bp + 0.35 * w.run(x, 900 + top * 2.2 * e, 0.8).bp) * e; } return finish(o, { head: 0.01, tail: 0.04 }); } },
  slide: { n: 4, make(r) { const o = make(0.3); scrape(o, r, { len: 0.24, f: 2100, to: 4300, q: 0.7, a: 0.8, rate: 1500, bite: 0.003, shape: (u) => u ** 0.7 * (1 - u) ** 0.5 * 1.6 }); air(o, r, { len: 0.2, f: 900, to: 1500, q: 0.6, a: 0.14, pow: 1.4, atk: 0.03 }); return finish(o, { head: 0.004 }); } },
  snapcard: { n: 5, make(r) { const o = make(0.16); air(o, r, { len: 0.009, f: 2900 * r.in(0.9, 1.1), q: 0.6, a: 0.9, pow: 2 }); air(o, r, { at: 0.007, len: 0.055, f: 1900, to: 1200, q: 0.8, a: 0.4, pow: 2.6, flutter: 0.6, rate: 260 }); modes(o, jit(r, [[232, 0.4, 0.05], [610, 0.26, 0.03]])); return finish(o); } },
  lay: { n: 3, make(r) { const o = make(0.18); thump(o, { f: 170, to: 95, bend: 0.02, t: 0.11, a: 0.6 }); air(o, r, { len: 0.06, f: 850, q: 0.5, a: 0.7, pow: 2.6 }); return finish(o, { head: 0.002 }); } },
  splashes: { n: 4, make(r) { const o = make(0.75); air(o, r, { len: 0.2, f: 1500, to: 620, q: 0.45, a: 0.62, pow: 2.4, atk: 0.003 }); air(o, r, { at: 0.01, len: 0.3, f: 4200, to: 2500, q: 0.5, a: 0.3, pow: 2.2, flutter: 0.6, rate: 90 }); for (let i = 0; i < 22; i++) { const at = 0.02 + r() ** 1.5 * 0.52; bubble(o, { at, f: r.in(420, 2100), rise: r.in(0.1, 0.8), t: r.in(0.015, 0.05), a: r.in(0.08, 0.34) * (1 - at) }); } return finish(o); } },
  swallow: { n: 4, make(r) { const o = make(0.28, MID), v = new Svf(MID), w = new Svf(MID); let p = 0; const f0 = 150 * r.in(0.95, 1.05); for (let i = 0; i < o.length; i++) { const s = i / MID, u = Math.min(1, s / 0.14), f = f0 + 175 * u ** 1.5, e = Math.min(1, s / 0.012) * Math.exp(-(Math.max(0, s - 0.09) / 0.05)); p += TAU * f / MID; const x = Math.tanh(1.8 * Math.sin(p) + 0.5 * Math.sin(2 * p)); o[i] = x * e * 0.7 + v.run(x * e, 480 + 520 * u, 5).bp * 0.5 + w.run(r.n(), 900 + 600 * u, 1.4).bp * e * 0.2; } bubble(o, { at: 0.125, f: 430, rise: 1.1, t: 0.05, a: 0.45 }); return finish(o, { head: 0.003 }); } },
  drop: { n: 5, make(r) { const o = make(0.2, MID), f = r.in(620, 900); bubble(o, { f: f * 1.5, rise: 0.1, t: 0.014, a: 0.25 }); bubble(o, { at: 0.022, f, rise: 0.75, t: 0.075, a: 0.8 }); return finish(o); } },
  pour: { n: 2, make(r) { const o = make(0.78, MID), v = new Svf(MID), w = new Svf(MID); let e = 0.5; for (let i = 0; i < o.length; i++) { const u = i / o.length; if (r() < 0.0016) e = r.in(0.4, 1); const g = Math.min(1, u / 0.08) * Math.min(1, (1 - u) / 0.12), x = r.n() * g; o[i] = v.run(x * e, 420 + 780 * u ** 1.4, 3.2).bp * 0.8 + w.run(x, 2600, 0.6).bp * 0.12; } for (let i = 0; i < 46; i++) { const u = r(); bubble(o, { at: 0.04 + u * 0.62, f: r.in(380, 700) + 560 * u, rise: 0.4, t: r.in(0.02, 0.05), a: r.in(0.08, 0.26) }); } return finish(o, { head: 0.01, tail: 0.08 }); } },
  fizz: { n: 2, make(r) { const o = make(1.3); fizz(o, r, 0, 1.25, 0.9, 1500); return finish(o, { head: 0.01, tail: 0.2 }); } },
  crack: { n: 3, make(r) { const o = make(0.95); modes(o, jit(r, [[1420, 0.5, 0.05], [2930, 0.6, 0.04], [4680, 0.4, 0.026], [7100, 0.25, 0.015]])); air(o, r, { len: 0.014, f: 5200, q: 0.5, a: 0.9, pow: 2 }); modes(o, jit(r, [[980, 0.4, 0.06], [2140, 0.4, 0.05], [3620, 0.3, 0.03]]), { at: 0.055, gain: 0.8 }); air(o, r, { at: 0.03, len: 0.62, f: 5600, to: 3100, q: 0.5, a: 0.5, pow: 2.3, atk: 0.006, flutter: 0.35, rate: 60 }); fizz(o, r, 0.25, 0.68, 0.35); return finish(o, { tail: 0.1 }); } },
  crumple: { n: 3, make(r) { const o = make(0.42); for (let i = 0; i < 15; i++) { const at = r() ** 1.4 * 0.3; modes(o, jit(r, [[1250, 0.3, 0.018], [2650, 0.35, 0.014], [4900, 0.22, 0.008], [640, 0.25, 0.03]], 0.25), { at, gain: r.in(0.3, 1) }); air(o, r, { at, len: 0.012, f: r.in(2500, 5500), a: 0.3 }); } return finish(o); } },
  boom: { n: 2, make(r) { const o = make(0.75); thump(o, { f: 185, to: 52, bend: 0.045, t: 0.6, a: 1 }); thump(o, { f: 330, to: 120, bend: 0.03, t: 0.16, a: 0.4 }); air(o, r, { len: 0.12, f: 420, q: 0.5, a: 0.5, pow: 3 }); return finish(drive(o, 1.9), { tail: 0.1 }); } },
  shutter: { n: 3, make(r) { const o = make(0.3), c = (at, g) => { modes(o, jit(r, [[1150, 0.4, 0.022], [2480, 0.5, 0.016], [4420, 0.35, 0.01], [340, 0.4, 0.03]]), { at, gain: g }); air(o, r, { at, len: 0.016, f: 3400, q: 0.5, a: 0.55 * g, pow: 2 }); }; c(0, 1); air(o, r, { at: 0.015, len: 0.07, f: 1500, to: 2300, q: 1.6, a: 0.16, pow: 0.8, flutter: 0.8, rate: 210 }); c(0.088, 0.8); modes(o, [[3150, 0.05, 0.13], [5230, 0.03, 0.1]], { at: 0.088 }); return finish(o); } },
  tone: { n: 2, make(r) { const o = make(0.5, MID), sr = MID; const v = new Svf(sr); let p = 0; for (let i = 0; i < o.length; i++) { const s = i / sr, u = s / 0.42, f = 262 * (1 - 0.16 * Math.min(1, u) ** 1.4) * (1 + 0.012 * Math.sin(TAU * 6 * s) * u); p += f / sr; if (p >= 1) p -= 1; const x = Math.tanh(3 * Math.sin(TAU * p)) * 0.6 + 0.4 * Math.sin(TAU * 2 * p), wah = 380 + 1150 * Math.sin(Math.PI * Math.min(1, u * 1.1)) ** 1.2; o[i] = (v.run(x, wah, 2.2).lp) * Math.min(1, s / 0.02) * Math.max(0, 1 - u) ** 0.7; } air(o, r, { len: 0.03, f: 900, a: 0.05 }); return finish(o); } },
  launch: { n: 2, make(r) { const o = make(0.85), v = new Svf(HI), w = new Svf(HI); let p = 0, p2 = 0; for (let i = 0; i < o.length; i++) { const s = i / HI, u = Math.min(1, s / 0.5), f = 150 * 2 ** (2.6 * u ** 0.8), e = Math.min(1, s / 0.015) * (s < 0.42 ? 1 : Math.exp(-(s - 0.42) / 0.09)); p += f / HI; p2 += f * 1.503 / HI; if (p >= 1) p -= 1; if (p2 >= 1) p2 -= 1; const x = (2 * p - 1) * 0.6 + (2 * p2 - 1) * 0.3; o[i] = v.run(x, 380 + 3000 * u, 1.6).lp * e * 0.5 + w.run(r.n(), 500 + 5200 * u, 0.9).bp * e * (0.35 + 0.4 * u); } return finish(o, { tail: 0.1 }); } },
  sweepUp: { n: 2, make(r) { const o = make(0.62, MID), v = new Svf(MID); let p = 0; for (let i = 0; i < o.length; i++) { const u = i / o.length, e = Math.sin(Math.PI * u) ** 1.3; p += TAU * 290 * 2 ** (1.45 * u) / MID; o[i] = Math.sin(p + 0.9 * Math.sin(p * 2.01) * (1 - u)) * e * 0.42 + v.run(r.n(), 480 + 2600 * u, 1.4).bp * e * 0.6; } return finish(o, { head: 0.01, tail: 0.05 }); } },
  sweepDown: { n: 2, make(r) { const o = make(0.62, MID), v = new Svf(MID); let p = 0; for (let i = 0; i < o.length; i++) { const u = i / o.length, e = Math.sin(Math.PI * u) ** 1.3; p += TAU * 790 * 2 ** (-1.45 * u) / MID; o[i] = Math.sin(p + 0.7 * Math.sin(p * 2.01) * u) * e * 0.42 + v.run(r.n(), 3100 - 2500 * u, 1.4).bp * e * 0.6; } return finish(o, { head: 0.01, tail: 0.05 }); } },
  rise: { n: 1, make(r) { const o = make(1.0), v = new Svf(HI), w = new Svf(HI); let p = 0, q = 0; for (let i = 0; i < o.length; i++) { const u = i / o.length, e = u ** 1.7, tr = 0.65 + 0.35 * Math.sin(TAU * (7 * u + 9 * u * u)); p += TAU * 220 * 2 ** (1.6 * u) / HI; q += TAU * 330.6 * 2 ** (1.6 * u) / HI; o[i] = (Math.sin(p) + 0.6 * Math.sin(q)) * 0.2 * e * tr + v.run(r.n(), 420 + 4600 * u * u, 1.2).bp * e * 0.55 + w.run(r.n(), 6500, 0.7).bp * e * e * 0.12; } return finish(o, { head: 0.02, tail: 0.03 }); } },
  clink: { n: 4, make(r) { const o = make(0.5); modes(o, jit(r, [[2140, 0.3, 0.24], [3480, 0.26, 0.17], [5230, 0.16, 0.1], [7400, 0.08, 0.06]], 0.05)); modes(o, jit(r, CUP), { gain: 0.55 }); air(o, r, { len: 0.004, f: 5200, a: 0.35 }); return finish(o, { tail: 0.1 }); } },
  block: { n: 3, make(r) { const o = make(0.13); modes(o, jit(r, [[1010, 0.8, 0.05], [2480, 0.3, 0.02], [610, 0.3, 0.04]], 0.012)); air(o, r, { len: 0.004, f: 2500, a: 0.3 }); return finish(o); } },
  bell: { n: 2, make(r) { const o = make(1.15); for (let i = 0; i < 13; i++) modes(o, jit(r, [[1870, 0.4, 0.42], [2795, 0.26, 0.3], [4560, 0.13, 0.18], [940, 0.16, 0.3]], 0.0015), { at: i * 0.052 + r() * 0.003, gain: r.in(0.75, 1) }); return finish(o, { tail: 0.2 }); } },
  ball: { n: 5, make(r) { const o = make(0.09), k = r.in(0.93, 1.07); modes(o, [[1190 * k, 0.8, 0.045], [2480 * k, 0.25, 0.014], [5900 * k, 0.2, 0.007], [420, 0.25, 0.02]]); air(o, r, { len: 0.003, f: 6200, a: 0.25 }); return finish(o); } },
  hollow: { n: 4, make(r) { const o = make(0.24); modes(o, jit(r, [[312, 0.8, 0.09], [735, 0.5, 0.055], [1290, 0.24, 0.03]], 0.02)); modes(o, jit(r, CUP), { gain: 0.35 }); air(o, r, { len: 0.012, f: 1600, a: 0.35 }); return finish(o); } },
  effort: { n: 3, make(r) { const o = make(0.36, MID); air(o, r, { at: 0.03, len: 0.26, f: 720, to: 460, q: 1.6, a: 0.5, pow: 1.7, atk: 0.05 }); air(o, r, { at: 0.03, len: 0.22, f: 1850, to: 1300, q: 2, a: 0.16, pow: 1.8, atk: 0.05 }); thump(o, { f: 195, to: 104, bend: 0.03, t: 0.16, a: 0.75 }); scrape(o, r, { len: 0.13, f: 1500, a: 0.2, rate: 900 }); return finish(o, { head: 0.002 }); } },
  squash: { n: 3, make(r) { const o = make(0.22, MID), v = new Svf(MID); let p = 0; for (let i = 0; i < o.length; i++) { const u = i / o.length; p += TAU * (118 + 170 * u * u) / MID; const e = Math.sin(Math.PI * u ** 0.6) ** 1.1; o[i] = v.run(Math.tanh(2.4 * Math.sin(p)) + r.n() * 0.2, 420 + 900 * u, 2.4).lp * e; } return finish(o, { head: 0.006 }); } },
};

// Notes follow the scale of the tune that is playing, so the board plays along with the band.
const STEP = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
export const scale = (i) => STEP[((Math.round(i) % 8) + 8) % 8];
const n = (s, g, x = {}) => ({ s, g, w: 0.12, ...x }), tone = (v, i, g, x = {}) => ({ v, m: (x.oct || 0) * 12 + scale(i), g, w: 0.3, ...x });
const spread = (r, k) => (r() - 0.5) * k;

export const CUES = {
  tap: () => [n('press', 0.4, { w: 0.05 })],
  add: (r, i = 0) => [n('cup', 0.62), n('thud', 0.22, { lp: 1400 }), tone('marimba', i, 0.42, { t: 0.012 })],
  die: (r, p = 0.5) => { const k = clamp(p), pan = spread(r, 0.5); return [n('dieFelt', 0.24 + 0.6 * k, { p: pan, lp: 1500 + 7000 * k }), ...(k > 0.16 ? [n('dieHard', 0.12 + 0.9 * k * k, { p: pan, lp: 2200 + 11000 * k, r: 0.94 + 0.12 * k, w: 0.1 + 0.12 * k })] : [])]; },
  throwIt: () => [n('shake', 0.34), n('whoosh', 0.34, { t: 0.05, w: 0.2 })],
  result: (r, k = 1) => { const i = k - 1, base = [n('lay', 0.2), tone('marimba', i, 0.5, { t: 0.004 }), tone('vibes', i, 0.3, { t: 0.03, oct: 1 })];
    if (k === 6) base.push(tone('glock', 5, 0.24, { t: 0.09, oct: 1 }), tone('glock', 3, 0.2, { t: 0.15, oct: 1 }), tone('glock', 7, 0.24, { t: 0.21, oct: 1 }), n('sweepUp', 0.13, { t: 0.02 }));
    if (k === 1) base.push({ v: 'marimba', m: -3, g: 0.34, t: 0.13, w: 0.3 }, { v: 'marimba', m: -5, g: 0.36, t: 0.26, w: 0.3 }); return base; },
  hop: (r, i = 0) => [n('cup', 0.74, { r: 1 + Math.min(12, i) * 0.012, p: spread(r, 0.2) }), n('slosh', 0.1, { t: 0.03 }), tone('kalimba', i, 0.62, { oct: i > 7 ? 1 : 0 })],
  land: (r) => [n('thud', 0.95), n('cup', 0.36, { lp: 5000 }), n('slosh', 0.26, { t: 0.05, p: spread(r, 0.3) })],
  card: (r, type) => [n('slide', 0.42, { p: 0.12 }), n('snapcard', 0.62, { t: 0.4 }), n('lay', 0.22, { t: 0.41 }), ...(['dare', 'rule', 'swap'].includes(type) ? [tone('vibes', 0, 0.16, { t: 0.44 }), tone('vibes', 3, 0.15, { t: 0.5 })] : [])],
  flick: () => [n('snapcard', 0.62)],
  away: () => [n('slide', 0.26, { r: 1.22 })],
  leave: () => [n('cup', 0.34, { r: 1.08 }), n('whoosh', 0.22, { t: 0.02, r: 1.2 }), { v: 'marimba', m: 7, g: 0.22, w: 0.25 }, { v: 'marimba', m: 0, g: 0.22, t: 0.08, w: 0.25 }],
  charge: () => [n('squash', 0.3)],
  bonk: (r, i = 0) => [n('hollow', 0.75, { r: 1.12 - i * 0.085, p: spread(r, 0.2) }), n('cup', 0.22, { r: 0.96 - i * 0.03 }), { v: 'marimba', m: 9 - [0, 2, 5, 7, 9, 12][Math.min(5, i)], g: 0.55, w: 0.25 }],
  clonk: () => [n('hollow', 0.75, { r: 0.9 }), n('cup', 0.5, { r: 0.9 }), n('thud', 0.35)],
  rep: (r, i = 0) => [n('effort', 0.55, { r: 1 + i * 0.05 })],
  spark: () => [tone('vibes', 0, 0.38), tone('vibes', 3, 0.36, { t: 0.06 }), tone('glock', 0, 0.09, { t: 0.06, oct: 1 })],
  drips: () => [0, 1, 2].map((k) => n('drop', 0.42 - k * 0.05, { t: k * 0.09, r: 1 + k * 0.13, p: (k - 1) * 0.3, w: 0.35 })),
  pour: () => [n('pour', 0.4), n('fizz', 0.14, { t: 0.4 })],
  riser: () => [n('rise', 0.27, { w: 0.25 })],
  splash: (r) => [n('splashes', 0.55, { p: spread(r, 0.3), w: 0.2 }), n('fizz', 0.09, { t: 0.12 })],
  gulp: (r, i = 0) => [n('swallow', 0.42, { r: 1 + Math.min(10, i) * 0.07, w: 0.06 })],
  can: () => [n('crack', 0.8, { w: 0.18 }), n('boom', 0.72), n('crumple', 0.34, { t: 0.1, p: -0.15 }), n('fizz', 0.24, { t: 0.2 })],
  crush: (r) => [n('crumple', 0.75, { p: spread(r, 0.3), w: 0.18 }), n('hollow', 0.3, { r: 1.3 }), n('fizz', 0.14, { t: 0.06 })],
  camera: () => [n('shutter', 0.95)],
  back: () => [0, 1, 2, 3].map((k) => n('tone', 0.25, { t: k * 0.13, r: 2 ** (-k * 2 / 12), w: 0.2 })),
  boost: () => [n('launch', 0.34, { w: 0.2 }), n('thud', 0.4), tone('glock', 0, 0.13, { t: 0.3, oct: 1 }), tone('glock', 3, 0.13, { t: 0.36, oct: 1 }), tone('glock', 5, 0.15, { t: 0.42, oct: 1 })],
  swap: () => [n('sweepUp', 0.27, { p: -0.6, w: 0.2 }), n('sweepDown', 0.27, { p: 0.6, w: 0.2 })],
  safe: () => [0, 2, 3].map((k, j) => tone('vibes', k, 0.32, { t: j * 0.07 })).concat(tone('glock', 5, 0.08, { t: 0.21, oct: 0 })),
  cheers: (r) => { const o = [n('clink', 0.55, { w: 0.25 })]; let t = 0; for (let k = 0; k < 5; k++) { t += r.in(0.012, 0.025); o.push(n(k % 2 ? 'clink' : 'cup', 0.3, { t, p: spread(r, 1.2), r: r.in(0.92, 1.1) })); } return [...o, n('slosh', 0.3, { t: 0.05 })]; },
  tick: (r, hi) => [n('block', hi ? 0.62 : 0.46, { r: hi ? 1.26 : 0.94, w: 0.1 })],
  alarm: () => [n('bell', 0.3, { w: 0.15 }), n('bell', 0.28, { t: 0.95, w: 0.15 })],
  bounce: (r) => [n('ball', 0.16, { r: r.in(0.92, 1.12), p: spread(r, 1), w: 0.2 })],
  oops: () => [n('hollow', 0.3), n('tone', 0.26, { t: 0.02, w: 0.2 }), n('tone', 0.28, { t: 0.2, r: 0.75, w: 0.2 })],
};
