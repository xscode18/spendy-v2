// Sound and touch without speakers: the notes, the takes, the timing and the public surface.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SONGS, chord } from '../game/audio/songs.js';
import { arrange, BARS, barSeconds, energy, harmony, needs, warp } from '../game/audio/arrange.js';
import { VOICES } from '../game/audio/voices.js';
import { CUES, FOLEY } from '../game/audio/foley.js';
import { PLACES, SPOTS } from '../game/audio/ambience.js';
import { cents, hz, rng } from '../game/audio/dsp.js';
import { draw } from '../game/audio/bank.js';
import { fxGain, musicGain } from '../game/audio/engine.js';
import { createHaptics, NATIVE, PATTERNS, scaled, weight } from '../game/audio/haptics.js';

const THEMES = ['pool', 'rooftop', 'beach', 'cabin'];

describe('the tunes', () => {
  it('has one full song and one place per theme', () => { for (const id of THEMES) { expect(SONGS[id].form).toHaveLength(BARS); expect(SONGS[id].tune).toHaveLength(BARS); expect(PLACES[id].loops.length).toBeGreaterThan(1); } });
  it.each(THEMES)('%s: every note exists, stays in range and lands inside its bar', (id) => {
    for (const scene of ['lobby', 'play', 'suspense', 'win']) for (const tension of [0, 0.4, 0.7, 1]) for (let b = 0; b < 34; b++) for (const n of arrange(id, b % (scene === 'win' ? 34 : BARS), { scene, tension })) {
      expect(VOICES[n.i], n.i).toBeTruthy(); expect(n.t).toBeGreaterThanOrEqual(0); expect(n.t).toBeLessThan(16); expect(n.v).toBeGreaterThan(0); expect(n.v).toBeLessThan(1.3); expect(n.o).toBeLessThan(0.08);
      if (VOICES[n.i].step) { expect(n.m).toBeGreaterThanOrEqual(26); expect(n.m).toBeLessThanOrEqual(101); }
    }
  });
  it.each(THEMES)('%s: long melody notes fit the chord under them', (id) => {
    const bad = []; SONGS[id].tune.forEach((bar, b) => { const c = chord(SONGS[id].form[b]), ok = new Set([0, 2, 7, 9, ...c.tones].map((t) => (c.root + t) % 12)); if (c.minor) ok.add((c.root + 5) % 12); for (const [, m, len] of bar) if (len >= 6 && !ok.has(m % 12)) bad.push(`${b}:${c.name}:${m}`); }); expect(bad).toEqual([]);
  });
  it('moves chords smoothly', () => { for (const id of THEMES) { const H = harmony(id); for (let b = 0; b < BARS; b++) expect(Math.abs(H[b].voicing[0] - H[(b + 1) % BARS].voicing[0])).toBeLessThanOrEqual(5); } });
  it('adds players as somebody nears the end', () => {
    expect([0, 0.3, 0.6, 1].map(energy)).toEqual([0, 1, 2, 3]);
    for (const id of THEMES) { const count = (t) => { let n = 0; for (let b = 0; b < BARS; b++) n += arrange(id, b, { tension: t }).length; return n; }; expect(count(0.4)).toBeGreaterThan(count(0)); expect(count(0.7)).toBeGreaterThan(count(0.4)); expect(count(1)).toBeGreaterThan(count(0.7)); expect(barSeconds(id, 1)).toBeLessThan(barSeconds(id, 0)); }
  });
  it('drops to a heartbeat and bass for suspense', () => { for (const id of THEMES) { const l = arrange(id, 3, { scene: 'suspense' }); expect(l.every((n) => n.l === 'pulse')).toBe(true); expect(l.filter((n) => n.i === 'heart')).toHaveLength(4); } });
  it('is repeatable but not the same twice round', () => { const s = (c, b = 5) => JSON.stringify(arrange('pool', b, { tension: 0.7, cycle: c })); expect(s(0)).toBe(s(0)); expect(s(0)).not.toBe(s(1)); });
  it('swings without leaving the beat', () => { expect(warp(0, [1, 0.2])).toBe(0); expect(warp(1, [1, 0.2])).toBeCloseTo(1.2); expect(warp(4, [2, 0.3])).toBe(4); let p = -1; for (let i = 0; i < 16; i++) { const w = warp(i, [2, 0.26]); expect(w).toBeGreaterThan(p); p = w; } });
  it('knows every take it will need', () => { for (const id of THEMES) { const n = needs(id); expect(n.first.length).toBeGreaterThan(20); expect(n.first.filter((k) => n.late.includes(k))).toEqual([]); } });
});

