// Someone reaches Win: they are out, the others say whether they play on, and at the very end come the places and the numbers.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { calls, dice, fakeWorld, oldSave } from './driver.js';
import { launch, slow } from './features.helpers.js';
vi.mock('../game/world.js', () => ({ createWorld: () => fakeWorld() }));
import { loadGame } from '../game/features/saves.js';
import { countCard, countRoll, newStats, ranked, rundown } from '../game/features/stats.js';

const G = 'sendy_v3'; let d; afterEach(() => { d?.done(); d = null; vi.unstubAllGlobals(); });
const v4 = (pos, o = {}) => { const s = oldSave(pos, o); s.v = 4; (o.done || []).forEach((n, i) => { s.players[i].done = n; }); delete s.done; return s; };
const open = async (s) => { d = await launch({ [G]: s }); await d.resume(); };
const roll = async (n) => { await d.until(d.canRoll); dice.push(n); await d.press(/^Roll$/); };
const names = () => [...d.$$('.s-podium .s-name, .s-rest .s-name')].map((x) => x.textContent), order = () => d.g.over.order.map((p) => p.name);
// Plays without anyone rolling: every card is skipped or done until a roll is wanted.
const settle = async () => { for (;;) { await d.until(() => d.canRoll() || d.card() || d.asked() || d.over()); if (!d.card()) return; (d.btn(/^Skip this one$/) || d.$('#sendy-go')).click(); await d.run(1); } };

describe('keep going or finish', () => {
  it('asks when someone reaches Win and others are left', async () => {
    await open(v4([33, 5, 9])); await roll(1); await d.until(d.asked); expect(d.over()).toBe(false); expect(d.text('.s-ask')).toContain('Player0 sent it'); expect(d.text('.s-ask')).toContain('2 still on the board. Keep going for 2nd place, or finish the game?');
    expect(d.g.S.players.map((p) => p.done)).toEqual([1, 0, 0]); expect(d.get(G)).toMatchObject({ ask: true }); expect(calls.filter((c) => c[0] === 'celebrate')).toHaveLength(1);
  });
  it('does not ask two players: with one left the game is over', async () => { await open(v4([33, 5])); await roll(1); await d.until(() => d.asked() || d.over()); expect(d.over()).toBe(true); expect(d.raw(G)).toBeNull(); });
  it('ends it on Finish game', async () => { await open(v4([33, 5, 9])); await roll(1); await d.until(d.asked); await d.press(/^Finish game$/); await d.until(d.over); expect(order()).toEqual(['Player0', 'Player2', 'Player1']); expect(d.raw(G)).toBeNull(); expect(calls.filter((c) => c[0] === 'celebrate')).toHaveLength(1); });
  it('plays on without them, and asks again each time', async () => {
    await open(v4([33, 33, 5, 33])); await roll(1); await d.until(d.asked); await d.press(/^Keep going$/); await d.until(d.canRoll); expect(d.text('.s-turn')).toContain('Player1'); expect(d.$$('.s-strip li:not(.s-rest-of)')).toHaveLength(3); expect(d.get(G).ask).toBe(false);
    await roll(1); await d.until(d.asked); expect(d.text('.s-ask')).toContain('Player1 takes 2nd'); expect(d.text('.s-ask')).toContain('for 3rd place'); await d.press(/^Keep going$/);
    await roll(1); await settle(); expect(d.text('.s-turn')).toContain('Player3'); await roll(1); await d.until(d.over); expect(d.asked()).toBe(false);
    expect(order()).toEqual(['Player0', 'Player1', 'Player3', 'Player2']); expect(names().slice().sort()).toEqual(['Player0', 'Player1', 'Player2', 'Player3']); expect(calls.filter((c) => c[0] === 'celebrate').map((c) => c[1])).toEqual(['p0', 'p1', 'p0']);
  });
  it('never gives a turn to someone who is out, and still counts rounds and water', async () => {
    await open(v4([33, 0, 0], { round: 4 })); await roll(1); await d.until(d.asked); await d.press(/^Keep going$/); const seen = []; let water = 0;
    for (let i = 0; i < 9; i++) { for (;;) { await d.until(() => d.canRoll() || d.card()); if (!d.card()) break; if (/^Water/.test(d.card())) { water++; expect(seen.length).toBeGreaterThan(1); } (d.btn(/^Skip this one$/) || d.$('#sendy-go')).click(); await d.run(1); } seen.push(d.g.S.players[d.g.S.turn].id); d.g.S.players.forEach((p) => { if (!p.done) p.pos = 0; }); await roll(1); }
    expect(seen).toEqual(['p1', 'p2', 'p1', 'p2', 'p1', 'p2', 'p1', 'p2', 'p1']); expect(d.g.S.round).toBe(8); expect(water).toBe(1);
  });
  it('cannot swap with someone who is out', async () => { await open(v4([34, 23, 9, 4], { turn: 1, pending: true, done: [1, 0, 0, 0] })); await d.until(d.card); expect(d.card()).toMatch(/^Swap/); expect([...d.$$('.s-swap .s-name')].map((x) => x.textContent)).toEqual(['Player2', 'Player3']); });
});

