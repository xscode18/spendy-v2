// Bugs that testers found once. Each stays here so that it cannot come back unseen.
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { dice, fakeWorld, oldSave } from './driver.js';
import { launch } from './features.helpers.js';
vi.mock('../game/world.js', () => ({ createWorld: () => fakeWorld() }));
import { COLORS, deep, light, pale } from '../game/features/catalog.js';
import { chars, cleanPrefs, line, loadGame } from '../game/features/saves.js';
import { HERO, heroFrame } from '../game/features/share.js';
import { roundOver } from '../game/features/stats.js';
import { createCamera } from '../game/world/camera.js';
import { SHELF_Y, SHELF_Z } from '../game/world/common.js';

let d; afterEach(() => { d?.done(); d = null; });
const G = 'sendy_v3', FLAGS = '🇺🇸🇲🇽🇨🇦', FAMILY = '👨‍👩‍👧‍👦';
const open = async (save, store = {}) => { d = await launch({ [G]: save, ...store }); await d.resume(); return d; };
const focus = () => d.w.document.activeElement, key = (k, el = focus()) => el.dispatchEvent(new d.w.KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));

describe('winner picture', () => {
  // Five letters about as wide as the real ones, and the picture's own shape.
  const letters = [-2.3, -1.15, 0, 1.15, 2.3].map((x) => ({ home: new THREE.Vector3(x, 0, 0), w: 1.12 })), cam = createCamera({ cups: new Map() }); cam.size(940, 1130); cam.setSafe(26, 60);
  for (let i = 0; i < 5; i++) it(`holds the whole name and the whole winner on letter ${i + 1}`, () => {
    const top = new THREE.Vector3(letters[i].home.x, SHELF_Y + 1.38, SHELF_Z - 0.1); cam.setFree(cam.fit(heroFrame(letters, top), HERO.pitch, HERO.yaw, HERO.side, HERO.align)); cam.snap(); cam.step(0, 0); cam.camera.updateMatrixWorld();
    const inside = (x, y, z) => { const p = new THREE.Vector3(x, y, z).project(cam.camera); expect(Math.abs(p.x)).toBeLessThan(1); expect(Math.abs(p.y)).toBeLessThan(1); };
    for (const s of [-1, 1]) { for (const y of [0, 1.38]) for (const z of [-0.3, 0.2]) inside(s * (2.3 + 0.56), SHELF_Y + y, SHELF_Z + z); for (const y of [0, 2.2]) inside(top.x + s * 0.8, top.y + y, top.z); }
  });
});

describe('picture beside a side panel', () => {
  it('moves over by whole pixels without being squeezed, and comes back', () => {
    const cam = createCamera({ cups: new Map() }), x = () => { cam.camera.updateMatrixWorld(); return [0, 1].map((v) => ((new THREE.Vector3(v, 0, 0).project(cam.camera).x + 1) / 2) * 844); };
    cam.size(844, 390); cam.setFree({ p: new THREE.Vector3(0, 0, 10), t: new THREE.Vector3() }); cam.snap(); cam.step(0, 0); const a = x(); cam.setShift(194, true); const b = x(); expect(b[0]).toBeCloseTo(a[0] - 194, 3); expect(b[1] - b[0]).toBeCloseTo(a[1] - a[0], 3);
    cam.setShift(0); expect(x()[0]).toBeCloseTo(b[0], 3); for (let i = 0; i < 120; i++) cam.step(1 / 60, i / 60); expect(x()[0]).toBeCloseTo(a[0], 3); expect(cam.shift).toBe(0);
  });
});

