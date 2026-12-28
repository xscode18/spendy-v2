// Everything drawn in HTML on top of the 3D canvas. This file wires the parts together and holds the
// screens used during a turn; the lobby, menu and one-off screens are in game/ui.
import { sfx } from './audio.js';
import { h, clockText, calm, fit, oneTap, skins } from './ui/dom.js';
import { deep, pale } from './features/catalog.js';
import { I } from './ui/icons.js';
import { cup } from './ui/draw.js';
import { createLobby } from './ui/lobby.js';
import { createMenu } from './ui/menu.js';
import { createExtras } from './ui/extras.js';
export { h, clockText };
skins();

export function createUI(root, on) {
  skins(); oneTap(root); // first, so a dropped tap reaches nothing else
  const canvas = h('canvas', { class: 's-canvas', 'aria-label': 'Sendy game board' });
  const top = h('div', { class: 's-top' }), dock = h('div', { class: 's-dock' }), leaving = h('div', { class: 's-dock s-leaving', 'aria-hidden': 'true' }), toasts = h('div', { class: 's-toasts', role: 'status' }), plaques = h('div', { class: 's-plaques' }), live = h('p', { class: 's-sr', 'aria-live': 'polite' });
  const count = h('div', { class: 's-count', hidden: true }), sheet = h('div', { class: 's-modal', hidden: true });
  root.append(canvas, h('div', { class: 's-vignette' }), h('div', { class: 's-scrim' }), top, count, dock, toasts, plaques, live, sheet, leaving);

  // Every plastic button has its own scratches: the label decides which part of the scuffed sheet it is cut from.
  const scuff = (t) => { let k = 7; for (const c of String(t)) k = (k * 31 + c.charCodeAt(0)) >>> 0; return { '--sx': `${-(k % 230)}px`, '--sy': `${-((k >> 8) % 230)}px`, '--sw': `${205 + ((k >> 16) % 80)}px` }; };
  const btn = (label, fn, cls = '', extra = {}) => h('button', { type: 'button', class: `s-btn ${cls}`, style: /red|blue/.test(cls) ? scuff(label || cls) : {}, onclick: () => { sfx.tap(); fn(); }, ...extra }, label);
  // A cup seen from above: rim, white wall, then the player's exact colour with their initial, lettered like the cup.
  const dot = (p) => h('i', { class: `s-dot${(p.tag || '').length > 1 ? ' two' : ''}${pale(p.color) ? ' pale' : ''}`, style: { '--c': p.color, '--d': deep(p.color) } }, p.tag || '?');
  const say = (t) => { live.textContent = t; };
  const still = () => ctx.prefs.shake === false || calm(), sync = () => root.classList.toggle('s-calm', ctx.prefs.shake === false);

  // Tells the game how much of the screen the controls cover. In a wide, short window they sit at the
  // side, so the picture keeps nearly the full height.
  const side = () => { const w = root.clientWidth, t = root.clientHeight; return t > 0 && t < 520 && w > t * 1.2; };
  const report = () => { if (ctx.gliding) return; const s = side(); root.classList.toggle('s-side', s); const tray = ['lobby', 'win'].includes(dock.dataset.kind); if (dock.dataset.kind === 'turn' && !s) root.style.setProperty('--tape', `${dock.offsetHeight - 56}px`); pack(); on.layout(s ? 0 : top.offsetHeight, s ? (tray ? 8 : 50) : dock.offsetHeight, s && (tray || dock.dataset.kind === 'turn') ? dock.offsetWidth : 0); };
  let asked = 0; const relayout = () => { if (!side() || asked) return; asked = requestAnimationFrame(() => { asked = 0; report(); }); };
  new ResizeObserver(report).observe(dock); new ResizeObserver(report).observe(root);

  // Swaps what is in the dock. The old controls drop away while the new ones rise.
  let keys = false; const aided = (v) => root.classList.toggle('s-keys', v); // the focus ring shows while someone gets about with keys, not while they type a name
  root.addEventListener('keydown', (e) => { keys = true; if (e.key === 'Tab' || !e.target.matches?.('input[type=text]')) aided(true); }, true); root.addEventListener('pointerdown', () => { keys = false; aided(false); }, true);
  function setDock(kind, ...k) {
    ctx.gliding = false; const old = [...dock.children]; dock.replaceChildren(...k); dock.dataset.kind = root.dataset.dock = kind || ''; dock.classList.remove('in'); void dock.offsetWidth; if (!ctx.solid) dock.classList.add('in');
    if (old.length && dock.animate && !still() && !ctx.solid) { // `solid`: one panel turns into the next by itself
      for (const o of old) { o.inert = true; o.querySelectorAll('[id]').forEach((x) => { if (!x.closest('svg')) x.removeAttribute('id'); }); /* a drawing needs its own */ } leaving.dataset.kind = dock.dataset.was || ''; leaving.replaceChildren(...old);
      const a = leaving.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(46px)', opacity: 0 }], { duration: kind === 'win' && dock.dataset.was === 'win' ? 110 : 170, easing: 'cubic-bezier(.5,0,.9,.5)', fill: 'forwards' }); a.onfinish = () => { if (leaving.contains(old[0])) leaving.replaceChildren(); a.cancel(); };
    }
    dock.dataset.was = kind || ''; report(); relayout(); if (keys && k.length && (document.activeElement === document.body || !document.activeElement)) dock.querySelector('.s-btn.big:not(:disabled)')?.focus({ preventScroll: true });
  }
  function toast(text, ms = 2600) {
    const t = h('div', { class: 's-toast' }, h('span', {}, text)); toasts.replaceChildren(t);
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.classList.add('out'); toast.t = setTimeout(() => t.remove(), 320); }, ms);
  }
  // Keeps keyboard and screen reader focus inside whatever is open on top.
  const locks = { menu: false, photo: false }, inert = (v, photo) => { locks[photo ? 'photo' : 'menu'] = v; const any = locks.menu || locks.photo; top.inert = dock.inert = any; };

  const ctx = { sync, root, on, top, dock, sheet, plaques, btn, dot, say, still, setDock, report, toast, inert, prefs: { sound: true, shake: true, music: 0.6, fx: 0.9, haptics: 0.8, theme: 'pool', die: 'classic', dares: [], rules: [] } };
  const lobbyUI = createLobby(ctx); ctx.lobbyTop = lobbyUI.drawTop; const menuUI = createMenu(ctx), more = createExtras(ctx);
  function lobby(s, saved, prefs) { if (prefs) ctx.prefs = prefs; sync(); count.hidden = true; pill = null; lobbyUI.open(s, saved); }

  /* ----- in game ----- */
  let pill = null;
  function bar(s) {
    root.dataset.scene = 'play'; const cur = s.players[s.turn], chips = s.players.filter((p) => !p.done).map((p) => h('li', { class: p === cur ? 'on' : '', 'aria-current': p === cur && 'true', 'aria-label': `${p.name}, tile ${p.pos}` }, dot(p), h('b', {}, String(p.pos)))), strip = h('ol', { class: 's-strip', 'aria-label': 'Turn order and tile' }, chips);
    const rest = h('b', {}), all = h('li', { class: 's-rest-of', hidden: true }, h('button', { type: 'button', onclick: () => { sfx.tap(); on.menu('players'); } }, rest)); crowd = { strip, chips, all, rest, at: Math.max(0, s.players.filter((p) => !p.done).indexOf(cur)) };
    pill = h('button', { type: 'button', class: 's-pill', onclick: () => { sfx.tap(); on.menu('timers'); }, hidden: true });
    top.replaceChildren(h('button', { type: 'button', class: 's-round', 'aria-label': 'Menu', html: I.menu, onclick: () => { sfx.tap(); on.menu(); } }), strip, pill);
    timers(s.timers);
    pack();
  }
  // Only whole chips are shown. When a table does not fit, whoever is up comes first, then the next in line,
  // and the last chip counts the rest and opens the full list.
  let crowd = null;
  function pack() {
    if (!crowd?.strip.isConnected || !top.clientWidth) return; const { strip, chips, all, rest, at } = crowd, n = chips.length; all.hidden = true; for (const c of chips) c.hidden = false; strip.replaceChildren(...chips, all);
    const css = getComputedStyle(top), gap = 2, room = top.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight) - top.firstChild.offsetWidth - 8 - (pill.hidden ? 0 : pill.offsetWidth + 8) - 8, wide = chips.map((c) => c.offsetWidth + gap); if (!(room > 0) || !wide[0] || wide.reduce((a, b) => a + b, -gap) <= room) return;
    all.hidden = false; rest.textContent = `+${n - 1}`; let left = room - all.offsetWidth, k = 0; while (k < n - 1 && left >= wide[(at + k) % n]) left -= wide[(at + k++) % n]; k = Math.max(1, k);
    const order = chips.map((_, i) => chips[(at + i) % n]); order.forEach((c, i) => { c.hidden = i >= k; }); strip.replaceChildren(...order, all); rest.textContent = `+${n - k}`; all.firstChild.setAttribute('aria-label', `${n - k} more. See everyone`);
  }
  function timers(list) {
    if (!pill) return; const now = Date.now(), run = list.filter((t) => t.endsAt > now).sort((a, b) => a.endsAt - b.endsAt), n = list.length;
    const had = pill.hidden; pill.hidden = !n; if (had === !!n) pack(); if (!n) return; const key = run[0] ? clockText(run[0].endsAt - now) : 'Done';
    pill.classList.toggle('done', !run.length || run.length < n); if (pill.dataset.k !== key + n) { pill.dataset.k = key + n; pill.innerHTML = I.clock; pill.append(h('span', {}, key), n > 1 ? h('em', {}, String(n)) : ''); pill.setAttribute('aria-label', `${n} timer${n > 1 ? 's' : ''}, ${key}`); }
  }
  function turn(p, first) {
    say(`${p.name}, your roll.`);
    let boardOn = false; const b = h('button', { type: 'button', class: 's-btn blue icon', 'aria-pressed': 'false', 'aria-label': 'See the whole board', html: I.board, onclick: () => { sfx.tap(); boardOn = !boardOn; b.setAttribute('aria-pressed', String(boardOn)); b.innerHTML = boardOn ? I.cup : I.board; on.board(boardOn); } });
    const name = h('h2', {}, `${p.name}, you’re up`);
    setDock('turn', h('div', { class: 's-turn' }, h('div', { class: 's-tape' }, h('span', { 'aria-hidden': 'true', html: cup(p.color, p.style, p.tag || '?') }), name), h('div', { class: 's-row' }, btn('Roll', () => on.roll(), 'red big'), b), h('p', { class: 's-hint' }, first ? 'Tap Roll, or flick up to throw the die yourself' : 'Flick up to throw. Tap any tile to see what it does.'))); fit(name, 28, 17);
  }
  const clearDock = () => setDock('');

  // Buttons under a card. The row below the main button is always there, empty or not, so the button people
  // press most is at the same height on every card, and Stop is right where Start was. Anything a card needs
  // besides (a text box, who to swap with) goes above it. Resolves with the id of whichever one was pressed.
  function choose(info, opts = {}) {
    say(`${info.title}. ${opts.text || info.text}`);
    return new Promise((res) => {
      const extra = opts.extra ? opts.extra(res) : null, links = [opts.idea && btn(opts.idea, () => opts.onIdea(), 'cream'), opts.skip && btn('Skip this one', () => res('skip'), 'cream')].filter(Boolean);
      setDock('card', h('div', { class: 's-card-dock' }, extra && h('div', { class: 's-extra' }, extra), btn(info.go, () => res('go'), `${opts.color || 'red'} big`, { id: 'sendy-go' }), h('div', { class: 's-links' }, links)));
    });
  }
  // Who to swap with: a grid, so everyone can be compared at a glance. A big table scrolls, with a count of who is below.
  function targets(list, pick) {
    const n = list.length, cols = n < 2 ? 1 : n === 2 || n === 4 || list.some((p) => p.name.length > 8) ? 2 : 3, box = h('div', { class: 's-swap', role: 'group', 'aria-label': 'Who to swap with', style: { '--n': cols } }, list.map((p) => h('button', { type: 'button', onclick: () => { sfx.tap(); pick(p.id); } }, dot(p), h('span', { class: 's-name' }, p.name), h('small', {}, `tile ${p.pos}`)))), rest = h('b', { class: 's-more', 'aria-hidden': 'true', hidden: true });
    const mark = () => { const end = box.scrollTop + box.clientHeight, k = [...box.children].filter((c) => c.offsetTop - box.offsetTop + c.offsetHeight * 0.7 > end).length; rest.hidden = !box.clientHeight || !k; rest.textContent = `+${k} more`; box.classList.toggle('more', !rest.hidden); box.classList.toggle('past', box.scrollTop > 6); };
    box.addEventListener('scroll', mark, { passive: true }); new ResizeObserver(mark).observe(box); return h('div', { class: 's-targets' }, box, rest);
  }
  // Chug countdown: a kitchen timer laid over the picture on the card.
  const TICKS = Array.from({ length: 60 }, (_, i) => `<path d="M50 3.5v${i % 5 ? 2.5 : 5}" transform="rotate(${i * 6} 50 50)"/>`).join('');
  function ring(rect) {
    count.hidden = false; const cx = rect.x + rect.w / 2, cy = rect.y + rect.h * 0.292, d = rect.h * 0.42;
    Object.assign(count.style, { left: `${cx - d / 2}px`, top: `${cy - d / 2}px`, width: `${d}px`, height: `${d}px`, fontSize: `${d * 0.42}px` }); count.classList.remove('hot');
    count.innerHTML = `<svg viewBox="0 0 100 100" aria-hidden="true"><g class="t">${TICKS}</g><circle cx="50" cy="50" r="36"/><circle class="p" cx="50" cy="50" r="36" pathLength="1"/></svg><b></b>`;
    const b = count.querySelector('b'), p = count.querySelector('.p'); let shown = -1;
    return (left, total) => { const s = Math.ceil(left); p.style.strokeDashoffset = 1 - left / total; if (s === shown) return; shown = s; b.textContent = s; count.classList.toggle('hot', s <= 3); if (b.animate && !still()) b.animate([{ transform: 'scale(1.28)' }, { transform: 'scale(1)' }], { duration: 260, easing: 'cubic-bezier(.2,1.5,.4,1)' }); };
  }
  const ringOff = () => { count.hidden = true; };

  return {
    canvas, lobby, bar, timers, turn, clearDock, choose, targets, ring, ringOff, toast, say, sync, placeTop: () => ctx.lobbyTop(), btn, dot, h, menu: (s, prefs, focus, extra) => { menuUI.open(s, prefs, focus, extra); sync(); }, closeMenu: menuUI.close, tickMenu: menuUI.tick, get menuOpen() { return menuUI.isOpen; }, ...more,
    ask: (p, order, res) => { root.dataset.scene = 'win'; more.ask(p, order, res); },
    finish: (w, order, o) => { const again = !!root.querySelector('.s-dock:not(.s-leaving) .s-win'); root.dataset.scene = 'win'; more.finish(w, order, { ...o, again }); },
  };
}
