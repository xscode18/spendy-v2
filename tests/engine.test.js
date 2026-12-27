import { describe, expect, it, beforeEach, vi } from 'vitest';
import * as THREE from 'three';
import { createMeter } from '../game/world/meter.js';
import { TIERS, ORDER, rate, recall, remember } from '../game/world/tiers.js';
import { throwDie, dieTurn, topFace } from '../game/physics.js';
import { TRAY } from '../game/world/common.js';

let store; beforeEach(() => { store = {}; vi.stubGlobal('localStorage', { getItem: (k) => store[k] ?? null, setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } }); });
// A pretend phone. `cost` is how long the chip needs for the current picture; the display shows a frame
// at the next multiple of `beat`, and `cap` is the fastest it is allowed to go.
const WEIGHT = { low: 0.35, medium: 0.6, high: 1, ultra: 1.5 };
function phone({ tier = 'high', power = 10, beat = 16.67, cap = 0, cpu = 2, timer = false, jitter = 0.4, prefs = {}, rests = true }) {
  let r = 7; const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647 - 0.5; };
  const w = { tier, ratio: TIERS[tier].ratio, gpuMs: NaN, sets: 0, setTier(t) { w.tier = t; w.ratio = TIERS[t].ratio; w.sets++; }, setRatio(v) { w.ratio = v; w.sets++; }, ...(rests ? { rest(v) { w.idle = v; w.asked = (w.asked || 0) + +v; } } : {}) }, m = createMeter(w, prefs);
  const run = (seconds, o = {}) => { let t = 0; while (t < seconds * 1000) { const p = o.power ?? power, js = o.cpu ?? cpu, cost = w.idle ? 0 : p * WEIGHT[w.tier] * (0.25 + 0.75 * (w.ratio / 2) ** 2), c = o.cap ?? cap, gap = Math.max(c, Math.ceil(Math.max(cost, js) / beat - 0.02) * beat) + rnd() * jitter * 2; if (timer) w.gpuMs = cost; m.frame(gap, js); t += gap; } };
  return { w, m, run };
}

