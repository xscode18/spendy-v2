// The band: every instrument is modelled here and drawn into a buffer. `make(f, r)` for pitched ones,
// `make(r)` for drums. `step` is how many semitones share one take, `n` how many different takes exist.
import { HI, LO, MID, TAU, Svf, air, body, bubble, drive, filter, finish, make, modes, scrape, thump } from './dsp.js';

// Plucked string: a noise burst circling a tuned delay that loses a little treble each time round.
export function pluck(f, r, { sec = 2, sr = MID, bright = 0.5, damp = 0.3, t60 = 3, pick = 0.18, pickup = 0, soft = 0 } = {}) {
  const o = make(sec, sr), period = sr / f, g = 10 ** (-3 / (f * t60)), want = period - damp, n = Math.floor(want - 0.3), fr = want - n, c = (1 - fr) / (1 + fr), d = new Float32Array(n);
  const v = new Svf(sr), cut = 500 + bright * bright * 11000; let m = 0;
  for (let i = 0; i < n * 2; i++) { const x = v.run(r.n(), cut, 0.6).lp; if (i >= n) { d[i - n] = x; m += x; } } m /= n;
  const e = d.slice(), pp = Math.max(1, Math.round(n * pick)); for (let i = 0; i < n; i++) d[i] = (e[i] - m) - (e[(i - pp + n) % n] - m) * 0.9;
  let p = 0, last = 0, ax = 0, ay = 0;
  for (let i = 0; i < o.length; i++) { const x = d[p], y = g * ((1 - damp) * x + damp * last); last = x; const z = c * y + ax - c * ay; ax = y; ay = z; d[p] = z; if (++p === n) p = 0; o[i] = x; }
  if (pickup) { const k = Math.max(1, Math.round(period * pickup)); for (let i = o.length - 1; i >= k; i--) o[i] -= 0.75 * o[i - k]; }
  if (soft) filter(o, 'lp', soft, 0.6);
  return o;
}
// Sum of slightly stretched partials, each with its own fall. Pianos, bells, mallets.
const partials = (f, sec, sr, list) => modes(make(sec, sr), list.map(([m, a, t]) => [f * m, a, t]));
const saw = (p, dp) => { let v = 2 * p - 1; if (p < dp) { const t = p / dp; v -= t + t - t * t - 1; } else if (p > 1 - dp) { const t = (p - 1) / dp; v -= t * t + t + t + 1; } return v; };
function saws(f, r, { sec, sr = MID, det = [0], sub = 0, env, q = 0.9, amp, vib = 0, vf = 5, vin = 0.3, pulse = 0 }) {
  const o = make(sec, sr), ph = det.map(() => r()), v = new Svf(sr), w = new Svf(sr); let sp = 0, fc = 400;
  for (let i = 0; i < o.length; i++) {
    const s = i / sr, bend = vib ? 1 + vib * Math.sin(TAU * vf * s) * Math.min(1, s / vin) ** 2 : 1; let x = 0;
    for (let j = 0; j < det.length; j++) { const dp = f * bend * (1 + det[j]) / sr; ph[j] += dp; if (ph[j] >= 1) ph[j] -= 1; x += saw(ph[j], dp); if (pulse) { let b = ph[j] + pulse; if (b >= 1) b -= 1; x -= saw(b, dp); } }
    x /= det.length; if (sub) { sp += TAU * f * bend / sr; x = x * (1 - sub) + Math.sin(sp) * sub * 1.4; }
    if ((i & 7) === 0) fc = env(s); v.run(x, fc, q); o[i] = w.run(v.lp, fc * 1.6, 0.6).lp * amp(s);
  }
  return o;
}
const adsr = (a, d, s, hold, rel) => (t) => (t < a ? t / a : t < a + d ? 1 - (1 - s) * (t - a) / d : t < hold ? s : s * Math.max(0, 1 - (t - hold) / rel) ** 2);
const trem = (o, f, d, ph = 0) => { for (let i = 0; i < o.length; i++) o[i] *= 1 - d * (0.5 + 0.5 * Math.sin(TAU * f * i / o.sr + ph)); return o; };
const hatSet = [2, 3, 4.16, 5.43, 6.79, 8.21];
function metal(o, base, a, t, pow = 1) { const sr = o.sr, ph = hatSet.map((_, i) => i * 0.13), v = new Svf(sr); for (let i = 0; i < o.length; i++) { let x = 0; for (let j = 0; j < 6; j++) { ph[j] += base * hatSet[j] / sr; if (ph[j] >= 1) ph[j] -= 1; x += ph[j] < 0.5 ? 1 : -1; } o[i] += v.run(x / 6, 7200, 0.8).hp * a * Math.exp(-6.9 * (i / sr / t) ** pow); } return o; }
const skin = (f, r, { t = 0.3, bend = 0.012, over = 0.35, slap = 0.2, sec = 0.6 } = {}) => { const o = make(sec); thump(o, { f: f * 1.35, to: f, bend, t, a: 0.9 }); modes(o, [[f * 1.59, over, t * 0.35], [f * 2.14, over * 0.7, t * 0.26], [f * 2.65, over * 0.45, t * 0.2], [f * 3.6, over * 0.3, t * 0.12]]); air(o, r, { len: 0.025, f: 1800, q: 0.7, a: slap, pow: 4 }); return finish(o); };

