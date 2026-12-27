// Where things stand on short screens: the win panel and the name behind it, the ground behind a tall lobby, the
// count beside a full tile, and a row of names that has scrolled.
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { dice, fakeWorld, oldSave } from './driver.js';
import { blankContext, launch } from './features.helpers.js';
vi.mock('../game/world.js', () => ({ createWorld: () => fakeWorld() }));
import { FRONT, PX, FLOOR_Y, tilePos } from '../game/world/common.js';
import { createCamera } from '../game/world/camera.js';
import { createSeats } from '../game/world/seats.js';

let d; afterEach(() => { d?.done(); d = null; vi.unstubAllGlobals(); });
// Gives elements a height, which jsdom does not do. `tall(panel)` is how high the win panel is with the classes it has.
function heights(high, tall) {
  const P = d.w.HTMLElement.prototype; Object.defineProperty(P, 'offsetHeight', { configurable: true, get() { return this.classList.contains('s-win') || this.classList.contains('s-dock') ? tall(d.$('.s-win') || this) : 0; } });
  Object.defineProperty(d.root, 'clientHeight', { configurable: true, get: () => high });
}
const win = async (high, sizes) => {
  d = await launch({ sendy_v3: oldSave([33, 9, 4, 2, 1]) }); heights(high, (p) => sizes[p.classList.contains('s-least') ? 3 : p.classList.contains('s-tight') ? 2 : p.classList.contains('s-snug') ? 1 : 0]);
  await d.resume(); await d.until(d.canRoll); dice.push(1); await d.press(/^Roll$/); await d.until(d.over); return ['s-snug', 's-tight', 's-least'].filter((c) => d.$('.s-win').classList.contains(c));
};

describe('win panel', () => {
  it('keeps its full size where there is room', async () => { expect(await win(844, [517, 430, 390])).toEqual([]); });
  it('gives up as much as the name behind it needs, and no more', async () => { expect(await win(667, [517, 440, 390])).toEqual(['s-snug']); });
  it('gives up more on the smallest phones', async () => { expect(await win(568, [517, 390, 350, 340])).toEqual(['s-snug', 's-tight']); });
  it('shortens names only when nothing else helps', async () => { expect(await win(568, [640, 540, 436, 390])).toEqual(['s-snug', 's-tight', 's-least']); });
  it('says who rolls first in the list too, because the line about it can be gone', async () => { await win(568, [517, 432, 385]); expect([...d.$$('.s-rest li')].map((x) => /rolls first/.test(x.textContent))).toEqual([false, true]); });
});

describe('row of names in the lobby', () => {
  it('fades on the left once it has scrolled', async () => {
    d = await launch({}, { players: ['Maya', 'Jordan', 'Theo', 'Priya', 'Sam'] }); const row = d.$('.s-players'), at = (x) => { row.scrollLeft = x; row.dispatchEvent(new d.w.Event('scroll')); return row.classList.contains('from'); };
    Object.defineProperty(row, 'scrollWidth', { value: 700 }); Object.defineProperty(row, 'clientWidth', { value: 330 }); expect(at(0)).toBe(false); expect(at(200)).toBe(true); expect(at(0)).toBe(false);
  });
});

describe('ground', () => {
  it('reaches down to the foot of the picture, however tall the panel in front of it', () => {
    const cam = createCamera({ cups: new Map() }), p = new THREE.Vector3(); let far = 0;
    for (const w of [320, 360, 375, 390, 430]) for (const h of [568, 640, 667, 740, 844, 932]) for (let bottom = 300; bottom < h; bottom += 30) {
      cam.size(w, h); cam.setSafe(18, bottom); cam.look('lobby'); cam.snap(); cam.step(0, 0); cam.camera.updateMatrixWorld(); const eye = cam.camera.position;
      for (const x of [-1, 1]) { p.set(x, -1, 0.5).unproject(cam.camera).sub(eye); far = Math.max(far, eye.z + (p.z * (FLOOR_Y - eye.y)) / p.y); }
    }
    expect(far).toBeGreaterThan(38); expect(far).toBeLessThan(FRONT); // 38: further than the floor used to reach
  });
});

describe('count beside a full tile', () => {
  it('hangs over the gap between two tiles, never over a word', () => {
    vi.stubGlobal('document', { createElement: () => ({ getContext: blankContext }) });
    for (const tile of [0, 5, 12, 24, 33]) {
      const cups = new Map(), stairs = { tiles: Array.from({ length: 35 }, () => ({ off: 0 })) }; for (let i = 0; i < 16; i++) cups.set(`p${i}`, { id: `p${i}`, tile, sat: null, root: new THREE.Object3D() });
      const seats = createSeats({ scene: new THREE.Scene(), cups, stairs, turn: () => 'p0', ctx: {} }), t = tilePos(tile); for (const c of cups.values()) seats.home(c, new THREE.Vector3()); seats.step(false, new THREE.PerspectiveCamera());
      const b = seats.badges.filter((x) => x.visible); expect(b.length).toBe(1); expect(t.x - b[0].position.x).toBeCloseTo(PX / 2); expect(b[0].position.z).toBeGreaterThan(t.z + 0.5);
    }
  });
});