describe('interruptions at the question', () => {
  it('asks again after a refresh', async () => { await open(v4([33, 5, 9])); await roll(1); await d.until(d.asked); const s = d.get(G); d.done(); await open(s); await d.until(d.asked); expect(d.text('.s-ask')).toContain('Player0 sent it'); await d.press(/^Keep going$/); await d.until(d.canRoll); expect(d.text('.s-turn')).toContain('Player1'); });
  it('asks after a refresh in the middle of the party', async () => { d = await launch({ [G]: v4([33, 5, 9]) }); slow(d.g, 3); await d.resume(); await roll(1); await d.until(() => d.g.S.ask); const s = d.get(G); expect(s).toMatchObject({ ask: true, passed: true }); d.done(); await open(s); await d.until(d.asked); await d.press(/^Keep going$/); await d.until(d.canRoll); expect(d.text('.s-turn')).toContain('Player1'); });
  it('lets a latecomer in, level with the last one still playing', async () => { await open(v4([33, 5, 9])); await roll(1); await d.until(d.asked); expect(d.g.S.players.length).toBe(3); await d.press(/^Menu$/); d.$('#sendy-join').value = 'Late'; d.$('.s-add').dispatchEvent(new d.w.Event('submit', { bubbles: true, cancelable: true })); await d.run(1); expect(d.g.S.players.at(-1)).toMatchObject({ name: 'Late', pos: 5, done: 0 }); expect(d.text('.s-ask')).toContain('3 still on the board'); });
  it('goes on to the results when leaving makes it the last player', async () => { await open(v4([33, 5, 9])); await roll(1); await d.until(d.asked); await d.press(/^Menu$/); await d.press(/^Remove Player1 from/); await d.until(d.over); expect(order()).toEqual(['Player0', 'Player2']); });
  it('goes on to the results when that happens in the middle of a turn', async () => { await open(v4([34, 5, 9], { turn: 1, done: [1, 0, 0] })); await d.until(d.canRoll); await d.press(/^Menu$/); await d.press(/^Remove Player1 from/); await d.until(d.over); expect(order()).toEqual(['Player0', 'Player2']); });
  it('survives the one on the stage leaving', async () => { await open(v4([33, 5, 9])); await roll(1); await d.until(d.asked); await d.press(/^Menu$/); await d.press(/^Remove Player0 from/); await d.press(/^Close menu$/); await d.until(d.canRoll); expect(d.text('.s-turn')).toContain('Player1'); expect(d.g.S.ask).toBe(false); });
  it('can be finished from the menu in the middle of a turn', async () => { await open(v4([34, 5, 9], { turn: 1, done: [1, 0, 0] })); await d.until(d.canRoll); await d.press(/^Menu$/); expect(d.btn(/^End this game$/)).toBeUndefined(); await d.press(/^Finish game$/); await d.press(/^Tap again to finish/); await d.until(d.over); expect(order()).toEqual(['Player0', 'Player2', 'Player1']); });
  it('starts a rematch with everybody back in', async () => { await open(v4([33, 5, 9])); await roll(1); await d.end(); await d.press(/^Rematch$/); await d.until(d.canRoll); expect(d.g.S.players.map((p) => [p.pos, p.done])).toEqual([[0, 0], [0, 0], [0, 0]]); expect(d.g.S).toMatchObject({ ask: false, won: null }); expect(d.text('.s-turn')).toContain('Player1'); });
  it('replays the winning move even when the game went on', async () => { await open(v4([33, 33, 5])); await roll(1); await d.until(d.asked); await d.press(/^Keep going$/); await roll(1); await d.until(d.over); expect(d.g.over.last).toMatchObject({ id: 'p0', n: 1, from: 33 }); expect(d.btn(/^Replay$/)).toBeTruthy(); });
});