describe('adaptive quality', () => {
  it('leaves a phone that keeps up alone', () => { const p = phone({ power: 12 }); p.run(60); expect([p.w.tier, p.w.ratio]).toEqual(['high', 2]); expect(p.w.sets).toBe(0); });
  it('does not take a 30 fps cap for a slow phone', () => { const p = phone({ power: 8, cap: 33.3 }); p.run(60); expect([p.w.tier, p.w.ratio]).toEqual(['high', 2]); expect(p.m.capped).toBe(true); expect(p.w.sets).toBeLessThanOrEqual(2); });
  it('sees the cap without touching the picture when the chip timer is there', () => { const p = phone({ power: 8, cap: 33.3, timer: true }); p.run(60); expect(p.w.sets).toBe(0); expect(p.m.capped).toBe(true); });
  it('handles a cap that comes and goes', () => { const p = phone({ power: 10 }); p.run(8); p.run(30, { cap: 33.3 }); p.run(20); p.run(30, { cap: 33.3 }); expect([p.w.tier, p.w.ratio]).toEqual(['high', 2]); });
  it('still reacts when a capped phone also becomes slow', () => { const p = phone({ power: 8, cap: 33.3 }); p.run(20); p.run(40, { power: 70 }); expect(p.w.tier === 'high' && p.w.ratio === 2).toBe(false); });
  it('steps down in small steps until it is smooth, then stops', () => { const p = phone({ power: 26 }); p.run(60); const at = [p.w.tier, p.w.ratio], sets = p.w.sets; expect(p.w.ratio < 2 || p.w.tier !== 'high').toBe(true); expect(p.m.fps).toBeGreaterThan(55); p.run(60); expect([p.w.tier, p.w.ratio]).toEqual(at); expect(p.w.sets).toBe(sets); for (const [, t] of p.m.log) expect(ORDER.indexOf(t)).toBeGreaterThanOrEqual(1); });
  it('reaches the lowest level on a very slow phone and stays there', () => { const p = phone({ power: 200 }); p.run(120); expect(p.w.tier).toBe('low'); expect(p.w.ratio).toBeLessThanOrEqual(1.25); const s = p.w.sets; p.run(60); expect(p.w.sets - s).toBeLessThan(3); });
  it('moves up once when there is room', () => { const p = phone({ tier: 'medium', power: 6, timer: true, cpu: 1.5 }); p.run(90); expect(p.w.tier).toBe('high'); p.run(90); expect(p.w.tier).toBe('high'); expect(p.w.sets).toBeLessThanOrEqual(2); });
  it('goes back if moving up was too much, and does not try again', () => { const p = phone({ tier: 'medium', power: 24, cpu: 1.5 }); p.run(180); expect(p.w.tier).toBe('medium'); expect(p.m.log.filter(([w]) => w === 'room to spare').length).toBe(1); });
  // On a 60 Hz screen a slow phone sits on exact steps of 33 or 50 ms, just like a capped display.
  for (const rests of [true, false]) for (const timer of [false, true]) it(`finds 60 fps on every slow phone (${rests ? 'by resting' : 'by a cheap picture'}${timer ? ', chip timer' : ''})`, () => { for (const power of [18, 22, 25, 28, 30, 33, 36, 40, 45, 50, 60, 75, 100]) { const p = phone({ power, rests, timer }); p.run(90); expect(p.m.fps, `${power} ms`).toBeGreaterThan(55); expect(p.m.capped).toBe(false); } });
  it('helps a phone slower than four frames a second', () => { const p = phone({ power: 300 }); p.run(40); expect(p.w.tier).toBe('low'); });
  it('gives the picture back after a slow spell', () => { const p = phone({ power: 8 }); p.run(20); p.run(80, { power: 50 }); expect(p.w.tier === 'high' && p.w.ratio === 2).toBe(false); p.run(420); expect([p.w.tier, p.w.ratio]).toEqual(['high', 2]); expect(recall()).toBe('high'); });
  it('leaves the picture alone when our own script is the slow part', () => { for (const rests of [true, false]) { const p = phone({ power: 8, rests }); p.run(20); p.run(40, { cpu: 24 }); expect([p.w.tier, p.w.ratio]).toEqual(['high', 2]); p.run(60); expect([p.w.tier, p.w.ratio]).toEqual(['high', 2]); } });
  it('asks again now and then whether the display is still the limit', () => { const p = phone({ power: 8, cap: 33.3 }); p.run(400); expect(p.w.asked).toBeGreaterThan(1); expect(p.w.asked).toBeLessThan(6); expect(p.w.sets).toBe(0); });
  it('takes both a capped display and a slow phone into account', () => { const p = phone({ power: 60, cap: 33.3 }); p.run(120); expect(p.m.fps).toBeGreaterThan(29); expect(p.w.tier).not.toBe('low'); });
  it('does not take the picture down for nothing on a capped phone with a chip timer', () => { for (const power of [36, 45, 52]) { const p = phone({ power, cap: 33.3, timer: true }); p.run(600); expect(p.m.fps, `${power} ms`).toBeGreaterThan(29); expect(p.w.tier, `${power} ms`).not.toBe('low'); expect(p.m.capped).toBe(true); } });
  it('moves an iPhone up from Medium although it cannot see the chip', () => { const p = phone({ tier: 'medium', power: 6, cpu: 5.5 }); p.run(60); expect(p.w.tier).toBe('high'); });
  it('never changes a level the player chose', () => { const p = phone({ power: 200, prefs: { tier: 'high' } }); p.run(60); expect(p.w.sets).toBe(0); });
  it('ignores a pause in the background', () => { const p = phone({ power: 8 }); for (let i = 0; i < 300; i++) p.m.frame(i % 40 ? 16.7 : 900, 2); expect(p.w.sets).toBe(0); });
  it('remembers what it settled on for a week', () => { remember('medium'); expect(recall()).toBe('medium'); store.sendy_auto = JSON.stringify({ tier: 'medium', at: Date.now() - 8 * 864e5 }); expect(recall()).toBe(null); store.sendy_auto = '{bad'; expect(recall()).toBe(null); });
  it('starts known chips at a sensible level', () => { expect(rate('Adreno (TM) 750')).toBe('high'); expect(rate('Adreno (TM) 640')).toBe('medium'); expect(rate('Adreno (TM) 506')).toBe('low'); expect(rate('Mali-G57')).toBe('low'); expect(rate('Mali-G610')).toBe('medium'); expect(rate('Mali-G715')).toBe('high'); expect(rate('Apple GPU', { cores: 6 })).toBe('high'); expect(rate('Google SwiftShader')).toBe('low'); for (const [s, t] of [['390x844', 'high'], ['402x874', 'high'], ['430x932', 'high'], ['375x812', 'medium'], ['414x896', 'medium']]) expect(rate('Apple GPU', { cores: 4, iphone: s }), s).toBe(t); });
});

describe('the die', () => {
  it('shows the number the game decided, in 1,000 simulated throws', () => {
    let s = 12345; const real = Math.random; Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    try {
      const outer = new THREE.Quaternion(), seen = [0, 0, 0, 0, 0, 0, 0];
      for (let i = 0; i < 1000; i++) {
        const n = 1 + (i % 6), aim = i % 4 ? { x: Math.random() * 2 - 1, z: Math.random() } : undefined, r = throwDie(TRAY, aim), f = r.frames[r.frames.length - 1]; outer.set(f[3], f[4], f[5], f[6]);
        expect(topFace(outer, dieTurn(n, r.up))).toBe(n); seen[n]++;
        // and it lies flat, inside the tray
        const up = r.up.clone().applyQuaternion(outer); expect(up.y).toBeGreaterThan(0.999); expect(f[0]).toBeGreaterThan(TRAY.x0); expect(f[0]).toBeLessThan(TRAY.x1); expect(f[2]).toBeGreaterThan(TRAY.z0); expect(f[2]).toBeLessThan(TRAY.z1);
      }
      expect(Math.min(...seen.slice(1))).toBeGreaterThan(160);
    } finally { Math.random = real; }
  });
});
