// The end of the game at awkward moments: someone leaves or joins just then, two windows, the keyboard, a throw still in the air.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { calls, dice, fakeWorld, installDom, oldSave } from './driver.js';
import { blankContext, launch, slow } from './features.helpers.js';
vi.mock('../game/world.js', () => ({ createWorld: () => fakeWorld() }));
import { newStats, rundown } from '../game/features/stats.js';
import { KEYS } from '../game/features/saves.js';

const G = 'sendy_v3'; let d; afterEach(() => { d?.done(); d = null; vi.unstubAllGlobals(); });
const v4 = (pos, o = {}) => { const s = oldSave(pos, o); s.v = 4; (o.done || []).forEach((n, i) => { s.players[i].done = n; }); delete s.done; return s; };
const open = async (s, store = {}) => { d = await launch({ [G]: s, ...store }); await d.resume(); };
const roll = async (n) => { await d.until(d.canRoll); dice.push(n); await d.press(/^Roll$/); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), stop = () => d.$$('.s-ask button').at(-1).click();
const kick = async (n) => { await d.press(/^Menu$/); await d.press(new RegExp(`^Remove Player${n} from`)); await d.press(/^Close menu$/); };
const joinIn = async (name) => { if (!d.$('#sendy-join')) await d.press(/^Menu$/); d.$('#sendy-join').value = name; d.$('.s-add').dispatchEvent(new d.w.Event('submit', { bubbles: true, cancelable: true })); await d.run(1); };
const menuEnd = () => d.$$('.s-modal button').map((b) => b.textContent).filter((t) => /game$|everyone$/.test(t)), badges = () => d.get('sendy_badges')?.got || [];
const settle = async () => { for (;;) { await d.until(() => d.canRoll() || d.card() || d.asked() || d.over()); if (!d.card()) return; (d.btn(/^Skip this one$/) || d.$('#sendy-go')).click(); await d.run(1); } };
const key = (k) => d.root.dispatchEvent(new d.w.KeyboardEvent('keydown', { key: k, bubbles: true })), focus = () => d.w.document.activeElement?.textContent;

describe('the menu', () => {
  it('offers Finish game at the question, and it works', async () => { await open(v4([33, 5, 9])); await roll(1); await d.until(d.asked); await d.press(/^Menu$/); expect(menuEnd()).toEqual(['Finish game']); await d.press(/^Finish game$/); await d.until(d.over); expect(d.g.over.order).toHaveLength(3); });
  it('has no dead button after someone joins on the results', async () => { await open(v4([33, 5, 9])); await roll(1); await d.end(); await d.press(/^Menu$/); const before = menuEnd(); await joinIn('Late'); expect(menuEnd()).toEqual(before); expect(d.root.dataset.scene).toBe('win'); });
  for (const [what, tile] of Object.entries({ card: 8, swap: 23, rule: 5, chug: 20 })) it(`finishes the game in the middle of a ${what}`, async () => { await open(v4([34, tile, 9, 4], { turn: 1, pending: true, done: [1, 0, 0, 0] })); await d.until(d.card); await d.press(/^Menu$/); await d.press(/^Finish game$/); await d.press(/^Tap again/); await d.until(d.over); expect(d.raw(G)).toBeNull(); });
  it('counts a throw that is already on its way to Win', async () => { await open(v4([34, 33, 20, 5], { turn: 1, done: [1, 0, 0, 0] })); slow(d.g, 1); await roll(1); await d.run(1, 0.1); await d.press(/^Menu$/); await d.press(/^Finish game$/); await d.press(/^Tap again/); await d.until(d.over); expect(d.g.S.players[1].done).toBe(2); expect(d.text('.s-podium')).not.toContain('0 away'); });
  it('does so too when leaving ends the game at that moment', async () => { await open(v4([34, 33, 5], { turn: 1, done: [1, 0, 0] })); slow(d.g, 1); await roll(1); await d.run(1, 0.1); await d.press(/^Menu$/); await d.press(/^Remove Player2 from/); await d.until(d.over); expect(d.text('.s-podium')).not.toContain('0 away'); });
});