describe('saves', () => {
  it('keeps who is out', () => { const s = loadGame(v4([34, 34, 5, 9], { turn: 2, ask: true, done: [2, 1, 0, 0] })); expect(s.players.map((p) => p.done)).toEqual([2, 1, 0, 0]); expect(s.ask).toBe(true); });
  it('does not believe nonsense', () => {
    expect(loadGame(v4([5, 9], { ask: true, done: [1, 0] }))).toMatchObject({ ask: false, players: [{ done: 0 }, { done: 0 }] }); expect(loadGame(v4([34, 34, 2], { done: [1, 1, 0] }))).toBeNull(); expect(loadGame(v4([34, 34], { done: [1, 2] }))).toBeNull();
    expect(loadGame(v4([34, 5, 9], { done: [1, 0, 0], won: { id: 'p1', n: 1, from: 33, seed: 1 } })).won).toBeNull();
  });
});

describe('the rundown', () => {
  const who = (name, o = {}) => ({ id: name, name, pos: 0, rolls: 0, done: 0, ...o, stats: { ...newStats(), ...o.stats } });
  it('puts whoever got there first on top, then the closest', () => { expect(ranked([who('a', { pos: 9 }), who('b', { pos: 34, done: 2 }), who('c', { pos: 34, done: 1 }), who('d', { pos: 20 })]).map((p) => p.name)).toEqual(['c', 'b', 'd', 'a']); });
  it('ranks everybody by sips and adds the table up', () => {
    const r = rundown([who('a', { rolls: 4, stats: { sips: 12, total: 9 } }), who('b', { rolls: 5, stats: { sips: 31, dares: 2, total: 22, skips: 3 } }), who('c', { rolls: 4, stats: { sips: 0, total: 14 } })], 'full', 5);
    expect(r.sips.map((x) => [x.player.name, x.value, x.title])).toEqual([['b', 31, 'Bottomless'], ['a', 12, ''], ['c', 0, '']]); expect(r.totals).toEqual([['Sips', 43], ['Rolls', 13], ['Rounds', 5], ['Dares', 2]]); expect(r.facts.map((f) => f.id)).toEqual(['lucky', 'dares', 'cold', 'skips']); expect(r.facts.find((f) => f.id === 'cold')).toMatchObject({ player: { name: 'a' }, value: '2.3 average' });
  });
  it('counts what the cards ask for', () => {
    const p = who('a'); for (const t of ['chug', 'shotgun', 'finish', 'rule', 'dare']) countCard(p, t, 'go', 'full', [p]); countRoll(p, 6, 30, 32); expect(p.stats).toMatchObject({ chugs: 1, big: 1, cups: 1, rules: 1, dares: 1, sixes: 1, bounces: 1 }); const q = who('b'); countCard(q, 'shotgun', 'go', 'easy', [q]); countCard(q, 'finish', 'go', 'easy', [q]); expect(q.stats).toMatchObject({ big: 0, cups: 0, sips: 10 });
  });
  it('talks about push-ups, not cans, with No booze', () => { const f = rundown([who('a', { stats: { big: 2 } }), who('b')], 'dry', 1).facts.find((x) => x.id === 'big'); expect(f).toMatchObject({ note: 'Most push-ups', value: '20 push-ups' }); });
  it('comes after the places and leads back to them', async () => {
    const s = v4([33, 5, 9]); s.players[1].stats = { ...newStats(), sips: 30 }; await open(s); await roll(1); await d.end(); expect(d.$('.s-tell')).toBeNull(); expect(names()).toHaveLength(3); await d.press(/^See the rundown$/); expect(d.text('.s-win h1')).toBe('The rundown'); expect(d.text('.s-sips li')).toContain('Player1'); expect(d.$('.s-sips li b').dataset.n).toBe('30'); await d.press(/^Back to the places$/); expect(d.text('.s-win h1')).toBe('Player0 sent it'); expect(d.$('.s-podium .wait')).toBeNull();
  });
  it('stays on the page someone is reading when a player is removed', async () => { await open(v4([33, 5, 9])); await roll(1); await d.end(); await d.press(/^See the rundown$/); await d.press(/^Menu$/); await d.press(/^Remove Player1 from/); expect(d.$('.s-tell')).toBeTruthy(); });
});