describe('the takes', () => {
  const check = (o, k) => { let m = 0, s = 0; for (const x of o) { if (!Number.isFinite(x)) throw new Error(`${k} is not a number`); m = Math.max(m, Math.abs(x)); s += x; } expect(m, k).toBeGreaterThan(0.5); expect(m, k).toBeLessThanOrEqual(0.901); expect(Math.abs(s / o.length), k).toBeLessThan(0.004); expect(Math.abs(o[0]), k).toBeLessThan(0.02); expect(Math.abs(o[o.length - 1]), k).toBeLessThan(0.02); };
  it('are clean: no bad numbers, no offset, silent at both ends', () => { for (const n in VOICES) check(draw(VOICES[n].step ? `v/${n}:60` : `v/${n}`, 0)[0], n); for (const n in FOLEY) check(draw(`f/${n}`, 0)[0], n); for (const n in SPOTS) check(draw(`s/${n}`, 0)[0], n); });
  it('are in tune', () => { for (const [v, notes] of Object.entries({ surf: [60, 72, 84], chop: [57, 66], steel: [48, 60], nylon: [60, 78], finger: [30, 42], upright: [30, 42], ep: [54, 72], felt: [54, 69], organ: [60], marimba: [72], celesta: [72] })) for (const m of notes) expect(Math.abs(cents(draw(`v/${v}:${m}`, 0)[0], hz(m))), `${v} ${m}`).toBeLessThan(9); });
  it('come in three or more variations when they repeat a lot', () => { for (const n of ['cup', 'thud', 'dieFelt', 'dieHard', 'slosh', 'press', 'snapcard', 'swallow', 'hollow', 'splashes']) { expect(FOLEY[n].n).toBeGreaterThanOrEqual(3); expect([...draw(`f/${n}`, 0)[0].slice(50, 90)]).not.toEqual([...draw(`f/${n}`, 1)[0].slice(50, 90)]); } });
  it('are all used by a cue that exists', () => { const r = rng(1), used = new Set(); for (const k in CUES) for (const a of [undefined, 1, 6, ...(k === 'card' ? ['dare'] : [])]) for (const x of CUES[k](r, a)) { if (x.s) { expect(FOLEY[x.s], `${k} ${x.s}`).toBeTruthy(); used.add(x.s); } else expect(VOICES[x.v]).toBeTruthy(); expect(x.g).toBeGreaterThan(0); } expect(Object.keys(FOLEY).filter((k) => !used.has(k))).toEqual([]); });
  it('climbs a scale as a cup hops', () => { const pitch = (i) => CUES.hop(rng(1), i).find((x) => x.v).m; for (let i = 1; i < 8; i++) expect(pitch(i)).toBeGreaterThan(pitch(i - 1)); });
});

describe('volume', () => {
  it('is silent at 0, unity at the shipped defaults and always rises', () => { expect(musicGain(0)).toBe(0); expect(fxGain(0)).toBe(0); expect(musicGain(0.6)).toBeCloseTo(1); expect(fxGain(0.9)).toBeCloseTo(1); for (let v = 0.1; v < 1; v += 0.1) expect(musicGain(v + 0.1)).toBeGreaterThan(musicGain(v)); });
});

