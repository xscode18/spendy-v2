// The game open in two tabs at once: neither may lose what the other one saved.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { dice, fakeWorld, installDom, oldSave } from './driver.js';
import { launch } from './features.helpers.js';
vi.mock('../game/world.js', () => ({ createWorld: () => fakeWorld() }));
import { createBadges } from '../game/features/badges.js';
import { cleanPrefs, loadGame } from '../game/features/saves.js';
import { sharedGame, sharedPrefs } from '../game/features/tabs.js';

const G = 'sendy_v3', P = 'sendy_prefs', get = (k) => JSON.parse(localStorage.getItem(k));

describe('settings from two tabs', () => {
  let a, b; const tab = () => { const p = cleanPrefs(get(P)), s = sharedPrefs(p); return { p, ...s }; };
  beforeEach(() => { installDom(); a = tab(); b = tab(); }); afterEach(() => vi.unstubAllGlobals());
  it('a switch in one does not lose the dares typed in the other', () => {
    a.p.dares = ['Moonwalk']; a.p.rules = ['No first names']; a.save(); b.p.sound = false; b.save();
    expect(get(P)).toMatchObject({ dares: ['Moonwalk'], rules: ['No first names'], sound: false }); expect(b.p.dares).toEqual(['Moonwalk']);
    a.p.music = 0.2; a.save(); expect(get(P)).toMatchObject({ sound: false, music: 0.2 }); expect(a.p.sound).toBe(true); // it does not go quiet by itself
  });
  it('joins two lists, and what was taken out stays out', () => {
    a.p.dares = ['One', 'Two']; a.save(); b.sync(); vi.spyOn(Date, 'now').mockReturnValue(Date.now() + 10000); a.p.dares = ['Two', 'Three']; a.save(); b.p.dares = [...b.p.dares, 'Four']; b.save();
    expect(get(P).dares).toEqual(['Two', 'Three', 'Four']); a.sync(); expect(a.p.dares).toEqual(['Two', 'Three', 'Four']); Date.now.mockRestore();
  });
  it('takes out a line at once when it was only just typed', () => { a.p.dares = ['Oops']; a.save(); a.p.dares = []; a.save(); expect(get(P).dares).toEqual([]); expect(a.p.dares).toEqual([]); });
  it('puts back what a tab that was too busy to listen has overwritten', () => {
    a.p.dares = ['One']; a.save(); const late = localStorage.getItem(P); a.p.rules = ['Two']; a.save(); localStorage.setItem(P, late); a.sync(); expect(get(P)).toMatchObject({ dares: ['One'], rules: ['Two'] });
    const now = Date.now(), clock = vi.spyOn(Date, 'now').mockReturnValue(now + 10000); localStorage.setItem(P, late); a.sync(); expect(get(P).rules).toEqual([]); expect(a.p.rules).toEqual([]); clock.mockRestore(); // later on it really was taken out
    const x = createBadges(); x.earn('skip'); localStorage.setItem('sendy_badges', '{"got":["dare"],"themes":[]}'); x.join(); expect(get('sendy_badges').got.sort()).toEqual(['dare', 'skip']);
  });
  it('keeps everything when the storage was emptied or is full', () => {
    a.p.dares = ['One']; a.save(); localStorage.clear(); a.sync(); expect(a.p.dares).toEqual(['One']); a.p.fx = 0.1; a.save(); expect(get(P)).toMatchObject({ dares: ['One'], fx: 0.1 });
    const full = vi.spyOn(Object.getPrototypeOf(localStorage), 'setItem').mockImplementation(() => { throw new Error('full'); }); a.p.sound = false; a.save(); full.mockRestore(); a.save(); expect(get(P).sound).toBe(false);
  });
  it('joins achievements', () => {
    const x = createBadges(), show = vi.fn(), y = createBadges(show); x.earn('skip'); y.earn('dare'); expect(get('sendy_badges').got.sort()).toEqual(['dare', 'skip']);
    expect(y.earn('skip')).toBe(false); expect(show).toHaveBeenCalledTimes(1); expect(x.list.filter((l) => l.got)).toHaveLength(2);
  });
});

