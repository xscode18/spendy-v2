// Counts what happened in a game and hands out the awards at the end.
import { WIN, card, face } from '../board.js';
import { AWARDS, MORE } from './catalog.js';

const FIELDS = ['sips', 'total', 'back', 'dares', 'worst', 'climb', 'chugs', 'big', 'cups', 'skips', 'sixes', 'bounces', 'rules'];
export const newStats = () => Object.fromEntries(FIELDS.map((k) => [k, 0]));
export function cleanStats(s) { const o = newStats(); if (s && typeof s === 'object') for (const k of FIELDS) if (Number.isInteger(s[k]) && s[k] >= 0 && s[k] < 1e6) o[k] = s[k]; return o; }
const of = (p) => (p.stats ||= newStats());

// Sips a card asks for, read from the mode's own words. Cards without a number (chug, shotgun, finish) count as none.
export function sipsOn(type, mode) {
  const f = face(type, mode); if (f?.num && /^SIPS?$/.test(f.word)) return +f.num;
  if (type === 'finish') { const m = card(type, mode).text.match(/(\d+) sips?/); return m ? +m[1] : 0; } return 0;
}
export const countRoll = (p, n, from, to) => { const s = of(p); s.total += n; if (to < from) s.back++; if (n === 6) s.sixes++; if (from + n > WIN) s.bounces++; };
export const countBack = (p) => { of(p).back++; };
export function countCard(p, type, pick, mode, everyone) {
  if (type === 'social' && pick === 'go') for (const q of everyone) of(q).sips += 1;
  const s = of(p); if (pick === 'skip') s.skips++; if (pick !== 'go') return; s.sips += sipsOn(type, mode); if (type === 'dare') s.dares++; if (type === 'rule') s.rules++; if (type === 'chug') s.chugs++;
  if (type === 'shotgun' && mode !== 'easy') s.big++; if (type === 'finish' && mode !== 'easy') s.cups++; // on an easy night both are sips, counted above
}
// Who is ahead. Anyone who made it to Win keeps the place they got there in (`done` is 1 for the first, 2 for the second and so on).
const ahead = (a, b) => (a.done && b.done ? a.done < b.done : a.done ? true : b.done ? false : a.pos > b.pos);
export const ranked = (players) => [...players].sort((a, b) => (a.done || 99) - (b.done || 99) || b.pos - a.pos || a.rolls - b.rolls);
export const still = (players) => players.filter((p) => !p.done);
// Places are counted from 0 for the leader, and level players share the better place.
// `only` counts for one person: in the middle of a round the others have not all rolled yet, and would look further behind than they are.
export function countPlaces(players, only) { for (const p of only ? [only] : players) { const s = of(p), r = players.reduce((n, q) => n + (ahead(q, p) ? 1 : 0), 0); s.climb = Math.max(s.climb, s.worst - r); s.worst = Math.max(s.worst, r); } }

// True when everybody has had the same number of turns, so whoever is up opens a new round. Before that, the people who
// still have to roll only look as if they were behind. (A latecomer has fewer rolls for good, hence "the most".)
export const roundOver = (players, turn) => players.every((p) => p.done || p.rolls <= players[turn].rolls);

