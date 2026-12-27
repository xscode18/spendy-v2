import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { calls, dice, fakeWorld, oldSave } from './driver.js';
import { blankContext, launch, slow } from './features.helpers.js';
const seen = vi.hoisted(() => ({ opts: null }));
vi.mock('../game/world.js', () => ({ createWorld: (c, k, o) => { seen.opts = o; return fakeWorld(); } }));
import { TILES, card } from '../game/board.js';
import { AWARDS, PLAIN, STYLE, THEMES } from '../game/features/catalog.js';
import { cleanList, cleanPrefs, cleanStyle, line, loadGame } from '../game/features/saves.js';
import { awards, countCard, countPlaces, countRoll, newStats, sipsOn } from '../game/features/stats.js';
import { BADGES } from '../game/features/badges.js';
import { lookOf } from '../game/features/styles.js';
import { seeded } from '../game/features/replay.js';
import { send, tickets } from '../game/features/share.js';
import { throwDie } from '../game/physics.js';
import { TRAY } from '../game/world/common.js';

let d; afterEach(() => { d?.done(); d = null; });
const at = (type) => TILES.indexOf(type), G = 'sendy_v3';
const open = async (save, store = {}, opts) => { d = await launch({ [G]: save, ...store }, opts); if (d.btn(/^Continue last game/)) await d.resume(); return d; };
const refresh = async () => { const store = Object.fromEntries(Object.keys(d.w.localStorage).map((k) => [k, d.raw(k)])); d.done(); return open(store[G], store); };
const person = (o = {}) => ({ id: o.name || 'x', name: 'X', pos: 0, rolls: 0, ...o, stats: { ...newStats(), ...o.stats } });

