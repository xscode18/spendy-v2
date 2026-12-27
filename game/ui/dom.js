// Small helpers every screen uses, plus the textures the stylesheet needs.
import { base } from '../world/assets.js';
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
export const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };
export const later = (ms) => new Promise((r) => setTimeout(r, ms));

// The stylesheet cannot know where the page is served from, so image addresses are set from here as
// CSS variables. They live on <html> so the loading screen, which exists before the game does, has them too.
const SCANS = { paint: 'paint', oak: 'oak', table: 'table', felt: 'felt', mahogany: 'mahogany', coping: 'coping' };
let baked = null;
export function skins() {
  if (typeof document === 'undefined' || !document.documentElement) return;
  const css = document.documentElement.style, at = (p) => { try { return new URL(base() + p, document.baseURI).href; } catch { return base() + p; } };
  for (const [k, f] of Object.entries(SCANS)) css.setProperty(`--t-${k}`, `url("${at(`tex/${f}.webp`)}")`);
  if (!baked) {
    const blobs = typeof URL.createObjectURL === 'function' && typeof Blob !== 'undefined' && typeof atob === 'function'; baked = {};
    for (const [k, b64] of Object.entries(SKINS)) baked[k] = blobs ? URL.createObjectURL(new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], { type: 'image/webp' })) : `data:image/webp;base64,${b64}`;
  }
  for (const [k, u] of Object.entries(baked)) css.setProperty(`--k-${k}`, `url("${u}")`);
}

/* ----- colour ----- */
const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) || 0);
const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
export const mix = (hex, k) => `rgb(${rgb(hex).map((v) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)).join(' ')})`;
const deeps = new Map();
// The player's colour, darkened just enough for cream letters to read on it.
export function deep(hex) {
  if (deeps.has(hex)) return deeps.get(hex); const c = rgb(hex); let k = 0.86, v;
  do { v = c.map((x) => Math.round(x * k)); k -= 0.04; } while (0.9 / (lum(v) + 0.05) < 4.7 && k > 0.2);
  const s = `rgb(${v.join(' ')})`; deeps.set(hex, s); return s;
}
// Shrinks a line of text until it fits, then lets it wrap.
export function fit(el, max, min) { let s = max; el.style.fontSize = `${s}px`; el.style.whiteSpace = 'nowrap'; while (el.scrollWidth > el.clientWidth + 1 && s > min) { s -= 1; el.style.fontSize = `${s}px`; } if (el.scrollWidth > el.clientWidth + 1) el.style.whiteSpace = 'normal'; }
// Arrow keys move along a row of choices, as they do on any radio group or tab list.
export function arrows(box, sel) {
  box.addEventListener('keydown', (e) => {
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return;
    const all = [...box.querySelectorAll(sel)].filter((b) => !b.disabled), i = all.indexOf(document.activeElement); if (i < 0) return;
    e.preventDefault(); const k = (i + d + all.length) % all.length; all[k].focus(); all[k].click(); box.querySelectorAll(sel)[k]?.focus();
  });
}