describe('someone leaves', () => {
  const next = async (who, party) => { await open(v4([2, 3, 4, 33], { turn: 3, round: 4 })); if (party) slow(d.g, 3); await roll(1); await d.until(() => (party ? d.g.S.ask : d.asked())); if (who !== null) await kick(who); await d.until(() => d.asked() || d.canRoll() || d.card()); if (d.asked()) await d.press(/^Keep going$/); await d.until(() => d.canRoll() || d.card()); return { round: d.g.S.round, water: (d.card() || '').startsWith('Water') }; };
  for (const who of [null, 0, 1, 2, 3]) for (const party of [false, true]) it(`${who === null ? 'nobody' : `Player${who}`} ${party ? 'during the party' : 'at the question'}: the round and the water break stay`, async () => { expect(await next(who, party)).toEqual({ round: 5, water: true }); });
  it('does not ask about the first one again when the second one home leaves', async () => { await open(v4([34, 33, 5, 9], { turn: 1, done: [1, 0, 0, 0] })); await roll(1); await d.until(d.asked); expect(d.text('.s-ask')).toContain('Player1 takes 2nd'); await kick(1); await d.until(() => d.asked() || d.canRoll()); expect(d.asked()).toBe(false); });
  it('moves the places up when the first one leaves', async () => { await open(v4([33, 33, 5, 9])); await roll(1); await d.until(d.asked); await d.press(/^Keep going$/); await roll(1); await d.until(d.asked); await kick(0); await d.until(d.asked); expect(d.text('.s-ask h1')).toBe('Player1 sent it'); stop(); await d.until(d.over); expect(d.btn(/^Replay$/)).toBeUndefined(); expect(d.g.over.winner.name).toBe('Player1'); });
  it('lets the one the panel names roll first in the rematch', async () => { await open(v4([33, 33, 5])); await roll(1); await d.until(d.asked); await d.press(/^Keep going$/); await roll(1); await d.until(d.over); await d.press(/^Menu$/); await d.press(/^Remove Player2 from/); await joinIn('Late'); await d.press(/^Close menu$/); const says = d.text('.s-win'); await d.press(/^Rematch$/); await d.until(d.canRoll); expect(says).toMatch(new RegExp(`${d.g.S.players[d.g.S.turn].name}(.*rolls? first)`, 'i')); });
});

describe('what is counted', () => {
  it('no comeback for a win in the middle of a round', async () => { const s = v4([9, 9, 33, 11, 10], { round: 2 }); s.players.forEach((p) => { p.rolls = 3; }); await open(s); for (const n of [6, 6, 1]) { await roll(n); await settle(); } await d.press(/^Keep going$/); for (const n of [5, 6]) { await roll(n); await settle(); } expect(d.g.S.players[4].stats.worst).toBeLessThanOrEqual(2); });
  const last = (pos) => { const s = v4(pos); s.players[0].stats = { ...newStats(), worst: 2 }; return s; };
  it('a latecomer does not take the comeback badge away', async () => { await open(last([33, 5, 9])); await roll(1); await d.until(d.asked); await joinIn('Late'); await d.press(/^Close menu$/); stop(); await d.until(d.over); await d.run(1); expect(badges()).toContain('comeback'); });
  it('and nobody gets it because someone left', async () => { await open(last([33, 5, 9, 12])); await roll(1); await d.until(d.asked); await kick(3); await d.until(d.asked); stop(); await d.until(d.over); await d.run(1); expect(badges()).not.toContain('comeback'); });
  it('names the same people in the shared picture as in the rundown', () => { const p = (name, stats) => ({ id: name, name, pos: 0, rolls: 0, done: 0, stats: { ...newStats(), ...stats } }), r = rundown([p('Ann', { sips: 20, chugs: 2 }), p('Ben', { sips: 20 }), p('Cy', { sips: 3 })], 'full', 3), page = [...r.sips.filter((x) => x.title).map((x) => `${x.title}: ${x.player.name}`), ...r.facts.map((a) => `${a.title}: ${a.player.name}`)]; expect(r.best.length).toBeGreaterThan(0); for (const a of r.best) expect(page).toContain(`${a.title}: ${a.player.name}`); });
  it('says nothing about most sips when nobody had one', async () => { await open(v4([33, 5, 9])); await roll(1); await d.end(); await d.press(/^See the rundown$/); expect(d.text('p.s-sr')).not.toMatch(/Most sips/); });
  it('puts every award under a heading', async () => { const s = v4([33, 5, 9]); s.players.forEach((p) => { p.rolls = 1; }); await open(s); await roll(1); await d.end(); await d.press(/^See the rundown$/); await d.run(2); expect(d.$$('.s-tell h3')).toHaveLength(d.$$('.s-facts li').length ? 2 : 1); });
});

describe('the keyboard', () => {
  it('goes from the question to the results and back to the places', async () => {
    await open(v4([33, 5, 9])); key('Tab'); await roll(1); await d.until(d.asked); expect(focus()).toBe('Keep going'); const b = d.$$('.s-ask button').at(-1); b.focus(); b.click(); await d.until(d.over); await d.run(2); expect(focus()).toBe('See the rundown');
    await d.press(/^See the rundown$/); expect(focus()).toBe('Rematch'); d.btn(/^Back to the places$/).focus(); await d.press(/^Back to the places$/); expect(d.w.document.activeElement.tagName).toBe('BUTTON');
  });
  it('gives one answer when both buttons are hit', async () => { await open(v4([33, 5, 9])); await roll(1); await d.until(d.asked); const [a, b] = d.$$('.s-ask button'); a.click(); b.click(); a.click(); await d.run(8); expect(d.over()).toBe(false); expect(d.canRoll()).toBe(true); });
});

describe('the places fill in', () => {
  it('and the winner jumps when it is their turn, once', async () => { await open(v4([33, 5, 9])); await roll(1); await d.end(); const cheers = () => calls.filter((c) => c[0] === 'burst' && c[1] === 'first'); expect(cheers()).toHaveLength(0); await wait(3600); expect(cheers()).toEqual([['burst', 'first', 'p0']]); expect(d.$('.filling,.wait')).toBeNull(); });
  it('but not after the table has gone on to the next game', async () => { await open(v4([33, 5, 9])); await roll(1); await d.end(); await d.press(/^Rematch$/); await wait(3000); expect(calls.filter((c) => c[0] === 'burst' && c[1] === 'first')).toHaveLength(0); });
});