const often = (v) => (v === 1 ? 'once' : v === 2 ? 'twice' : `${v} times`), times = (v) => `${v} ${v === 1 ? 'time' : 'times'}`, average = (p) => (p.rolls >= 3 ? of(p).total / p.rolls : 0);
const RULE = {
  sips: { min: 4, of: (p) => of(p).sips, say: (v) => `${v} sips`, tell: (v) => `Had ${v} sips` },
  lucky: { min: 3.51, of: average, say: (v) => `${v.toFixed(1)} average`, tell: (v) => `Luckiest roller, ${v.toFixed(1)} on average` },
  back: { min: 2, of: (p) => of(p).back, say: (v) => `${v} times`, tell: (v) => `Sent back ${often(v)}` },
  dares: { min: 1, of: (p) => of(p).dares, say: (v) => `${v} ${v === 1 ? 'dare' : 'dares'}`, tell: (v) => `Went through with ${v === 1 ? 'a dare' : `${v} dares`}` },
  comeback: { min: 2, of: (p) => of(p).climb, say: (v) => `Up ${v} places`, tell: (v) => `Climbed ${v} places` },
  chugs: { min: 1, of: (p) => of(p).chugs, say: (v) => `${v} ${v === 1 ? 'chug' : 'chugs'}`, tell: (v) => `Chugged ${often(v)}` },
  big: { min: 1, of: (p) => of(p).big, say: (v) => `${v} ${v === 1 ? 'can' : 'cans'}`, tell: (v) => `Shotgunned ${v === 1 ? 'a can' : `${v} cans`}` },
  cups: { min: 1, of: (p) => of(p).cups, say: times, tell: (v) => `Finished their cup ${often(v)}` },
  sixes: { min: 2, of: (p) => of(p).sixes, say: (v) => `${v} sixes`, tell: (v) => `Rolled ${v} sixes` },
  bounces: { min: 1, of: (p) => of(p).bounces, say: times, tell: (v) => `Bounced off Win ${often(v)}` },
  cold: { min: 3.51, of: (p) => (average(p) ? 7 - average(p) : 0), say: (v) => `${(7 - v).toFixed(1)} average`, tell: (v) => `Unluckiest roller, ${(7 - v).toFixed(1)} on average` }, // the lowest wins, so it is counted down from 7
  rules: { min: 1, of: (p) => of(p).rules, say: (v) => `${v} ${v === 1 ? 'rule' : 'rules'}`, tell: (v) => `Made ${v === 1 ? 'a rule' : `${v} rules`}` },
  skips: { min: 1, of: (p) => of(p).skips, say: (v) => `${v} ${v === 1 ? 'card' : 'cards'}`, tell: (v) => `Skipped ${v === 1 ? 'a card' : `${v} cards`}` },
};
const DRY = { sips: { title: 'Well hydrated', note: 'Most sips' }, cups: { title: 'Clean glass', note: 'Most cups finished' }, big: { title: 'Gym membership', note: 'Most push-ups', say: (v) => `${v * 10} push-ups`, tell: (v) => `Did ${v * 10} push-ups` } };
// Only someone who really has the top number gets an award. When people tie, it goes to whoever has none yet.
// If the whole table ties, nobody stood out and the award stays in the box.
export function awards(players, mode, list = AWARDS) {
  const open = list.map((a) => { const r = RULE[a.id], v = players.map((p) => Math.round(r.of(p) * 1000) / 1000), top = Math.max(...v); return { a, r, top, who: top >= r.min ? players.filter((_, i) => v[i] === top) : [] }; }).filter((x) => x.who.length && x.who.length < Math.max(2, players.length));
  const owner = new Map(), give = (x, seen) => { for (const p of x.who) { if (seen.has(p)) continue; seen.add(p); if (!owner.has(p) || give(owner.get(p), seen)) { owner.set(p, x); return true; } } return false; };
  for (const x of open) give(x, new Set()); const got = new Map([...owner].map(([p, x]) => [x, p])), n = new Map([...owner.keys()].map((p) => [p, 1]));
  return open.map((x) => { let p = got.get(x); if (!p) { p = [...x.who].sort((a, b) => (n.get(a) || 0) - (n.get(b) || 0))[0]; n.set(p, (n.get(p) || 0) + 1); } const { say, tell, ...words } = (mode === 'dry' && DRY[x.a.id]) || {}; return { ...x.a, ...words, player: p, value: (say || x.r.say)(x.top), told: (tell || x.r.tell)(x.top) }; });
}

// The whole night in numbers, for the last page: what the table did together, everybody's sips from most to least, and who stood out.
export function rundown(players, mode, rounds) {
  const sum = (f) => players.reduce((n, p) => n + f(p), 0), stat = (k) => sum((p) => of(p)[k]), all = awards(players, mode, [...AWARDS, ...MORE]), top = all.find((a) => a.id === 'sips');
  return {
    totals: [['Sips', stat('sips')], ['Rolls', sum((p) => p.rolls)], ['Rounds', rounds], ['Dares', stat('dares')]],
    sips: [...players].sort((a, b) => of(b).sips - of(a).sips || (b === top?.player) - (a === top?.player)).map((p) => ({ player: p, value: of(p).sips, title: top?.player === p ? top.title : '' })), facts: all.filter((a) => a !== top),
    best: all.filter((a) => AWARDS.some((b) => b.id === a.id)), // for the shared picture: from the same count, so both name the same people
  };
}
