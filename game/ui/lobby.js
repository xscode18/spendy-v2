// The lobby: who is playing, how hard, and where. The cup editor and the setting picker take the lobby's
// place in the same tray, so the cups and letters stay in view above.
import { MODES } from '../board.js';
import { sfx, sound } from '../audio.js';
import { COLORS, STYLE, PLAIN, THEMES } from '../features/catalog.js';
import { h, arrows, fit, pager } from './dom.js';
import { I } from './icons.js';
import { cup, view } from './draw.js';

const COLOR_NAMES = ['Red', 'Blue', 'Green', 'Yellow', 'Purple', 'Orange', 'Pink', 'Teal', 'Navy', 'Lime', 'Brown', 'Sky', 'Wine', 'Slate', 'Lilac', 'Forest'];
const TABS = [['color', 'Colour'], ['pattern', 'Pattern'], ['sticker', 'Sticker'], ['hat', 'Hat'], ['lid', 'Lid'], ['straw', 'Straw'], ['trail', 'Trail']];
const same = (a, b) => (a || '').toLowerCase() === (b || '').toLowerCase();

// Postcards of every setting. Used here and in the menu. `now` says which one is chosen. `pick` may take a while and can
// be turned down (a setting that is not on the phone, without a connection), so the tick is checked again afterwards.
export function postcards(now, pick) {
  const box = h('div', { class: 's-cards', role: 'radiogroup', 'aria-label': 'Setting' }), draw = (id) => box.replaceChildren(...THEMES.map((t) => h('button', { type: 'button', role: 'radio', class: 's-post', 'aria-checked': String(t.id === id), 'aria-label': `${t.name}. ${t.note}`, tabindex: t.id === id ? 0 : -1, onclick: () => { if (now() === t.id) return; sfx.tap(); draw(t.id); at().focus({ preventScroll: true }); Promise.resolve(pick(t.id)).then(box.check); }, 'data-id': t.id }, h('span', { class: 's-print', html: view(t.id) }), h('b', {}, t.name), t.id === id && h('i', { class: 's-tick', html: I.check })))), at = () => box.querySelector('[aria-checked=true]');
  box.check = () => { if (!box.isConnected || at()?.dataset.id === now()) return; const held = box.contains(box.ownerDocument.activeElement); draw(now()); if (held) at()?.focus({ preventScroll: true }); };
  draw(now()); arrows(box, 'button'); return box;
}