describe('haptics', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
  it('has a web and a native pattern for every name, all different', () => { expect(Object.keys(NATIVE).sort()).toEqual(Object.keys(PATTERNS).sort()); const l = Object.values(PATTERNS).map((p) => JSON.stringify(p)); expect(new Set(l).size).toBe(l.length); });
  it('scales with the setting and keeps the rhythm', () => { expect(scaled([30, 60, 90], 0)).toBeNull(); const a = scaled([30, 60, 90], 0.2), b = scaled([30, 60, 90], 0.8); expect(b).toEqual([30, 60, 90]); expect(a[1]).toBe(60); expect(a[0]).toBeLessThan(b[0]); expect([weight('H', 0.2), weight('L', 0.2), weight('M', 0.8), weight('M', 1)]).toEqual(['M', 'T', 'M', 'H']); });
  it('uses the browser, the native plugin, or nothing', () => {
    const vibrate = vi.fn(() => true), h = createHaptics(); vi.stubGlobal('window', {}); vi.stubGlobal('navigator', { vibrate }); h.buzz('win'); expect(vibrate).toHaveBeenCalledWith(PATTERNS.win); h.level = 0; h.buzz('win'); expect(vibrate).toHaveBeenCalledTimes(1);
    vi.useFakeTimers(); const H = { impact: vi.fn(() => Promise.resolve()), notification: vi.fn(() => Promise.reject(new Error('x'))), selectionChanged: vi.fn() }; vi.stubGlobal('window', { Capacitor: { Plugins: { Haptics: H } } }); h.level = 0.8; h.buzz('win'); vi.advanceTimersByTime(600); expect(H.impact.mock.calls.map((c) => c[0].style)).toEqual(['HEAVY', 'HEAVY']); expect(H.notification).toHaveBeenCalledWith({ type: 'SUCCESS' }); expect(vibrate).toHaveBeenCalledTimes(1);
    vi.stubGlobal('window', {}); vi.stubGlobal('navigator', { vibrate, userActivation: { hasBeenActive: false } }); h.buzz('win'); expect(vibrate).toHaveBeenCalledTimes(1); expect(h.buzz('no such thing')).toBe(false);
  });
});

// A stand-in for the browser's audio: remembers what was started and when.
let made;
class FakeParam { value = 1; setTargetAtTime() {} cancelScheduledValues() {} setValueAtTime() {} }
class FakeContext {
  sampleRate = 48000; currentTime = 0; state = 'suspended'; destination = {}; deaf = false; sources = []; constructor() { made.push(this); this.deaf = FakeContext.deaf; }
  node(x = {}) { return { connect() {}, disconnect() {}, gain: new FakeParam(), frequency: new FakeParam(), Q: new FakeParam(), pan: new FakeParam(), playbackRate: new FakeParam(), threshold: new FakeParam(), knee: new FakeParam(), ratio: new FakeParam(), attack: new FakeParam(), release: new FakeParam(), ...x }; }
  createGain() { return this.node(); } createBiquadFilter() { return this.node(); } createDynamicsCompressor() { return this.node(); } createWaveShaper() { return this.node(); } createConvolver() { return this.node(); } createStereoPanner() { return this.node(); }
  createBufferSource() { const n = this.node({ start: (t) => { n.t = t; this.sources.push(n); }, stop() {} }); return n; }
  resume() { if (!this.deaf) { this.state = 'running'; this.onstatechange?.(); } return Promise.resolve(); } suspend() { this.state = 'suspended'; this.onstatechange?.(); return Promise.resolve(); } close() { this.state = 'closed'; return Promise.resolve(); }
}
class FakeBuffer { constructor(o) { Object.assign(this, o); this.duration = o.length / o.sampleRate; this.d = Array.from({ length: o.numberOfChannels }, () => new Float32Array(o.length)); } getChannelData(i) { return this.d[i]; } }

