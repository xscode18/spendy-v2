// Everything the game keeps on the device: the running game, settings, cup styles and the group's own lists.
// Nothing read from storage is trusted. A saved game is rebuilt field by field, or refused as a whole.
import { MODES, MAX_PLAYERS, WIN } from '../board.js';
import { COLORS, DICE, PLAIN, STYLE, THEMES } from './catalog.js';
import { cleanStats } from './stats.js';

export const KEYS = { game: 'sendy_v3', prefs: 'sendy_prefs', styles: 'sendy_styles', badges: 'sendy_badges', group: 'sendy_group', over: 'sendy_over' };
const LIMIT = 200000;
export const read = (k) => { try { const s = localStorage.getItem(k); return s && s.length < LIMIT ? JSON.parse(s) : null; } catch { return null; } };
export const write = (k, v) => { try { v ? localStorage.setItem(k, JSON.stringify(v)) : localStorage.removeItem(k); return true; } catch { return false; } };

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
// What a reader sees as one character. A flag or a family is several code points that only mean something together.
const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;
export const chars = (s) => (seg ? Array.from(seg.segment(s), (x) => x.segment) : s.match(/\p{RI}{2}|\P{M}[\p{M}\p{EMod}]*(?:\u200d\P{M}[\p{M}\p{EMod}]*)*|\p{M}+/gu) || []);
// One line of plain text: no control or direction-changing characters, no runs of spaces, cut by whole characters.
export const line = (v, max) => (typeof v !== 'string' ? '' : [...chars(v.slice(0, max * 8).replace(/[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, ' ').replace(/\s+/g, ' ').trim())].slice(0, max).join('').trim());
export const isColor = (c) => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c);

/* ----- styles ----- */
const has = (k, id) => STYLE[k].some(([i]) => i === id);
export function cleanStyle(s) { const out = { ...PLAIN }; if (isObj(s)) for (const k of Object.keys(PLAIN)) if (has(k, s[k])) out[k] = s[k]; return out; }
export const nameKey = (n) => line(n, 24).toLowerCase();
export function readStyles() {
  const raw = read(KEYS.styles), m = new Map(); if (!isObj(raw)) return m;
  for (const [k, v] of Object.entries(raw).slice(-200)) if (nameKey(k) && isObj(v)) m.set(nameKey(k), { ...cleanStyle(v), ...(isColor(v.color) ? { color: v.color } : {}) });
  return m;
}
export function saveStyle(name, style, color) {
  const k = nameKey(name); if (!k) return; const m = readStyles(); m.delete(k); m.set(k, { ...cleanStyle(style), ...(isColor(color) ? { color } : {}) });
  while (m.size > 200) m.delete(m.keys().next().value); write(KEYS.styles, Object.fromEntries(m));
}
export const styleFor = (name) => readStyles().get(nameKey(name)) || null;

/* ----- the group's own dares and rules ----- */
export function cleanList(a, max = 40, len = 80) { const out = [], seen = new Set(); if (Array.isArray(a)) for (const v of a.slice(0, 400)) { const t = line(v, len), k = t.toLowerCase(); if (t && !seen.has(k)) { seen.add(k); out.push(t); if (out.length >= max) break; } } return out; }

/* ----- settings ----- */
const level = (v, d) => (typeof v === 'number' && v >= 0 && v <= 1 ? v : d);
// `calm` is the phone's own Reduce Motion switch. It decides about motion unless someone set ours: `shakeSet` marks a
// choice that goes against the phone, or turns motion off. A plain `shake: true` was only ever the default being saved.
export function cleanPrefs(raw, calm = false) {
  const p = isObj(raw) ? raw : {}, set = typeof p.shake === 'boolean' && (p.shake === false || p.shakeSet === true);
  return {
    sound: typeof p.sound === 'boolean' ? p.sound : true, shake: set ? p.shake : !calm, shakeSet: set,
    music: level(p.music, 0.6), fx: level(p.fx, 0.9), haptics: level(p.haptics, 0.8), tilt: p.tilt === true,
    theme: THEMES.some((t) => t.id === p.theme) ? p.theme : 'pool', tier: ['low', 'medium', 'high', 'ultra'].includes(p.tier) ? p.tier : undefined, die: DICE.some(([d]) => d === p.die) ? p.die : 'classic',
    dares: cleanList(p.dares), rules: cleanList(p.rules), seen: p.seen === true,
  };
}

