// Things the checklist found missing: a heartbeat in the hand, tilt on iPhones, a water round where cups meet, name plates that
// stay in the picture, and No booze cards without a drop of beer.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { calls, dice, fakeWorld, oldSave } from './driver.js';
import { blankContext, launch } from './features.helpers.js';
vi.mock('../game/world.js', () => ({ createWorld: () => fakeWorld() }));
vi.mock('../game/textures.js', async (real) => ({ ...(await real()), normalMap: () => ({ dispose() {} }) }));
import { TILES } from '../game/board.js';
import { PATTERNS, scaled } from '../game/audio/haptics.js';
import { cleanPrefs } from '../game/features/saves.js';
import { cardSet } from '../game/world/cardart.js';
import { pull } from '../game/world/common.js';

let d; afterEach(() => { d?.done(); d = null; });
const open = async (save, store = {}) => { d = await launch({ sendy_v3: save, ...store }); return d; };

describe('heartbeat in the hand', () => {
  const felt = async (pos) => { await open(oldSave(pos)); const v = (navigator.vibrate = vi.fn(() => true)), beat = JSON.stringify(scaled(PATTERNS.heart, 0.8)); await d.resume(); await d.until(d.canRoll); return () => v.mock.calls.filter(([p]) => JSON.stringify(p) === beat).length; };
  it('beats three times within six tiles of Win, then lets go', async () => { const n = await felt([28, 4]); await d.run(20, 0.25); expect(n()).toBe(3); });
  it('stops as soon as the die is thrown', async () => { const n = await felt([28, 4]); expect(n()).toBe(1); dice.push(1); await d.press(/^Roll$/); await d.until(d.card); await d.run(8); expect(n()).toBe(1); });
  it('keeps quiet further down', async () => { const n = await felt([27, 4]); await d.run(20, 0.25); expect(n()).toBe(0); });
});

describe('tilting cards on an iPhone', () => {
  const phone = (answer) => { const ask = vi.fn(async () => answer); d.w.DeviceOrientationEvent = { requestPermission: ask }; return ask; }, knob = () => d.btn(/^Tilt cards with the phone/), settings = async () => { await d.press(/^Settings$/); };
  it('has no switch where the phone sends its tilt unasked', async () => { d = await launch(); d.w.DeviceOrientationEvent = {}; await settings(); expect(knob()).toBeUndefined(); expect(d.btn(/^Camera shake/)).toBeTruthy(); });
  it('asks when it is switched on, and remembers', async () => { d = await launch(); const ask = phone('granted'); await settings(); expect(knob().getAttribute('aria-checked')).toBe('false'); expect(ask).not.toHaveBeenCalled(); await d.press(/^Tilt cards/); expect(ask).toHaveBeenCalledTimes(1); await d.run(2, 0.1); expect(knob().getAttribute('aria-checked')).toBe('true'); expect(d.get('sendy_prefs').tilt).toBe(true); });
  it('goes back to off when the phone says no', async () => { d = await launch(); phone('denied'); await settings(); await d.press(/^Tilt cards/); await d.run(2, 0.1); expect(knob().getAttribute('aria-checked')).toBe('false'); expect(d.get('sendy_prefs').tilt).toBe(false); });
  it('asks again on the way into a game, once, and only whoever switched it on', async () => {
    await open(oldSave([2, 9]), { sendy_prefs: { tilt: true } }); let ask = phone('granted'); await d.resume(); await d.until(d.canRoll); expect(ask).toHaveBeenCalledTimes(1); d.done();
    await open(oldSave([2, 9])); ask = phone('granted'); await d.resume(); await d.until(d.canRoll); expect(ask).not.toHaveBeenCalled(); expect(cleanPrefs({ tilt: 'yes' }).tilt).toBe(false);
  });
});

describe('water round', () => {
  it('brings all cups together once the card is gone', async () => {
    await open(oldSave([2, 9], { water: true, round: 5, v: 4 })); await d.resume(); await d.until(d.card); expect(calls.some(([k]) => k === 'cheers')).toBe(false); calls.length = 0; d.$('#sendy-go').click(); await d.until(d.canRoll);
    const names = calls.map(([k]) => k); expect(calls.find(([k]) => k === 'cheers')).toEqual(['cheers', 'water']); expect(names.indexOf('hideCard')).toBeLessThan(names.indexOf('cheers')); expect(d.g.S.water).toBe(false); expect(d.g.S.turn).toBe(0);
  });
});

describe('name plates', () => {
  it('stay where they are in the middle of the picture', () => { expect(pull(0, 0.2)).toBe(0); expect(pull(-0.7, 0.2)).toBe(0); });
  it('slide in just far enough at the side', () => { for (const x of [0.8, 0.9, -0.85]) { const y = x + pull(x, 0.2); expect(Math.abs(y) + 0.2).toBeCloseTo(0.975); expect(Math.sign(y)).toBe(Math.sign(x)); } });
  it('leave with a cup that is out of the picture', () => { expect(pull(1.6, 0.2)).toBeCloseTo(-0.16); });
});

describe('cards in No booze', () => {
  // Every colour that goes into a picture. The beer shades below are used for drinks only.
  const paint = (type, mode) => {
    const used = new Set(), note = (v) => { if (typeof v === 'string') used.add(v.toLowerCase()); }, surface = () => { const g = blankContext(); return new Proxy(g, { get: (t, k) => (/^create.*Gradient$/.test(String(k)) ? () => ({ addColorStop: (_, c) => note(c) }) : g[k]), set: (t, k, v) => { if (/Style$/.test(String(k))) note(v); g[k] = v; return true; } }); };
    const real = document.createElement.bind(document), spy = vi.spyOn(document, 'createElement').mockImplementation((t) => { const e = real(t); if (t === 'canvas') { const g = surface(); e.getContext = () => g; } return e; });
    try { const s = cardSet(type, mode, undefined, '#1b46c9'); for (let t = 0; t < 6; t += 0.5) s.pose(t); } finally { spy.mockRestore(); } return used;
  }, BEER = ['#f6a51d', '#e07f08', '#f79c14', '#d97208', '#ffc43c', '#ffd873', '#ffd86a', '#ffb52e', '#e88a10', '#c96206'];
  const types = [...new Set(TILES), 'water'].filter((t) => t !== 'win');
  it('pour no beer, on any card', async () => { d = await launch(); expect(BEER.filter((c) => paint('chug', 'full').has(c)).length).toBeGreaterThan(4); for (const t of types) expect([t, BEER.filter((c) => paint(t, 'dry').has(c))]).toEqual([t, []]); }, 60000);
  it('go back to beer when the mode does', async () => { d = await launch(); paint('social', 'dry'); expect(paint('social', 'full').has('#ffb52e')).toBe(true); }, 20000);
});
