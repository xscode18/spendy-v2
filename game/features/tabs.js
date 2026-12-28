// The game can be open in two tabs, or in an old one left in the background. Each tab holds its own copy of everything,
// so before writing it looks at what is stored now and changes only what was changed here.
import { KEYS, cleanList, cleanPrefs, loadGame, read, write } from './saves.js';

const LISTS = ['dares', 'rules'], text = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
// `was` is the list both sides started from: what either one added stays, what either one took out goes.
const merge = (stored, was, mine) => cleanList([...stored.filter((x) => !was.includes(x) || mine.includes(x)), ...mine.filter((x) => !was.includes(x))]);

/* ----- settings ----- */
// The group's own lists are shared at once. A volume or a setting picked in another tab does not jump here in the middle
// of a game: this tab keeps showing its own until it is opened again, and never writes that over the newer choice.
export function sharedPrefs(prefs) {
  const form = (p) => ({ ...p, shake: p.shakeSet ? p.shake : undefined }), stored = () => { const raw = read(KEYS.prefs); return raw && typeof raw === 'object' ? form(cleanPrefs(raw)) : null; }; let was = form(prefs);
  // A busy tab can write before it has heard of what was typed here a moment ago. Nobody deletes a line in another tab
  // within three seconds of typing it, so such a line was missed, not deleted, and is stored again.
  const typed = new Map(), young = (x) => Date.now() - typed.get(x) < 3000;
  const adopt = (now) => { if (now) for (const k of LISTS) { prefs[k] = merge(now[k], was[k].filter((x) => !(young(x) && prefs[k].includes(x))), prefs[k]); was[k] = now[k]; } };
  const api = {
    sync() { const now = stored(); adopt(now); if (now && LISTS.some((k) => prefs[k].some((x) => young(x) && !now[k].includes(x)))) api.save(); },
    save() {
      for (const k of LISTS) for (const x of prefs[k]) if (!was[k].includes(x)) typed.set(x, Date.now());
      const now = stored(); adopt(now); const mine = form(prefs), out = now ? { ...now } : mine; if (now) for (const k in mine) if (LISTS.includes(k) || mine[k] !== was[k]) out[k] = mine[k];
      if (write(KEYS.prefs, out)) was = mine; // not stored (full, or blocked): it still counts as a change, for the next try
    },
  }; return api;
}

/* ----- the running game ----- */
// There is one saved game on the phone: the one played last. This tab also keeps its own under the same name in
// sessionStorage, which lives as long as the tab, so a refresh brings back the game that was on this screen.
const own = (g) => { try { if (g) sessionStorage.setItem(KEYS.game, JSON.stringify(g)); else sessionStorage.removeItem(KEYS.game); } catch {} };
const ownGame = () => { try { return loadGame(JSON.parse(sessionStorage.getItem(KEYS.game))); } catch { return null; } };
const same = (a, b) => a.players.some((p) => b.players.some((q) => q.id === p.id)); // player ids are random, so sharing one means it is the same game
export function sharedGame() {
  let mine = text(KEYS.game); const put = (g) => { write(KEYS.game, g); mine = text(KEYS.game); };
  return {
    find() { const a = ownGame(), b = loadGame(read(KEYS.game)); return a && !(b && same(a, b)) ? a : b; },
    // The stored version of this game, if another tab has played on. From here on it counts as ours.
    newer(g) { if (text(KEYS.game) === mine) return null; const now = loadGame(read(KEYS.game)); if (!now || !same(now, g)) return null; mine = text(KEYS.game); return now; },
    // A finished game leaves its players' ids behind, so another tab that still shows it does not store it again by itself.
    over(g) { const a = read(KEYS.over); return Array.isArray(a) && g.players.some((p) => a.includes(p.id)); },
    get empty() { return text(KEYS.game) === null; },
    // False if another tab has played this same game further: then this copy is the old one and is not written.
    // `take` is for a game that someone starts here on purpose.
    save(g, take) {
      own(g); if (take) write(KEYS.over, null); if (text(KEYS.game) !== mine && !take) { const now = loadGame(read(KEYS.game)); if (now && same(now, g)) return false; if (document.hidden) return true; }
      put(g); return true;
    },
    end() { own(null); if (text(KEYS.game) !== mine) return; const g = read(KEYS.game); if (Array.isArray(g?.players)) write(KEYS.over, g.players.map((p) => p?.id)); put(null); }, // another tab's game stays
  };
}
