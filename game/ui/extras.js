// Screens that sit over the game for a moment: win podium, photo mode, replay, achievement plaque, theme wipe.
import { sfx } from '../audio.js';
import { WIN } from '../board.js';
import { h, later, fit } from './dom.js';
import { I } from './icons.js';
import { cup } from './draw.js';

export function createExtras(ctx) {
  const { on, btn, dot, root, setDock, say, toast } = ctx;

  /* ----- win ----- */
  function finish(w, order, { awards = [], canReplay = false } = {}) {
    const last = order[order.length - 1], block = (p, i) => p && h('li', { class: `p${i + 1}` }, h('span', { class: 's-stand', html: cup(p.color, p.style, p.tag || '?') }), h('div', { class: 's-block' }, h('b', {}, String(i + 1)), h('span', { class: 's-name' }, p.name), h('small', {}, i ? `${WIN - p.pos} away` : `${p.rolls} rolls`)));
    const tool = (label, icon, fn) => h('button', { type: 'button', class: 's-btn cream tool', onclick: async (e) => { const b = e.currentTarget; sfx.tap(); b.disabled = true; try { await fn(); } catch (x) { if (x?.name !== 'AbortError') toast('That didn’t work. Try again.'); } b.disabled = false; } }, h('span', { html: I[icon] }), label);
    const who = (a) => a.player?.name || (typeof a.player === 'string' && (order.find((p) => p.id === a.player)?.name || a.player)) || '', of = (a) => (typeof a.player === 'object' && a.player) || order.find((p) => p.id === a.player);
    const rest = order.slice(3), extra = [
      ...awards.filter(who).map((a) => h('li', { class: 's-award' }, h('b', {}, a.title), h('span', {}, of(a) && dot(of(a)), h('span', { class: 's-name' }, who(a))), h('small', {}, [a.note, a.value].filter((x) => x != null && x !== '').join(', ')))),
      ...(rest.length ? [h('li', { class: 's-rest' }, h('ol', { start: 4 }, rest.map((p, i) => h('li', {}, h('b', {}, String(i + 4)), dot(p), h('span', { class: 's-name' }, p.name), h('small', {}, `${WIN - p.pos} away`)))))] : []),
    ];
    const title = h('h1', {}, `${w.name} sent it`);
    setDock('win', h('div', { class: 's-panel s-win' }, title, h('ol', { class: 's-podium', 'aria-label': 'Final places' }, [0, 1, 2].map((i) => block(order[i], i))),
      extra.length > 0 && h('ul', { class: 's-awards', 'aria-label': 'Awards and other places', tabindex: 0 }, extra), h('p', { class: 's-note' }, `${last.name} finished last, so they roll first.`), btn('Rematch', () => on.rematch(), 'red big'),
      h('div', { class: 's-tools' }, on.share && tool('Share', 'share', () => on.share()), canReplay && on.replay && tool('Replay', 'replay', () => on.replay()), tool('Change players', 'people', () => on.lobby()))));
    fit(title, 32, 18);
    { const b = [...ctx.dock.querySelectorAll('.s-block')], tall = Math.max(0, ...b.slice(1).map((x) => x.offsetHeight)); if (b[0] && tall && b[0].offsetHeight < tall + 14) b[0].style.minHeight = `${tall + 14}px`; } say(`${w.name} wins. ${order.slice(1, 3).map((p, i) => `${p.name} is ${i ? 'third' : 'second'}.`).join(' ')}`);
  }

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
  const queue = []; let showing = false;
  async function unlock({ title, note } = {}) {
    if (!title) return; queue.push({ title, note }); if (showing) return; showing = true;
    while (queue.length) { const a = queue.shift(), el = h('div', { class: 's-plaque' }, h('span', { html: I.pattern }), h('div', {}, h('b', {}, a.title), a.note && h('small', {}, a.note))); ctx.plaques.append(el); say(`Unlocked: ${a.title}. ${a.note || ''}`); await later(3000); el.classList.add('out'); await later(ctx.still() ? 20 : 300); el.remove(); }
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
