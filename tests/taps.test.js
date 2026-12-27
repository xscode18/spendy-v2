// Double taps, refreshing after a win, and other slips of a busy thumb.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { dice, fakeWorld, oldSave } from './driver.js';
import { launch } from './features.helpers.js';
vi.mock('../game/world.js', () => ({ createWorld: () => fakeWorld() }));
import { loadGroup } from '../game/features/saves.js';

let d, now; afterEach(() => { d?.done(); d = null; vi.useRealTimers(); });
const G = 'sendy_v3', open = async (save, store = {}, opts) => { now = 1000; d = await launch({ [G]: save, ...store }, opts); d.g.ui.canvas.setPointerCapture = () => {}; if (save) { await d.resume(); await d.until(d.ready); } };
// One finger tap on whatever is under it, `gap` ms after the last one, always at the same spot unless told.
const tap = async (el, gap = 2000, x = 200, y = 700) => { now += gap; for (const type of ['pointerdown', 'pointerup', 'click']) { const e = new d.w.MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y }); Object.defineProperty(e, 'timeStamp', { value: now }); el.dispatchEvent(e); } await d.run(1, 0.02); };
const names = () => d.g.S.players.map((p) => p.name.replace('Player', '')).join('');
const menu = async () => { await tap(d.btn(/^Menu$/), 2000, 30, 30); };
const canvas = () => d.$('.s-canvas');

describe('a double tap counts once', () => {
  for (const gap of [60, 120, 300]) {
    it(`Start on Chug does not also press Stop (${gap} ms)`, async () => {
      await open(oldSave([20, 9], { pending: true })); await tap(d.btn(/^Start 10/)); await tap(d.btn(/^Stop$/), gap); expect(d.$('.s-count').hidden).toBe(false); expect(d.g.S.passed).toBe(false);
      await tap(d.btn(/^Stop$/), 700); expect(d.$('.s-count').hidden).toBe(true); expect(d.g.S.passed || d.g.S.turn === 1).toBe(true);
    });
    it(`removes one player, not two (${gap} ms)`, async () => {
      await open(oldSave([2, 9, 4, 7, 8])); await menu(); await tap(d.btn(/^Remove Player1 from/)); await tap(d.btn(/^Remove Player2 from/), gap); expect(names()).toBe('0234'); await tap(d.btn(/^Remove Player2 from/), 700); expect(names()).toBe('034');
    });
    it(`does not end the game (${gap} ms)`, async () => {
      await open(oldSave([2, 9])); await menu(); await tap(d.btn(/^End this game$/)); await tap(d.btn(/^Tap again to end/), gap); expect(d.g.phase).toBe('play'); expect(d.get(G)).toBeTruthy(); await tap(d.btn(/^Tap again to end/), 700); await d.run(4); expect(d.g.phase).toBe('lobby'); expect(d.raw(G)).toBeNull();
    });
    it(`closing photo mode does not roll, and opening it takes no photo (${gap} ms)`, async () => {
      await open(oldSave([2, 9])); await menu(); await tap(d.btn(/^Photo mode$/)); const flash = d.$('.s-flash'); await tap(d.btn(/^Take photo$/), gap); expect(flash.classList.contains('go')).toBe(false);
      await tap(d.btn(/^Close photo mode$/)); await tap(d.btn(/^Roll$/), gap); expect(d.g.S.pending).toBe(false); expect(d.g.S.players[0].rolls).toBe(3); expect(d.canRoll()).toBe(true); await tap(d.btn(/^Roll$/), 700); await d.until(d.ready); expect(d.g.S.players[0].rolls).toBe(4);
    });
  }
  it('does not reach the board behind a card', async () => {
    await open(oldSave([12, 9], { pending: true })); const pick = vi.fn(() => 7); d.g.world.pickTile = pick; await tap(d.btn(/^Ugh, go$/)); await tap(canvas(), 120); expect(pick).not.toHaveBeenCalled(); expect(d.g.clock.rate).toBe(1);
    await d.until(() => /^3 sips/.test(d.card() || '')); await d.press(/^Done$/); await d.until(d.canRoll); await tap(canvas()); expect(pick).toHaveBeenCalledTimes(1);
  });
  it('drops one house rule, one lobby player and leaves the menu open', async () => {
    await open(oldSave([2, 9], { rules: [{ by: 'A', text: 'One' }, { by: 'A', text: 'Two' }] })); await menu(); await tap(d.$('.s-modal'), 120, 30, 30); expect(d.g.ui.menuOpen).toBe(true); await tap(d.btn(/rule: One$/)); await tap(d.btn(/rule: Two$/), 120); expect(d.g.S.rules.map((r) => r.text)).toEqual(['Two']); d.done();
    await open(null, {}, { players: ['A', 'B', 'C'] }); await tap(d.btn(/^Remove B$/)); await tap(d.btn(/^Remove C$/), 120); expect(names()).toBe('AC');
  });
  it('the tap that skips a replay does not press what comes back', async () => {
    await open(oldSave([33, 5, 9])); dice.push(1); await d.press(/^Roll$/); await d.until(d.over); await d.run(2); const end = d.g.replay(); await d.run(1, 0.1); await tap(canvas()); await end; await tap(d.btn(/^Rematch$/), 120); expect(d.g.phase).toBe('win'); await tap(d.btn(/^Rematch$/), 700); expect(d.g.phase).toBe('play');
  });
  it('still lets one button be tapped fast, and another button right away', async () => {
    await open(oldSave([5, 9], { pending: true })); const b = d.btn(/^Suggest one$/), seen = new Set(); for (let i = 0; i < 4; i++) { await tap(b, 120); seen.add(d.$('#sendy-rule').value); } expect(seen.size).toBe(4); await tap(d.btn(/^Rule is set$/), 120, 200, 600); expect(d.g.S.rules).toHaveLength(1);
  });
});

