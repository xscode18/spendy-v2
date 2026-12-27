// Every sound is synthesised, so there are no audio files to load.
let ctx, out, noise;
export const sound = {
  on: true,
  unlock() {
    if (!ctx) {
      const A = window.AudioContext || window.webkitAudioContext;
      if (!A) return;
      ctx = new A();
      const comp = ctx.createDynamicsCompressor();
      out = ctx.createGain(); out.gain.value = 0.55;
      out.connect(comp).connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  },
};
const ok = () => sound.on && ctx && ctx.state === 'running';
function tone(f, t = 0, len = 0.12, { type = 'sine', to = f, vol = 0.3, attack = 0.004 } = {}) {
  if (!ok()) return;
  const s = ctx.currentTime + t, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), s + len);
  g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(vol, s + attack); g.gain.exponentialRampToValueAtTime(0.0008, s + len);
  o.connect(g).connect(out); o.start(s); o.stop(s + len + 0.02);
}
function hiss(t = 0, len = 0.1, { f = 2000, to = f, q = 1, vol = 0.3, type = 'bandpass' } = {}) {
  if (!ok()) return;
  const s = ctx.currentTime + t, n = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain();
  n.buffer = noise; n.loop = true; b.type = type; b.Q.value = q;
  b.frequency.setValueAtTime(f, s); b.frequency.exponentialRampToValueAtTime(Math.max(40, to), s + len);
  g.gain.setValueAtTime(vol, s); g.gain.exponentialRampToValueAtTime(0.0008, s + len);
  n.connect(b).connect(g).connect(out); n.start(s, Math.random()); n.stop(s + len + 0.02);
}
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16];
const note = (i, base = 392) => base * 2 ** (SCALE[i % 8] / 12);
export const sfx = {
  tap: () => tone(520, 0, 0.06, { type: 'triangle', to: 700, vol: 0.18 }),
  add: (i) => { tone(note(i % 8), 0, 0.16, { type: 'triangle', vol: 0.28 }); hiss(0.02, 0.05, { f: 1800, vol: 0.18 }); },
  die: (p) => { hiss(0, 0.05, { f: 1500 + p * 900, q: 2.5, vol: 0.15 + p * 0.5 }); tone(190 + p * 60, 0, 0.07, { type: 'triangle', to: 90, vol: 0.12 + p * 0.35 }); },
  throwIt: () => hiss(0, 0.28, { f: 500, to: 2600, vol: 0.16 }),
  result: (n) => { tone(note(n - 1), 0, 0.2, { type: 'triangle', vol: 0.3 }); tone(note(n - 1) * 2, 0.05, 0.3, { vol: 0.16 }); },
  hop: (i) => { tone(note(i % 8, 330), 0, 0.12, { type: 'triangle', to: note(i % 8, 330) * 1.05, vol: 0.26 }); hiss(0, 0.04, { f: 900, vol: 0.22 }); },
  land: () => { tone(130, 0, 0.18, { to: 60, vol: 0.5 }); hiss(0, 0.08, { f: 700, vol: 0.25 }); },
  card: () => { hiss(0, 0.22, { f: 900, to: 3800, vol: 0.2 }); hiss(0.2, 0.05, { f: 2600, vol: 0.25 }); },
  flick: () => hiss(0, 0.05, { f: 2600, vol: 0.25 }), away: () => hiss(0, 0.14, { f: 3000, to: 900, vol: 0.12 }), leave: () => tone(500, 0, 0.12, { type: 'triangle', to: 250, vol: 0.2 }), charge: () => tone(120, 0, 0.12, { type: 'triangle', to: 260, vol: 0.2 }),
  bonk: (i) => { hiss(0, 0.03, { f: 1100, vol: 0.3 }); tone(400 - i * 42, 0, 0.13, { type: 'triangle', to: 300 - i * 36, vol: 0.26 }); }, clonk: () => tone(420, 0, 0.08, { type: 'triangle', to: 300, vol: 0.3 }), rep: () => { tone(220, 0, 0.09, { to: 150, vol: 0.3 }); hiss(0, 0.06, { f: 500, vol: 0.15 }); },
  spark: () => { tone(392, 0, 0.2, { type: 'triangle', vol: 0.22 }); tone(587, 0.06, 0.2, { type: 'triangle', vol: 0.22 }); }, drips: () => [0, 1, 2].forEach((i) => tone(600, i * 0.09, 0.07, { to: 900, vol: 0.12 })), riser: () => hiss(0, 0.9, { f: 400, to: 5000, vol: 0.15 }),
  splash: () => { hiss(0, 0.35, { f: 2400, to: 500, vol: 0.28 }); for (let i = 0; i < 5; i++) tone(300 + Math.random() * 500, 0.04 * i, 0.07, { to: 900, vol: 0.1 }); },
  gulp: (i = 0) => tone(170 + i * 40, 0, 0.12, { to: 330 + i * 40, vol: 0.3 }),
  can: () => { hiss(0, 0.03, { f: 4000, vol: 0.5 }); hiss(0.05, 0.55, { f: 5200, to: 2200, vol: 0.24 }); tone(90, 0, 0.25, { to: 45, vol: 0.5 }); },
  camera: () => { hiss(0, 0.03, { f: 3500, vol: 0.4 }); hiss(0.09, 0.04, { f: 2400, vol: 0.35 }); },
  back: () => { for (let i = 0; i < 4; i++) tone(420 - i * 60, i * 0.13, 0.17, { type: 'sawtooth', to: 380 - i * 65, vol: 0.12 }); },
  boost: () => { tone(200, 0, 0.45, { type: 'triangle', to: 1200, vol: 0.28 }); hiss(0, 0.45, { f: 500, to: 4000, vol: 0.18 }); },
  swap: () => { tone(300, 0, 0.35, { to: 800, vol: 0.22 }); tone(800, 0, 0.35, { to: 300, vol: 0.22 }); },
  safe: () => [0, 2, 4].forEach((n, i) => tone(note(n, 523), i * 0.07, 0.3, { vol: 0.2 })),
  cheers: () => { [1800, 2400, 3100].forEach((f, i) => tone(f, i * 0.03, 0.5, { vol: 0.12 })); },
  tick: (hi) => tone(hi ? 1200 : 800, 0, 0.05, { type: 'square', vol: 0.09 }),
  alarm: () => [0, 1, 2, 3].forEach((i) => tone(i % 2 ? 880 : 1100, i * 0.14, 0.12, { type: 'square', vol: 0.12 })),
  bounce: () => tone(900 + Math.random() * 500, 0, 0.05, { to: 600, vol: 0.05 }),
  oops: () => { tone(330, 0, 0.18, { type: 'triangle', to: 220, vol: 0.25 }); tone(220, 0.16, 0.3, { type: 'triangle', to: 130, vol: 0.25 }); },
  win: () => {
    [0, 2, 4, 5, 4, 5].forEach((n, i) => { const t = [0, 0.14, 0.28, 0.42, 0.66, 0.8][i]; tone(note(n), t, 0.32, { type: 'sawtooth', vol: 0.13 }); tone(note(n) / 2, t, 0.32, { type: 'triangle', vol: 0.25 }); });
    [0, 2, 4, 5].forEach((n) => tone(note(n), 0.98, 1.4, { type: 'triangle', vol: 0.15 }));
    hiss(0.98, 1.5, { f: 6000, to: 3000, vol: 0.12 });
  },
};
export const PATTERNS = { tap: 8, turn: 10, hop: 10, hard: 16, land: 18, card: 12, result: 20, six: [15, 50, 15, 50, 30], one: 30, boost: 25, back: [25, 50, 15], swap: [15, 60, 20], cheers: [15, 50, 25], can: [20, 60, 50], bounce: [20, 50, 12], win: [30, 60, 30, 60, 90], alarm: [80, 60, 80] };
export const buzz = (k) => { if (sound.haptics === false) return; try { navigator.vibrate && navigator.vibrate(PATTERNS[k] ?? k); } catch {} };