describe('the saved game with two tabs', () => {
  // Every tab has a sessionStorage of its own.
  const tab = () => {
    const m = new Map(), s = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { m.set(k, v); }, removeItem: (k) => { m.delete(k); } }; let g;
    const here = (f) => (...x) => { vi.stubGlobal('sessionStorage', s); return f(...x); }, t = { open: here(() => { g = sharedGame(); }), save: here((...x) => g.save(...x)), end: here(() => g.end()), find: here(() => sharedGame().find()), newer: here((x) => g.newer(x)) }; t.open(); return t;
  };
  const game = (pos, id) => { const g = loadGame(oldSave(pos)); g.players.forEach((p) => { p.id = id + p.id; }); return g; }, first = (g) => g?.players[0].id; let a, b, hidden;
  beforeEach(() => { installDom(); hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(false); a = tab(); b = tab(); }); afterEach(() => vi.unstubAllGlobals());
  it('a refresh brings back the game that was on that screen', () => {
    a.save(game([4, 9], 'a'), true); b.save(game([1, 2], 'b'), true); expect(first(get(G))).toBe('bp0'); expect(first(a.find())).toBe('ap0'); expect(first(b.find())).toBe('bp0');
  });
  it('ending a game does not end the other one', () => {
    a.save(game([4, 9], 'a'), true); b.save(game([1, 2], 'b'), true); a.end(); expect(first(get(G))).toBe('bp0'); b.end(); expect(get(G)).toBeNull();
  });
  it('an old copy never overwrites the same game played further', () => {
    a.save(game([4, 9], 'a'), true); b.open(); b.save(game([12, 9], 'a')); expect(a.save(game([5, 9], 'a'))).toBe(false); expect(get(G).players[0].pos).toBe(12);
    expect(a.find().players[0].pos).toBe(12); expect(a.newer(game([5, 9], 'a')).players[0].pos).toBe(12); expect(a.save(game([13, 9], 'a'))).toBe(true); expect(get(G).players[0].pos).toBe(13);
  });
  it('a tab in the background does not take the place of the one being played', () => {
    a.save(game([4, 9], 'a'), true); b.save(game([1, 2], 'b'), true); hidden.mockReturnValue(true); a.save(game([4, 9], 'a')); expect(first(get(G))).toBe('bp0');
    hidden.mockReturnValue(false); a.save(game([6, 9], 'a')); expect(first(get(G))).toBe('ap0');
  });
});

describe('a second tab next to the real game', () => {
  let d; afterEach(() => { d?.done(); d = null; });
  const other = (k, v) => { d.w.localStorage.setItem(k, JSON.stringify(v)); d.w.dispatchEvent(new d.w.StorageEvent('storage', { key: k })); };
  it('carries on from where the other tab got to, and leaves the save alone', async () => {
    d = await launch({ [G]: oldSave([4, 9]) }); await d.resume(); await d.until(d.canRoll); const now = loadGame({ ...oldSave([20, 9]), turn: 1 }); other(G, now); await d.run(4); await d.until(d.canRoll);
    expect(d.g.S.players[0].pos).toBe(20); expect(d.text('.s-turn')).toContain('Player1'); expect(d.raw(G)).toBe(JSON.stringify(now)); dice.push(1); await d.press(/^Roll$/); await d.run(1); expect(d.get(G).players[1].pos).toBe(10);
  });
  it('knows a dare typed in the other tab, and takes out the right one', async () => {
    d = await launch({ [P]: { dares: ['One', 'Two'] } }); await d.press(/^Settings$/); await d.press(/^Your cards$/); other(P, { dares: ['Zero', 'One', 'Two'] }); await d.press(/^Delete: One$/);
    expect(d.get(P).dares).toEqual(['Zero', 'Two']); expect(d.btn(/^Delete: Zero$/)).toBeTruthy();
  });
  it('an empty lobby does not forget who is playing', async () => { d = await launch(); d.w.localStorage.setItem('sendy_group', '{"at":1}'); await d.press(/^No booze$/); expect(d.raw('sendy_group')).toBe('{"at":1}'); });
});