describe('the group is remembered', () => {
  const win = async () => { await open(oldSave([33, 5, 9], { mode: 'easy' })); dice.push(1); await d.press(/^Roll$/); }, again = async () => { const store = Object.fromEntries(Object.keys(d.w.localStorage).map((k) => [k, d.raw(k)])); d.done(); d = await launch(store); };
  it('after a refresh on the win screen', async () => {
    await win(); await d.until(() => d.g.phase === 'win'); const was = d.g.S.players.map((p) => [p.name, p.color, p.tag]); await again(); expect(d.g.phase).toBe('lobby'); expect(d.btn(/^Continue/)).toBeUndefined(); expect(d.g.S).toMatchObject({ mode: 'easy' }); expect(d.g.S.players.map((p) => [p.name, p.color, 'P'])).toEqual(was.map(([n, c]) => [n, c, 'P'])); expect(d.g.S.players.every((p) => p.pos === 0 && p.rolls === 0)).toBe(true); expect(d.btn(/^Start with 3 players$/).disabled).toBe(false);
  });
  it('with later changes, on the win screen and in the lobby', async () => {
    await win(); await d.until(d.over); await d.press(/^Menu$/); await d.press(/^Remove Player1 from/); await again(); expect(names()).toBe('02'); await d.press(/^Remove Player0$/); await again(); expect(names()).toBe('2'); await d.press(/^Remove Player2$/); await again(); expect(names()).toBe(''); expect(d.raw('sendy_group')).toBeNull();
  });
  it('but never over a game that can be continued', async () => { await open(oldSave([4, 9]), { sendy_group: { at: Date.now(), mode: 'dry', players: [{ name: 'Old' }] } }); expect(names()).toBe('01'); expect(d.g.S.mode).toBe('full'); });
  it('only for the evening, and only if it makes sense', async () => {
    const t = 1e12, ok = { at: t, mode: 'dry', players: [{ name: ' Al ', color: '#2468F2' }, null, { name: 5 }, { name: 'Bo', color: 'red' }] }; expect(loadGroup(ok, t)).toEqual({ mode: 'dry', players: [{ name: 'Al', color: '#2468f2' }, { name: 'Bo', color: null }] }); expect(loadGroup(ok, t + 13 * 36e5)).toBeNull();
    for (const bad of [null, 7, [], {}, { at: 'x', players: [] }, { at: t, players: 'ab' }]) expect(loadGroup(bad, t)).toBeNull(); expect(loadGroup({ ...ok, mode: '__proto__' }, t).mode).toBe('full');
    d = await launch({ sendy_group: { at: Date.now(), players: [{ name: 'Al' }, { name: 'AL' }, { name: 'Bo' }] } }); expect(names()).toBe('AlBo');
  });
});

describe('interruptions', () => {
  it('saves a rematch that starts during a replay', async () => {
    await open(oldSave([33, 5, 9])); dice.push(1); await d.press(/^Roll$/); await d.until(d.over); await d.run(2); d.g.replay(); await d.run(1, 0.1); expect(d.g.phase).toBe('replay'); await d.press(/^Rematch$/); await d.until(d.canRoll); expect(d.get(G)).toMatchObject({ turn: 1, round: 1 }); expect(d.get(G).players.every((p) => p.pos === 0)).toBe(true);
  });
  it('an achievement waits for the card to be read, and makes way for the next one', async () => {
    await open(oldSave([14, 9], { pending: true })); vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] }); const shown = () => d.text('.s-plaques');
    d.g.ui.unlock({ title: 'First', note: 'a' }); await vi.advanceTimersByTimeAsync(5000); expect(shown()).toBe(''); await tap(d.btn(/^Next player$/)); await vi.advanceTimersByTimeAsync(700); expect(shown()).toContain('First');
    d.g.ui.choose({ title: 'x', text: 'y', go: 'Go' }); await vi.advanceTimersByTimeAsync(500); expect(shown()).toBe(''); await vi.advanceTimersByTimeAsync(5000); expect(shown()).toBe(''); d.g.ui.clearDock(); await vi.advanceTimersByTimeAsync(700); expect(shown()).toContain('First'); await vi.advanceTimersByTimeAsync(4000); expect(shown()).toBe('');
    await menu(); d.g.ui.unlock({ title: 'Second', note: 'b' }); await vi.advanceTimersByTimeAsync(3000); expect(shown()).toBe(''); await d.press(/^Close menu$/); await vi.advanceTimersByTimeAsync(1000); expect(shown()).toContain('Second');
  });
});