describe('two windows', () => {
  const now = () => JSON.parse(d.raw(G)), far = () => ({ ...now(), ask: false, passed: false, turn: 2 }), other = (k, v) => { if (v === null) d.w.localStorage.removeItem(k); else d.w.localStorage.setItem(k, JSON.stringify(v)); d.w.dispatchEvent(new d.w.StorageEvent('storage', { key: k })); };
  it('follows the one that kept going', async () => { await open(v4([33, 5, 9])); await roll(1); await d.until(d.asked); other(G, far()); await d.run(4); await d.until(d.canRoll); expect(d.text('.s-turn')).toContain('Player2'); });
  it('does not bring back a game the other one finished', async () => { await open(v4([33, 5, 9])); await roll(1); await d.until(d.asked); const s = now(); await d.press(/^Finish game$/); await d.until(d.over); const mark = d.raw(KEYS.over); expect(mark).toBeTruthy(); d.done(); await open(s); await d.until(d.asked); d.w.localStorage.setItem(KEYS.over, mark); other(G, null); await d.run(4); expect(d.raw(G)).toBeNull(); });
  it('leaves the other one its game when this one finishes', async () => { await open(v4([33, 5, 9])); await roll(1); await d.until(d.asked); const s = JSON.stringify(far()); d.w.localStorage.setItem(G, s); stop(); await d.until(d.over); expect(d.raw(G)).toBe(s); });
  it('catches up when this one says Keep going too late', async () => { await open(v4([33, 5, 9])); await roll(1); await d.until(d.asked); d.w.localStorage.setItem(G, JSON.stringify(far())); await d.press(/^Keep going$/); await wait(20); await d.run(6); await d.until(d.canRoll); expect(d.text('.s-turn')).toContain('Player2'); });
});

// The real movement of the cups with the game's own clock; only the drawing is faked.
describe('the cups on the letters', () => {
  it('never jump when the answer comes while others are still flying up', async () => {
    const w = installDom(); w.HTMLCanvasElement.prototype.getContext = () => { const b = blankContext(), px = (x, y) => ({ data: new Uint8ClampedArray(Math.max(4, x * y * 4)), width: x, height: y }); b.getImageData = (x, y, p, q) => px(p, q); b.createImageData = px; return b; };
    const THREE = await import('three'), { makeClock } = await import('../game/main.js'), { createCups } = await import('../game/world/moves.js'), { V } = await import('../game/world/common.js'), open2 = (t) => new Proxy(t, { get: (o, k) => (k in o ? o[k] : () => ({})), set: (o, k, v) => { o[k] = v; return true; } });
    for (const late of [0.05, 0.35, 0.9]) {
      const clock = makeClock(), cups = new Map(), ctx = { scene: new THREE.Scene(), clock, stairs: { tiles: Array.from({ length: 35 }, () => ({ glow: 0, off: 0, vel: 0 })), press() {} }, fx: open2({ drink: {}, water: {} }), cam: open2({ shot: { name: 'win' } }), quality: { seg: 24, fx: 1, near: 150 }, cups, perch: (i) => V(-2.4 + i * 0.9, 9, -12), feet: [], sky: { sun: { intensity: 1 } }, over: true }, crew = createCups(ctx), eye = new THREE.PerspectiveCamera(); crew.lobby(false);
      for (let i = 0; i < 5; i++) crew.add({ id: `p${i}`, name: `P${i}`, color: '#e3203b', tag: 'A', pos: i ? 25 + i : 34 }, false); const step = async () => { const g = clock.step(1 / 60); crew.step(g, 1 / 60, 0, eye); await new Promise((r) => setImmediate(r)); };
      for (let i = 0; i < 20; i++) await step(); cups.get('p0').stand = V(0, 10, -12); crew.crowd('p0'); for (let t = 0; t < 0.46 + late; t += 1 / 60) await step();
      const high = [...cups.values()].filter((c) => c.stand); for (const c of cups.values()) { c.stand = null; c.cheer = c.party = false; } ctx.over = false; let home = 0; high.forEach((c, i) => crew.hop(c.id, c.tile, i, { h: 2.6 + (i % 3) * 0.4, t: 0.62 + i * 0.05 }).then(() => home++));
      let worst = 0; const was = new Map([...cups.values()].map((c) => [c.id, c.root.position.clone()])); for (let k = 0; k < 90; k++) { await step(); for (const c of cups.values()) { worst = Math.max(worst, c.root.position.distanceTo(was.get(c.id))); was.get(c.id).copy(c.root.position); } }
      expect(home).toBe(high.length); expect(worst).toBeLessThan(1.2); for (const c of cups.values()) expect(c.root.position.distanceTo(crew.goal(c)[0])).toBeLessThan(0.1);
    }
  });
});
