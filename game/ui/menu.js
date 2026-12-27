// The menu: a tray of cards with three painted tabs. Table (this game), Settings, and Your cards.
import { MAX_PLAYERS } from '../board.js';
import { sfx } from '../audio.js';
import { DICE } from '../features/catalog.js';
import { tiltAsks } from '../features/tilt.js';
import { offersUltra } from '../world/tiers.js';
import { h, arrows, clockText, ends, trim, nth } from './dom.js';
import { I } from './icons.js';
import { die } from './draw.js';
import { postcards } from './lobby.js';

const TIERS = [[undefined, 'Auto'], ['low', 'Low'], ['medium', 'Medium'], ['high', 'High'], ['ultra', 'Ultra']];
const MOST = 40;

export function createMenu(ctx) {
  const { on, btn, dot, sheet, say } = ctx; let back = null, tab = 'table', gone = 0, badges = [];
  const card = (title, icon, ...k) => h('section', { class: 's-card' }, h('h3', {}, h('span', { html: I[icon] }), title), ...k);
  const row = (icon, ...k) => h('li', {}, icon, ...k);
  const cross = (label, fn) => h('button', { type: 'button', class: 's-x', 'aria-label': label, html: I.x, onclick: () => { sfx.tap(); fn(); } });

  function close() {
    if (sheet.hidden || sheet.classList.contains('out')) return; const done = () => { sheet.hidden = true; sheet.classList.remove('out'); sheet.replaceChildren(); };
    ctx.inert(false); clearTimeout(gone); if (sheet.animate && !ctx.still()) { sheet.classList.add('out'); gone = setTimeout(done, 190); } else done();
    back?.isConnected && back.focus?.({ preventScroll: true }); back = null; on.menuClosed?.();
  }

  function open(s, prefs, focus, more) {
    badges = more?.badges || badges;
    ctx.prefs = prefs || ctx.prefs; const P = ctx.prefs, lobby = ctx.root.dataset.scene === 'lobby', fresh = sheet.hidden || sheet.classList.contains('out'); clearTimeout(gone); sheet.classList.remove('out');
    if (fresh) { back = document.activeElement; tab = lobby || focus === 'prefs' ? 'prefs' : focus === 'customs' ? 'customs' : 'table'; }
    const redraw = (where) => { open(s, P, where); }, now = Date.now(), err = h('p', { class: 's-err', role: 'alert' });
    const change = (k, v) => { P[k] = v; ctx.sync(); return on.prefs(k); };

    /* this game */
    const timers = s.timers.length ? card('Timers', 'clock', h('ul', { class: 's-list' }, s.timers.map((t) => h('li', { 'data-end': t.endsAt }, h('span', {}, t.label), h('b', { class: 's-left' }, t.endsAt > now ? clockText(t.endsAt - now) : 'Done'), cross(`Clear ${t.label}`, () => { on.clearTimer(t.id); redraw('timers'); }))))) : null;
    const rules = s.rules.length ? card('House rules', 'crown', h('ul', { class: 's-list' }, s.rules.map((r) => h('li', {}, h('span', {}, r.text, h('small', {}, r.by)), cross(`Drop this rule: ${r.text}`, () => { on.dropRule(r); redraw('rules'); }))))) : null;
    const name = h('input', { id: 'sendy-join', type: 'text', maxlength: 14, placeholder: 'Add a latecomer', 'aria-label': 'New player name', autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', enterkeyhint: 'done' });
    const players = card('Players', 'people', h('ul', { class: 's-list' }, s.players.map((p) => row(dot(p), h('span', {}, p.name, h('small', {}, p.done ? `out in ${nth(s.players.filter((q) => q.done && q.done <= p.done).length)} place` : `tile ${p.pos}`)), cross(`Remove ${p.name} from the game`, () => { if (s.players.length <= 2) { err.textContent = 'You need at least 2 players. End the game instead.'; foot.hidden = false; return; } on.kick(p.id); redraw('players'); })))));
    const add = s.players.length < MAX_PLAYERS && h('form', { class: 's-add', onsubmit: (e) => { e.preventDefault(); const r = on.join(name.value); if (r) { err.textContent = r; name.focus(); } else redraw('players'); } }, name, h('button', { type: 'submit', class: 's-btn blue', 'aria-label': 'Add player', html: I.plus })), foot = h('div', { class: 's-foot' }, err, add);
    const how = card('How it works', 'book', h('p', {}, 'Roll, move, do what the tile says. First to land exactly on Win takes it. Roll too high and you bounce back.'), h('p', {}, 'When someone gets there, the rest can keep going for the next places or finish the game.'), h('p', {}, 'Every 4 rounds is a water round. Anyone can skip any card, no questions.'), h('p', {}, 'Tap any tile on the board to see what it does.'));
    const won = badges.filter((b) => b.got), shelf = badges.length > 0 && card('Achievements', 'pattern', h('p', { class: 's-small' }, `${won.length} of ${badges.length}, kept on this device.`), h('ul', { class: 's-list s-badges' }, [...won, ...badges.filter((b) => !b.got)].map((b) => h('li', { class: b.got ? 'got' : '' }, h('i', { html: b.got ? I.pattern : '', 'aria-hidden': 'true' }), h('span', {}, b.title, h('small', {}, b.note)), b.got ? h('em', {}, 'Done') : h('em', { class: 's-sr' }, 'Not yet')))));
    // The question is a new button, so the second half of a double tap cannot answer it (oneTap in dom.js).
    const end = btn('End this game', () => { const sure = btn('Tap again to end it for everyone', () => { close(); on.lobby(); }, 'red wide'); end.replaceWith(sure); sure.focus({ preventScroll: true }); }, 'cream wide');
    // Once somebody has made it to Win there are results to show, so the game is finished instead of dropped.
    const over = !lobby && ctx.root.dataset.scene === 'play' && s.players.some((p) => p.done) && btn('Finish game', () => { const sure = btn('Tap again to finish for everyone', () => { close(); on.finish(); }, 'red wide'); over.replaceWith(sure); sure.focus({ preventScroll: true }); }, 'cream wide');
    const photo = on.photo && h('button', { type: 'button', class: 's-btn cream wide', onclick: () => { sfx.tap(); close(); on.photo(); } }, h('span', { html: I.camera }), 'Photo mode');

    /* settings */
    const toggle = (k, label, icon) => h('button', { type: 'button', class: 's-toggle', role: 'switch', 'aria-checked': String(P[k] !== false), onclick: (e) => { const v = P[k] === false, b = e.currentTarget, show = () => b.setAttribute('aria-checked', String(P[k] !== false)); Promise.resolve(change(k, v)).then(show); show(); sfx.tap(); } }, h('span', { html: I[icon] }), h('span', { class: 'grow' }, label), h('i', { 'aria-hidden': 'true' }));
    const slider = (k, label, icon, dflt) => {
      const id = `s-${k}`, v0 = Math.round((typeof P[k] === 'number' ? P[k] : dflt) * 100), out = h('output', { for: id }, String(v0)), r = h('input', { id, type: 'range', min: 0, max: 100, step: 5, style: { '--v': v0 / 100 } });
      r.value = v0; r.addEventListener('input', () => { r.style.setProperty('--v', r.value / 100); out.textContent = r.value; change(k, r.value / 100); }); r.addEventListener('change', () => sfx.tap());
      return h('div', { class: 's-slide' }, h('label', { for: id }, h('span', { html: I[icon] }), label), out, r);
    };
    const pick = (label, list, current, fn, face) => { const box = h('div', { class: `s-pick${face ? ' faces' : ''}`, role: 'radiogroup', 'aria-label': label }), draw = (c) => box.replaceChildren(...list.map(([k, n]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(k === c), tabindex: k === c ? 0 : -1, onclick: () => { sfx.tap(); draw(k); fn(k); } }, face && h('span', { html: face(k) }), n))); draw(current); arrows(box, 'button'); return box; };
    const settings = [
      card('Sound and feel', 'sound', toggle('sound', 'Sound', 'sound'), slider('music', 'Music', 'music', 0.6), slider('fx', 'Effects', 'cup', 0.9), slider('haptics', 'Vibration', 'buzz', 0.8), toggle('shake', 'Camera shake', 'shake'), tiltAsks() && toggle('tilt', 'Tilt cards with the phone', 'card')),
      card('Setting', 'place', postcards(() => P.theme || 'pool', (id) => { P.theme = id; const done = on.theme ? on.theme(id) : change('theme', id); if (lobby) ctx.lobbyTop?.(); return done; })),
      card('Die', 'die', pick('Die', DICE, DICE.some((d) => d[0] === P.die) ? P.die : 'classic', (k) => { if (on.dieSkin) { on.dieSkin(k); P.die = k; } else change('die', k); }, die)),
      card('Picture quality', 'chip', pick('Picture quality', TIERS.filter(([k]) => k !== 'ultra' || P.tier === k || offersUltra()), P.tier || undefined, (k) => { on.tier(k); P.tier = k; }), h('p', { class: 's-small' }, 'Auto suits most phones. Go lower if it runs hot or slow.')),
    ];

    /* custom dares and rules */
    const editor = (key, title, icon, hint, place) => {
      const list = () => (Array.isArray(P[key]) ? P[key] : (P[key] = [])), ul = h('ul', { class: 's-list' }), bad = h('p', { class: 's-err', role: 'alert' }), box = h('input', { id: `sendy-my-${key}`, type: 'text', maxlength: 80, placeholder: place, 'aria-label': `New ${title.toLowerCase().replace(/^your /, '').replace(/s$/, '')}`, autocomplete: 'off', enterkeyhint: 'done' });
      const tell = () => { const out = { dares: P.dares || [], rules: P.rules || [] }; if (on.customs) on.customs(out); else on.prefs(key); }, draw = () => { ul.replaceChildren(...list().map((t) => h('li', {}, h('span', {}, t), cross(`Delete: ${t}`, () => { P[key] = list().filter((x) => x !== t); tell(); draw(); box.focus({ preventScroll: true }); })))); ul.hidden = !list().length; };
      draw(); return card(title, icon, h('p', { class: 's-small' }, hint), ul, h('form', { class: 's-put', onsubmit: (e) => {
        e.preventDefault(); const t = box.value.trim().replace(/\s+/g, ' '); bad.textContent = !t ? 'Write something first.' : list().some((x) => x.toLowerCase() === t.toLowerCase()) ? 'That one is already in.' : list().length >= MOST ? `That’s the max: ${MOST}.` : '';
        if (!bad.textContent) { P[key] = [...list(), t]; tell(); box.value = ''; draw(); say('Added'); } box.focus();
      } }, box, h('button', { type: 'submit', class: 's-btn blue', 'aria-label': `Add to ${title.toLowerCase()}`, html: I.plus })), bad);
    };
    const customs = [editor('dares', 'Your dares', 'flag', 'Mixed in when someone asks for an idea on a Dare card.', 'Write a dare'), editor('rules', 'Your rules', 'crown', 'Mixed in when someone asks for a suggestion on Make a rule.', 'Write a rule')];

    const pages = { table: lobby ? [how, shelf] : [...(focus === 'players' ? [players, rules, timers] : focus === 'timers' ? [timers, rules, players] : [rules, timers, players]), how, photo, over || end, shelf], prefs: settings, customs };
    const names = [['table', lobby ? 'How to play' : 'Table', lobby ? 'book' : 'people'], ['prefs', 'Settings', 'gear'], ['customs', 'Your cards', 'card']];
    const body = h('div', { class: 's-body' }), tabs = h('div', { class: 's-tabs', role: 'tablist', 'aria-label': 'Menu pages' }), panes = {};
    for (const [k, n] of names) { panes[k] = h('div', { role: 'tabpanel', id: `s-pane-${k}`, 'aria-label': n }, pages[k].filter(Boolean)); body.append(panes[k]); }
    // Once more when the letters are in: the first time a page is seen its text can still be wrapped for another font.
    const cut = () => { trim(body, panes[tab]); document.fonts?.ready?.then(() => { if (body.isConnected) trim(body, panes[tab]); }); };
    const turnTo = (k) => { tab = k; for (const n in panes) panes[n].hidden = n !== k; [...tabs.children].forEach((b) => { const yes = b.dataset.k === k; b.setAttribute('aria-selected', String(yes)); b.tabIndex = yes ? 0 : -1; }); foot.hidden = lobby || k !== 'table' || !(add || err.textContent); };
    tabs.append(...names.map(([k, n, i]) => h('button', { type: 'button', role: 'tab', 'data-k': k, 'aria-controls': `s-pane-${k}`, onclick: () => { sfx.tap(); turnTo(k); body.scrollTop = 0; cut(); } }, h('span', { html: I[i] }), n))); arrows(tabs, 'button'); turnTo(tab);
    const box = h('div', { class: `s-sheet${fresh ? ' in' : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Menu' }, h('header', { class: 's-head' }, h('h2', {}, 'Menu'), h('button', { type: 'button', class: 's-round', 'aria-label': 'Close menu', html: I.x, onclick: () => { sfx.tap(); close(); } })), tabs, body, h('i', { class: 's-below', 'aria-hidden': 'true' }), foot);
    const y = fresh ? 0 : sheet.querySelector('.s-body')?.scrollTop || 0; sheet.hidden = false; sheet.replaceChildren(box); cut(); if (y) body.scrollTop = y; ends(body)(); ctx.inert(true); box.querySelector('header button').focus({ preventScroll: true });
    sheet.onclick = (e) => { if (e.target === sheet) close(); };
    sheet.onkeydown = (e) => {
      if (e.key === 'Escape') { close(); return; } if (e.key !== 'Tab') return;
      const f = [...box.querySelectorAll('button,input')].filter((x) => !x.disabled && x.tabIndex >= 0 && x.getClientRects().length), a = document.activeElement; if (!f.length) return;
      if (e.shiftKey && a === f[0]) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    };
  }
  function tick() { sheet.querySelectorAll('li[data-end]').forEach((l) => { const e = +l.dataset.end - Date.now(); l.querySelector('.s-left').textContent = e > 0 ? clockText(e) : 'Done'; }); }
  return { open, close, tick, get isOpen() { return !sheet.hidden && !sheet.classList.contains('out'); } };
}
