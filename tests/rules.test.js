import { afterEach, describe, expect, it, vi } from 'vitest';
import golden from './fixtures/golden.json';
import { collect } from './golden.mjs';
import { boot, calls, dice, fakeWorld, oldSave } from './driver.js';
vi.mock('../game/world.js', () => ({ createWorld: () => fakeWorld() }));
import * as B from '../game/board.js';

let d; afterEach(() => { d?.done(); d = null; });
const MODES = ['full', 'easy', 'dry'];
const landOn = async (tile, mode = 'full', others = [20], extra = {}) => { d = await boot({ save: oldSave([tile, ...others], { mode, pending: true, ...extra }) }); await d.resume(); };

describe('locked content', () => {
  it('matches the original word for word', () => expect(collect(B)).toEqual(golden));
  it('keeps the board shape', () => { expect(B.TILES).toHaveLength(35); expect(B.TILES[0]).toBe('start'); expect(B.TILES[34]).toBe('win'); expect(B.TILES.filter((t) => t === 'win')).toHaveLength(1); });
});

describe('movement', () => {
  it('lands exactly on Win or bounces back, from every tile and roll', () => {
    for (let from = 0; from < 34; from++) for (let r = 1; r <= 6; r++) { const s = B.path(from, r), raw = from + r; expect(s).toHaveLength(r); expect(s.at(-1)).toBe(raw <= 34 ? raw : 68 - raw); s.reduce((a, b) => { expect(Math.abs(a - b)).toBe(1); return b; }, from); }
  });
  it('plays a bounce in the game and does not win', async () => {
    d = await boot({ save: oldSave([33, 2]) }); await d.resume(); await d.until(d.canRoll); dice.push(2); await d.press(/^Roll$/); await d.until(d.card);
    expect(d.g.S.players[0].pos).toBe(33); expect(d.over()).toBe(false); expect(calls.filter((c) => c[0] === 'hop' && c[1] === 'p0').map((c) => c[2])).toEqual([34, 33]);
  });
  it('wins on an exact roll and clears the save', async () => {
    d = await boot({ save: oldSave([31, 2]) }); await d.resume(); await d.until(d.canRoll); dice.push(3); await d.press(/^Roll$/); await d.until(d.over);
    expect(d.text('.s-win')).toContain('Player0 sent it'); expect(d.saved()).toBeNull();
  });
  it('Boost adds 3 and resolves the new tile', async () => { await landOn(3); await d.until(d.card); expect(d.card()).toContain('Boost'); await d.press(/^Send it$/); await d.until(() => /^2 sips/.test(d.card() || '')); expect(d.g.S.players[0].pos).toBe(6); });
  it('Back 5 goes back 5 and resolves the new tile', async () => { await landOn(12); await d.until(d.card); await d.press(/^Ugh, go$/); await d.until(() => /^3 sips/.test(d.card() || '')); expect(d.g.S.players[0].pos).toBe(7); });
});

describe('the die', () => {
  it('comes from crypto and rejects the biased tail', () => {
    const seq = [4294967295, 4294967292, 4294967291], f = vi.fn((a) => { a[0] = seq.shift(); return a; }); vi.stubGlobal('crypto', { getRandomValues: f }); expect(B.rollDie()).toBe(6); expect(f).toHaveBeenCalledTimes(3); vi.unstubAllGlobals();
  });
  it('is fair', () => { const n = 60000, c = Array(7).fill(0); for (let i = 0; i < n; i++) c[B.rollDie()]++; const chi = c.slice(1).reduce((s, x) => s + (x - n / 6) ** 2 / (n / 6), 0); expect(c[0]).toBe(0); expect(chi).toBeLessThan(30); });
  it('is decided before the animation and passed to it', async () => { for (let n = 1; n <= 6; n++) { d = await boot({ save: oldSave([0, 0]) }); await d.resume(); await d.until(d.canRoll); dice.push(n); await d.press(/^Roll$/); await d.until(() => calls.some((c) => c[0] === 'roll')); expect(calls.find((c) => c[0] === 'roll')[1]).toBe(n); d.done(); d = null; } });
});