describe('the sound object', () => {
  let A, doc;
  beforeEach(async () => { made = []; FakeContext.deaf = false; doc = new EventTarget(); doc.hidden = false; vi.useFakeTimers(); vi.stubGlobal('window', { AudioContext: FakeContext }); vi.stubGlobal('navigator', {}); vi.stubGlobal('document', doc); vi.stubGlobal('AudioBuffer', FakeBuffer); vi.resetModules(); A = await import('../game/audio.js'); });
  afterEach(() => { vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); });
  it('keeps every effect the game has always called', () => { for (const k of ['tap', 'add', 'die', 'throwIt', 'result', 'hop', 'land', 'card', 'flick', 'away', 'leave', 'charge', 'bonk', 'clonk', 'rep', 'spark', 'drips', 'riser', 'splash', 'gulp', 'can', 'camera', 'back', 'boost', 'swap', 'safe', 'cheers', 'tick', 'alarm', 'bounce', 'oops', 'win', 'pour', 'crush']) { expect(typeof A.sfx[k], k).toBe('function'); expect(() => A.sfx[k](1)).not.toThrow(); } for (const k of ['set', 'unlock', 'pause', 'music']) expect(typeof A.sound[k]).toBe('function'); expect(A.sound.beat).toBe(0); });
  it('makes nothing before a tap, and nothing at all when sound is off', () => { A.sound.set({ on: false, music: 0.6, fx: 0.9, haptics: 0.8 }); A.sound.music({ theme: 'pool', tension: 0, scene: 'lobby' }); expect(made).toHaveLength(0); A.sound.unlock(); expect(made).toHaveLength(0); A.sound.set({ on: true }); expect(made).toHaveLength(0); doc.dispatchEvent(new Event('pointerup')); expect(made).toHaveLength(1); });
  it('stops fully when hidden and comes back', () => { A.sound.unlock(); const c = made[0]; expect(c.state).toBe('running'); A.sound.pause(true); expect(c.state).toBe('suspended'); const n = c.sources.length; A.sfx.tap(); expect(c.sources).toHaveLength(n); A.sound.pause(false); expect(c.state).toBe('running'); doc.hidden = true; doc.dispatchEvent(new Event('visibilitychange')); expect(c.state).toBe('suspended'); });
  it('wakes after an iOS interruption, and replaces a context that will not wake', async () => {
    A.sound.unlock(); const c = made[0]; c.state = 'interrupted'; c.onstatechange(); A.sound.unlock(); expect(c.state).toBe('running');
    c.state = 'interrupted'; c.deaf = true; c.onstatechange(); for (let i = 0; i < 2; i++) { A.sound.unlock(); await vi.advanceTimersByTimeAsync(1000); } A.sound.unlock(); expect(made).toHaveLength(2); expect(c.state).toBe('closed'); expect(made[1].state).toBe('running');
  });
  it('keeps the band in time through a stall, without a burst of late notes', async () => {
    const { createEngine } = await import('../game/audio/engine.js'), fake = { get: () => ({ duration: 0.3 }), want: (k, f) => f?.(), keep() {}, bytes: () => 0 }, c = new FakeContext(), e = createEngine(c, fake), run = (to, dt) => { while (c.currentTime < to) { c.currentTime += dt; e.pump(0.3); } };
    e.music({ theme: 'pool', tension: 0.7, scene: 'play' }); const zero = e.T.at, bar = e.T.len; run(6, 0.04); c.currentTime += 7.3; const n = c.sources.length; e.pump(0.3); expect(c.sources.length - n).toBeLessThan(16); for (const s of c.sources.slice(n)) if (s.t != null) expect(s.t).toBeGreaterThanOrEqual(c.currentTime - 0.001);
    const off = ((e.T.at - zero) / bar) % 1; expect(Math.min(off, 1 - off)).toBeLessThan(1e-6); run(c.currentTime + 60, 0.5); const o2 = ((e.T.at - zero) / bar) % 1; expect(Math.min(o2, 1 - o2)).toBeLessThan(1e-6);
  });
  it('changes theme on a bar line and pays off a win even if nobody asks', async () => {
    const { createEngine } = await import('../game/audio/engine.js'), fake = { get: () => ({ duration: 0.3 }), want: (k, f) => f?.(), keep() {}, bytes: () => 0 }, c = new FakeContext(), e = createEngine(c, fake), run = (s) => { const to = c.currentTime + s; while (c.currentTime < to) { c.currentTime += 0.04; e.pump(0.3); } };
    e.music({ theme: 'pool', tension: 0.4, scene: 'play' }); run(1); const line = e.T.at + e.T.len; e.music({ theme: 'beach' }); expect(e.stats().theme).toBe('pool'); run(3); expect(e.stats().theme).toBe('beach'); expect(Math.abs(((e.T.at - line) / e.T.len) % 1)).toBeLessThan(1e-6);
    e.music({ scene: 'suspense' }); run(1.5); expect(e.stats().scene).toBe('suspense'); e.music({ scene: 'win' }); run(1); expect(e.stats().scene).toBe('suspense'); run(2); expect(e.stats().scene).toBe('win'); e.music({ scene: 'play' }); run(4); expect(e.stats().scene).toBe('play');
    e.fx('win'); expect(e.stats().scene).toBe('win'); e.music({ scene: 'win' }); run(3); expect(e.stats().scene).toBe('win');
  });
});