describe('saves', () => {
  it('upgrades a v3 save and writes v4 under the same key', async () => {
    await open(oldSave([4, 17, 22], { turn: 1 })); await d.until(d.canRoll); dice.push(1); await d.press(/^Roll$/); await d.until(d.card); const s = d.get(G);
    expect(s.v).toBe(4); expect(s.players.map((p) => [p.name, p.pos])).toEqual([['Player0', 4], ['Player1', 18], ['Player2', 22]]); expect(s.players[1].stats.total).toBe(1); expect(s.players[0].style).toEqual(PLAIN);
  });
  it('brings a v4 save back unchanged', () => {
    const s = loadGame(oldSave([4, 17])); s.players[0].stats.sips = 9; s.players[1].style.hat = 'crown'; s.passed = true; s.last = { id: 'p0', n: 3, from: 1, seed: 77, aim: { x: 0.5, z: 1 } }; expect(loadGame(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
  const p = (o) => ({ ...oldSave([3, 5]).players[0], ...o }), two = (a, o = {}) => ({ ...oldSave([3, 5]), players: [a, oldSave([3, 5]).players[1]], ...o });
  const BAD = {
    'old version': { ...oldSave([1, 2]), v: 2 }, 'future version': { ...oldSave([1, 2]), v: 5 }, 'one player': oldSave([1]), 'too many players': oldSave(Array(17).fill(1)), 'unknown mode': oldSave([1, 2], { mode: '__proto__' }), 'mode from the prototype': oldSave([1, 2], { mode: 'constructor' }),
    'off the board': two(p({ pos: 35 })), 'behind the start': two(p({ pos: -1 })), 'half a tile': two(p({ pos: 1.5 })), 'position as text': two(p({ pos: '3' })), 'no name': two(p({ name: '' })), 'name is an object': two(p({ name: {} })), 'null player': two(null), 'same id twice': two(p({ id: 'p1' })), 'same name twice': two(p({ name: 'player1' })), 'script in an id': two(p({ id: '<img onerror=1>' })),
    'turn past the end': oldSave([1, 2], { turn: 2 }), 'turn is NaN': oldSave([1, 2], { turn: null }), 'players is text': { ...oldSave([1, 2]), players: 'ab' }, array: [1, 2], text: 'x', number: 7, 'not JSON': '{"v":3,', huge: `"${'x'.repeat(300000)}"`,
  };
  for (const [name, bad] of Object.entries(BAD)) it(`refuses: ${name}`, async () => { d = await launch({ [G]: bad }); expect(d.btn(/^Continue/)).toBeUndefined(); expect(d.btn(/Add 2 players to start/)).toBeTruthy(); expect(d.errors).not.toHaveBeenCalled(); });
  it('cleans decoration instead of refusing the game', () => {
    const s = loadGame({ ...oldSave([3, 5]), players: [p({ color: 'red;background:url(x)', tag: 'TOOLONG', rolls: -4, stats: { sips: 'NaN', back: 1e99 }, style: { hat: 'bomb', lid: 'dome' } }), p({ id: 'q', name: 'B' })], timers: [{ label: 'x', endsAt: 'soon' }, { label: 'ok', endsAt: Date.now() + 60000 }, { label: 'far', endsAt: Date.now() + 1e12 }, null], rules: [{ by: 'A', text: 5 }, { by: 'A', text: ' No\n\nhats ' }], round: 'x', last: { id: 'p0', n: 9 } });
    expect(s.players[0]).toMatchObject({ color: '#e3203b', tag: 'TO', rolls: 0, style: { ...PLAIN, lid: 'dome' }, stats: newStats() }); expect(s.timers.map((t) => t.label)).toEqual(['ok']); expect(s.rules).toEqual([{ by: 'A', text: 'No hats' }]); expect(s.round).toBe(1); expect(s.last).toBeNull();
  });
  it('survives hostile settings, styles and badges', async () => {
    for (const bad of ['7', '"x"', '[]', 'null', '{"theme":"__proto__","music":"loud","dares":{},"tier":9,"Alex":3,"got":7,"themes":"x"}', '{nope']) { d = await launch({ sendy_prefs: bad, sendy_styles: bad, sendy_badges: bad }, { players: ['Alex', 'Bo'] }); expect(d.g.S.players).toHaveLength(2); expect(d.g.prefs).toMatchObject({ theme: 'pool', music: 0.6, fx: 0.9, haptics: 0.8, die: 'classic', dares: [], rules: [], seen: false }); d.done(); }
  });
  it('keeps old settings and fills in the new ones', () => { expect(cleanPrefs({ sound: false, shake: false })).toMatchObject({ sound: false, shake: false, music: 0.6, theme: 'pool' }); expect(cleanPrefs({ tier: undefined }, true).shake).toBe(false); });
  it('does not touch a waiting game from the lobby', async () => { const s = oldSave([4, 9]); d = await launch({ [G]: s }); d.g.style('nobody', {}); await d.run(4); expect(d.get(G)).toEqual(s); });
});

describe('refresh at every step', () => {
  it('keeps a roll that was already made', async () => { await open(oldSave([10, 2])); await d.until(d.canRoll); dice.push(4); await d.press(/^Roll$/); await d.run(2, 0.06); expect(d.get(G)).toMatchObject({ pending: true, turn: 0 }); await refresh(); await d.until(d.card); expect(d.card()).toMatch(/^Safe/); expect(d.g.S.players[0]).toMatchObject({ pos: 14, rolls: 4, stats: { total: 4 } }); });
  it('does not swap twice', async () => { await open(oldSave([23, 5], { pending: true })); slow(d.g); await d.until(d.card); d.btn(/Player1/).click(); await d.run(1, 0.01); expect(d.get(G)).toMatchObject({ passed: true }); await refresh(); await d.until(d.canRoll); expect(d.g.S.players.map((p) => p.pos)).toEqual([5, 23]); expect(d.g.S.turn).toBe(1); });
  it('does not count sips twice', async () => { await open(oldSave([2, 5], { pending: true })); slow(d.g); await d.until(d.card); d.$('#sendy-go').click(); await d.run(1, 0.01); expect(d.get(G)).toMatchObject({ turn: 0, passed: true }); await refresh(); await d.until(d.canRoll); expect(d.g.S.players[0].stats.sips).toBe(3); expect(d.g.S.turn).toBe(1); });
  it('still has the water round', async () => { await open(oldSave([1, 1], { turn: 1, round: 4, pending: true })); await d.until(d.card); await d.press(/^Next player$/); await d.until(() => /^Water/.test(d.card() || '')); await refresh(); await d.until(d.card); expect(d.card()).toMatch(/^Water/); await d.press(/^Back to it$/); await d.until(d.canRoll); expect(d.g.S).toMatchObject({ round: 5, turn: 0, water: false }); });
  it('shows an unanswered card again', async () => { await open(oldSave([8, 5], { pending: true })); await d.until(d.card); await refresh(); await d.until(d.card); expect(d.card()).toMatch(/^Dare/); });
  // Every moment of a turn, on every kind of tile: stop there, reload, and the game must go on and end.
  for (const type of new Set(TILES.slice(1, 34))) it(`${type}: any moment`, async () => {
    for (let k = 0; k < 26; k += 2) { await open(oldSave([at(type) - 1, 20, 9], { round: 4 })); slow(d.g); await d.until(d.canRoll); dice.push(1); for (let i = 0; i < k && !(d.canRoll() && d.g.S.turn); i++) { if (d.ready()) d.act(); await d.run(1, 0.12); } const s = d.get(G), before = d.g.S.players.map((p) => p.pos); await refresh(); await d.until(d.ready); expect(d.g.S.players.map((p) => p.pos)).toEqual(s.players.map((p) => p.pos)); expect(before).toEqual(s.players.map((p) => p.pos)); expect(d.errors).not.toHaveBeenCalled(); d.done(); }
  });
});

describe('removing people at every step', () => {
  for (const who of ['active', 'other']) for (const type of new Set(TILES.slice(1, 34))) it(`${who} on ${type}`, async () => {
    for (let k = 0; k < 24; k += 2) {
      await open(oldSave([at(type) - 1, 20, 9], { round: 4 })); slow(d.g); await d.until(d.canRoll); dice.push(1); for (let i = 0; i < k; i++) { if (d.ready()) d.act(); await d.run(1, 0.12); }
      const S = d.g.S, i = who === 'active' ? S.turn : (S.turn + 1) % 3, name = S.players[i].name; await d.press(/^Menu$/); const x = d.btn(new RegExp(`^Remove ${name} from the game$`)); expect(x).toBeTruthy(); x.click(); await d.press(/^Close menu$/);
      expect(d.g.S.players.map((p) => p.name)).not.toContain(name); await d.until(d.ready); for (let t = 0; t < 4; t++) { await d.until(d.ready); d.act(); await d.run(2); } expect(d.g.S.players).toHaveLength(2); expect(d.errors).not.toHaveBeenCalled(); d.done();
    }
  });
  it('drops a leaver from the swap list', async () => { await open(oldSave([23, 5, 9], { pending: true })); await d.until(d.card); await d.press(/^Menu$/); await d.press(/^Remove Player1 from/); await d.press(/^Close menu$/); await d.until(d.card); expect(d.text('.s-swap')).not.toContain('Player1'); expect(d.text('.s-swap')).toContain('Player2'); });
  it('stays on the win screen when someone leaves it', async () => {
    await open(oldSave([33, 5, 9])); await d.until(d.canRoll); dice.push(1); await d.press(/^Roll$/); await d.until(d.over); await d.press(/^Menu$/); await d.press(/^Remove Player0 from/); await d.press(/^Close menu$/); await d.run(4);
    expect(d.g.phase).toBe('win'); expect(d.text('.s-win')).toContain('Player0 sent it'); expect(d.raw(G)).toBeNull(); await d.press(/^Rematch$/); await d.until(d.canRoll); expect(d.g.S.players.map((p) => p.name)).toEqual(['Player1', 'Player2']); expect(d.text('.s-turn')).toContain('Player1');
  });
  it('idea button works again after an interrupted flip', async () => { await open(oldSave([8, 5, 9], { pending: true, turn: 0 })); await d.until(d.card); const flip = vi.fn(() => new Promise(() => {})); d.g.world.flipCard = flip; await d.press(/^Give us an idea$/); await d.press(/^Menu$/); await d.press(/^Remove Player0 from/); await d.press(/^Close menu$/); await d.until(d.canRoll); d.g.S.players[d.g.S.turn].pos = 7; dice.push(1); await d.press(/^Roll$/); await d.until(d.card); await d.press(/^Give us an idea$/); expect(flip).toHaveBeenCalledTimes(2); });
});

describe('stats and awards', () => {
  it('counts the sips each mode really asks for', () => { const all = (m) => Object.fromEntries(['sip2', 'sip3', 'sip5', 'sip10', 'shotgun', 'finish', 'chug', 'safe'].map((t) => [t, sipsOn(t, m)])); expect(all('full')).toEqual({ sip2: 2, sip3: 3, sip5: 5, sip10: 10, shotgun: 0, finish: 0, chug: 0, safe: 0 }); expect(all('easy')).toEqual({ sip2: 1, sip3: 2, sip5: 3, sip10: 5, shotgun: 5, finish: 5, chug: 0, safe: 0 }); expect(all('dry').shotgun).toBe(0); });
  it('counts nothing for a skipped card', () => { const p = person(); countCard(p, 'sip10', 'skip', 'full', [p]); countCard(p, 'dare', 'skip', 'full', [p]); expect(p.stats).toEqual(newStats()); });
  it('tracks rolls, setbacks and the climb', () => { const a = person({ name: 'A', pos: 1 }), b = person({ name: 'B', pos: 5 }), c = person({ name: 'C', pos: 9 }); countPlaces([a, b, c]); a.pos = 12; countPlaces([a, b, c]); expect(a.stats).toMatchObject({ worst: 2, climb: 2 }); expect(c.stats).toMatchObject({ worst: 1, climb: 0 }); countRoll(a, 5, 33, 30); expect(a.stats).toMatchObject({ total: 5, back: 1 }); });
  it('gives nothing to a table where nothing stood out', () => { expect(awards([person({ name: 'A' }), person({ name: 'B' })], 'full')).toEqual([]); const t = (n) => person({ name: n, stats: { sips: 10 } }); expect(awards([t('A'), t('B')], 'full')).toEqual([]); });
  it('only ever names someone with the top number, and spreads ties', () => {
    const a = person({ name: 'A', stats: { sips: 20, dares: 1 } }), b = person({ name: 'B', stats: { sips: 3, dares: 1 } }), c = person({ name: 'C', stats: { back: 3 } }), r = awards([a, b, c], 'full'); expect(r.map((x) => [x.id, x.player.name])).toEqual([['sips', 'A'], ['back', 'C'], ['dares', 'B']]); expect(r[0].value).toBe('20 sips');
    for (let i = 0; i < 300; i++) { const n = 2 + (i % 15), ps = Array.from({ length: n }, (_, k) => person({ name: `P${k}`, rolls: 4, stats: { sips: (i * 7 + k * 5) % 13, total: 6 + ((i + k * 3) % 17), back: (i + k) % 4, dares: (i * k) % 3, climb: (i + k * 2) % 5 } })), V = { sips: (p) => p.stats.sips, lucky: (p) => p.stats.total / 4, back: (p) => p.stats.back, dares: (p) => p.stats.dares, comeback: (p) => p.stats.climb }; for (const x of awards(ps, 'full')) expect(V[x.id](x.player)).toBe(Math.max(...ps.map(V[x.id]))); }
  });
  it('never mentions alcohol in No booze mode', () => { const a = person({ name: 'A', rolls: 5, stats: { sips: 20, total: 25, back: 4, dares: 2, climb: 4 } }), b = person({ name: 'B' }), r = awards([a, b], 'dry'); expect(r).toHaveLength(5); const t = tickets({ winner: a, order: [a, b], awards: r }); expect(JSON.stringify([r, t])).not.toMatch(/booze|beer|drunk|drink|shot|bottom|alcohol|can\b/i); expect(BADGES.map((x) => x.title + x.note).join()).not.toMatch(/beer|drunk|chug|shotgun|sips/i); });
  it('hands awards and the replay flag to the win screen', async () => {
    const s = oldSave([33, 5, 9]); s.v = 4; s.players[1].stats = { ...newStats(), sips: 30 }; await open(s); const f = vi.spyOn(d.g.ui, 'finish'); await d.until(d.canRoll); dice.push(1); await d.press(/^Roll$/); await d.until(d.over); const [w, order, o] = f.mock.calls.at(-1); expect(w.name).toBe('Player0'); expect(order[0]).toBe(w); expect(o.canReplay).toBe(true); expect(o.awards).toEqual([expect.objectContaining({ id: 'sips', title: AWARDS[0].title, note: 'Most sips', value: '30 sips', player: d.g.S.players[1] })]);
  });
  it('starts a rematch from zero', async () => { const s = oldSave([33, 5]); s.v = 4; s.players[1].stats = { ...newStats(), sips: 30 }; await open(s); await d.until(d.canRoll); dice.push(1); await d.press(/^Roll$/); await d.until(d.over); await d.press(/^Rematch$/); await d.until(d.canRoll); expect(d.g.S.players.map((p) => p.stats)).toEqual([newStats(), newStats()]); expect(d.g.over).toBeNull(); });
});

describe('cup styles', () => {
  it('remembers a style and colour by name, whatever the capitals', async () => {
    d = await launch({}, { players: ['Maya', 'Bo'] }); const id = d.g.S.players[0].id; d.g.style(id, { hat: 'crown', pattern: 'dots', straw: 'nope' }); d.g.color(id, '#14a05a'); expect(d.get('sendy_styles').maya).toEqual({ ...PLAIN, hat: 'crown', pattern: 'dots', color: '#14a05a' });
    const kept = d.raw('sendy_styles'); d.done(); d = await launch({ sendy_styles: kept }, { players: ['Bo', 'MAYA'] }); expect(d.g.S.players[1]).toMatchObject({ color: '#14a05a', style: { hat: 'crown', pattern: 'dots', straw: 'none' } }); expect(seen.opts.style(d.g.S.players[1]).dress).toBeTypeOf('function');
  });
  it('never gives two cups one colour', async () => { d = await launch({}, { players: ['A', 'B', 'C'] }); const [a, b] = d.g.S.players, was = [a.color, b.color]; d.g.color(a.id, b.color); expect([a.color, b.color]).toEqual(was.reverse()); d.g.color(a.id, 'red'); d.g.color(a.id, '#123456'); expect(a.color).toBe(was[0]); expect(new Set(d.g.S.players.map((p) => p.color)).size).toBe(3); });
  it('swaps the cup without the drop, and puts it in the save', async () => { await open(oldSave([4, 9])); await d.until(d.canRoll); calls.length = 0; d.g.style('p0', { lid: 'dome', trail: 'sparks' }); expect(calls.filter((c) => /Cup$/.test(c[0])).map((c) => [c[0], c[0] === 'addCup' ? c[2] : c[2]])).toEqual([['removeCup', true], ['addCup', false]]); expect(d.get(G).players[0].style).toMatchObject({ lid: 'dome', trail: 'sparks' }); expect(d.canRoll()).toBe(true); });
  it('builds every combination, sharing shapes and staying light', async () => {
    d = await launch(); d.w.HTMLCanvasElement.prototype.getContext = blankContext; const tris = (g) => { let n = 0; g.traverse((o) => { if (o.isMesh) n += (o.geometry.index || o.geometry.attributes.position).count / 3; }); return n; };
    for (const k of ['lid', 'straw', 'hat', 'sticker']) for (const [id] of STYLE[k]) { if (id === 'none') continue; const p = { name: 'Al', style: { ...PLAIN, [k]: id } }, a = new THREE.Group(), b = new THREE.Group(); lookOf(p).dress(a, p); lookOf(p).dress(b, p); const n = tris(a), m = (g) => { const l = []; g.traverse((o) => o.isMesh && l.push(o.geometry, o.material)); return l; }; expect(n, `${k} ${id}`).toBeGreaterThan(10); expect(n, `${k} ${id}`).toBeLessThan(4200); expect(m(a)).toEqual(m(b)); a.traverse((o) => { if (o.isMesh) for (const v of o.geometry.attributes.position.array) if (!Number.isFinite(v)) throw new Error(`${id} has a broken point`); }); }
    for (const [id] of STYLE.pattern) { const f = lookOf({ style: { ...PLAIN, pattern: id } }).pattern; expect(!!f).toBe(id !== 'none'); f?.(blankContext(), 1024, 512, '#e3203b'); } expect(lookOf({}).dress).toBeUndefined();
  });
  it('ignores unknown parts', () => expect(cleanStyle({ hat: 'constructor', lid: 3, extra: 1 })).toEqual(PLAIN));
});

describe('the group’s own dares and rules', () => {
  it('trims, caps and removes repeats', () => { expect(cleanList(['  Sing \n loud ', 'sing loud', '', 5, null, 'x'.repeat(200)])).toEqual(['Sing loud', 'x'.repeat(80)]); expect(cleanList(Array.from({ length: 90 }, (_, i) => `d${i}`))).toHaveLength(40); expect(cleanList('nope')).toEqual([]); expect([...line('🎉'.repeat(100), 80)]).toHaveLength(80); });
  it('mixes them into the suggestions as plain text', async () => {
    const evil = '<img src=x onerror=alert(1)>'; await open(oldSave([5, 9], { pending: true }), { sendy_prefs: { rules: [evil, 'Hats on.'] } }); await d.until(d.card); const got = new Set(); for (let i = 0; i < 10; i++) { await d.press(/^Suggest one$/); got.add(d.$('#sendy-rule').value); } expect(got.size).toBe(10); expect(got.has(evil)).toBe(true); expect(got.has('Hats on.')).toBe(true);
    d.$('#sendy-rule').value = evil; await d.press(/^Rule is set$/); await d.until(d.canRoll); await d.press(/^Menu$/); expect(d.$('.s-sheet').textContent).toContain(evil); expect(d.root.querySelector('img[src="x"]')).toBeNull();
  });
  it('suggests own dares too', async () => { await open(oldSave([8, 9], { pending: true }), { sendy_prefs: { dares: ['Moonwalk.'] } }); await d.until(d.card); for (let i = 0; i < 15; i++) await d.press(/^Give us an idea$/); expect(calls.filter((c) => c[0] === 'flipCard').map((c) => c[2])).toContain('Moonwalk.'); });
});

describe('replay', () => {
  it('uses the same throw every time, and leaves the random numbers alone', () => { const f = () => throwDie(TRAY, { x: 0.3, z: 0.6 }), a = seeded(1234, f), b = seeded(1234, f), r = Math.random; expect(a.frames).toEqual(b.frames); expect(seeded(99, f).frames).not.toEqual(a.frames); expect(() => seeded(1, () => { throw new Error('x'); })).toThrow(); expect(Math.random).toBe(r); });
  const won = async () => { await open(oldSave([30, 5, 9])); await d.until(d.canRoll); dice.push(4); await d.press(/^Roll$/); await d.until(d.over); await d.run(2); };
  it('changes nothing in the game', async () => {
    await won(); const state = JSON.stringify(d.g.S), dock = d.$('.s-win'), film = vi.spyOn(d.g.ui, 'cinema'); calls.length = 0; const end = d.g.replay(); await d.run(1, 0.1); expect(d.g.phase).toBe('replay'); await d.until(() => d.g.phase === 'win'); await end;
    expect(JSON.stringify(d.g.S)).toBe(state); expect(d.raw(G)).toBeNull(); expect(d.$('.s-win')).toBe(dock); expect(film.mock.calls.map((c) => c[0])).toEqual([true, false]); expect(calls.find((c) => c[0] === 'roll')[1]).toBe(4); expect(calls.filter((c) => c[0] === 'hop').map((c) => c[2])).toEqual([31, 32, 33, 34]); expect(calls.filter((c) => c[0] === 'moveTo').slice(-3).map((c) => c[2])).toEqual([34, 5, 9]); expect(d.g.clock.rate).toBe(1);
  });
  it('can be skipped with a tap, and played again', async () => { await won(); for (let i = 0; i < 3; i++) { const end = d.g.replay(); await d.run(1, 0.1); d.root.dispatchEvent(new d.w.Event('pointerdown', { bubbles: true })); await end; expect(d.g.phase).toBe('win'); expect(d.g.clock.busy).toBe(false); } expect(d.over()).toBe(true); });
  it('gives way to a rematch', async () => { await won(); d.g.replay(); await d.run(1, 0.1); await d.press(/^Rematch$/); await d.until(d.canRoll); expect(d.g.phase).toBe('play'); await d.run(20); expect(d.canRoll()).toBe(true); });
  it('is not offered when the move is unknown', async () => { d = await launch({ [G]: oldSave([34, 5], { pending: true }) }); const f = vi.spyOn(d.g.ui, 'finish'); await d.resume(); await d.until(d.over); expect(f.mock.calls.at(-1)[2].canReplay).toBe(false); await d.g.replay(); expect(d.g.phase).toBe('win'); });
});

describe('photo mode and sharing', () => {
  it('opens and closes without touching the turn', async () => { await open(oldSave([4, 9])); await d.until(d.canRoll); const s = d.raw(G), ph = vi.spyOn(d.g.ui, 'photo'); d.g.photo(); expect(d.g.phase).toBe('photo'); await d.run(5); ph.mock.calls[0][0].onClose(); expect(d.g.phase).toBe('play'); expect(d.raw(G)).toBe(s); expect(d.canRoll()).toBe(true); await d.press(/^Roll$/); await d.until(d.card); });
  it('freezes a move and lets it finish afterwards', async () => { await open(oldSave([4, 9])); await d.until(d.canRoll); dice.push(4); await d.press(/^Roll$/); await d.run(1, 0.05); const ph = vi.spyOn(d.g.ui, 'photo'); d.g.photo(); await d.run(30); expect(d.card()).toBeNull(); ph.mock.calls[0][0].onClose(); await d.until(d.card); expect(d.card()).toMatch(/^Dare/); });
  it('says so when a card is in the way', async () => { await open(oldSave([8, 9], { pending: true })); await d.until(d.card); d.g.photo(); expect(d.g.phase).toBe('card'); });
  it('uses the share sheet, respects a cancel, and falls back to a download', async () => {
    d = await launch(); const blob = new Blob(['x'], { type: 'image/png' }), share = vi.fn(async () => {}), click = vi.spyOn(d.w.HTMLAnchorElement.prototype, 'click').mockImplementation(() => {}), url = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x'); vi.stubGlobal('navigator', { canShare: () => true, share }); expect(await send(blob, 'a.png')).toBe('shared'); expect(share.mock.calls[0][0].files[0].name).toBe('a.png');
    share.mockRejectedValueOnce(Object.assign(new Error(), { name: 'AbortError' })); expect(await send(blob, 'a.png')).toBe('cancelled'); expect(click).not.toHaveBeenCalled(); share.mockRejectedValueOnce(Object.assign(new Error(), { name: 'NotAllowedError' })); expect(await send(blob, 'a.png')).toBe('saved'); vi.stubGlobal('navigator', {}); expect(await send(blob, 'a.png')).toBe('saved'); expect(click).toHaveBeenCalledTimes(2); expect(await send(null, 'a.png')).toBe('failed'); url.mockRestore();
  });
});

describe('settings, timers and badges', () => {
  it('changes the setting behind a wipe, and the last choice wins', async () => { d = await launch(); const wipe = d.g.ui.wipe = vi.fn(async () => {}); calls.length = 0; const a = d.g.theme('beach'); d.g.theme('cabin'); d.g.theme('nowhere'); await a; expect(calls.filter((c) => c[0] === 'setTheme').at(-1)).toEqual(['setTheme', 'cabin']); expect(wipe.mock.calls.map((c) => c[0])).toEqual([true, false]); expect(d.get('sendy_prefs').theme).toBe('cabin'); d.done(); d = await launch({ sendy_prefs: { theme: 'beach' } }); expect(seen.opts.theme).toBe('beach'); });
  it('takes the wipe away even if a setting fails', async () => { d = await launch(); const wipe = d.g.ui.wipe = vi.fn(async () => {}); d.g.world.setTheme = () => Promise.reject(new Error('no')); await d.g.theme('beach'); expect(wipe).toHaveBeenLastCalledWith(false); });
  it('keeps timers on real time while the phone is away', async () => { const s = oldSave([4, 9], { timers: [{ id: 't', label: 'Snap', endsAt: Date.now() + 60000 }] }); await open(s); await d.until(d.canRoll); const now = Date.now(), clock = vi.spyOn(Date, 'now').mockReturnValue(now + 61000); d.w.document.dispatchEvent(new d.w.Event('visibilitychange')); expect(d.g.S.timers[0].rang).toBe(true); expect(d.root.textContent).toContain('Snap timer is up'); clock.mockReturnValue(now + 400000); d.w.document.dispatchEvent(new d.w.Event('visibilitychange')); expect(d.g.S.timers).toHaveLength(0); expect(d.get(G).timers).toHaveLength(0); clock.mockRestore(); });
  it('gives a badge once and remembers it', async () => { await open(oldSave([8, 9], { pending: true })); const u = d.g.ui.unlock = vi.fn(); await d.until(d.card); await d.press(/^Skip this one$/); expect(u).toHaveBeenCalledTimes(1); expect(u.mock.calls[0][0]).toEqual({ title: 'Know your limit', note: 'Skipped a card. Good call.' }); expect(d.g.badges.earn('skip')).toBe(false); expect(d.get('sendy_badges').got).toEqual(['skip']); for (const t of THEMES) d.g.badges.visit(t.id); expect(d.g.badges.list.find((b) => b.id === 'tour').got).toBe(true); });
  it('has 12 badges with their own ids', () => { expect(new Set(BADGES.map((b) => b.id)).size).toBe(12); });
});