describe('screen reader', () => {
  const listen = () => { const said = [], el = d.$('.s-sr'); new d.w.MutationObserver(() => { if (said.at(-1) !== el.textContent) said.push(el.textContent); }).observe(el, { childList: true, characterData: true, subtree: true }); return said; };
  it('says what was rolled and where it led, before the card', async () => {
    await open(oldSave([2, 9])); await d.until(d.canRoll); const said = listen(); dice.push(1); await d.press(/^Roll$/); await d.until(d.card); await d.run(1, 0); expect(said[0]).toBe('Player0 rolled 1. Now on tile 3.'); expect(said[1]).toMatch(/^Boost/);
    d.$('#sendy-go').click(); await d.until(() => /^2 sips/.test(d.card() || '')); await d.run(1, 0); expect(said[2]).toBe('Player0 jumps ahead to tile 6.'); expect(said[3]).toMatch(/^2 sips/);
  });
  it('explains a bounce off Win', async () => { await open(oldSave([33, 9])); await d.until(d.canRoll); const said = listen(); dice.push(3); await d.press(/^Roll$/); await d.until(d.card); await d.run(1, 0); expect(said).toContain('Player0 rolled 3. Too far, so back to tile 32.'); });
  it('says who stands where after a swap', async () => { await open(oldSave([23, 5], { pending: true })); await d.until(d.card); const said = listen(); d.btn(/Player1/).click(); await d.until(d.canRoll); expect(said).toContain('Player0 is now on tile 5, Player1 on tile 23.'); });
});

describe('less motion', () => {
  it('follows the phone unless someone chose otherwise', () => {
    expect(cleanPrefs({ shake: true }, true).shake).toBe(false); expect(cleanPrefs({}, true).shake).toBe(false); expect(cleanPrefs({ shake: true }, false).shake).toBe(true);
    expect(cleanPrefs({ shake: false }, false).shake).toBe(false); expect(cleanPrefs({ shake: true, shakeSet: true }, true).shake).toBe(true);
  });
  it('does not turn the default into a choice when something else is saved', async () => {
    d = await launch(); d.g.prefs.music = 0.2; d.$('[aria-label=Settings]').click(); d.g.theme('beach'); expect(d.get('sendy_prefs').shake).toBeUndefined();
    d.btn(/^Camera shake/).click(); expect(d.get('sendy_prefs')).toMatchObject({ shake: false, shakeSet: true }); d.btn(/^Camera shake/).click(); expect(d.get('sendy_prefs').shake).toBeUndefined();
  });
});

describe('names and letters', () => {
  it('keeps combined emoji whole', () => { expect(chars(`${FLAGS}a`)).toEqual(['🇺🇸', '🇲🇽', '🇨🇦', 'a']); expect(chars(`${FAMILY}Fam`)[0]).toBe(FAMILY); expect(line(FLAGS, 2)).toBe('🇺🇸🇲🇽'); expect(line('Zoë Ñandú', 24)).toBe('Zoë Ñandú'); });
  it('puts the whole flag on the cup, also in a game saved before', async () => {
    d = await launch({}, { players: [FLAGS, `${FAMILY}Fam`, 'zed', 'Zoe'] }); expect(d.g.S.players.map((p) => p.tag)).toEqual(['🇺🇸', FAMILY, 'Z', 'Zo']);
    const s = oldSave([3, 4, 5]); Object.assign(s.players[0], { name: FLAGS, tag: [...FLAGS][0] }); Object.assign(s.players[1], { name: FAMILY, tag: [...FAMILY][0] }); expect(loadGame(s).players.map((p) => p.tag)).toEqual(['🇺🇸', FAMILY, 'C']);
  });
  it('can be read on every dot', () => { const cream = light('#fff6e6'), navy = light('#0b1a47'), ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); for (const c of COLORS) expect(ratio(light(deep(c)), pale(c) ? navy : cream), c).toBeGreaterThan(pale(c) ? 4.5 : 6); });
});

describe('lobby and menu', () => {
  it('lists achievements, earned ones first', async () => { d = await launch({ sendy_badges: { got: ['dry', 'first'] } }); d.g.ui.menu(d.g.S, d.g.prefs, null, { badges: d.g.badges.list }); const li = d.$$('.s-badges li'); expect(li).toHaveLength(12); expect(li.filter((l) => l.classList.contains('got'))).toEqual(li.slice(0, 2)); expect(d.text('.s-badges')).toContain('Clear heads'); });
  it('moves focus into the cup editor and back out with Escape', async () => {
    d = await launch({}, { players: ['Maya', 'Bo'] }); d.$('.s-tag').click(); expect(d.$('.s-dock .s-edit').contains(focus())).toBe(true); key('Escape'); expect(d.$('.s-dock .s-edit')).toBeNull(); expect(focus().getAttribute('aria-label')).toBe('Maya. Edit cup');
  });
  it('closes the setting picker with Escape, but only the menu when that is on top', async () => {
    d = await launch(); d.$('.s-where').click(); expect(d.$('.s-dock .s-places').contains(focus())).toBe(true); d.btn(/^Settings$/).click(); key('Escape'); expect(d.g.ui.menuOpen).toBe(false); expect(d.$('.s-dock .s-places')).toBeTruthy();
    key('Escape', d.w.document.body); expect(d.$('.s-dock .s-places')).toBeNull(); expect(focus().className).toBe('s-where');
  });
});

