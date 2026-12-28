// Screens that sit over the game for a moment: win podium, photo mode, replay, achievement plaque, theme wipe.
import { buzz, sfx } from '../audio.js';
import { WIN } from '../board.js';
import { ends, fit, h, later, lit, nth } from './dom.js';
import { I } from './icons.js';
import { cup } from './draw.js';

export function createExtras(ctx) {
  const GLIDE = { duration: 360, easing: 'cubic-bezier(.3,.7,.25,1)' }, { on, btn, dot, root, setDock, say, toast } = ctx; let awarded = null; // what is on the panel now

  /* ----- the end ----- */
  let wonAt = -1e9, won = []; // badges earned by this game: they hang with the awards
  const brass = (icon, text) => h('em', {}, h('span', { class: 's-em', html: I[icon] }), text); // where the words do not fit only the picture is left
  const rolls = (n) => `${n} ${n === 1 ? 'roll' : 'rolls'}`, score = (p) => (p.done ? rolls(p.rolls) : `${WIN - p.pos} away`), part = (p) => p.pos / WIN;
  const plate = (title, note, p, cls = '') => h('li', { class: `s-award ${cls}` }, h('b', {}, title), h('span', p ? {} : { html: I.pattern }, p && dot(p), p && h('span', { class: 's-name' }, p.name)), note && h('small', {}, note)), badgePlate = (a) => plate(a.title, a.note, null, 's-earned');

  // Someone is out. Do the others play on? Asked again every time one more gets there.
  function ask(p, order, res) {
    const out = order.filter((q) => q.done), left = order.filter((q) => !q.done), place = out.indexOf(p) + 1, next = nth(out.length + 1);
    const title = h('h1', {}, place === 1 ? `${p.name} sent it` : `${p.name} takes ${nth(place)}`), text = `${left.length} still on the board. Keep going for ${next} place, or finish the game?`;
    setDock('win', h('div', { class: 's-panel s-ask' }, title, h('p', { class: 's-note' }, text),
      h('ul', { class: 's-left', 'aria-label': 'Still playing' }, left.slice(0, left.length > 6 ? 5 : 6).map((q) => h('li', { 'aria-label': `${q.name}, ${score(q)}` }, dot(q), h('b', {}, String(WIN - q.pos)), h('small', {}, 'away'))), left.length > 6 && h('li', { class: 'rest' }, h('b', {}, `+${left.length - 5}`), h('small', {}, 'more'))),
      btn('Keep going', () => res('go'), 'red big'), btn('Finish game', () => res('stop'), 'cream wide')));
    awarded = { title, big: 32, stop() {} }; room(); say(`${title.textContent}. ${text}`);
  }

  // Two pages. First the places, filled in from last to first; then the night in numbers.
  function finish(w, order, { awards = [], rundown = null, canReplay = false, again = false, onPage, onFirst } = {}) {
    const question = again ? null : asked(); // still up: it turns into the places
    const page = again ? awarded?.panel?.dataset.page : 'places'; if (!again) won = []; awarded?.stop?.();
    const last = order[order.length - 1], bar = (p) => ({ style: { '--k': part(p).toFixed(3), '--c': lit(p.color) } }), block = (p, i) => p && h('li', { class: `p${i + 1}` }, h('span', { class: 's-stand', html: cup(p.color, p.style, p.tag || '?') }), h('div', { class: 's-block' }, h('b', {}, String(i + 1)), dot(p), h('span', { class: 's-name' }, p.name), h('small', {}, score(p))));
    const tool = (label, icon, fn, full) => h('button', { type: 'button', class: 's-btn cream tool', 'aria-label': full, onclick: async (e) => { const b = e.currentTarget; sfx.tap(); b.disabled = true; try { await fn(); } catch (x) { if (x?.name !== 'AbortError') toast('That didn’t work. Try again.'); } b.disabled = false; } }, h('span', { html: I[icon] }), label);
    const rest = order.slice(3), title = h('h1', {}, `${w.name} sent it`), podium = h('ol', { class: `s-podium${order.length < 3 ? ' two' : ''}`, 'aria-label': 'Final places' }, [0, 1, 2].map((i) => block(order[i], i)));
    // Places below the podium get full-width rows of their own, each with a track that shows how far they came.
    const places = rest.length > 0 && h('ol', { class: `s-rest${rest.length > 3 ? ' long' : ''}`, start: 4, 'aria-label': 'Other places', ...(rest.length > 3 ? { tabindex: 0 } : {}) }, rest.map((p, i) => h('li', bar(p), h('b', {}, String(i + 4)), dot(p), h('span', { class: 's-name' }, p.name), p === last && brass('die', 'Rolls first'), h('small', {}, score(p)))));
    const list = rest.length > 3 ? h('div', { class: 's-scroll' }, places, moreTag()) : places, markRest = rest.length > 3 ? ends(places) : () => {};
    const share = on.share && tool('Share', 'share', () => on.share());

    const R = rundown || { totals: [], sips: [], facts: awards }, most = Math.max(1, ...R.sips.map((x) => x.value)), plates = h('ul', { class: 's-facts', 'aria-label': 'Awards' }, R.facts.map((a) => plate(a.title, (a.told || a.note || '').replace(/(\d) /g, '$1\u00a0'), a.player)), won.map(badgePlate));
    const totals = h('ul', { class: 's-totals', 'aria-label': 'The whole table' }, R.totals.map(([k, v]) => h('li', {}, h('b', { 'data-n': v }, String(v)), h('small', {}, v === 1 ? k.replace(/s$/, '') : k))));
    const sips = h('ol', { class: 's-sips', 'aria-label': 'Most sips' }, R.sips.map((x) => h('li', { style: { '--k': (x.value / most).toFixed(3), '--c': lit(x.player.color) } }, dot(x.player), h('span', { class: 's-name' }, x.player.name), x.title && brass('crown', x.title), h('b', { 'data-n': x.value }, String(x.value)), h('i', { class: 's-fill', 'aria-hidden': 'true' }))));
    const more = h('h3', { hidden: !(R.facts.length + won.length) }, 'And the rest of it'), tell = h('div', { class: 's-tell', tabindex: 0, 'aria-label': 'The rundown' }, totals, h('h3', {}, 'Who had the most sips'), sips, more, plates), told2 = h('div', { class: 's-scroll' }, tell, moreTag());
    const pages = {
      places: [podium, list, h('p', { class: 's-note' }, `${last.name} finished last, so they roll first.`), btn('See the rundown', () => turn('rundown'), 'red big'), h('div', { class: 's-tools' }, tool('Rematch', 'die', () => on.rematch()), share, canReplay && on.replay && tool('Replay', 'replay', () => on.replay()))],
      rundown: [told2, btn('Rematch', () => on.rematch(), 'red big'), h('div', { class: 's-tools' }, tool('Places', 'crown', () => turn('places'), 'Back to the places'), on.share && tool('Share', 'share', () => on.share()), tool('Players', 'people', () => on.lobby(), 'Change players'))],
    };
    const panel = h('div', { class: 's-panel s-win' }, title); let seen = false;
    const turn = (k, first) => {
      const from = first ? question : panel, was = from ? from.offsetHeight : 0, old = from && remains(from); if (!first) awarded.stop(); panel.dataset.page = k; panel.replaceChildren(title, ...pages[k].filter(Boolean)); title.textContent = k === 'places' ? `${w.name} sent it` : 'The rundown'; awarded.tell = k === 'rundown' ? tell : null;
      if (first) { ctx.solid = !!old; setDock('win', panel); ctx.solid = false; } if (k === 'rundown') tell.scrollTop = 0; room(); mark(); markRest(); onPage?.(k); if (old) grow(panel, was, old); if (!first) { const top = R.sips[0]; say(k === 'places' ? title.textContent : `The rundown.${top?.value ? ` Most sips: ${top.player.name}, ${top.value}.` : ''}`); panel.querySelector('.s-btn.big')?.focus({ preventScroll: true }); }
      if (k === 'rundown') { if (!seen && !again) tally(panel); seen = true; }
    };
    awarded = { title, panel, plates, more, big: 32, stop() {} }; const mark = ends(tell); turn(page || 'places', true); if (!again) board(panel, podium, places, onFirst);
    wonAt = performance.now(); say(`${w.name} wins. ${order.slice(1, 3).map((p, i) => `${p.name} is ${i ? 'third' : 'second'}.`).join(' ')}`);
  }
  const moreTag = () => h('b', { class: 's-more', 'aria-hidden': 'true' }, 'More'), asked = () => { const p = awarded?.title.parentNode; return p?.isConnected && p.classList.contains('s-ask') ? p : null; };
  // What was on a panel, to fade out on the next one. The buttons fade over the new ones, which stand in their place already.
  function remains(panel) {
    if (ctx.still() || !panel.animate) return null; panel.classList.remove('landed'); /* or the tag is slapped on again as it fades */ const layer = (k) => { const e = h('div', { class: `s-old ${k} ${panel.className}`, 'aria-hidden': 'true' }); e.inert = true; return e; }, old = layer(''), y = panel.scrollTop; old.feet = layer('feet');
    for (const e of panel.children) { const c = e.cloneNode(true), low = /s-btn|s-tools/.test(e.className); c.removeAttribute('id'); c.style.cssText += `;position:absolute;left:${e.offsetLeft}px;top:${e.offsetTop - y}px;width:${e.offsetWidth}px;height:${e.offsetHeight}px;margin:0`; if (low) { c.style.top = 'auto'; c.style.bottom = `${panel.clientHeight - e.offsetTop - e.offsetHeight + y}px`; old.feet.append(c); continue; } if (e.tagName === 'H1') old.head = c; old.append(c); const a = [e, ...e.querySelectorAll('.s-tell,.s-rest')], b = [c, ...c.querySelectorAll('.s-tell,.s-rest')]; old.at = [...(old.at || []), ...a.map((q, i) => [b[i], q.scrollTop])]; } return old;
  }
  // Turning the page: one solid frame slides to its new height. What was on it fades, what is new comes up line by line, and the buttons stay at
  // the bottom edge, under the thumb. The picture is told the final height at once, so the camera goes along with the frame.
  let glide = null, gliding = null;
  // Lets go of a frame that is still on its way. Until then it is as high as the slide says and not as high as what is on it, so nothing may be measured.
  function rest() { const a = glide; if (!a) return; glide = null; ctx.gliding = false; gliding.classList.remove('gliding'); a.cancel(); }
  function grow(panel, was, old) {
    const now = panel.offsetHeight; if (ctx.still() || !panel.animate || !was || !now) return; ctx.gliding = true; panel.classList.add('gliding');
    const a = panel.animate([{ height: `${was}px` }, { height: `${now}px` }], GLIDE), end = () => { if (glide === a) { rest(); ctx.report?.(); } }; glide = a; a.onfinish = a.oncancel = end; gliding = panel; const lines = [...panel.children].slice(1), foot = (e) => /s-btn|s-tools/.test(e.className);
    const title = panel.firstChild, same = old.head?.textContent === title.textContent; if (same) old.head.remove(); panel.append(old, old.feet); for (const [e, y] of old.at || []) e.scrollTop = y;
    for (const e of [old, old.feet]) { const o = e.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 110, easing: 'ease-in', fill: 'forwards' }); o.onfinish = o.oncancel = () => e.remove(); } if (!same) title.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 120, delay: 90, fill: 'backwards' });
    for (const e of lines.filter(foot)) e.animate([{ transform: `translateY(${was - now}px)` }, { transform: 'none' }], GLIDE);
    lines.filter((e) => !foot(e)).forEach((e, i) => e.animate([{ opacity: 0, transform: 'translateY(18px)' }, { opacity: 1, transform: 'none' }], { duration: 260, delay: 100 + i * 55, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' }));
  }
  // The board fills up from the bottom: last place first, one row after the other, then third, second, a held breath, and the winner.
  // A tap anywhere on the panel, or turning the page, shows everything at once.
  async function board(panel, podium, places, onFirst) {
    if (ctx.still()) return; const rows = places ? [...places.children].reverse() : [], top = [3, 2, 1].map((i) => podium.querySelector(`.p${i}`)).filter(Boolean), all = [...rows, ...top]; let on = true;
    const stop = () => { if (!on) return; on = false; panel.classList.remove('filling'); podium.classList.remove('hush', 'hit'); panel.classList.remove('cheer'); for (const e of panel.querySelectorAll('.s-ghost,.s-chips-up')) e.remove(); for (const e of all) e.classList.remove('wait', 'in'); if (places) places.scrollTo ? places.scrollTo({ top: 0, behavior: 'smooth' }) : (places.scrollTop = 0); }; awarded.stop = stop; panel.addEventListener('pointerdown', stop, { once: true });
    panel.classList.add('filling'); for (const e of all) e.classList.add('wait'); if (places) places.scrollTop = places.scrollHeight; await later(450);
    for (const [i, e] of rows.entries()) { if (!on || !panel.isConnected) return; e.classList.remove('wait'); e.classList.add('in'); if (places.scrollHeight > places.clientHeight) { const top = Math.max(0, e.offsetTop - places.offsetTop - (places.clientHeight - e.offsetHeight) / 2); if (places.scrollTo) places.scrollTo({ top, behavior: 'smooth' }); else places.scrollTop = top; } sfx.add(i); await later(Math.max(130, Math.min(300, 2200 / rows.length))); }
    for (const e of top) { const first = e === top.at(-1); if (first) { podium.classList.add('hush'); onFirst?.('hush'); sfx.tick(true); await later(340); if (on && panel.isConnected) sfx.tick(true); await later(340); podium.classList.remove('hush'); } if (!on || !panel.isConnected) return; const open = e.querySelector('.s-block').cloneNode(true); open.classList.add('s-ghost'); open.setAttribute('aria-hidden', 'true'); e.prepend(open); /* the open place stays until the block stands in it */ later(420).then(() => open.remove()); e.classList.remove('wait'); e.classList.add('in'); if (first) { onFirst?.('first'); await later(500); if (!on || !panel.isConnected) return; podium.classList.add('hit'); panel.classList.add('cheer'); e.append(chips()); sfx.land(); sfx.cheers?.(); buzz('result'); await later(700); } else { await later(260); if (on && panel.isConnected) { sfx.land(); buzz('tap'); } await later(260); } }
    stop();
  }
  // Paint chips and paper that fly off the block when the winner's cup comes down on it.
  const chips = () => h('span', { class: 's-chips-up', 'aria-hidden': 'true' }, Array.from({ length: 18 }, (_, i) => { const a = (-168 + (i / 17) * 156 + (i % 3) * 5) * Math.PI / 180, r = 62 + (i * 37) % 58; return h('i', { style: { '--x': `${Math.round(Math.cos(a) * r)}px`, '--y': `${Math.round(Math.sin(a) * r)}px`, '--r': `${(i * 131) % 540 - 270}deg`, '--c': ['#ffd36a', '#fff4e0', '#e0213f', '#4a74ff'][i % 4] } }); }));
  // The numbers on the second page run up to their value and the bars with them, the last row first. The one with the most gets there last,
  // and only then the title goes on.
  async function tally(panel) {
    if (ctx.still() || typeof requestAnimationFrame !== 'function') return; const lis = [...panel.querySelectorAll('.s-sips li')], gap = Math.min(80, 480 / Math.max(1, lis.length)), last = gap * Math.max(0, lis.length - 1), D = 780, t0 = performance.now() + 200, all = [...panel.querySelectorAll('[data-n]')].map((e) => { const li = e.closest('.s-sips li'); return [e, +e.dataset.n, li ? (lis.length - 1 - lis.indexOf(li)) * gap : 0, li ? D : D + last, li?.querySelector('.s-fill'), li ? parseFloat(li.style.getPropertyValue('--k')) || 0 : 0]; }); let on = true, tick = 0; panel.classList.add('counting');
    const stop = () => { if (!on) return; on = false; for (const [e, n, , , bar] of all) { e.textContent = String(n); if (bar) bar.style.transform = ''; } panel.classList.remove('counting'); }; awarded.stop = stop; panel.addEventListener('pointerdown', stop, { once: true });
    const step = () => { if (!on) return; const now = performance.now() - t0, k = Math.min(1, Math.max(0, now / (D + last))); if (k === 1 || !panel.isConnected) { const landed = on && panel.isConnected; stop(); if (landed && lis.length) { panel.classList.add('landed'); sfx.land(); buzz('tap'); later(700).then(() => panel.classList.remove('landed')); } return; } for (const [b, n, wait, d, bar, full] of all) { const q = Math.min(1, Math.max(0, (now - wait) / d)), e = 1 - (1 - q) ** 2; b.textContent = String(Math.round(n * e)); if (bar) bar.style.transform = `scaleX(${(full * e).toFixed(4)})`; } if (k * 9 > tick) { tick++; sfx.tick(false); } requestAnimationFrame(step); }; step();
  }

  // The name and the cups on it are half of this screen, so the panel leaves them at least this much. It gives up size in steps, and only
  // as far as it has to: measured, because long names and many players make it taller on any phone. Beside the picture it has its own rules.
  const VIEW = 215, LESS = ['s-snug', 's-tight', 's-least'];
  function room() {
    if (!awarded?.title.isConnected) return; rest(); const p = awarded.title.parentNode, high = root.clientHeight, aside = root.classList.contains('s-side'), free = high > 0 && !aside, list = awarded.tell, long = p.querySelector('.s-rest.long'), enough = () => (aside ? p.scrollHeight <= p.clientHeight + 1 : !free || high - ctx.dock.offsetHeight >= VIEW); if (long) long.style.maxHeight = '';
    p.classList.remove(...LESS); let size = awarded.big;
    // The second page is for reading: its list takes the height there is and scrolls.
    if (list) { fit(awarded.title, size, 18); list.style.maxHeight = high > 0 ? '0px' : ''; if (high > 0) list.style.maxHeight = `${Math.max(aside ? 84 : 120, high - (aside ? 12 : high < 520 ? 58 : high < 661 ? 132 : Math.min(VIEW, high * 0.22)) - (aside ? p.offsetHeight : ctx.dock.offsetHeight))}px`; }
    else for (const c of [null, ...LESS]) { if (c) { p.classList.add(c); size = Math.max(24, size - 4); } fit(awarded.title, size, 18); level(); if (enough()) break; }
    // A long list of places takes what is left over, in whole rows and a bit of the next one.
    if (!list && long && high > 0) { const row = long.firstChild.offsetHeight, spare = aside ? high - 10 - p.offsetHeight : high - ctx.dock.offsetHeight - VIEW - 42, have = long.offsetHeight, k = row && spare > row ? Math.min(long.children.length, Math.floor((have + spare - 15) / row - 0.4)) : 0; if (k) long.style.maxHeight = k < long.children.length ? `${Math.round((k + 0.4) * row) + 15}px` : 'none'; }
    if (list && high > 0) fold(list); const tagged = [...p.querySelectorAll('li:has(em)')]; for (const e of tagged) e.classList.remove('slim'); for (const e of tagged) { const n = e.querySelector('.s-name'); if (n.scrollWidth > n.clientWidth + 1) e.classList.add('slim'); } // the name comes before the tag
    ctx.report?.(); // at once: on a busy phone the size watcher is late, and the picture would be framed for the old panel
  }
  new ResizeObserver(room).observe(root);
  // Where a page that goes on is cut: through the next row, so it is plain that there is more, never just under one.
  function fold(list) { const h = list.clientHeight; if (!h || list.scrollHeight <= h + 6) return; const y0 = list.getBoundingClientRect().top - list.scrollTop, near = [...list.querySelectorAll('li,h3')].some((e) => { const r = e.getBoundingClientRect(), d = h - (r.bottom - y0), into = h - (r.top - y0); return (d > -10 && d < 16) || (into > 0 && into < 9); }); if (near) list.style.maxHeight = `${h - 20}px`; }
  // A podium has steps: third the lowest, second above it, first a clear step above both, however many lines their names take.
  function level() {
    const b = [1, 2, 3].map((i) => ctx.dock.querySelector(`.p${i} .s-block`)); let low = 0; for (const x of b) if (x) x.style.minHeight = ''; const all = b.map((x) => x?.offsetHeight || 0);
    for (const i of [2, 1, 0]) { if (!b[i] || !all[i]) continue; const need = low ? low + (i ? 9 : 15) : 0; if (all[i] < need) b[i].style.minHeight = `${need}px`; low = Math.max(all[i], need); }
  }
  // A badge earned by this game gets a plate among the awards, so nothing ever covers the winner.
  function hang(a) { won.push(a); const el = badgePlate(a); awarded.plates.append(el); awarded.more.hidden = false; return el; }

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