export function createLobby(ctx) {
  const { on, btn, setDock, top, say } = ctx; let draft = '', S = null, saved = null, tab = 'color', check = null;
  const theme = () => THEMES.find((t) => t.id === ctx.prefs.theme) || THEMES[0];
  const setTheme = (id) => { ctx.prefs.theme = id; const done = on.theme ? on.theme(id) : on.prefs('theme'); drawTop(); say(`${theme().name}. ${theme().note}`); return done; };

  function drawTop() {
    const t = theme(); check?.(); // the picker, if it is open, always says the same as the sign
    top.replaceChildren(h('button', { type: 'button', class: 's-where', 'aria-label': `Setting: ${t.name}. Change it`, onclick: () => { sfx.tap(); places(); } }, h('span', { class: 's-print', html: view(t.id) }), h('span', { class: 's-where-name' }, t.name)),
      h('button', { type: 'button', class: 's-round', 'aria-label': 'Settings', html: I.gear, onclick: () => { sfx.tap(); on.menu('prefs'); } }));
  }

  function open(s, old) { S = s; saved = old; check = null; ctx.root.dataset.scene = 'lobby'; drawTop(); main(); }

  function main(focusId) {
    on.edit?.(null);
    const input = h('input', { id: 'sendy-name', type: 'text', maxlength: 14, placeholder: 'Player name', 'aria-label': 'Player name', autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false', enterkeyhint: 'done', oninput: () => { draft = input.value; err.textContent = ''; } });
    input.value = draft;
    const list = h('ul', { class: 's-players', 'aria-label': 'Players' }), rest = h('b', { class: 's-more', 'aria-hidden': 'true' }), roster = h('div', { class: 's-roster' }, list, rest), go = btn('', () => on.start(), 'red big'), note = h('p', { class: 's-note' }), err = h('p', { class: 's-err', role: 'alert' }), safe = h('p', { class: 's-safe' });
    const modes = h('div', { class: 's-modes', role: 'radiogroup', 'aria-label': 'Game mode' });
    const chip = (p, isNew) => h('li', { class: isNew ? 'new' : '' },
      h('button', { type: 'button', class: 's-tag', 'aria-label': `${p.name}. Edit cup`, 'data-id': p.id, onclick: () => { sfx.tap(); editor(p.id); } }, h('span', { class: 's-mini', html: cup(p.color, p.style, p.tag || '?') }), h('span', { class: 's-name' }, p.name)),
      h('button', { type: 'button', class: 's-x', 'aria-label': `Remove ${p.name}`, html: I.x, onclick: () => { const i = S.players.indexOf(p); on.remove(p.id); draw(); say(`${p.name} is out`); (list.querySelectorAll('.s-x')[Math.min(i, S.players.length - 1)] || input).focus({ preventScroll: true }); } }));
    // Whoever is below the edge is counted, so nobody seems to have gone missing.
    const peek = (again) => {
      const row = list.scrollWidth > list.clientWidth + 4, end = row ? list.scrollLeft + list.clientWidth : list.scrollTop + list.clientHeight, n = [...list.children].filter((c) => (row ? c.offsetLeft + c.offsetWidth * 0.6 : c.offsetTop + c.offsetHeight * 0.8) > end).length;
      list.classList.toggle('more', !row && n > 0); list.classList.toggle('side', row && n > 0); list.classList.toggle('from', row && list.scrollLeft > 6); list.classList.toggle('past', !row && list.scrollTop > 8); const same = rest.hidden === !n; rest.textContent = n ? `+${n} more` : ''; rest.hidden = !n; if (row && !same && again !== true) peek(true);
    };
    list.addEventListener('scroll', peek, { passive: true });
    const draw = (added) => {
      list.replaceChildren(...S.players.map((p) => chip(p, p.id === added))); roster.hidden = !S.players.length; list.classList.toggle('many', S.players.length > 6); peek();
      const need = 2 - S.players.length; go.textContent = need > 0 ? (need === 2 ? 'Add 2 players to start' : 'Add 1 more player') : `Start with ${S.players.length} players`; go.disabled = need > 0;
      [...modes.children].forEach((b) => { const yes = S.mode === b.dataset.k; b.setAttribute('aria-checked', String(yes)); b.tabIndex = yes ? 0 : -1; });
      note.textContent = MODES[S.mode].note; safe.textContent = S.mode === 'dry' ? '' : 'Drink responsibly. Never drink and drive.';
    };
    modes.append(...Object.entries(MODES).map(([k, m]) => h('button', { type: 'button', role: 'radio', 'data-k': k, onclick: () => { sfx.tap(); on.mode(k); draw(); say(MODES[k].note); } }, m.name))); arrows(modes, 'button');
    const form = h('form', { class: 's-add', onsubmit: (e) => {
      e.preventDefault(); sound.unlock(); const r = on.add(input.value); err.textContent = r || '';
      if (!r) { const p = S.players[S.players.length - 1]; input.value = draft = ''; draw(p?.id); list.scrollTop = 1e6; list.scrollLeft = 1e6; peek(); say(`${p?.name} is in. ${S.players.length} playing.`); } else { form.classList.remove('no'); void form.offsetWidth; form.classList.add('no'); } input.focus();
    } }, input, h('button', { type: 'submit', class: 's-btn blue', 'aria-label': 'Add player', html: I.plus }));
    const names = saved && saved.players.map((p) => p.name).slice(0, 3).join(', ') + (saved.players.length > 3 ? ` +${saved.players.length - 3}` : '');
    setDock('lobby', h('div', { class: 's-panel s-lobby' }, form, err, roster, modes, note, go, saved && btn(`Continue last game (${names})`, on.resume, 'ghost'),
      safe, h('p', { class: 's-credit' }, 'made by ', h('b', {}, 'Xavier.balls')))); // the maker's name is burned into the rim of the tray
    draw(); if (focusId) list.querySelector(`[data-id="${focusId}"]`)?.focus({ preventScroll: true });
  }

  // The editor and the picker take the lobby's place, so focus moves into them, and Escape goes back like Done does.
  // Escape is caught before the menu sees it: with the menu open on top, it belongs to the menu.
  function enter(first, done) {
    const at = ctx.dock.firstChild, doc = at.ownerDocument, key = (e) => { if (at.parentNode !== ctx.dock) doc.removeEventListener('keydown', key, true); else if (e.key === 'Escape' && ctx.sheet.hidden && !ctx.dock.inert) { e.preventDefault(); done(); } };
    doc.addEventListener('keydown', key, true); first?.focus({ preventScroll: true });
  }
  const head = (title, extra, done) => h('header', { class: 's-head' }, extra, title, h('button', { type: 'button', class: 's-btn cream small', onclick: () => { sfx.tap(); done(); } }, 'Done'));
  function places() {
    const note = h('p', { class: 's-note' }, theme().note), cards = postcards(() => theme().id, setTheme), done = () => { check = null; main(); top.querySelector('.s-where')?.focus({ preventScroll: true }); };
    setDock('lobby', h('div', { class: 's-panel s-places' }, head(h('h2', {}, 'Pick a spot'), null, done), cards, note)); check = () => { cards.check(); note.textContent = theme().note; }; enter(ctx.dock.querySelector('[aria-checked=true]'), done);
  }

  /* ----- cup editor ----- */
  function editor(id) {
    const p = S.players.find((q) => q.id === id); if (!p) return main(); on.edit?.(id);
    const big = h('span', { class: 's-hero' }), tabs = h('div', { class: 's-tabs', role: 'tablist', 'aria-label': 'What to change' }), row = h('div', { class: 's-chips', id: 's-chips', role: 'radiogroup' }), at = () => row.querySelector('[aria-checked=true]'), pages = pager(row, at);
    const style = () => ({ ...PLAIN, ...(p.style || {}) });
    const show = () => { big.innerHTML = cup(p.color, p.style, p.tag || '?'); };
    const setStyle = (k, v) => { const next = { ...style(), [k]: v }; if (on.style) on.style(p.id, next); p.style = next; };
    // Colours stay one to a player: taking a used one trades with its owner (main.js does the trade).
    const setColor = (hex) => { const o = S.players.find((q) => q !== p && same(q.color, hex)); if (same(p.color, hex)) return; if (!on.color) return; on.color(p.id, hex); if (o) ctx.toast(`${p.name} and ${o.name} swapped colours`); };
    const chips = (focus) => {
      const color = tab === 'color'; row.classList.toggle('swatches', color); row.setAttribute('aria-label', TABS.find((t) => t[0] === tab)[1]);
      row.replaceChildren(...(color ? COLORS.map((c, i) => {
        const o = S.players.find((q) => q !== p && same(q.color, c)), yes = same(p.color, c);
        return h('button', { type: 'button', role: 'radio', class: 's-swatch', style: { '--c': c }, 'aria-checked': String(yes), tabindex: yes ? 0 : -1, 'aria-label': `${COLOR_NAMES[i] || `Colour ${i + 1}`}${o ? `, swap with ${o.name}` : ''}`, onclick: () => { sfx.tap(); setColor(c); show(); chips(true); } }, yes ? h('i', { class: 's-tick', html: I.check }) : o && h('b', {}, o.tag || '?'));
      }) : STYLE[tab].map(([k, name]) => {
        const yes = style()[tab] === k; return h('button', { type: 'button', role: 'radio', class: 's-look', 'aria-checked': String(yes), tabindex: yes ? 0 : -1, onclick: () => { sfx.tap(); setStyle(tab, k); show(); chips(true); } }, h('span', { html: cup(p.color, { ...PLAIN, ...(tab === 'sticker' || tab === 'trail' ? {} : { pattern: tab === 'pattern' ? k : style().pattern }), [tab]: k }, tab === 'sticker' && k !== 'none' ? '' : p.tag || '?') }), h('small', {}, name), yes && h('i', { class: 's-tick', html: I.check }));
      })));
      if (!focus) row.scrollLeft = 0; const now = at(); if (now) { if (focus) now.focus({ preventScroll: true }); pages.show(now, focus && !ctx.still()); } pages.mark();
    };
    const pickTab = (k) => { tab = k; [...tabs.children].forEach((b) => { const yes = b.dataset.k === k; b.setAttribute('aria-selected', String(yes)); b.tabIndex = yes ? 0 : -1; }); chips(); };
    tabs.append(...TABS.map(([k, name]) => h('button', { type: 'button', role: 'tab', 'data-k': k, 'aria-controls': 's-chips', onclick: () => { sfx.tap(); pickTab(k); } }, h('span', { html: I[k] }), name))); arrows(tabs, 'button'); arrows(row, 'button');
    const any = (l) => l[Math.floor(Math.random() * l.length)][0];
    const shuffle = () => { const s = {}; for (const k of Object.keys(STYLE)) s[k] = Math.random() < (k === 'pattern' ? 0.9 : 0.55) ? any(STYLE[k]) : 'none'; if (s.hat !== 'none' && s.hat !== 'shades') { s.lid = 'none'; s.straw = 'none'; } if (on.style) on.style(p.id, s); p.style = s; show(); chips(); say('Shuffled'); };
    show(); const name = h('h2', {}, p.name);
    setDock('lobby', h('div', { class: 's-panel s-edit' }, head(name, big, () => main(p.id)), h('div', { class: 's-groove' }, tabs), row, pages.dots,
      h('div', { class: 's-row' }, h('button', { type: 'button', class: 's-btn cream small', onclick: () => { sfx.tap(); shuffle(); } }, h('span', { html: I.shuffle }), 'Shuffle'), h('button', { type: 'button', class: 's-btn cream small', onclick: () => { on.remove(p.id); main(); say(`${p.name} is out`); } }, h('span', { html: I.bin }), 'Take out'))));
    fit(name, 24, 15); pickTab(tab); enter(tabs.querySelector('[aria-selected=true]'), () => main(p.id)); say(`${p.name}’s cup`);
  }
  return { open, drawTop };
}