export const VOICES = {
  // ----- strings
  surf: { step: 2, n: 1, lp: 6500, make: (f, r) => finish(trem(drive(body(pluck(f, r, { sec: 1.9, bright: 0.72, damp: 0.22, t60: 2.6, pick: 0.13, pickup: 0.21 }), [[2600, 1.2, 0.35], [420, 0.9, 0.3]]), 1.6), 5.8, 0.34)) },
  chop: { step: 2, n: 2, lp: 5200, make: (f, r) => finish(drive(body(pluck(f, r, { sec: 0.8, bright: 0.6, damp: 0.34, t60: 0.75, pick: 0.2, pickup: 0.3 }), [[1700, 1, 0.4], [380, 0.9, 0.35]]), 1.35)) },
  steel: { step: 3, n: 2, lp: 9000, make: (f, r) => finish(body(pluck(f, r, { sec: 1.6, bright: 0.86, damp: 0.16, t60: 2.7, pick: 0.17 }), [[104, 2.4, 0.55], [205, 2.2, 0.5], [410, 1.4, 0.3], [3300, 0.8, 0.25]])) },
  nylon: { step: 3, n: 2, lp: 5200, make: (f, r) => finish(body(pluck(f, r, { sec: 1.7, bright: 0.5, damp: 0.33, t60: 2.4, pick: 0.27 }), [[98, 2.2, 0.6], [196, 2, 0.6], [290, 1.6, 0.35], [1150, 0.9, 0.2]])) },
  finger: { step: 3, n: 1, lp: 2600, make: (f, r) => { const o = pluck(f, r, { sec: 1.7, sr: LO, bright: 0.36, damp: 0.42, t60: 2.6, pick: 0.22, pickup: 0.28 }); return finish(drive(body(o, [[95, 0.9, 0.5], [750, 0.8, 0.5]]), 2.1)); } },
  upright: { step: 3, n: 1, lp: 2300, make: (f, r) => { const o = pluck(f, r, { sec: 1.6, sr: LO, bright: 0.33, damp: 0.45, t60: 1.5, pick: 0.31 }); air(o, r, { len: 0.03, f: 900, q: 0.7, a: 0.25, pow: 3 }); return finish(drive(body(o, [[72, 1.6, 0.8], [140, 1.8, 0.7], [520, 1, 0.4]]), 1.7), { head: 0.004 }); } },
  sawbass: { step: 3, n: 1, lp: 3200, make: (f, r) => finish(drive(saws(f, r, { sec: 1.5, sr: LO, det: [0, 0.004], sub: 0.3, q: 1.7, env: (s) => 210 + f * 2 + 1900 * Math.exp(-s / 0.11), amp: adsr(0.004, 0.25, 0.72, 1.1, 0.35) }), 1.9)) },
  // ----- keys
  ep: { step: 3, n: 1, lp: 6000, make(f, r) {
    const o = make(2.6, MID), sr = MID, tine = Math.min(14, Math.floor(sr * 0.4 / f)), dec = 2.6 * (220 / f) ** 0.35; let a = 0, b = 0, c = 0; const da = TAU * f / sr, dt = TAU * f * tine / sr, det = TAU * f * 1.0011 / sr;
    for (let i = 0; i < o.length; i++) { const s = i / sr, e = Math.exp(-3.2 * s / dec); a += da; b += dt; c += det; const x = Math.sin(a + (0.35 + 1.15 * Math.exp(-s / 0.32)) * Math.sin(c)) * e + 0.16 * Math.sin(b) * Math.exp(-s / 0.09) * Math.sin(a + 1); o[i] = Math.tanh(1.25 * x + 0.22) - 0.2165; }
    air(o, r, { len: 0.012, f: 1500, a: 0.05 }); return finish(o, { tail: 0.15 }); } },
  organ: { step: 3, n: 1, lp: 3400, make(f, r) {
    const o = make(3, LO), sr = LO, bars = [[0.5, 0.5], [1, 0.8], [1.498, 0.42], [2, 0.38], [3, 0.16], [4, 0.1]].map(([m, a]) => [TAU * f * m / sr, a, r() * TAU]).filter(([w]) => w < 2.6);
    for (let i = 0; i < o.length; i++) { const s = i / sr, v = 0.55 * Math.sin(TAU * 5.9 * s) * Math.min(1, s / 0.5), am = 1 - 0.13 * (0.5 + 0.5 * Math.sin(TAU * 5.9 * s + 1.4)); let x = 0; for (const b of bars) { b[2] += b[0]; x += b[1] * Math.sin(b[2] + v * b[0] * 6); } o[i] = Math.tanh(x * 0.8) * am * Math.min(1, s / 0.018) * Math.min(1, (3 - s) / 0.4); }
    air(o, r, { len: 0.008, f: 2400, a: 0.12 }); return finish(o, { tail: 0.1 }); } },
  felt: { step: 3, n: 1, lp: 3000, make(f, r) {
    const B = 0.00035, list = []; for (let k = 1; k <= 11 && f * k < 5200; k++) list.push([k * Math.sqrt(1 + B * k * k), (k === 1 ? 1 : 0.9 / k ** 1.5) * (0.6 + 0.4 * Math.abs(Math.sin(k * Math.PI * 0.13))), 5.2 * (170 / f) ** 0.4 / k ** 0.75], [k * Math.sqrt(1 + B * k * k) * 1.0007, 0.35 / k ** 1.6, 2.2 / k ** 0.6]);
    const o = partials(f, 2.6, MID, list); filter(o, 'lp', 2600 + f, 0.6); air(o, r, { len: 0.045, f: 420, q: 0.7, a: 0.3, pow: 4 }); air(o, r, { len: 0.012, f: 1600, a: 0.12 }); return finish(o, { head: 0.002, tail: 0.3 }); } },
  pad: { step: 3, n: 1, lp: 5000, make: (f, r) => finish(saws(f, r, { sec: 3.4, sr: LO, det: [-0.0052, 0.0011, 0.0061], q: 0.7, env: (s) => 420 + f * 0.6 + 700 * Math.sin(Math.PI * Math.min(1, s / 3)), amp: (s) => Math.min(1, s / 0.45) ** 1.3 * Math.min(1, (3.4 - s) / 0.8) }), { tail: 0.2 }) },
  drone: { step: 3, n: 1, lp: 0, make: (f, r) => finish(drive(saws(f, r, { sec: 3.2, sr: LO, det: [-0.004, 0.0035], sub: 0.3, q: 1.1, env: (s) => 240 + f * 1.5 + 420 * Math.sin(Math.PI * Math.min(1, s / 2.6)) ** 2, amp: (s) => Math.min(1, s / 0.5) * Math.min(1, (3.2 - s) / 0.9), vib: 0.003, vf: 4.3 }), 1.4), { tail: 0.2 }) },
  // ----- singing leads
  glide: { step: 3, n: 1, lp: 5200, make: (f, r) => finish(saws(f, r, { sec: 1.9, det: [0, 0.0032], sub: 0.35, q: 1.3, pulse: 0.42, env: (s) => 500 + f * 1.6 + 1900 * Math.exp(-s / 0.22), amp: adsr(0.012, 0.35, 0.6, 1.3, 0.6), vib: 0.0065, vf: 5.1, vin: 0.7 }), { tail: 0.1 }) },
  brass: { step: 3, n: 1, lp: 9000, make: (f, r) => finish(drive(body(saws(f, r, { sec: 2.1, det: [-0.0042, 0, 0.0047], q: 0.8, env: (s) => 500 + f * 1.2 + 3900 * Math.min(1, s / 0.045) * (0.42 + 0.58 * Math.exp(-s / 0.3)), amp: adsr(0.022, 0.2, 0.74, 1.2, 0.85), vib: 0.004, vf: 5.4, vin: 0.8 }), [[1150, 1.1, 0.4], [520, 0.9, 0.2]]), 1.3), { tail: 0.1 }) },
  // ----- struck bars and bells
  vibes: { step: 3, n: 1, lp: 8000, make: (f) => finish(trem(partials(f, 2.6, MID, [[1, 1, 3.4], [3.984, 0.22, 1.1], [9.6, 0.07, 0.25], [2.01, 0.05, 1.5]]), 4.6, 0.28), { tail: 0.3 }) },
  marimba: { step: 3, n: 2, lp: 7000, make(f, r) { const o = partials(f, 0.9, MID, [[1, 1, 0.75], [3.93, 0.32, 0.2], [9.3, 0.13, 0.06], [2.02, 0.05, 0.3]]); air(o, r, { len: 0.014, f: 1300, a: 0.35 }); return finish(o); } },
  kalimba: { step: 3, n: 2, lp: 7500, make(f, r) { const o = partials(f, 1.4, MID, [[1, 1, 1.5], [5.42, 0.14, 0.24], [2.0, 0.11, 0.7], [11.6, 0.04, 0.06]]); air(o, r, { len: 0.02, f: 700, a: 0.4, pow: 4 }); modes(o, [[190, 0.14, 0.09], [2900, 0.05, 0.04]]); return finish(o); } },
  celesta: { step: 3, n: 1, lp: 7500, make(f, r) { const o = partials(f, 2, MID, [[1, 1, 1.9], [2.003, 0.2, 1.1], [4.02, 0.2, 0.55], [6.9, 0.06, 0.16]]); air(o, r, { len: 0.012, f: 2100, a: 0.13 }); return finish(o, { tail: 0.2 }); } },
  glock: { step: 3, n: 1, lp: 11000, make: (f) => finish(partials(f, 1.9, MID, [[1, 1, 2.1], [2.756, 0.34, 0.9], [5.404, 0.15, 0.35], [8.93, 0.06, 0.12]]), { tail: 0.3 }) },
  // ----- drum kits
  kick: { n: 2, make(r) { const o = make(0.4); thump(o, { f: 175 * r.in(0.97, 1.03), to: 53, bend: 0.024, t: 0.33, a: 1 }); thump(o, { f: 420, to: 150, bend: 0.012, t: 0.07, a: 0.35 }); air(o, r, { len: 0.012, f: 2300, a: 0.28, pow: 4 }); return finish(drive(o, 1.7)); } },
  dustkick: { n: 2, make(r) { const o = make(0.36); thump(o, { f: 150, to: 58, bend: 0.03, t: 0.27, a: 1 }); air(o, r, { len: 0.03, f: 700, a: 0.3, pow: 3 }); filter(drive(o, 2.4), 'lp', 3000, 0.6); return finish(o); } },
  snare: { n: 3, make(r) { const o = make(0.32), k = r.in(0.98, 1.02); modes(o, [[188 * k, 0.75, 0.13], [331 * k, 0.45, 0.09], [512 * k, 0.2, 0.05]]); air(o, r, { len: 0.21, f: 2600, to: 1900, q: 0.5, a: 0.75, pow: 2.6 }); air(o, r, { len: 0.12, f: 6500, type: 'hp', a: 0.28, pow: 2.5 }); return finish(drive(o, 1.4)); } },
  dustsnare: { n: 3, make(r) { const o = make(0.3); modes(o, [[205, 0.8, 0.12], [370, 0.35, 0.07]]); air(o, r, { len: 0.2, f: 1900, to: 1300, q: 0.5, a: 0.8, pow: 2.2 }); air(o, r, { at: 0.011, len: 0.09, f: 3800, q: 0.6, a: 0.25, pow: 2 }); return finish(filter(drive(o, 2.2), 'lp', 5400, 0.6)); } },
  rim: { n: 3, make(r) { const o = make(0.12), k = r.in(0.97, 1.03); modes(o, [[492 * k, 0.6, 0.045], [1690 * k, 0.8, 0.028], [2540 * k, 0.35, 0.016], [330, 0.3, 0.05]]); air(o, r, { len: 0.006, f: 4200, a: 0.3 }); return finish(o); } },
  ghost: { n: 3, make(r) { const o = make(0.12); modes(o, [[196, 0.4, 0.06]]); air(o, r, { len: 0.09, f: 2300, q: 0.5, a: 0.5, pow: 3 }); return finish(o); } },
  hat: { n: 4, make(r) { const o = make(0.09); metal(o, 1180 * r.in(0.97, 1.03), 0.6, 0.055); air(o, r, { len: 0.045, f: 8800, type: 'hp', a: 0.35, pow: 3 }); return finish(filter(o, 'lp', 13500, 0.6)); } },
  ohat: { n: 2, make(r) { const o = make(0.42); metal(o, 1180 * r.in(0.98, 1.02), 0.55, 0.42); air(o, r, { len: 0.38, f: 8200, type: 'hp', a: 0.3, pow: 2 }); return finish(filter(o, 'lp', 12500, 0.6), { tail: 0.05 }); } },
  ride: { n: 2, make(r) { const o = make(1.5), l = []; for (let i = 0; i < 22; i++) l.push([r.in(900, 9500), r.in(0.03, 0.12), r.in(0.5, 1.7)]); modes(o, [[3120, 0.4, 0.2], [4710, 0.3, 0.16], ...l]); air(o, r, { len: 0.03, f: 6000, a: 0.25 }); return finish(o, { tail: 0.4 }); } },
  crash: { n: 1, make(r) { const o = make(2.4), l = []; for (let i = 0; i < 34; i++) l.push([r.in(500, 10500), r.in(0.02, 0.09), r.in(0.6, 2.2)]); modes(o, l); air(o, r, { len: 2.2, f: 6200, to: 3600, q: 0.4, a: 0.65, pow: 3.2, atk: 0.004 }); return finish(filter(o, 'lp', 12500, 0.6), { tail: 0.5 }); } },
  clap: { n: 3, make(r) { const o = make(0.3); for (const t of [0, r.in(0.008, 0.011), r.in(0.018, 0.023), r.in(0.028, 0.032)]) air(o, r, { at: t, len: t > 0.025 ? 0.17 : 0.012, f: r.in(1250, 1500), q: 1.1, a: 0.8, pow: 3 }); return finish(o); } },
  tamb: { n: 3, make(r) { const o = make(0.26); for (let j = 0; j < 5; j++) modes(o, [[r.in(5200, 6400), 0.2, 0.1], [r.in(7400, 9400), 0.25, 0.14], [r.in(9800, 12500), 0.16, 0.09]], { at: j * r.in(0.003, 0.008) }); air(o, r, { len: 0.07, f: 7800, type: 'hp', a: 0.25 }); return finish(o, { tail: 0.05 }); } },
  shaker: { n: 4, make(r) { const o = make(0.12); scrape(o, r, { len: 0.1, f: 6200, to: 7000, q: 0.7, a: 0.8, rate: 2600, bite: 0.002, shape: (u) => (u < 0.35 ? (u / 0.35) ** 2 : (1 - (u - 0.35) / 0.65) ** 2) }); return finish(o, { head: 0.004 }); } },
  conga: { n: 2, make: (r) => skin(196 * r.in(0.985, 1.015), r, { t: 0.34, over: 0.3, slap: 0.18 }) },
  congalo: { n: 2, make: (r) => skin(139 * r.in(0.985, 1.015), r, { t: 0.42, over: 0.3, slap: 0.15 }) },
  slap: { n: 3, make(r) { const o = make(0.2); modes(o, [[420, 0.35, 0.05], [1130, 0.5, 0.05], [1870, 0.45, 0.035], [2920, 0.25, 0.02]]); air(o, r, { len: 0.05, f: 2600, q: 0.6, a: 0.6, pow: 4 }); return finish(o); } },
  boxlo: { n: 2, make(r) { const o = make(0.36); thump(o, { f: 118, to: 68, bend: 0.03, t: 0.27, a: 1 }); modes(o, [[212, 0.35, 0.09], [348, 0.2, 0.06], [560, 0.12, 0.04]]); air(o, r, { len: 0.03, f: 520, a: 0.5, pow: 3 }); return finish(drive(o, 1.5)); } },
  boxhi: { n: 3, make(r) { const o = make(0.22); modes(o, [[262, 0.45, 0.07], [705, 0.4, 0.045], [1180, 0.3, 0.03]]); air(o, r, { len: 0.1, f: 3300, q: 0.5, a: 0.55, pow: 3, flutter: 0.6, rate: 220 }); return finish(o); } },
  brush: { n: 3, make(r) { const o = make(0.26); air(o, r, { len: 0.2, f: 3300, to: 2300, q: 0.45, a: 0.6, pow: 2.4, atk: 0.006 }); modes(o, [[210, 0.25, 0.07]]); return finish(o); } },
  swish: { n: 3, make(r) { const o = make(0.62); scrape(o, r, { len: 0.6, f: 2700, to: 3900, q: 0.5, a: 0.7, rate: 5200, bite: 0.003, shape: (u) => Math.sin(Math.PI * u) ** 1.4 }); return finish(o, { head: 0.02, tail: 0.1 }); } },
  softkick: { n: 2, make(r) { const o = make(0.34); thump(o, { f: 112, to: 57, bend: 0.03, t: 0.28, a: 1 }); air(o, r, { len: 0.04, f: 330, a: 0.5, pow: 3 }); modes(o, [[182, 0.16, 0.08]]); return finish(drive(o, 1.5), { head: 0.002 }); } },
  snap: { n: 3, make(r) { const o = make(0.18), k = r.in(0.95, 1.05); air(o, r, { len: 0.012, f: 1500 * k, q: 1, a: 0.5 }); air(o, r, { at: 0.014, len: 0.06, f: 2350 * k, q: 2.2, a: 0.9, pow: 4 }); modes(o, [[1720 * k, 0.4, 0.035]], { at: 0.014 }); return finish(o); } },
  sleigh: { n: 3, make(r) { const o = make(0.4); for (let j = 0; j < 9; j++) modes(o, [[r.in(3900, 4900), 0.16, 0.22], [r.in(6100, 7600), 0.15, 0.17], [r.in(8800, 11000), 0.08, 0.1]], { at: r() * 0.035 }); return finish(o, { tail: 0.1 }); } },
  tom: { n: 1, make: (r) => skin(118, r, { t: 0.42, bend: 0.03, over: 0.25, slap: 0.2 }) },
  tomhi: { n: 1, make: (r) => skin(168, r, { t: 0.34, bend: 0.025, over: 0.25, slap: 0.2 }) },
  timp: { n: 1, make(r) { const o = make(1.5); thump(o, { f: 100, to: 87, bend: 0.05, t: 1.1, a: 0.9 }); modes(o, [[131, 0.5, 0.9], [174, 0.4, 0.7], [218, 0.22, 0.5], [262, 0.12, 0.4]]); air(o, r, { len: 0.06, f: 500, a: 0.4 }); return finish(drive(o, 1.4), { tail: 0.3 }); } },
  heart: { n: 2, make(r) { const o = make(0.34); thump(o, { f: 112, to: 62, bend: 0.05, t: 0.3, a: 1 }); thump(o, { f: 224, to: 138, bend: 0.04, t: 0.16, a: 0.55 }); air(o, r, { len: 0.05, f: 240, a: 0.4 }); return finish(drive(o, 1.9), { head: 0.004 }); } },
};
export const isDrum = (n) => !VOICES[n].step;
export const root = (n, m) => { const s = VOICES[n].step; return Math.round(m / s) * s; };
