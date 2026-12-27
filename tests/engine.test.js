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
function phone({ tier = 'high', power = 10, beat = 16.67, cap = 0, cpu = 2, timer = false, jitter = 0.4, prefs = {} }) {
  let r = 7; const rnd = () => { r = (r * 16807) % 2147483647; return r / 2147483647 - 0.5; };
  const w = { tier, ratio: TIERS[tier].ratio, gpuMs: NaN, sets: 0, setTier(t) { w.tier = t; w.ratio = TIERS[t].ratio; w.sets++; }, setRatio(v) { w.ratio = v; w.sets++; } }, m = createMeter(w, prefs);
  const run = (seconds, o = {}) => { let t = 0; while (t < seconds * 1000) { const p = o.power ?? power, cost = p * WEIGHT[w.tier] * (w.ratio / 2) ** 2, c = o.cap ?? cap, gap = Math.max(c, Math.ceil(Math.max(cost, cpu) / beat - 0.02) * beat) + rnd() * jitter * 2; if (timer) w.gpuMs = cost; m.frame(gap, cpu); t += gap; } };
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
  it('never changes a level the player chose', () => { const p = phone({ power: 200, prefs: { tier: 'high' } }); p.run(60); expect(p.w.sets).toBe(0); });
  it('ignores a pause in the background', () => { const p = phone({ power: 8 }); for (let i = 0; i < 300; i++) p.m.frame(i % 40 ? 16.7 : 900, 2); expect(p.w.sets).toBe(0); });
  it('remembers what it settled on for a week', () => { remember('medium'); expect(recall()).toBe('medium'); store.sendy_auto = JSON.stringify({ tier: 'medium', at: Date.now() - 8 * 864e5 }); expect(recall()).toBe(null); store.sendy_auto = '{bad'; expect(recall()).toBe(null); });
  it('starts known chips at a sensible level', () => { expect(rate('Adreno (TM) 750')).toBe('high'); expect(rate('Adreno (TM) 640')).toBe('medium'); expect(rate('Adreno (TM) 506')).toBe('low'); expect(rate('Mali-G57')).toBe('low'); expect(rate('Mali-G610')).toBe('medium'); expect(rate('Mali-G715')).toBe('high'); expect(rate('Apple GPU', { cores: 6 })).toBe('high'); expect(rate('Google SwiftShader')).toBe('low'); });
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
