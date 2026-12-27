// Screens that sit over the game for a moment: win podium, photo mode, replay, achievement plaque, theme wipe.
import { buzz, sfx } from '../audio.js';
import { WIN } from '../board.js';
import { ends, fit, h, later, nth } from './dom.js';
import { I } from './icons.js';
import { cup } from './draw.js';

export function createExtras(ctx) {
  const { on, btn, dot, root, setDock, say, toast } = ctx; let awarded = null; // what is on the panel now

  /* ----- the end ----- */
  let wonAt = -1e9, won = []; // badges earned by this game: they hang with the awards
  const rolls = (n) => `${n} ${n === 1 ? 'roll' : 'rolls'}`, score = (p) => (p.done ? rolls(p.rolls) : `${WIN - p.pos} away`), part = (p) => p.pos / WIN;
  const plate = (title, note, p, cls = '') => h('li', { class: `s-award ${cls}` }, h('b', {}, title), h('span', p ? {} : { html: I.pattern }, p && dot(p), p && h('span', { class: 's-name' }, p.name)), note && h('small', {}, note)), badgePlate = (a) => plate(a.title, a.note, null, 's-earned');

  // Someone is out. Do the others play on? Asked again every time one more gets there.
  function ask(p, order, res) {
    const out = order.filter((q) => q.done), left = order.filter((q) => !q.done), place = out.indexOf(p) + 1, next = nth(out.length + 1);
    const title = h('h1', {}, place === 1 ? `${p.name} sent it` : `${p.name} takes ${nth(place)}`), text = `${left.length} still on the board. Keep going for ${next} place, or finish the game?`;
    setDock('win', h('div', { class: 's-panel s-ask' }, title, h('p', { class: 's-note' }, text),
      h('ul', { class: 's-left', 'aria-label': 'Still playing' }, left.slice(0, left.length > 6 ? 5 : 6).map((q) => h('li', { 'aria-label': `${q.name}, ${score(q)}` }, dot(q), h('b', {}, String(WIN - q.pos)), h('small', {}, 'away'))), left.length > 6 && h('li', { class: 'rest' }, h('b', {}, `+${left.length - 5}`), h('small', {}, 'more'))),
      btn('Keep going', () => res('go'), 'red big'), btn('Finish game', () => res('stop'), 'cream wide')));
    awarded = { title, big: 32 }; room(); say(`${title.textContent}. ${text}`);
  }

  // Two pages. First the places, filled in from last to first; then the night in numbers.
  function finish(w, order, { awards = [], rundown = null, canReplay = false, again = false } = {}) {
    const page = again ? awarded?.panel?.dataset.page : 'places'; if (!again) won = []; awarded?.stop?.();
    const last = order[order.length - 1], bar = (p) => ({ style: { '--k': part(p).toFixed(3), '--c': p.color } }), block = (p, i) => p && h('li', { class: `p${i + 1}` }, h('span', { class: 's-stand', html: cup(p.color, p.style, p.tag || '?') }), h('div', { class: 's-block' }, h('b', {}, String(i + 1)), h('span', { class: 's-name' }, p.name), h('small', {}, score(p))));
    const tool = (label, icon, fn, full) => h('button', { type: 'button', class: 's-btn cream tool', 'aria-label': full, onclick: async (e) => { const b = e.currentTarget; sfx.tap(); b.disabled = true; try { await fn(); } catch (x) { if (x?.name !== 'AbortError') toast('That didn’t work. Try again.'); } b.disabled = false; } }, h('span', { html: I[icon] }), label);
    const rest = order.slice(3), title = h('h1', {}, `${w.name} sent it`), podium = h('ol', { class: 's-podium', 'aria-label': 'Final places' }, [0, 1, 2].map((i) => block(order[i], i)));
    // Places below the podium get full-width rows of their own, each with a track that shows how far they came.
    const places = rest.length > 0 && h('ol', { class: `s-rest${rest.length > 3 ? ' long' : ''}`, start: 4, 'aria-label': 'Other places', ...(rest.length > 3 ? { tabindex: 0 } : {}) }, rest.map((p, i) => h('li', bar(p), h('b', {}, String(i + 4)), dot(p), h('span', { class: 's-name' }, p.name), p === last && h('em', {}, 'rolls first'), h('small', {}, score(p)))));
    const told = rest.length > 0 && rest.length < 4, share = on.share && tool('Share', 'share', () => on.share());

    const R = rundown || { totals: [], sips: [], facts: awards }, most = Math.max(1, ...R.sips.map((x) => x.value)), plates = h('ul', { class: 's-facts', 'aria-label': 'Awards' }, R.facts.map((a) => plate(a.title, [a.note, a.value].filter(Boolean).join(', '), a.player)), won.map(badgePlate));
    const totals = h('ul', { class: 's-totals', 'aria-label': 'The whole table' }, R.totals.map(([k, v]) => h('li', {}, h('b', { 'data-n': v }, String(v)), h('small', {}, v === 1 ? k.replace(/s$/, '') : k))));
    const sips = h('ol', { class: 's-sips', 'aria-label': 'Most sips' }, R.sips.map((x) => h('li', { style: { '--k': (x.value / most).toFixed(3), '--c': x.player.color } }, dot(x.player), h('span', { class: 's-name' }, x.player.name), x.title && h('em', {}, x.title), h('b', { 'data-n': x.value }, String(x.value)), h('i', { class: 's-fill', 'aria-hidden': 'true' }))));
    const tell = h('div', { class: 's-tell', tabindex: 0, 'aria-label': 'The rundown' }, totals, h('h3', {}, 'Who had the most sips'), sips, R.facts.length + won.length > 0 && h('h3', {}, 'And the rest of it'), plates);
    const pages = {
      places: [podium, places, !told && h('p', { class: 's-note' }, `${last.name} finished last, so they roll first.`), btn('See the rundown', () => turn('rundown'), 'red big'), h('div', { class: 's-tools' }, tool('Rematch', 'die', () => on.rematch()), share, canReplay && on.replay && tool('Replay', 'replay', () => on.replay()))],
      rundown: [tell, btn('Rematch', () => on.rematch(), 'red big'), h('div', { class: 's-tools' }, tool('Places', 'crown', () => turn('places'), 'Back to the places'), on.share && tool('Share', 'share', () => on.share()), tool('Players', 'people', () => on.lobby(), 'Change players'))],
    };
    const panel = h('div', { class: 's-panel s-win' }, title); let seen = false;
    const turn = (k, first) => {
      if (!first) awarded.stop(); panel.dataset.page = k; panel.replaceChildren(title, ...pages[k].filter(Boolean)); title.textContent = k === 'places' ? `${w.name} sent it` : 'The rundown'; awarded.tell = k === 'rundown' ? tell : null; room(); mark();
      if (k === 'rundown') { tell.scrollTop = 0; if (!first) { say(`The rundown. Most sips: ${R.sips[0]?.player.name}, ${R.sips[0]?.value}.`); panel.querySelector('.s-btn.big')?.focus({ preventScroll: true }); } if (!seen && !again) tally(panel); seen = true; }
    };
    awarded = { title, panel, plates, big: 32, stop() {} }; const mark = ends(tell); setDock('win', panel); turn(page || 'places', true); if (!again) board(panel, podium, places);
    wonAt = performance.now(); say(`${w.name} wins. ${order.slice(1, 3).map((p, i) => `${p.name} is ${i ? 'third' : 'second'}.`).join(' ')}`);
  }
  // The board fills up from the bottom: last place first, one row after the other, then third, second, a held breath, and the winner.
  // A tap anywhere on the panel, or turning the page, shows everything at once.
  async function board(panel, podium, places) {
    if (ctx.still()) return; const rows = places ? [...places.children].reverse() : [], top = [3, 2, 1].map((i) => podium.querySelector(`.p${i}`)).filter(Boolean), all = [...rows, ...top]; let on = true;
    const stop = () => { if (!on) return; on = false; panel.classList.remove('filling'); for (const e of all) e.classList.remove('wait'); if (places) places.scrollTop = 0; }; awarded.stop = stop; panel.addEventListener('pointerdown', stop, { once: true });
    panel.classList.add('filling'); for (const e of all) e.classList.add('wait'); if (places) places.scrollTop = places.scrollHeight; await later(650);
    for (const [i, e] of rows.entries()) { if (!on || !panel.isConnected) return; e.classList.remove('wait'); e.classList.add('in'); if (places.scrollHeight > places.clientHeight) places.scrollTop = Math.max(0, e.offsetTop - places.offsetTop - 34); sfx.add(i); await later(Math.max(130, Math.min(300, 2200 / rows.length))); }
    for (const e of top) { const first = e === top.at(-1); if (first) { sfx.tick(true); await later(360); if (on) sfx.tick(true); await later(360); } if (!on || !panel.isConnected) return; e.classList.remove('wait'); e.classList.add('in'); if (first) { sfx.cheers?.(); buzz('result'); } else sfx.land(); await later(first ? 700 : 430); }
    stop();
  }
  // The numbers on the second page run up to their value while the bars fill.
  async function tally(panel) {
    if (ctx.still() || typeof requestAnimationFrame !== 'function') return; const all = [...panel.querySelectorAll('[data-n]')].map((e) => [e, +e.dataset.n]), t0 = performance.now(), D = 1100; let on = true, tick = 0; panel.classList.add('counting');
    const stop = () => { if (!on) return; on = false; for (const [e, n] of all) e.textContent = String(n); panel.classList.remove('counting'); }; awarded.stop = stop; panel.addEventListener('pointerdown', stop, { once: true });
    const step = () => { if (!on) return; const k = Math.min(1, (performance.now() - t0) / D), e = 1 - (1 - k) ** 3; if (k === 1 || !panel.isConnected) { stop(); return; } for (const [b, n] of all) b.textContent = String(Math.round(n * e)); if (k * 9 > tick) { tick++; sfx.tick(false); } requestAnimationFrame(step); }; step();
  }

  // The name and the cups on it are half of this screen, so the panel leaves them at least this much. It gives up size in steps, and only
  // as far as it has to: measured, because long names and many players make it taller on any phone. Beside the picture it has its own rules.
  const VIEW = 215, LESS = ['s-snug', 's-tight', 's-least'];
  function room() {
    if (!awarded?.title.isConnected) return; const p = awarded.title.parentNode, high = root.clientHeight, aside = root.classList.contains('s-side'), free = high > 0 && !aside, list = awarded.tell;
    p.classList.remove(...LESS); let size = awarded.big;
    // The second page is for reading: its list takes the height there is and scrolls.
    if (list) { fit(awarded.title, size, 18); list.style.maxHeight = high > 0 ? '0px' : ''; if (high > 0) list.style.maxHeight = `${Math.max(120, high - (aside ? 12 : high < 661 ? 58 : Math.min(VIEW, high * 0.22)) - (aside ? p.offsetHeight : ctx.dock.offsetHeight))}px`; }
    else for (const c of [null, ...LESS]) { if (c) { p.classList.add(c); size = Math.max(24, size - 4); } fit(awarded.title, size, 18); level(); if (!free || high - ctx.dock.offsetHeight >= VIEW) break; }
    ctx.report?.(); // at once: on a busy phone the size watcher is late, and the picture would be framed for the old panel
  }
  new ResizeObserver(room).observe(root);
  // First place always stands a clear step above the other two, however many lines their names take.
  function level() { const b = [...ctx.dock.querySelectorAll('.s-block')]; if (b[0]) b[0].style.minHeight = ''; const tall = Math.max(0, ...b.slice(1).map((x) => x.offsetHeight)); if (b[0] && tall && b[0].offsetHeight < tall + 14) b[0].style.minHeight = `${tall + 14}px`; }
  // A badge earned by this game gets a plate among the awards, so nothing ever covers the winner.
  function hang(a) { won.push(a); const el = badgePlate(a); awarded.plates.append(el); return el; }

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
  const plated = () => !!awarded?.plates && awarded.panel.isConnected, taken = () => (root.dataset.scene === 'win' && !plated()) || root.classList.contains('s-cine') || root.classList.contains('s-shooting') || ctx.dock.dataset.kind === 'card' || !ctx.sheet.hidden;
  const gone = () => !ctx.plaques.isConnected; // the game was taken off the page while a plaque was waiting
  const clear = async () => { while (!gone()) { const busy = taken(), wait = root.dataset.scene === 'win' ? wonAt + 2600 - performance.now() : 0; if (!busy && wait <= 0) return; await later(busy ? 300 : wait + 10); } };
  const queue = []; let showing = false;
  async function unlock({ title, note } = {}) {
    if (!title) return; const a = { title, note }; queue.push(a); if (root.dataset.scene === 'win' && plated()) a.el = hang(a); if (showing) return; showing = true;
    while (queue.length) { await clear(); if (gone()) return; const a = queue[0], done = () => root.dataset.scene === 'win'; if (!a.el && done() && plated()) a.el = hang(a); // earned just before the win: a plate too, never a banner over the winner
      if (a.el) { queue.shift(); if (!awarded?.panel?.isConnected) continue; say(`Unlocked: ${a.title}. ${a.note || ''}`); await later(1500); continue; }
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
  return { ask, finish, cinema, photo, closePhoto, unlock, wipe };
}
