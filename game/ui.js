// Everything drawn in HTML on top of the 3D canvas: lobby, turn bar, card buttons, menu.
import { MODES, MAX_PLAYERS } from './board.js';
import { sfx, sound } from './audio.js';

const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" ${extra}>${d}</svg>`;
const I = {
  menu: svg('<path d="M4 7h16M4 12h16M4 17h16"/>'), x: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
  clock: svg('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/>'), plus: svg('<path d="M12 5v14M5 12h14"/>'),
  board: svg('<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M4 12h16M12 4v16"/>'), cup: svg('<path d="M6 5h12l-1.6 14.2a1.5 1.5 0 0 1-1.5 1.3H9.1a1.5 1.5 0 0 1-1.5-1.3zM5 5h14"/>'),
};
export function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'html') e.innerHTML = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const [n, s] of Object.entries(v)) e.style.setProperty(n, s); else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter((x) => x != null && x !== false)); return e;
}
export const clockText = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export function createUI(root, on) {
  const canvas = h('canvas', { class: 's-canvas', 'aria-label': 'Sendy game board' });
  const top = h('div', { class: 's-top' }), dock = h('div', { class: 's-dock' }), toasts = h('div', { class: 's-toasts', role: 'status' }), live = h('p', { class: 's-sr', 'aria-live': 'polite' });
  const count = h('div', { class: 's-count', hidden: true }), sheet = h('div', { class: 's-modal', hidden: true });
  root.append(canvas, h('div', { class: 's-vignette' }), top, count, dock, toasts, live, sheet);
  new ResizeObserver(() => on.layout(top.offsetHeight, dock.offsetHeight)).observe(dock);

  const btn = (label, fn, cls = '', extra = {}) => h('button', { type: 'button', class: `s-btn ${cls}`, onclick: () => { sfx.tap(); fn(); }, ...extra }, label);
  const dot = (p) => h('i', { class: `s-dot${(p.tag || '').length > 1 ? ' two' : ''}`, style: { '--c': p.color } }, p.tag || '?');
  const setDock = (...k) => { dock.replaceChildren(...k); dock.classList.remove('in'); void dock.offsetWidth; dock.classList.add('in'); };

  function toast(text, ms = 2600) {
    const t = h('div', { class: 's-toast' }, text); toasts.replaceChildren(t);
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.add('out'), ms);
  }

  /* ----- lobby ----- */
  let draft = '';
  function lobby(s, saved) {
    top.replaceChildren(); count.hidden = true;
    const input = h('input', { id: 'sendy-name', type: 'text', maxlength: 14, placeholder: 'Player name', 'aria-label': 'Player name', autocomplete: 'off', autocapitalize: 'words', enterkeyhint: 'done', oninput: () => { draft = input.value; } });
    input.value = draft;
    const list = h('ul', { class: 's-players' }), go = btn('', () => on.start(), 'red big'), note = h('p', { class: 's-note' }), err = h('p', { class: 's-err', role: 'alert' });
    const modes = h('div', { class: 's-modes', role: 'radiogroup', 'aria-label': 'Game mode' });
    const draw = () => {
      list.replaceChildren(...s.players.map((p) => h('li', {}, dot(p), h('span', {}, p.name), h('button', { type: 'button', 'aria-label': `Remove ${p.name}`, html: I.x, onclick: () => { on.remove(p.id); draw(); } }))));
      list.hidden = !s.players.length;
      const need = 2 - s.players.length; go.textContent = need > 0 ? (need === 2 ? 'Add 2 players to start' : 'Add 1 more player') : `Start with ${s.players.length} players`; go.disabled = need > 0;
      modes.replaceChildren(...Object.entries(MODES).map(([k, m]) => h('button', { type: 'button', role: 'radio', 'aria-checked': String(s.mode === k), onclick: () => { sfx.tap(); on.mode(k); draw(); } }, m.name)));
      note.textContent = MODES[s.mode].note;
    };
    const form = h('form', { class: 's-add', onsubmit: (e) => { e.preventDefault(); sound.unlock(); const r = on.add(input.value); err.textContent = r || ''; if (!r) { input.value = draft = ''; draw(); list.scrollTop = 1e6; } input.focus(); } }, input, h('button', { type: 'submit', class: 's-btn blue', 'aria-label': 'Add player', html: I.plus }));
    draw();
    setDock(h('div', { class: 's-panel s-lobby' }, form, err, list, modes, note, go, saved && btn(`Continue last game (${saved.players.map((p) => p.name).slice(0, 3).join(', ')}${saved.players.length > 3 ? ` +${saved.players.length - 3}` : ''})`, on.resume, 'ghost'), h('p', { class: 's-credit' }, 'made by ', h('b', {}, 'Xavier.balls'))));
  }

  /* ----- in game ----- */
  let pill;
  function bar(s) {
    const cur = s.players[s.turn], strip = h('ol', { class: 's-strip', 'aria-label': 'Turn order' }, s.players.map((p) => h('li', { class: p === cur ? 'on' : '' }, dot(p), h('b', {}, String(p.pos)))));
    pill = h('button', { type: 'button', class: 's-pill', onclick: () => { sfx.tap(); on.menu('timers'); }, hidden: true });
    top.replaceChildren(h('button', { type: 'button', class: 's-round', 'aria-label': 'Menu', html: I.menu, onclick: () => { sfx.tap(); on.menu(); } }), strip, pill);
    timers(s.timers);
    const o = strip.querySelector('.on'); if (o) strip.scrollLeft = o.offsetLeft - strip.offsetLeft - strip.clientWidth / 2 + 28;
  }
  function timers(list) {
    if (!pill) return; const now = Date.now(), run = list.filter((t) => t.endsAt > now).sort((a, b) => a.endsAt - b.endsAt), n = list.length;
    pill.hidden = !n; if (!n) return; const key = run[0] ? clockText(run[0].endsAt - now) : 'Done';
    pill.classList.toggle('done', !run.length || run.length < n); if (pill.dataset.k !== key + n) { pill.dataset.k = key + n; pill.innerHTML = I.clock; pill.append(h('span', {}, key), n > 1 ? h('em', {}, String(n)) : ''); pill.setAttribute('aria-label', `${n} timer${n > 1 ? 's' : ''}, ${key}`); }
  }
  function turn(p, first) {
    live.textContent = `${p.name}, your roll.`;
    let boardOn = false; const b = h('button', { type: 'button', class: 's-btn white icon', 'aria-pressed': 'false', 'aria-label': 'See the whole board', html: I.board, onclick: () => { sfx.tap(); boardOn = !boardOn; b.setAttribute('aria-pressed', String(boardOn)); on.board(boardOn); } });
    setDock(h('div', { class: 's-turn' }, h('h2', {}, `${p.name}, you’re up`), h('div', { class: 's-row' }, btn('Roll', () => on.roll(), 'red big'), b), h('p', { class: 's-hint' }, first ? 'Tap Roll, or flick up to throw the die yourself' : 'Flick up to throw. Tap any tile to see what it does.')));
  }
  const clearDock = () => setDock();

  // Buttons under a card. Resolves with the id of whichever one was pressed.
  function choose(info, opts = {}) {
    live.textContent = `${info.title}. ${opts.text || info.text}`;
    return new Promise((res) => {
      const extra = opts.extra ? opts.extra(res) : null;
      setDock(h('div', { class: 's-card-dock' }, extra, btn(info.go, () => res('go'), `${opts.color || 'red'} big`, { id: 'sendy-go' }), h('div', { class: 's-links' }, opts.idea && btn(opts.idea, () => opts.onIdea(), 'link'), opts.skip && btn('Skip this one', () => res('skip'), 'link'))));
    });
  }
  function ring(rect) {
    count.hidden = false; const cx = rect.x + rect.w / 2, cy = rect.y + rect.h * 0.292, d = rect.h * 0.4;
    Object.assign(count.style, { left: `${cx - d / 2}px`, top: `${cy - d / 2}px`, width: `${d}px`, height: `${d}px`, fontSize: `${d * 0.5}px` });
    count.innerHTML = '<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44"/><circle class="p" cx="50" cy="50" r="44" pathLength="1"/></svg><b></b>';
    const b = count.querySelector('b'), p = count.querySelector('.p'); return (left, total) => { b.textContent = Math.ceil(left); p.style.strokeDashoffset = 1 - left / total; };
  }
  const ringOff = () => { count.hidden = true; };

  function finish(w, order) {
    live.textContent = `${w.name} wins.`;
    setDock(h('div', { class: 's-panel s-win' }, h('h1', {}, `${w.name} sent it`), h('ol', {}, order.slice(0, 4).map((p, i) => h('li', {}, h('b', {}, String(i + 1)), dot(p), h('span', {}, p.name), h('small', {}, i ? `${34 - p.pos} away` : `${p.rolls} rolls`)))), btn('Rematch', () => on.rematch(), 'red big'), h('p', { class: 's-note' }, `${order[order.length - 1].name} finished last, so they roll first.`), btn('Change players', () => on.lobby(), 'link')));
  }

  /* ----- menu ----- */
  let back;
  function closeMenu() { sheet.hidden = true; sheet.replaceChildren(); back && back.focus && back.focus(); on.menuClosed(); }
  function menu(s, prefs, focus) {
    back = document.activeElement;
    const sec = (t, ...k) => h('section', {}, h('h3', {}, t), ...k), name = h('input', { id: 'sendy-join', type: 'text', maxlength: 14, placeholder: 'Someone just showed up', 'aria-label': 'New player name', autocomplete: 'off' });
    const redraw = (f) => menu(s, prefs, f), now = Date.now(), err = h('p', { class: 's-err', role: 'alert' });
    const toggle = (k, label) => h('button', { type: 'button', class: 's-toggle', role: 'switch', 'aria-checked': String(!!prefs[k]), onclick: (e) => { prefs[k] = !prefs[k]; e.currentTarget.setAttribute('aria-checked', String(prefs[k])); on.prefs(); sfx.tap(); } }, h('span', {}, label), h('i'));
    const parts = {
      timers: !!s.timers.length && sec('Timers', h('ul', { class: 's-list' }, s.timers.map((t) => h('li', { 'data-end': t.endsAt }, h('span', {}, t.label), h('b', { class: 's-left' }, t.endsAt > now ? clockText(t.endsAt - now) : 'Done'), h('button', { type: 'button', 'aria-label': `Clear ${t.label}`, html: I.x, onclick: () => { on.clearTimer(t.id); redraw('timers'); } }))))),
      rules: !!s.rules.length && sec('House rules', h('ul', { class: 's-list' }, s.rules.map((r) => h('li', {}, h('span', {}, r.text), h('small', {}, r.by), h('button', { type: 'button', 'aria-label': 'Drop this rule', html: I.x, onclick: () => { on.dropRule(r); redraw('rules'); } }))))),
      players: sec('Players', h('ul', { class: 's-list' }, s.players.map((p) => h('li', {}, dot(p), h('span', {}, p.name), h('small', {}, `tile ${p.pos}`), h('button', { type: 'button', 'aria-label': `Remove ${p.name} from the game`, html: I.x, onclick: () => { if (s.players.length <= 2) { err.textContent = 'You need at least 2 players. End the game instead.'; return; } on.kick(p.id); redraw('players'); } })))),
        s.players.length < MAX_PLAYERS && h('form', { class: 's-add', onsubmit: (e) => { e.preventDefault(); const r = on.join(name.value); if (r) err.textContent = r; else redraw('players'); } }, name, h('button', { type: 'submit', class: 's-btn blue', 'aria-label': 'Add player', html: I.plus })), err),
      how: sec('How it works', h('p', {}, 'Roll, move, do what the tile says. First to land exactly on Win takes it. Roll too high and you bounce back.'), h('p', {}, 'Every 4 rounds is a water round. Anyone can skip any card, no questions.')),
      prefs: sec('Settings', toggle('sound', 'Sound'), toggle('shake', 'Camera shake')),
    };
    const end = btn('End this game', () => { if (end.dataset.sure) { closeMenu(); on.lobby(); } else { end.dataset.sure = 1; end.textContent = 'Tap again to end it for everyone'; } }, 'ghost');
    const order = focus === 'timers' ? ['timers', 'rules', 'players', 'how', 'prefs'] : ['rules', 'timers', 'players', 'how', 'prefs'];
    const box = h('div', { class: 's-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Menu' }, h('header', {}, h('h2', {}, 'Menu'), h('button', { type: 'button', class: 's-round', 'aria-label': 'Close menu', html: I.x, onclick: closeMenu })), order.map((k) => parts[k] || null), end);
    const y = sheet.firstChild ? sheet.firstChild.scrollTop : 0; sheet.hidden = false; sheet.replaceChildren(box); if (y) box.scrollTop = y; box.querySelector('header button').focus({ preventScroll: true });
    sheet.onclick = (e) => { if (e.target === sheet) closeMenu(); }; sheet.onkeydown = (e) => { if (e.key === 'Escape') closeMenu(); };
  }
  function tickMenu() { sheet.querySelectorAll('li[data-end]').forEach((l) => { const e = +l.dataset.end - Date.now(); l.querySelector('.s-left').textContent = e > 0 ? clockText(e) : 'Done'; }); }

  return { canvas, lobby, bar, timers, turn, clearDock, choose, ring, ringOff, finish, menu, closeMenu, tickMenu, toast, btn, dot, h, get menuOpen() { return !sheet.hidden; } };
}