describe('every tile in every mode', () => {
  const SKIP = new Set(['sip2', 'sip3', 'sip5', 'sip10', 'chug', 'shotgun', 'finish', 'snap', 'tiktok', 'dare']);
  const first = Object.fromEntries(B.TILES.map((t, i) => [t, i]).reverse());
  for (const mode of MODES) for (const type of Object.keys(first).filter((t) => t !== 'win')) it(`${mode}: ${type}`, async () => {
    await landOn(first[type], mode); await d.until(d.card); const c = golden.cards[`${mode}/${type}`];
    expect(d.card()).toBe(`${c.title}. ${c.text}`); expect(d.text('#sendy-go')).toBe(c.go); expect(!!d.btn(/^Skip this one$/)).toBe(SKIP.has(type));
  });
  const AMOUNT = { sip2: 0.16, sip3: 0.24, sip5: 0.42, sip10: 0.7, shotgun: 0.9, finish: 1 };
  for (const mode of MODES) for (const type of Object.keys(AMOUNT)) it(`${mode}: ${type} drinks the same amount, and skipping drinks nothing`, async () => {
    const amount = type === 'shotgun' && mode === 'dry' ? [] : [AMOUNT[type]];
    await landOn(first[type], mode); await d.until(d.card); d.$('#sendy-go').click(); await d.until(d.canRoll); expect(calls.filter((c) => c[0] === 'drink').map((c) => c[2])).toEqual(amount); d.done();
    await landOn(first[type], mode); await d.until(d.card); await d.press(/^Skip this one$/); await d.until(d.canRoll); expect(calls.some((c) => c[0] === 'drink')).toBe(false); expect(d.g.S.turn).toBe(1);
  });
});

describe('special cards', () => {
  it('Swap trades places, or stays put', async () => {
    await landOn(23, 'full', [5]); await d.until(d.card); await d.press(/Player1/); await d.until(d.canRoll); expect(d.g.S.players.map((p) => p.pos)).toEqual([5, 23]); d.done();
    await landOn(23, 'full', [5]); await d.until(d.card); await d.press(/^Stay put$/); await d.until(d.canRoll); expect(d.g.S.players.map((p) => p.pos)).toEqual([23, 5]);
  });
  it('Make a rule saves what was typed, and suggests from the list', async () => {
    await landOn(5); await d.until(d.card); await d.press(/^Suggest one$/); expect(golden.rules).toContain(d.$('#sendy-rule').value); d.$('#sendy-rule').value = 'No hats'; await d.press(/^Rule is set$/); await d.until(d.canRoll); expect(d.g.S.rules).toEqual([{ by: 'Player0', text: 'No hats' }]);
  });
  it('Dare gives ideas from the list', async () => { await landOn(8); await d.until(d.card); await d.press(/^Give us an idea$/); await d.run(3); const f = calls.filter((c) => c[0] === 'flipCard').at(-1); expect(f[1]).toBe('dare'); expect(golden.dares).toContain(f[2]); });
  it('Chug counts down, and Stop ends it early', async () => {
    for (const [mode, secs] of [['full', 10], ['easy', 5]]) { await landOn(20, mode); await d.until(d.card); await d.press(/^Start \d+ seconds$/); expect(d.text('.s-count')).toBe(String(secs)); await d.press(/^Stop$/); await d.until(d.canRoll); d.done();
      await landOn(20, mode); await d.until(d.card); await d.press(/^Start/); await d.run(secs - 2, 1); expect(d.canRoll()).toBe(false); await d.until(d.canRoll); expect(calls.filter((c) => c[0] === 'drink').map((c) => c[2])).toEqual([0.8]); d.done(); }
  });
  it('Snap runs 10 minutes and TikTok 60', async () => {
    for (const [tile, min] of [[10, 10], [13, 60]]) { await landOn(tile); await d.until(d.card); await d.press(/^Start/); await d.until(d.canRoll); expect(d.g.S.timers).toHaveLength(1); expect(Math.abs(d.g.S.timers[0].endsAt - Date.now() - min * 60000)).toBeLessThan(4000); d.done(); }
  });
});

