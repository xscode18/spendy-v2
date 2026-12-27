// Screens that sit over the game for a moment: win podium, photo mode, replay, achievement plaque, theme wipe.
import { sfx } from '../audio.js';
import { WIN } from '../board.js';
import { h, later, fit } from './dom.js';
import { I } from './icons.js';
import { cup } from './draw.js';

export function createExtras(ctx) {
  const { on, btn, dot, root, setDock, say, toast } = ctx; let awarded = null; // what is on the win panel now

  /* ----- win ----- */
  let wonAt = -1e9, won = []; // badges earned by this win: they hang with the awards
  const badgePlate = (a) => h('li', { class: 's-award s-earned' }, h('b', {}, a.title), h('span', { html: I.pattern }), a.note && h('small', {}, a.note));
  function finish(w, order, { awards = [], canReplay = false, again = false } = {}) {
    if (!again) won = [];
    const last = order[order.length - 1], block = (p, i) => p && h('li', { class: `p${i + 1}` }, h('span', { class: 's-stand', html: cup(p.color, p.style, p.tag || '?') }), h('div', { class: 's-block' }, h('b', {}, String(i + 1)), h('span', { class: 's-name' }, p.name), h('small', {}, i ? `${WIN - p.pos} away` : `${p.rolls} rolls`)));
    const tool = (label, icon, fn, full) => h('button', { type: 'button', class: 's-btn cream tool', 'aria-label': full, onclick: async (e) => { const b = e.currentTarget; sfx.tap(); b.disabled = true; try { await fn(); } catch (x) { if (x?.name !== 'AbortError') toast('That didn’t work. Try again.'); } b.disabled = false; } }, h('span', { html: I[icon] }), label);
    const who = (a) => a.player?.name || (typeof a.player === 'string' && (order.find((p) => p.id === a.player)?.name || a.player)) || '', of = (a) => (typeof a.player === 'object' && a.player) || order.find((p) => p.id === a.player);
    // Places below the podium get full-width rows of their own. Awards are turned through one whole plate at a time.
    const rest = order.slice(3), told = rest.length > 0 && rest.length < 4, plates = awards.filter(who).map((a) => h('li', { class: 's-award' }, h('b', {}, a.title), h('span', {}, of(a) && dot(of(a)), h('span', { class: 's-name' }, who(a))), h('small', {}, [a.note, a.value].filter((x) => x != null && x !== '').join(', ')))).concat(won.map(badgePlate));
    const places = rest.length > 0 && h('ol', { class: `s-rest${rest.length > 3 ? ' long' : ''}`, start: 4, 'aria-label': 'Other places', ...(rest.length > 3 ? { tabindex: 0 } : {}) }, rest.map((p, i) => h('li', {}, h('b', {}, String(i + 4)), dot(p), h('span', { class: 's-name' }, p.name), p === last && h('em', {}, 'rolls first'), h('small', {}, `${WIN - p.pos} away`))));
    const strip = h('ul', { class: 's-awards', 'aria-label': 'Awards' }, plates), dots = h('div', { class: 's-dots', 'aria-hidden': 'true' });
    const count = () => { const n = strip.children.length; strip.hidden = !n; dots.hidden = n < 2; strip.classList.toggle('peek', n > 1); if (n > 1) strip.tabIndex = 0; dots.replaceChildren(...[...strip.children].map(() => h('i'))); panel?.classList.toggle('full', n > 0 && !!places); mark(); };
    const mark = () => { const n = dots.children.length - 1, k = Math.round((strip.scrollLeft / Math.max(1, strip.scrollWidth - strip.clientWidth)) * n) || 0; [...dots.children].forEach((d, i) => d.classList.toggle('on', i === k)); }; strip.addEventListener('scroll', mark, { passive: true }); let panel = null; count();
    const title = h('h1', {}, `${w.name} sent it`);
    panel = h('div', { class: 's-panel s-win' }, title, h('ol', { class: 's-podium', 'aria-label': 'Final places' }, [0, 1, 2].map((i) => block(order[i], i))),
      places, strip, dots, !told && h('p', { class: 's-note' }, `${last.name} finished last, so they roll first.`), btn('Rematch', () => on.rematch(), 'red big'),
      h('div', { class: 's-tools' }, on.share && tool('Share', 'share', () => on.share()), canReplay && on.replay && tool('Replay', 'replay', () => on.replay()), tool('Players', 'people', () => on.lobby(), 'Change players'))); count(); setDock('win', panel); awarded = { strip, count }; tour(strip);
    awarded.title = title; room(); wonAt = performance.now();
    say(`${w.name} wins. ${order.slice(1, 3).map((p, i) => `${p.name} is ${i ? 'third' : 'second'}.`).join(' ')}`);
  }

  // The name and the cups on it are half of this screen, so the panel leaves them at least this much. It gives up size in steps, and only
  // as far as it has to: measured, because long names and many players make it taller on any phone. Beside the picture it has its own rules.
  const VIEW = 215, LESS = ['s-snug', 's-tight', 's-least'];
  function room() {
    if (!awarded?.title.isConnected) return; const p = awarded.title.parentNode, high = root.clientHeight, free = high > 0 && !root.classList.contains('s-side');
    p.classList.remove(...LESS); let size = 32; for (const c of [null, ...LESS]) { if (c) { p.classList.add(c); size = Math.max(24, size - 4); } fit(awarded.title, size, 18); level(); if (!free || high - ctx.dock.offsetHeight >= VIEW) break; }
    ctx.report?.(); // at once: on a busy phone the size watcher is late, and the picture would be framed for the old panel
  }
  new ResizeObserver(room).observe(root);
  // First place always stands a clear step above the other two, however many lines their names take.
  function level() { const b = [...ctx.dock.querySelectorAll('.s-block')]; if (b[0]) b[0].style.minHeight = ''; const tall = Math.max(0, ...b.slice(1).map((x) => x.offsetHeight)); if (b[0] && tall && b[0].offsetHeight < tall + 14) b[0].style.minHeight = `${tall + 14}px`; }
  // A badge earned by winning gets a plate among the awards at once, so the panel never grows under a thumb.
  
  // Once the winner has had the screen, the row turns itself through every plate once and comes back to rest on the first, which is
  // always about a player: badges hang last. The first touch or key anywhere on it stops that for good. With less motion it stays put.
  async function tour(strip) {
    let hands = false; const stop = () => { hands = true; }, on = () => !hands && strip.isConnected, to = (el) => strip.scrollTo({ left: el.offsetLeft - strip.firstChild.offsetLeft, behavior: 'smooth' }); for (const e of ['pointerdown', 'touchstart', 'wheel', 'keydown', 'focusin']) strip.addEventListener(e, stop, { passive: true, once: true });
    await later(5200); if (ctx.still() || !strip.scrollTo || strip.children.length < 2) return;
    for (let i = 1; on() && i < strip.children.length; i++) { while (on() && taken()) await later(300); if (!on()) return; const el = strip.children[i]; to(el); if (el.classList.contains('s-earned')) el.classList.add('new'); await later(2600); }
    if (on()) to(strip.firstChild);
  }
  function hang(a) { won.push(a); const el = badgePlate(a); awarded.strip.append(el); awarded.count(); room(); return el; }

  /* ----- replay ----- */
  let tip = null;
  function cinema(v) { root.classList.toggle('s-cine', !!v); if (v && !tip) { tip = h('p', { class: 's-tip' }, 'Tap to skip'); root.append(tip); say('Replay. Tap to skip.'); } else if (!v && tip) { tip.remove(); tip = null; } }

  /* ----- photo mode ----- */
  let shot = null, was = null;
  function closePhoto() { if (!shot) return; const f = shot.onClose; shot.el.remove(); shot = null; root.classList.remove('s-shooting'); ctx.inert(false, true); was?.isConnected && was.focus?.({ preventScroll: true }); was = null; f?.(); }
  function photo({ onShot, onClose } = {}) {
    if (shot) { shot.onShot = onShot; shot.onClose = onClose; return; } was = document.activeElement; let busy = false;
    const flash = h('div', { class: 's-flash' }), snap = h('button', { type: 'button', class: 's-shutter', 'aria-label': 'Take photo', onclick: async () => {
      if (busy || !shot) return; busy = true; snap.setAttribute('aria-busy', 'true'); flash.classList.remove('go'); void flash.offsetWidth; flash.classList.add('go');
      try { await shot?.onShot?.(); } catch (e) { if (e?.name !== 'AbortError') toast('That photo didn’t save. Try again.'); } busy = false; snap.removeAttribute('aria-busy');
    } }, h('i'));
    const el = h('div', { class: 's-photo', role: 'dialog', 'aria-label': 'Photo mode', onkeydown: (e) => { if (e.key === 'Escape') closePhoto(); } }, h('div', { class: 's-finder', 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i')), flash,
      h('div', { class: 's-photo-bar' }, h('button', { type: 'button', class: 's-round', 'aria-label': 'Close photo mode', html: I.x, onclick: () => { sfx.tap(); closePhoto(); } }), snap, h('p', { class: 's-hint' }, 'Drag to line it up')));
    shot = { el, onShot, onClose }; root.classList.add('s-shooting'); ctx.inert(true, true); root.append(el); snap.focus({ preventScroll: true }); say('Photo mode. Drag to line it up.');
  }

  /* ----- achievement plaque: they queue, so two at once are both seen ----- */
  // During play it hangs just above the turn tape, where the picture is dark, so it never lies across the name. It waits for cards,
  // the menu, replays and photos, and makes way if one of them starts or the die is thrown (it lands right there). Cut off before it could be read, it comes back
  // afterwards. On the win screen it is not a banner at all but one of the award plates (see hang).
  const taken = () => root.classList.contains('s-cine') || root.classList.contains('s-shooting') || ctx.dock.dataset.kind === 'card' || !ctx.sheet.hidden;
  const gone = () => !ctx.plaques.isConnected; // the game was taken off the page while a plaque was waiting
  const clear = async () => { while (!gone()) { const busy = taken(), wait = root.dataset.scene === 'win' ? wonAt + 2600 - performance.now() : 0; if (!busy && wait <= 0) return; await later(busy ? 300 : wait + 10); } };
  const queue = []; let showing = false;
  async function unlock({ title, note } = {}) {
    if (!title) return; const a = { title, note }; queue.push(a); if (root.dataset.scene === 'win' && awarded?.strip.isConnected) a.el = hang(a); if (showing) return; showing = true;
    while (queue.length) { await clear(); if (gone()) return; const a = queue[0], done = () => root.dataset.scene === 'win'; if (!a.el && done() && awarded?.strip.isConnected) a.el = hang(a); // earned just before the win: a plate too, never a banner over the winner
      if (a.el) { queue.shift(); if (!a.el.isConnected) continue; say(`Unlocked: ${a.title}. ${a.note || ''}`); await later(1500); continue; }
      const el = h('div', { class: 's-plaque' }, h('span', { html: I.pattern }), h('div', {}, h('b', {}, a.title), a.note && h('small', {}, a.note))); ctx.plaques.append(el); say(`Unlocked: ${a.title}. ${a.note || ''}`); let ms = 0, up = false; while (ms < 2500 && !taken() && !gone() && !done()) { const t = ctx.dock.dataset.kind === 'turn'; if (up && !t) break; up = t; await later(100); ms += 100; } if (ms >= 1400) queue.shift(); el.classList.add('out'); await later(ctx.still() ? 20 : 300); el.remove(); }
    showing = false;
  }

  /* ----- painted planks slide across while a setting loads ----- */
  let planks = null, job = 0;
  async function wipe(v) {
    const id = ++job, slow = ctx.still() ? 180 : 620;
    if (v) { if (!planks) { planks = h('div', { class: 's-wipe', 'aria-hidden': 'true' }, [0, 1, 2, 3, 4].map((i) => h('i', { style: { '--i': i } })), h('b', {}, 'SENDY')); root.append(planks); void planks.offsetWidth; } planks.classList.remove('off'); planks.classList.add('on'); await later(slow); return; }
    if (!planks) return; planks.classList.remove('on'); planks.classList.add('off'); await later(slow); if (id === job && planks) { planks.remove(); planks = null; }
  }
  return { finish, cinema, photo, closePhoto, unlock, wipe };
}
