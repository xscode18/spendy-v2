// Everything drawn in HTML on top of the 3D canvas. This file wires the parts together and holds the
// screens used during a turn; the lobby, menu and one-off screens are in game/ui.
import { sfx } from './audio.js';
import { h, clockText, calm, deep, fit, skins } from './ui/dom.js';
import { I } from './ui/icons.js';
import { createLobby } from './ui/lobby.js';
import { createMenu } from './ui/menu.js';
import { createExtras } from './ui/extras.js';
export { h, clockText };
skins();

export function createUI(root, on) {
  skins();
  const canvas = h('canvas', { class: 's-canvas', 'aria-label': 'Sendy game board' });
  const top = h('div', { class: 's-top' }), dock = h('div', { class: 's-dock' }), leaving = h('div', { class: 's-dock s-leaving', 'aria-hidden': 'true' }), toasts = h('div', { class: 's-toasts', role: 'status' }), plaques = h('div', { class: 's-plaques' }), live = h('p', { class: 's-sr', 'aria-live': 'polite' });
  const count = h('div', { class: 's-count', hidden: true }), sheet = h('div', { class: 's-modal', hidden: true });
  root.append(canvas, h('div', { class: 's-vignette' }), h('div', { class: 's-scrim' }), top, count, dock, toasts, plaques, live, sheet, leaving);

  const btn = (label, fn, cls = '', extra = {}) => h('button', { type: 'button', class: `s-btn ${cls}`, onclick: () => { sfx.tap(); fn(); }, ...extra }, label);
  // A cup seen from above: rim, white wall, then the player's colour with their initial.
  const dot = (p) => h('i', { class: `s-dot${(p.tag || '').length > 1 ? ' two' : ''}`, style: { '--c': p.color, '--d': deep(p.color) } }, p.tag || '?');
  const say = (t) => { live.textContent = t; };
  const still = () => ctx.prefs.shake === false || calm(), sync = () => root.classList.toggle('s-calm', ctx.prefs.shake === false);

  // Tells the game how much of the screen the controls cover. In a wide, short window they sit at the
  // side, so the picture keeps nearly the full height.
  const side = () => { const w = root.clientWidth, t = root.clientHeight; return t > 0 && t < 520 && w > t * 1.2; };
  const report = () => { const s = side(); root.classList.toggle('s-side', s); on.layout(s ? 0 : top.offsetHeight, s ? (dock.dataset.kind === 'turn' || dock.dataset.kind === 'card' ? 50 : 8) : dock.offsetHeight); };
  let asked = 0; const relayout = () => { if (!side() || asked) return; asked = requestAnimationFrame(() => { asked = 0; report(); }); };
  new ResizeObserver(report).observe(dock); new ResizeObserver(report).observe(root);

  // Swaps what is in the dock. The old controls drop away while the new ones rise.
  let keys = false; root.addEventListener('keydown', () => { keys = true; }, true); root.addEventListener('pointerdown', () => { keys = false; }, true);
  function setDock(kind, ...k) {
    const old = [...dock.children]; dock.replaceChildren(...k); dock.dataset.kind = root.dataset.dock = kind || ''; dock.classList.remove('in'); void dock.offsetWidth; dock.classList.add('in');
    if (old.length && dock.animate && !still()) {
      for (const o of old) { o.inert = true; o.querySelectorAll('[id]').forEach((x) => x.removeAttribute('id')); } leaving.dataset.kind = dock.dataset.was || ''; leaving.replaceChildren(...old);
      const a = leaving.animate([{ transform: 'none', opacity: 1 }, { transform: 'translateY(46px)', opacity: 0 }], { duration: 170, easing: 'cubic-bezier(.5,0,.9,.5)', fill: 'forwards' }); a.onfinish = () => { if (leaving.contains(old[0])) leaving.replaceChildren(); a.cancel(); };
    }
    dock.dataset.was = kind || ''; relayout(); if (keys && k.length && (document.activeElement === document.body || !document.activeElement)) dock.querySelector('.s-btn.big:not(:disabled)')?.focus({ preventScroll: true });
  }
  function toast(text, ms = 2600) {
    const t = h('div', { class: 's-toast' }, h('span', {}, text)); toasts.replaceChildren(t);
    clearTimeout(toast.t); toast.t = setTimeout(() => { t.classList.add('out'); toast.t = setTimeout(() => t.remove(), 320); }, ms);
  }
  // Keeps keyboard and screen reader focus inside whatever is open on top.
  const locks = { menu: false, photo: false }, inert = (v, photo) => { locks[photo ? 'photo' : 'menu'] = v; const any = locks.menu || locks.photo; top.inert = dock.inert = any; };

  const ctx = { sync, root, on, top, dock, sheet, plaques, btn, dot, say, still, setDock, toast, inert, prefs: { sound: true, shake: true, music: 0.6, fx: 0.9, haptics: 0.8, theme: 'pool', die: 'classic', dares: [], rules: [] } };
  const lobbyUI = createLobby(ctx); ctx.lobbyTop = lobbyUI.drawTop; const menuUI = createMenu(ctx), more = createExtras(ctx);
  function lobby(s, saved, prefs) { if (prefs) ctx.prefs = prefs; sync(); count.hidden = true; pill = null; lobbyUI.open(s, saved); }

  /* ----- in game ----- */
  let pill = null;
  function bar(s) {
    root.dataset.scene = 'play'; const cur = s.players[s.turn], strip = h('ol', { class: 's-strip', 'aria-label': 'Turn order and tile' }, s.players.map((p) => h('li', { class: p === cur ? 'on' : '', 'aria-current': p === cur && 'true', 'aria-label': `${p.name}, tile ${p.pos}` }, dot(p), h('b', {}, String(p.pos)))));
    pill = h('button', { type: 'button', class: 's-pill', onclick: () => { sfx.tap(); on.menu('timers'); }, hidden: true });
    const was = top.querySelector('.s-strip')?.scrollLeft || 0; top.replaceChildren(h('button', { type: 'button', class: 's-round', 'aria-label': 'Menu', html: I.menu, onclick: () => { sfx.tap(); on.menu(); } }), strip, pill);
    timers(s.timers);
    const o = strip.querySelector('.on'); if (o) { const x = o.offsetLeft - strip.offsetLeft - strip.clientWidth / 2 + 32; strip.scrollLeft = was; if (strip.scrollTo && !still()) strip.scrollTo({ left: x, behavior: 'smooth' }); else strip.scrollLeft = x; }
  }
  function timers(list) {
    if (!pill) return; const now = Date.now(), run = list.filter((t) => t.endsAt > now).sort((a, b) => a.endsAt - b.endsAt), n = list.length;
    pill.hidden = !n; if (!n) return; const key = run[0] ? clockText(run[0].endsAt - now) : 'Done';
    pill.classList.toggle('done', !run.length || run.length < n); if (pill.dataset.k !== key + n) { pill.dataset.k = key + n; pill.innerHTML = I.clock; pill.append(h('span', {}, key), n > 1 ? h('em', {}, String(n)) : ''); pill.setAttribute('aria-label', `${n} timer${n > 1 ? 's' : ''}, ${key}`); }
  }
  function turn(p, first) {
    say(`${p.name}, your roll.`);
    let boardOn = false; const b = h('button', { type: 'button', class: 's-btn blue icon', 'aria-pressed': 'false', 'aria-label': 'See the whole board', html: I.board, onclick: () => { sfx.tap(); boardOn = !boardOn; b.setAttribute('aria-pressed', String(boardOn)); b.innerHTML = boardOn ? I.cup : I.board; on.board(boardOn); } });
    const name = h('h2', {}, `${p.name}, you’re up`);
    setDock('turn', h('div', { class: 's-turn', style: { '--c': p.color } }, h('div', { class: 's-tape' }, name), h('div', { class: 's-row' }, btn('Roll', () => on.roll(), 'red big'), b), h('p', { class: 's-hint' }, first ? 'Tap Roll, or flick up to throw the die yourself' : 'Flick up to throw. Tap any tile to see what it does.'))); fit(name, 28, 17);
  }
  const clearDock = () => setDock('');

  // Buttons under a card. While the chug timer runs an empty row keeps the dock the same height, so the card
  // under the timer stays still and Stop is right where Start was. Resolves with the id of whichever one was pressed.
  function choose(info, opts = {}) {
    say(`${info.title}. ${opts.text || info.text}`);
    return new Promise((res) => {
      const extra = opts.extra ? opts.extra(res) : null, links = [opts.idea && btn(opts.idea, () => opts.onIdea(), 'cream'), opts.skip && btn('Skip this one', () => res('skip'), 'cream')].filter(Boolean);
      setDock('card', h('div', { class: 's-card-dock' }, extra, btn(info.go, () => res('go'), `${opts.color || 'red'} big`, { id: 'sendy-go' }), (links.length > 0 || !count.hidden) && h('div', { class: 's-links' }, links)));
    });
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
    canvas, lobby, bar, timers, turn, clearDock, choose, ring, ringOff, toast, btn, dot, h, menu: (s, prefs, focus) => { menuUI.open(s, prefs, focus); sync(); }, closeMenu: menuUI.close, tickMenu: menuUI.tick, get menuOpen() { return menuUI.isOpen; }, ...more,
    finish: (w, order, o) => { root.dataset.scene = 'win'; more.finish(w, order, o || {}); },
  };
}