/* ----- who is at the table ----- */
// Kept for the evening, so a refresh after a win or in the lobby does not mean typing every name again.
export const saveGroup = (players, mode) => write(KEYS.group, players.length ? { at: Date.now(), mode, players: players.map((p) => ({ name: p.name, color: p.color })) } : null);
export function loadGroup(raw, now = Date.now()) {
  if (!isObj(raw) || !Array.isArray(raw.players) || !(raw.at <= now + 60000 && raw.at > now - 432e5)) return null;
  return { mode: typeof raw.mode === 'string' && Object.hasOwn(MODES, raw.mode) ? raw.mode : 'full', players: raw.players.slice(0, MAX_PLAYERS).filter((p) => isObj(p) && line(p.name, 24)).map((p) => ({ name: line(p.name, 24), color: isColor(p.color) && COLORS.includes(p.color.toLowerCase()) ? p.color.toLowerCase() : null })) };
}

/* ----- the running game ----- */
// Version 3 is what the first release wrote. Version 4 adds stats, cup styles and two flags that say how far a turn got.
// `done` is the place of someone who reached Win and is out, `ask` that the table still has to say whether to play on, `won` the winning move.
export function loadGame(raw, now = Date.now()) {
  if (!isObj(raw) || (raw.v !== 3 && raw.v !== 4) || !Object.hasOwn(MODES, raw.mode)) return null;
  if (!Array.isArray(raw.players) || raw.players.length < 2 || raw.players.length > MAX_PLAYERS) return null;
  const ids = new Set(), names = new Set(), players = [], move = (m) => (isObj(m) && ids.has(m.id) && int(m.n, 1, 6) && int(m.from, 0, WIN - 1) && int(m.seed, 0, 4294967295) ? { id: m.id, n: m.n, from: m.from, seed: m.seed, aim: { x: aim(m.aim?.x, -1), z: aim(m.aim?.z, 0) } } : null);
  for (const q of raw.players) {
    if (!isObj(q) || !int(q.pos, 0, WIN)) return null; const name = line(q.name, 24), id = typeof q.id === 'string' && /^[\w-]{1,40}$/.test(q.id) ? q.id : null, key = name.toLowerCase();
    if (!name || !id || ids.has(id) || names.has(key)) return null; ids.add(id); names.add(key);
    players.push({ id, name, tag: tagOf(q.tag, name), pos: q.pos, color: isColor(q.color) ? q.color : COLORS[players.length], rolls: int(q.rolls, 0, 1e6) ? q.rolls : 0, style: cleanStyle(q.style), stats: cleanStats(q.stats), done: q.pos === WIN && int(q.done, 1, 99) ? q.done : 0 });
  }
  if (players.every((p) => p.done)) return null; const done = players.filter((p) => p.done), won = move(raw.won); if (new Set(done.map((p) => p.done)).size < done.length) return null;
  if (!int(raw.turn, 0, players.length - 1)) return null;
  const last = move(raw.last);
  return {
    v: 4, mode: raw.mode, players, turn: raw.turn, round: int(raw.round, 1, 1e6) ? raw.round : 1, pending: raw.pending === true, passed: raw.passed === true, water: raw.water === true, last, won: done.some((p) => p.id === won?.id) ? won : null, ask: raw.ask === true && done.length > 0, rose: raw.rose === true && done.length > 0,
    timers: (Array.isArray(raw.timers) ? raw.timers : []).filter((t) => isObj(t) && Number.isFinite(t.endsAt) && t.endsAt > now - 120000 && t.endsAt < now + 3660000 && line(t.label, 60)).slice(0, 60).map((t, i) => ({ id: line(t.id, 40) || `t${i}`, label: line(t.label, 60), endsAt: t.endsAt, ...(t.rang === true ? { rang: true } : {}) })),
    rules: (Array.isArray(raw.rules) ? raw.rules : []).filter((r) => isObj(r) && line(r.text, 80)).slice(0, 100).map((r) => ({ by: line(r.by, 24), text: line(r.text, 80) })),
  };
}
// Earlier versions kept only the first piece of a combined emoji, so a flag came back as a boxed letter.
const tagOf = (v, name) => { const t = line(v, 2), first = chars(name)[0]; return !t || (first !== t && first.startsWith(t)) ? first.toUpperCase() : t; };
const aim = (v, lo) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(lo, v)) : 0);