describe('choosing a setting without a connection', () => {
  const tap = async (box, id) => { d.$(`${box} [data-id=${id}]`).click(); await d.run(2, 0.01); }, ticks = (box) => d.$$(`${box} .s-post[aria-checked=true]`).map((b) => b.dataset.id);
  it('takes the tick back, and the same card works once the phone is online', async () => {
    d = await launch(); d.g.world.theme = 'pool'; let online = false; vi.spyOn(d.w.navigator, 'onLine', 'get').mockImplementation(() => online); d.w.sendyPlace = vi.fn(async () => false); const DOCK = '.s-dock .s-places', MENU = '.s-modal';
    for (const [show, box] of [[() => d.$('.s-where').click(), DOCK], [() => d.btn(/^Settings$/).click(), MENU]]) {
      show(); const note = d.text(`${DOCK} .s-note`); await tap(box, 'cabin'); expect(ticks(box)).toEqual(['pool']); expect(d.text(`${DOCK} .s-note`)).toBe(note); expect(focus().dataset.id).toBe('pool'); expect(d.text('.s-toast')).toMatch(/online/); expect(d.g.prefs.theme).toBe('pool');
      await tap(box, 'cabin'); expect(d.w.sendyPlace).toHaveBeenCalledTimes(2); d.w.sendyPlace.mockClear();
    }
    online = true; await tap(MENU, 'cabin'); expect(ticks(MENU)).toEqual(['cabin']); expect(ticks(DOCK)).toEqual(['cabin']); expect(d.get('sendy_prefs').theme).toBe('cabin');
  });
});

describe('coming from behind', () => {
  // One list of rolls for each round. Every card on the way is skipped.
  const play = async (pos, rounds) => {
    await open(oldSave(pos)); const ready = () => d.canRoll() || d.over() || !!d.card();
    for (const n of rounds.flat()) { while (await d.until(ready), !d.canRoll()) { (d.btn(/^Skip this one$/) || d.$('#sendy-go')).click(); await d.run(1); } dice.push(n); await d.press(/^Roll$/); } await d.until(d.over); await d.run(4);
  };
  const award = () => d.g.over.awards.find((a) => a.id === 'comeback')?.player.name;
  it('does not count people who just have not rolled yet', async () => { await play([28, 28, 28], [[1, 1, 1], [1, 1, 5]]); expect(d.g.over.winner.name).toBe('Player2'); expect(award()).toBeUndefined(); expect(d.get('sendy_badges').got).not.toContain('comeback'); });
  it('still counts someone who really was last', async () => { await play([30, 30, 27], [[1, 1, 1], [1, 1, 6]]); expect(d.g.over.winner.name).toBe('Player2'); expect(award()).toBe('Player2'); expect(d.get('sendy_badges').got).toContain('comeback'); });
  it('knows when a round is over', () => {
    const t = (...r) => r.map((rolls) => ({ rolls })); expect(roundOver(t(1, 0, 0), 1)).toBe(false); expect(roundOver(t(1, 1, 1), 0)).toBe(true);
    expect(roundOver(t(0, 1, 1), 0)).toBe(false); expect(roundOver(t(1, 1, 1), 1)).toBe(true); // a rematch opened by the second player
    expect(roundOver(t(5, 5, 1), 0)).toBe(true); // a latecomer
  });
});

describe('taking the game off the page', () => {
  it('stops an achievement that was still waiting', async () => {
    d = await launch(); d.root.classList.add('s-cine'); const end = d.g.ui.unlock({ title: 'Say cheese' }); d.root.classList.remove('s-cine'); d.done(); await expect(end).resolves.toBeUndefined();
  });
});
