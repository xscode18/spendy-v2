// Small helpers every screen uses, plus the textures the stylesheet needs.
import { base, picture } from '../world/assets.js';
import { SKINS } from './skins.data.js';

export function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'html') e.innerHTML = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k === 'style') for (const [n, s] of Object.entries(v)) e.style.setProperty(n, s);
    else if (v === true) e.setAttribute(k, ''); else if (v !== false && v != null) e.setAttribute(k, v);
  }
  e.append(...kids.flat().filter((x) => x != null && x !== false)); return e;
}
export const clockText = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const nth = (n) => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`; // 1st, 2nd, 3rd
export const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
export const later = (ms) => new Promise((r) => setTimeout(r, ms));

// The stylesheet cannot know where the page is served from, so image addresses are set from here as
// CSS variables. They live on <html> so the loading screen, which exists before the game does, has them too.
const SCANS = { paint: 'paint', oak: 'oak', table: 'table', felt: 'felt', mahogany: 'mahogany', coping: 'coping' };
let baked = null;
export function skins() {
  if (typeof document === 'undefined' || !document.documentElement) return;
  const css = document.documentElement.style, at = (p) => { try { return new URL(base() + p, document.baseURI).href; } catch { return base() + p; } };
  for (const [k, f] of Object.entries(SCANS)) { const set = (p) => css.setProperty(`--t-${k}`, `url("${at(p)}")`); set(picture(f, set)); }
  if (!baked) {
    const blobs = typeof URL.createObjectURL === 'function' && typeof Blob !== 'undefined' && typeof atob === 'function'; baked = {};
    for (const [k, b64] of Object.entries(SKINS)) baked[k] = blobs ? URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'image/webp' })) : `data:image/webp;base64,${b64}`;
  }
  for (const [k, u] of Object.entries(baked)) css.setProperty(`--k-${k}`, `url("${u}")`);
}

/* ----- colour ----- */
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) || 0);
export const mix = (hex, k) => `rgb(${rgb(hex).map((v) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)).join(' ')})`;
// A player's colour as a thin bar on dark ground: navy, maroon and the like get brighter in their own colour until they show, the rest stays as it is.
export const lit = (hex) => { const [r, g, b] = rgb(hex).map((v) => (v / 255) ** 2.2), y = 0.21 * r + 0.72 * g + 0.07 * b; if (y >= 0.13) return hex; const c = rgb(hex), top = Math.max(...c, 1), k = Math.max(1, Math.min(2.6, 215 / top)); return `rgb(${c.map((v) => Math.round(Math.min(255, v * k + (255 - v * k) * 0.16))).join(' ')})`; };
// Shrinks a line of text until it fits, then lets it wrap.
export function fit(el, max, min) { let s = max; el.style.fontSize = `${s}px`; el.style.whiteSpace = 'nowrap'; while (el.scrollWidth > el.clientWidth + 1 && s > min) { s -= 1; el.style.fontSize = `${s}px`; } if (el.scrollWidth > el.clientWidth + 1) el.style.whiteSpace = 'normal'; }
// A quick second tap in the same place is a double tap, so it belongs to the button that was pressed first.
// If something else has slid under the finger by then (Stop where Start was, the next name in a list, the
// board behind a card), that tap is dropped. Tapping one button fast still counts every time, and presses
// that do not come from a pointer, such as a keyboard or a screen reader, always act at once.
export function oneTap(root, gap = 600, near = 40) {
  let last = null, down = null; const eat = (e) => { e.stopImmediatePropagation(); if (e.type === 'click') e.preventDefault(); };
  const control = (t) => t.closest?.('button') || (t.matches?.('.s-modal') ? t : null);
  root.addEventListener('pointerdown', (e) => {
    const again = last && e.timeStamp - last.t < gap && Math.hypot(e.clientX - last.x, e.clientY - last.y) < near;
    down = { x: e.clientX, y: e.clientY, film: root.classList.contains('s-cine'), drop: !!e.target.closest?.('.out') || !!(again && control(e.target) !== last.el) }; if (down.drop) eat(e);
  }, true);
  root.addEventListener('click', (e) => {
    const d = down; down = null; if (!d) return; if (d.drop) { eat(e); return; }
    const el = control(e.target); if (el || d.film) last = { el, x: d.x, y: d.y, t: e.timeStamp };
  }, true);
  // Holding Enter must not press whatever takes the button's place either.
  root.addEventListener('keydown', (e) => { down = null; if (e.repeat && e.key === 'Enter' && e.target.closest?.('button')) e.preventDefault(); }, true);
}
// A row that is turned in pages of whole items (the stylesheet sizes them so none is ever cut), with a dot for
// each page. `show` turns to the page an item is on; the chosen one is shown the first time the row is laid out.
export function pager(el, chosen) {
  const dots = h('div', { class: 's-dots', 'aria-hidden': 'true' }); let shown = false;
  const show = (item, smooth) => { const all = [...el.children], x0 = all[0]?.offsetLeft || 0, step = (all.find((q) => q.offsetLeft > x0)?.offsetLeft ?? x0) - x0, i = all.includes(item) && step ? Math.round((item.offsetLeft - x0) / step) : -1; /* counted in columns: colours stand two high */ if (i < 0 || !step || !el.clientWidth) return; const per = Math.max(1, Math.round(el.clientWidth / step)), to = Math.min(Math.floor(i / per) * per * step, el.scrollWidth - el.clientWidth); if (smooth && el.scrollTo) el.scrollTo({ left: to, behavior: 'smooth' }); else el.scrollLeft = to; };
  const mark = () => {
    const m = el.scrollWidth - el.clientWidth, n = m > 4 ? Math.ceil(el.scrollWidth / el.clientWidth - 0.05) : 1, k = n > 1 ? Math.round((el.scrollLeft / m) * (n - 1)) : 0; if (!shown && el.clientWidth) { shown = true; const c = chosen?.(); if (c) show(c); }
    if (dots.children.length !== n) dots.replaceChildren(...Array.from({ length: n }, () => h('i'))); dots.classList.toggle('off', n < 2); [...dots.children].forEach((d, i) => d.classList.toggle('on', i === k));
  };
  el.addEventListener('scroll', mark, { passive: true }); new ResizeObserver(mark).observe(el); return { dots, mark, show };
}
// Marks which ends of a scrolling column have more beyond them, so the stylesheet can fade those.
export function ends(el) { const mark = () => { el.classList.toggle('past', el.scrollTop > 6); el.classList.toggle('more', el.scrollTop < el.scrollHeight - el.clientHeight - 6); }; el.addEventListener('scroll', mark, { passive: true }); const o = new ResizeObserver(mark); o.observe(el); for (const c of el.children) o.observe(c); return mark; }
// Where a long column is cut off at the bottom: just under a whole row or a heading, never through a name, a line or a button. Rows are given
// a little more air to get there (they cannot give any up: the crosses in them need their height). With too few rows for that the column itself ends a little higher (`--lift`).
export function trim(el, pane) {
  el.style.removeProperty('--air'); el.style.removeProperty('--lift'); if (!el.clientHeight || el.scrollTop > 4 || pane.scrollHeight <= el.clientHeight) return;
  const row = 'li,.s-toggle,.s-slide', foot = el.getBoundingClientRect().bottom, all = [...pane.querySelectorAll('.s-list li,.s-toggle,.s-slide,h3,.s-card>p,.s-card,.s-post')].filter((x) => x.offsetHeight); let n = 0, best = null, up = Infinity;
  for (const x of all) {
    if (x.matches(row)) n++; const k = n + (x.matches('.s-card') ? x.querySelectorAll(row).length : 0), need = foot - x.getBoundingClientRect().bottom - (x.tagName === 'H3' ? 18 : 8), each = Math.max(0, k ? need / k : need > 2 ? 99 : 0);
    if (need > -3 && each < 26 && (best == null || each < best)) best = each; if (need >= 0) up = Math.min(up, need);
  }
  if (best != null) el.style.setProperty('--air', `${best.toFixed(2)}px`); else if (up < 60) el.style.setProperty('--lift', `${up.toFixed(2)}px`);
}
// Arrow keys move along a row of choices, as they do on any radio group or tab list.
export function arrows(box, sel) {
  box.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return;
    const all = [...box.querySelectorAll(sel)].filter((b) => !b.disabled), i = all.indexOf(document.activeElement); if (i < 0) return;
    e.preventDefault(); const k = (i + d + all.length) % all.length; all[k].focus(); all[k].click(); box.querySelectorAll(sel)[k]?.focus();
  });
}
