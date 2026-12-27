// Twelve small achievements, kept on this device only. None of them is about drinking more.
import { THEMES } from './catalog.js';
import { KEYS, read, write } from './saves.js';

export const BADGES = [
  { id: 'first', title: 'House warming', note: 'Finished a first game.' },
  { id: 'crowd', title: 'Need a bigger table', note: 'Played with 8 people or more.' },
  { id: 'bounce', title: 'So close', note: 'Bounced off the Win tile.' },
  { id: 'sixes', title: 'Who brought this die', note: 'Three sixes in a row at one table.' },
  { id: 'water', title: 'Eight glasses a day', note: 'Everyone made it through a water round.' },
  { id: 'dry', title: 'Clear heads', note: 'Finished a No booze game.' },
  { id: 'comeback', title: 'Never in doubt', note: 'Won after being dead last.' },
  { id: 'dare', title: 'Did it for the story', note: 'Went through with a dare.' },
  { id: 'rules', title: 'Read the fine print', note: 'Three house rules running at once.' },
  { id: 'skip', title: 'Know your limit', note: 'Skipped a card. Good call.' },
  { id: 'photo', title: 'Say cheese', note: 'Took a picture in photo mode.' },
  { id: 'tour', title: 'World tour', note: 'Played in every setting.' },
];
export function createBadges(show) {
  const got = new Set(), seen = new Set(), known = (a, list) => (Array.isArray(a) ? a.filter((i) => list.some((x) => x.id === i)) : []);
  // Nothing is ever taken away, so what another tab has added since is simply joined to what is known here.
  const sync = () => { const raw = read(KEYS.badges) || {}; known(raw.got, BADGES).forEach((i) => got.add(i)); known(raw.themes, THEMES).forEach((i) => seen.add(i)); }; sync();
  const keep = () => write(KEYS.badges, { got: [...got], themes: [...seen] }), api = {
    // Another tab saved its own. If it had not heard of ours yet, they are put back.
    join() { const raw = read(KEYS.badges); sync(); if (got.size > known(raw?.got, BADGES).length || seen.size > known(raw?.themes, THEMES).length) keep(); },
    earn(id) { sync(); if (got.has(id)) return false; const b = BADGES.find((x) => x.id === id); if (!b) return false; got.add(id); keep(); show?.({ title: b.title, note: b.note }); return true; },
    visit(theme) { sync(); if (seen.has(theme) || !THEMES.some((t) => t.id === theme)) return; seen.add(theme); keep(); if (seen.size === THEMES.length) api.earn('tour'); },
    get list() { sync(); return BADGES.map((b) => ({ ...b, got: got.has(b.id) })); },
  };
  return api;
}
