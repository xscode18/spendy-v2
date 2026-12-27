// Counts what happened in a game and hands out the awards at the end.
import { card, face } from '../board.js';
import { AWARDS } from './catalog.js';

const FIELDS = ['sips', 'total', 'back', 'dares', 'worst', 'climb'];
export const newStats = () => ({ sips: 0, total: 0, back: 0, dares: 0, worst: 0, climb: 0 });
export function cleanStats(s) { const o = newStats(); if (s && typeof s === 'object') for (const k of FIELDS) if (Number.isInteger(s[k]) && s[k] >= 0 && s[k] < 1e6) o[k] = s[k]; return o; }
const of = (p) => (p.stats ||= newStats());

// Sips a card asks for, read from the mode's own words. Cards without a number (chug, shotgun, finish) count as none.
export function sipsOn(type, mode) {
  const f = face(type, mode); if (f?.num && /^SIPS?$/.test(f.word)) return +f.num;
  if (type === 'finish') { const m = card(type, mode).text.match(/(\d+) sips?/); return m ? +m[1] : 0; } return 0;
}
export const countRoll = (p, n, from, to) => { const s = of(p); s.total += n; if (to < from) s.back++; };
export const countBack = (p) => { of(p).back++; };
export function countCard(p, type, pick, mode, everyone) {
  if (type === 'social' && pick === 'go') for (const q of everyone) of(q).sips += 1;
  if (pick !== 'go') return; const s = of(p); s.sips += sipsOn(type, mode); if (type === 'dare') s.dares++;
}
// Places are counted from 0 for the leader, and level players share the better place.
export function countPlaces(players) { for (const p of players) { const s = of(p), r = players.reduce((n, q) => n + (q.pos > p.pos ? 1 : 0), 0); s.climb = Math.max(s.climb, s.worst - r); s.worst = Math.max(s.worst, r); } }

// True when everybody has had the same number of turns, so whoever is up opens a new round. Before that, the people who
// still have to roll only look as if they were behind. (A latecomer has fewer rolls for good, hence "the most".)
export const roundOver = (players, turn) => players.every((p) => p.rolls <= players[turn].rolls);

const RULE = {
  sips: { min: 4, of: (p) => of(p).sips, say: (v) => `${v} sips` },
  lucky: { min: 3.51, of: (p) => (p.rolls >= 3 ? of(p).total / p.rolls : 0), say: (v) => `${v.toFixed(1)} average` },
  back: { min: 2, of: (p) => of(p).back, say: (v) => `${v} times` },
  dares: { min: 1, of: (p) => of(p).dares, say: (v) => `${v} ${v === 1 ? 'dare' : 'dares'}` },
  comeback: { min: 2, of: (p) => of(p).climb, say: (v) => `Up ${v} places` },
};
const DRY = { sips: { title: 'Well hydrated', note: 'Most sips' } };
// Only someone who really has the top number gets an award. When people tie, it goes to whoever has none yet.
// If the whole table ties, nobody stood out and the award stays in the box.
export function awards(players, mode) {
  const open = AWARDS.map((a) => { const r = RULE[a.id], v = players.map((p) => Math.round(r.of(p) * 1000) / 1000), top = Math.max(...v); return { a, r, top, who: top >= r.min ? players.filter((_, i) => v[i] === top) : [] }; }).filter((x) => x.who.length && x.who.length < Math.max(2, players.length));
  const owner = new Map(), give = (x, seen) => { for (const p of x.who) { if (seen.has(p)) continue; seen.add(p); if (!owner.has(p) || give(owner.get(p), seen)) { owner.set(p, x); return true; } } return false; };
  for (const x of open) give(x, new Set()); const got = new Map([...owner].map(([p, x]) => [x, p])), n = new Map([...owner.keys()].map((p) => [p, 1]));
  return open.map((x) => { let p = got.get(x); if (!p) { p = [...x.who].sort((a, b) => (n.get(a) || 0) - (n.get(b) || 0))[0]; n.set(p, (n.get(p) || 0) + 1); } return { ...x.a, ...(mode === 'dry' ? DRY[x.a.id] : null), player: p, value: x.r.say(x.top) }; });
}