describe('rounds and players', () => {
  it('has a water round after every 4 full rounds', async () => {
    for (let round = 1; round <= 9; round++) { d = await boot({ save: oldSave([1, 1], { turn: 1, round, pending: true }) }); await d.resume(); await d.until(d.card); await d.press(/^Next player$/); await d.until(() => d.canRoll() || /^Water round/.test(d.card() || '')); expect(/^Water round/.test(d.card() || '')).toBe(round % 4 === 0); expect(d.g.S.round).toBe(round + 1); d.done(); }
  });
  it('allows 2 to 16 players with unique names', async () => {
    d = await boot(); const add = async (n) => { d.$('#sendy-name').value = n; d.$('.s-add').dispatchEvent(new d.w.Event('submit', { bubbles: true, cancelable: true })); await d.run(1); return d.text('.s-err'); };
    expect(d.btn(/Add 2 players to start/).disabled).toBe(true); await add('Sam'); expect(d.btn(/Add 1 more player/).disabled).toBe(true); expect(await add('  sam ')).toMatch(/already/); expect(await add('')).toMatch(/Type a name/);
    for (let i = 1; i < 16; i++) expect(await add(`P${i}`)).toBe(''); expect(await add('One more')).toMatch(/16 players/); expect(d.g.S.players).toHaveLength(16); expect(new Set(d.g.S.players.map((p) => p.color)).size).toBe(16);
  });
  it('joins mid-game level with last place', async () => {
    d = await boot({ save: oldSave([20, 9, 14]) }); await d.resume(); await d.until(d.canRoll); await d.press(/^Menu$/); d.$('#sendy-join').value = 'Late'; d.$('.s-sheet .s-add').dispatchEvent(new d.w.Event('submit', { bubbles: true, cancelable: true })); await d.run(2); expect(d.g.S.players.at(-1)).toMatchObject({ name: 'Late', pos: 9 });
  });
  it('removes players mid-game, including the active one, mid-card', async () => {
    d = await boot({ save: oldSave([8, 9, 14], { turn: 1, pending: true }) }); await d.resume(); await d.until(d.card); await d.press(/^Menu$/); await d.press(/^Remove Player1 from the game$/); await d.until(d.canRoll); expect(d.g.S.players.map((p) => p.name)).toEqual(['Player0', 'Player2']); expect(d.text('.s-turn')).toContain('Player2');
    await d.press(/^Menu$/); await d.press(/^Remove Player0 from/); expect(d.g.S.players).toHaveLength(2); expect(d.text('.s-sheet')).toContain('at least 2 players');
  });
  it('gives last place the first roll in a rematch', async () => {
    d = await boot({ save: oldSave([33, 20, 4, 9]) }); await d.resume(); await d.until(d.canRoll); dice.push(1); await d.press(/^Roll$/); await d.end(); await d.press(/^Rematch$/); await d.until(d.canRoll); expect(d.text('.s-turn')).toContain('Player2'); expect(d.g.S.players.every((p) => p.pos === 0)).toBe(true);
  });
});

describe('saves', () => {
  it('loads a sendy_v3 save with everything intact', async () => {
    const s = oldSave([4, 17, 22], { mode: 'easy', turn: 2, round: 6, rules: [{ by: 'Player0', text: 'No pointing.' }], timers: [{ id: 't', label: 'Player1’s Snap', endsAt: Date.now() + 300000 }] }); d = await boot({ save: s }); expect(d.text('.s-dock')).toContain('Continue last game (Player0, Player1, Player2)'); await d.resume(); await d.until(d.canRoll);
    expect(d.g.S).toMatchObject({ mode: 'easy', turn: 2, round: 6, rules: s.rules }); expect(d.g.S.players.map((p) => [p.name, p.pos, p.color, p.tag])).toEqual(s.players.map((p) => [p.name, p.pos, p.color, p.tag])); expect(d.g.S.timers).toHaveLength(1);
  });
  it('ignores a broken save', async () => { for (const bad of [{ v: 2, players: [] }, { v: 3 }, 'x', 7]) { d = await boot({ save: bad }); expect(d.btn(/^Continue/)).toBeUndefined(); d.done(); } d = null; });
  it('shows the credit', async () => { d = await boot(); expect(d.text('.s-credit')).toBe('made by Xavier.balls'); });
});

describe('whole games', () => {
  for (const mode of MODES) for (const n of [2, 3, 8, 16]) it(`${n} players, ${mode}, plays on until one is left, with no stuck turns`, async () => {
    d = await boot({ players: Array.from({ length: n }, (_, i) => `P${i}`) }); await d.press(new RegExp({ full: '^Full send$', easy: '^Easy night$', dry: '^No booze$' }[mode])); await d.press(/^Start with/);
    let moves = 0, asked = 0; while (!d.over()) { await d.until(() => d.canRoll() || d.card() || d.over() || d.asked()); if (d.over()) break; if (d.asked()) { asked++; await d.press(/^Keep going$/); continue; } if (++moves > 20000) throw new Error('never ended'); const p = d.g.S.players[d.g.S.turn]; expect(p.pos).toBeGreaterThanOrEqual(0); expect(p.pos).toBeLessThanOrEqual(34); expect(p.done).toBe(0); (d.canRoll() ? d.btn(/^Roll$/) : d.$('#sendy-go')).click(); await d.run(1, 0.5); }
    expect(asked).toBe(n - 2); expect(d.g.S.players.map((p) => p.done).sort((a, b) => a - b)).toEqual(Array.from({ length: n }, (_, i) => i)); expect(d.g.S.players.filter((p) => p.pos === 34)).toHaveLength(n - 1);
  });
});
