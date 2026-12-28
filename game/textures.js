// Artwork painted in code onto canvases: tiles, cups, cans, tags, and the drawing helpers behind them.
// The dealt cards have their own file, world/cardart.js.
import * as THREE from 'three';
import { face } from './board.js';
import { packs, packHeight } from './world/pack.js';
import { pale as isPale } from './features/catalog.js';

export const C = { red: '#d5142e', blue: '#1b46c9', navy: '#0b1a47', cream: '#f7efe0', gold: '#f3b52e' };
export const SLAB = '"Alfa Slab One", Rockwell, Georgia, serif';
export const SANS = 'Barlow, "Helvetica Neue", Arial, sans-serif';

export const make = (w, h = w, read = false) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', read ? { willReadFrequently: true } : undefined)]; };
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// `keep` leaves the picture exactly as painted instead of packing it (pack.js), for things seen close to one to one.
export function tex(c, { srgb = true, repeat, aniso = 8, keep = false } = {}) {
  const t = new THREE.CanvasTexture(c); t.userData.live = keep;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  t.anisotropy = aniso;
  return t;
}
// Running-sum box blur, wrapping at the edges. (Canvas filters do not work in Safari.)
function blurred(a, w, h, r) {
  const b = new Float32Array(a.length), o = new Float32Array(a.length), n = r * 2 + 1;
  for (let y = 0; y < h; y++) { let s = 0; for (let i = -r; i <= r; i++) s += a[y * w + ((i + w) % w)]; for (let x = 0; x < w; x++) { b[y * w + x] = s / n; s += a[y * w + ((x + r + 1) % w)] - a[y * w + ((x - r + w) % w)]; } }
  for (let x = 0; x < w; x++) { let s = 0; for (let i = -r; i <= r; i++) s += b[((i + h) % h) * w + x]; for (let y = 0; y < h; y++) { o[y * w + x] = s / n; s += b[((y + r + 1) % h) * w + x] - b[((y - r + h) % h) * w + x]; } }
  return o;
}
// Turn a greyscale height canvas into a normal map. `soft` lists blur radii that are averaged, so an
// edge can be both crisp and rounded.
export function normalMap(c, strength, { soft, ...opts } = {}) {
  if (!packs()) return tex(bump(c, strength, soft), { srgb: false, ...opts });
  const t = tex(c, { srgb: false, ...opts }); t.source = new THREE.Source(null); t.version = 0;
  packHeight(t, c, strength, soft, opts.keep).then((ok) => { if (!ok) { t.source = new THREE.Source(bump(c, strength, soft)); t.needsUpdate = true; } }); return t;
}
function bump(c, strength, soft) {
  const w = c.width, h = c.height, src = c.getContext('2d').getImageData(0, 0, w, h).data, [o, g] = make(w, h), im = g.createImageData(w, h), d = im.data; let a = new Float32Array(w * h); for (let i = 0; i < a.length; i++) a[i] = src[i * 4] / 255;
  if (soft) { const l = soft.map((r) => (r ? blurred(a, w, h, r) : a)), m = new Float32Array(a.length); for (const q of l) for (let i = 0; i < m.length; i++) m[i] += q[i] / l.length; a = m; }
  for (let y = 0; y < h; y++) { const r0 = y * w, u = ((y + h - 1) % h) * w, v = ((y + 1) % h) * w; for (let x = 0; x < w; x++) {
    const dx = (a[r0 + (x ? x - 1 : w - 1)] - a[r0 + (x < w - 1 ? x + 1 : 0)]) * strength, dy = (a[v + x] - a[u + x]) * strength, l = 1 / Math.sqrt(dx * dx + dy * dy + 1), i = (r0 + x) * 4;
    d[i] = (dx * l * 0.5 + 0.5) * 255; d[i + 1] = (dy * l * 0.5 + 0.5) * 255; d[i + 2] = (l * 0.5 + 0.5) * 255; d[i + 3] = 255; } }
  g.putImageData(im, 0, 0); return o;
}

export function glow() { const [c, g] = make(64), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return tex(c, { aniso: 1 }); }
export function shadeHex(h, k) { const c = new THREE.Color(h).convertLinearToSRGB(); return `rgb(${[c.r, c.g, c.b].map((v) => Math.round(Math.min(1, v * k) * 255)).join(',')})`; }

/* ---------- drawing helpers ---------- */
export function round(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
export function star(g, x, y, r, n = 5, k = 0.42, rot = -Math.PI / 2) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, q = i % 2 ? r * k : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); }
// The largest size, in steps of two, at which `s` is no wider than `w`. Width grows with size, so the first look says about where that is.
export function fit(g, s, w, size, font = SLAB) {
  const wide = (n) => { g.font = `${n}px ${font}`; return g.measureText(s).width > w; }; if (!wide(size)) return size; const top = size; size -= 2 * Math.max(1, Math.min(Math.ceil((top - 10) / 2) - 1, Math.floor((top - (top * w) / g.measureText(s).width) / 2))); while (size < top - 2 && !wide(size + 2)) size += 2; while (wide(size) && (size -= 2) > 10); return size;
}

// Icons live in a 100 x 100 box centred on 0,0. f = main colour, a = accent, b = background.
const cupPath = (g) => { g.beginPath(); g.moveTo(-26, -34); g.lineTo(26, -34); g.lineTo(19, 38); g.quadraticCurveTo(0, 43, -19, 38); g.closePath(); };
const cup = (g, f, b) => { g.fillStyle = f; cupPath(g); g.fill(); round(g, -31, -42, 62, 12, 6); g.fill(); g.fillStyle = b; g.fillRect(-23, -14, 46, 5); g.fillRect(-21, 8, 42, 4); };
export const ICONS = {
  star(g, f) { g.fillStyle = f; star(g, 0, 3, 50); g.fill(); },
  shield(g, f, a, b) { g.fillStyle = f; g.beginPath(); g.moveTo(0, -46); g.quadraticCurveTo(22, -30, 40, -32); g.quadraticCurveTo(44, 22, 0, 48); g.quadraticCurveTo(-44, 22, -40, -32); g.quadraticCurveTo(-22, -30, 0, -46); g.fill(); g.strokeStyle = b; g.lineWidth = 11; g.lineCap = g.lineJoin = 'round'; g.beginPath(); g.moveTo(-18, 0); g.lineTo(-4, 15); g.lineTo(20, -14); g.stroke(); },
  boost(g, f, a) { g.lineWidth = 15; g.lineJoin = 'miter'; g.lineCap = 'butt'; [[-30, a], [-4, f], [22, f]].forEach(([y, k]) => { g.strokeStyle = k; g.beginPath(); g.moveTo(-36, y + 24); g.lineTo(0, y - 6); g.lineTo(36, y + 24); g.stroke(); }); },
  crown(g, f, a) { g.fillStyle = f; g.beginPath(); g.moveTo(-44, 30); g.lineTo(-48, -24); g.lineTo(-22, 0); g.lineTo(0, -38); g.lineTo(22, 0); g.lineTo(48, -24); g.lineTo(44, 30); g.fill(); g.fillStyle = a; g.fillRect(-44, 32, 88, 9); for (const x of [-48, 0, 48]) { g.beginPath(); g.arc(x, x ? -30 : -44, 7, 0, 7); g.fill(); } },
  target(g, f, a, b) { [[46, f], [34, b], [23, f], [11, b]].forEach(([r, k]) => { g.fillStyle = k; g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); }); g.strokeStyle = a; g.lineWidth = 7; g.lineCap = 'round'; g.beginPath(); g.moveTo(0, 0); g.lineTo(38, -38); g.stroke(); g.fillStyle = a; g.beginPath(); g.moveTo(30, -30); g.lineTo(34, -52); g.lineTo(44, -44); g.lineTo(52, -34); g.closePath(); g.fill(); },
  camera(g, f, a, b) { g.fillStyle = f; round(g, -46, -26, 92, 64, 12); g.fill(); round(g, -20, -40, 40, 22, 7); g.fill(); g.fillStyle = b; g.beginPath(); g.arc(0, 6, 23, 0, 7); g.fill(); g.fillStyle = a; g.beginPath(); g.arc(0, 6, 14, 0, 7); g.fill(); g.fillRect(27, -18, 11, 8); },
  back(g, f) { g.strokeStyle = f; g.lineWidth = 17; g.lineCap = 'butt'; g.beginPath(); g.arc(6, 6, 27, -Math.PI / 2, Math.PI * 0.72); g.stroke(); g.fillStyle = f; g.beginPath(); g.moveTo(8, -46); g.lineTo(8, 4); g.lineTo(-34, -21); g.fill(); },
  play(g, f, a) { g.fillStyle = f; round(g, -27, -48, 54, 96, 11); g.fill(); g.fillStyle = a; g.beginPath(); g.moveTo(-11, -20); g.lineTo(18, 0); g.lineTo(-11, 20); g.fill(); },
  tilt(g, f, a, b) { g.save(); g.translate(6, -8); g.rotate(-0.95); g.scale(0.92, 0.92); cup(g, f, b); g.restore(); g.fillStyle = a; for (const [x, y, r] of [[-40, 6, 7], [-46, 24, 6], [-37, 40, 5]]) { g.beginPath(); g.moveTo(x, y - r * 2); g.quadraticCurveTo(x + r * 1.6, y + r, x, y + r); g.quadraticCurveTo(x - r * 1.6, y + r, x, y - r * 2); g.fill(); } },
  burst(g, f, a, b) { g.fillStyle = f; star(g, 0, 0, 52, 11, 0.66); g.fill(); g.fillStyle = a; round(g, -17, -31, 34, 62, 6); g.fill(); g.fillStyle = f; g.fillRect(-17, -23, 34, 4); g.fillRect(-17, 19, 34, 4); g.fillStyle = b; star(g, 3, 5, 12, 7, 0.5); g.fill(); },
  swap(g, f, a) { [[f, 1], [a, -1]].forEach(([k, s]) => { g.save(); g.scale(s, s); g.fillStyle = k; g.fillRect(-42, -27, 50, 15); g.beginPath(); g.moveTo(6, -42); g.lineTo(44, -19.5); g.lineTo(6, 3); g.fill(); g.restore(); }); },
  cheers(g, f, a, b) { for (const s of [-1, 1]) { g.save(); g.translate(s * 23, 8); g.rotate(s * -0.34); g.scale(0.68, 0.68); cup(g, s < 0 ? f : a, b); g.restore(); } g.strokeStyle = f; g.lineWidth = 6; g.lineCap = 'round'; for (const x of [-15, 0, 15]) { g.beginPath(); g.moveTo(x, -36); g.lineTo(x * 1.7, -50); g.stroke(); } },
  empty(g, f, a, b) { g.save(); g.rotate(Math.PI); g.translate(0, 4); cup(g, f, b); g.restore(); g.fillStyle = f; g.beginPath(); g.ellipse(0, 44, 44, 6, 0, 0, 7); g.fill(); },
  trophy(g, f, a, b) { g.save(); g.translate(0, -8); g.scale(0.86, 0.86); g.strokeStyle = f; g.lineWidth = 8; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 28, -12, 17, 19, 0, 0, 7); g.stroke(); } g.fillStyle = f; cupPath(g); g.fill(); round(g, -31, -42, 62, 12, 6); g.fill(); g.fillStyle = b; star(g, 0, -4, 16); g.fill(); g.restore(); g.fillStyle = f; g.fillRect(-8, 24, 16, 12); g.fillRect(-28, 36, 56, 11); },
  drop(g, f) { g.fillStyle = f; g.beginPath(); g.moveTo(0, -48); g.bezierCurveTo(12, -20, 36, -2, 36, 16); g.arc(0, 14, 36, 0, Math.PI); g.bezierCurveTo(-36, -2, -12, -20, 0, -48); g.fill(); },
};

// Tile faces. Each family has its own value and its own outline, so they still sort in grey:
// small sips are dark blue with a plain line, big sips are bright red inside a bottle-cap edge,
// resting tiles are cream, the phone and party tiles are near black with a gold line.
const LOOK = { // background, main, accent
  blue: ['#133698', '#fff6e4', '#fff6e4'], red: ['#df1c33', '#fff6e4', C.navy], navy: ['#0a1539', '#fff6e4', '#ff3148'], white: ['#f8f0e0', '#143ba6', '#d5142e'],
  whitered: ['#f8f0e0', '#cf142b', C.navy], stripe: ['#cf142b', '#fff6e4', '#fff6e4'], gold: ['#f6bd45', C.navy, '#c8172c'],
};
export function art(g, f, x, y, s) {
  const [bg, fg, ac] = LOOK[f.look];
  g.save(); g.translate(x, y); g.scale(s, s);
  if (f.num) { g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = `108px ${SLAB}`; const w = g.measureText(f.num).width; if (w > 124) g.scale(124 / w, 1); g.fillText(f.num, 0, 39); } else ICONS[f.icon](g, fg, ac, f.look === 'stripe' ? C.navy : bg);
  g.restore();
}
// The bottle-cap edge: a cream band whose outside is a row of flutes.
function flutes(g, S, inset, n, r) { const a = inset + r, b = S - inset - r, d = (b - a) / n; g.beginPath(); for (let i = 0; i <= n; i++) for (const [x, y] of [[a + i * d, a], [a + i * d, b], [a, a + i * d], [b, a + i * d]]) { g.moveTo(x + r, y); g.arc(x, y, r, 0, 7); } g.fill(); round(g, a, a, b - a, b - a, r); g.fill(); }

const FRAME = 46;
// One tile, painted three ways: colour, height (raised artwork), and dirt / roughness / metal.
export function tileFace(cg, hg, rg, type, mode) {
  const f = face(type, mode), S = 340, [bg, fg] = LOOK[f.look], light = f.look === 'white' || f.look === 'whitered', gold = f.look === 'gold', R = rng(type.length * 31 + type.charCodeAt(0)), haz = type === 'shotgun' && f.icon;
  cg.fillStyle = bg; cg.fillRect(0, 0, S, S);
  if (!gold) { const v = cg.createRadialGradient(S / 2, S * 0.4, 30, S / 2, S / 2, S * 0.74); v.addColorStop(0, 'rgba(255,255,255,.07)'); v.addColorStop(0.6, 'rgba(255,255,255,0)'); v.addColorStop(1, 'rgba(10,0,30,.2)'); cg.fillStyle = v; cg.fillRect(0, 0, S, S); }
  if (f.look === 'stripe') { cg.save(); cg.beginPath(); cg.rect(0, 0, S, S); cg.clip(); for (let y = 0; y < 2; y++) for (let x = 0; x < 13; x++) { cg.fillStyle = (x + y) % 2 ? C.navy : '#fff6e4'; cg.fillRect(x * 27 - 5, 12 + y * 21, 27, 21); cg.fillRect(x * 27 - 5, S - 54 + y * 21, 27, 21); } cg.restore(); }
  // outline
  hg.fillStyle = '#000'; hg.fillRect(0, 0, S, S); const line = (g, c, w, i, r) => { g.strokeStyle = c; g.lineWidth = w; round(g, i, i, S - i * 2, S - i * 2, r); g.stroke(); };
  if (f.look === 'red' && !haz) { for (const [g, c, d] of [[cg, '#fff3dc', bg], [hg, '#606060', '#000']]) { g.fillStyle = c; flutes(g, S, 11, 11, 13); g.fillStyle = d; round(g, 31, 31, S - 62, S - 62, 34); g.fill(); } }
  else if (haz) { cg.save(); round(cg, 13, 13, S - 26, S - 26, 40); cg.clip(); cg.fillStyle = '#ffc23a'; cg.fillRect(0, 0, S, S); cg.fillStyle = '#0a1539'; for (let i = -6; i < 16; i++) { cg.beginPath(); cg.moveTo(i * 46, S); cg.lineTo(i * 46 + 23, S); cg.lineTo(i * 46 + 23 + S * 0.7, 0); cg.lineTo(i * 46 + S * 0.7, 0); cg.fill(); } cg.restore(); cg.fillStyle = bg; round(cg, 31, 31, S - 62, S - 62, 32); cg.fill(); line(hg, '#8c8c8c', 18, 22, 36); }
  // Win: a broad rounded brass frame round a field of calm golden enamel. All the metal is in the frame, away from the word.
  else if (gold) {
    cg.fillStyle = '#c58526'; cg.fillRect(0, 0, S, S); const v = cg.createRadialGradient(S / 2, S * 0.42, 20, S / 2, S / 2, S * 0.6); v.addColorStop(0, '#fbcf6a'); v.addColorStop(1, '#e6a12c'); round(cg, FRAME, FRAME, S - FRAME * 2, S - FRAME * 2, 24); cg.fillStyle = v; cg.fill(); line(cg, '#4a2806', 11, FRAME + 2, 24); /* an engraved groove, wide enough to stay whole at board distance; the metal stops before it */
    for (let d = 0; d <= FRAME; d += 2) { const k = Math.round(200 * Math.sin((Math.PI * d) / FRAME) ** 0.7); hg.fillStyle = `rgb(${k},${k},${k})`; round(hg, d, d, S - d * 2, S - d * 2, Math.max(24, 52 - d * 0.7)); hg.fill(); } hg.fillStyle = '#303030'; round(hg, FRAME, FRAME, S - FRAME * 2, S - FRAME * 2, 24); hg.fill(); line(hg, '#080808', 9, FRAME + 2, 24);
  }
  else if (f.look === 'stripe') { /* the checks are the outline */ }
  else { const c = light ? fg : f.look === 'navy' ? '#f3b52e' : '#fff3dc'; line(cg, c, light ? 9 : 8, 17, 41); line(hg, '#585858', 10, 17, 41); if (light) line(cg, c, 2.5, 28, 32); }
  // artwork and word: as large as the tile allows
  const long = f.word.length > 6, top = f.look === 'stripe' ? 127 : haz ? 122 : f.num ? 122 : gold ? 126 : 118, k = f.look === 'stripe' ? 1.18 : haz ? 1.28 : f.num ? 1.9 : gold ? 1.5 : 1.72, base = f.look === 'stripe' ? 268 : haz ? 292 : gold ? 280 : 300, // numbers sit to the left of a printed cup, which is where a cup stands, so nobody covers their own number
    ax = f.num ? (f.num.length > 1 ? 120 : 112) : S / 2, ak = f.num?.length > 1 ? k * 0.8 : k, room = S - (f.look === 'stripe' ? 40 : haz ? 78 : gold ? 124 : f.look === 'red' ? 74 : 62);
  // A long word is set in a narrower cut, not a smaller size, so every word on the board is about as tall as SIPS.
  const NARROW = haz ? 0.66 : 0.74, words = (g, c) => { g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const n = f.word.length, gap = light && !long ? 5 : light ? 3 : long ? 2 : 0, free = room - gap * (n - 1), s = fit(g, f.word, free / NARROW, 90), k = Math.min(1, free / g.measureText(f.word).width), y = base - (90 - s) * 0.16; g.save(); g.translate(S / 2, y); g.scale(k, 1); if (!gap) { g.fillText(f.word, 0, 0); g.restore(); return; } /* dark letters on cream get a little air between them */ g.textAlign = 'left'; const d = gap / k, x = -(g.measureText(f.word).width + d * (n - 1)) / 2; for (let i = 0; i < n; i++) { g.fillText(f.word[i], x + g.measureText(f.word.slice(0, i + 1)).width - g.measureText(f.word[i]).width + d * i, 0); } g.restore(); }, ink = light ? fg : gold ? C.navy : '#fff6e4';
  const glass = (g, col, back) => { if (!f.num) return; g.save(); g.translate(f.num.length > 1 ? 262 : 247, 116); g.scale(1.12, 1.12); cup(g, col, back); g.restore(); };
  const [m, mg] = make(S); art(mg, f, ax, top, ak); words(mg, '#fff'); glass(mg, '#fff', '#fff'); mg.globalCompositeOperation = 'source-in'; mg.fillStyle = '#fff'; mg.fillRect(0, 0, S, S);
  const [e, eg] = make(S); eg.drawImage(m, 0, 0); eg.globalCompositeOperation = 'source-in'; eg.fillStyle = gold ? '#7a4a08' : light ? 'rgba(255,251,240,.95)' : 'rgba(4,4,26,.75)'; eg.fillRect(0, 0, S, S);
  for (let a = 0; a < 8; a++) cg.drawImage(e, Math.cos(a * 0.785) * 2.6, Math.sin(a * 0.785) * 2.6 + (light ? 0.6 : 1.6)); art(cg, f, ax, top, ak); words(cg, ink); glass(cg, ink, bg);
  // On cream the raised edge is half as high: its shaded side is as dark as the letter and filled the gaps between them.
  hg.globalAlpha = light ? 0.42 : 1; hg.drawImage(m, 0, 0, S, S); hg.globalAlpha = 1;
  // orange peel: the tiny dimples of sprayed enamel, in no particular direction
  if (!gold) for (let i = 0; i < 1500; i++) { hg.fillStyle = `rgba(${R() > 0.5 ? '255,255,255' : '0,0,0'},.028)`; hg.beginPath(); hg.arc(R() * S, R() * S, 2 + R() * 4, 0, 7); hg.fill(); }
  const rough = gold ? 0.34 : light ? 0.4 : 0.3, met = 0; rg.fillStyle = `rgb(228,${rough * 255},${met})`; rg.fillRect(0, 0, S, S);
  for (let i = 0; i < 26; i++) { const x = R() * S, y = R() * S, r = 18 + R() * 60, q = rg.createRadialGradient(x, y, 0, x, y, r), v = R() > 0.5 ? 255 : 178; q.addColorStop(0, `rgba(${v},${(rough + (R() - 0.35) * 0.3) * 255},${met},.5)`); q.addColorStop(1, `rgba(${v},${rough * 255},${met},0)`); rg.fillStyle = q; rg.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let i = 0; i < 16; i++) { rg.strokeStyle = `rgba(255,${rough * 255 + 90},${met},${0.2 + R() * 0.35})`; rg.lineWidth = 0.8 + R() * 1.4; const x = R() * S, y = R() * S, a = R() * 7, l = 8 + R() * 40; rg.beginPath(); rg.moveTo(x, y); rg.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); rg.stroke(); }
  if (gold) { rg.strokeStyle = 'rgb(255,66,255)'; rg.lineWidth = FRAME; rg.strokeRect(FRAME / 2 - 5, FRAME / 2 - 5, S - FRAME + 10, S - FRAME + 10); rg.lineWidth = 14; round(rg, FRAME - 11, FRAME - 11, S - FRAME * 2 + 22, S - FRAME * 2 + 22, 30); rg.stroke(); }
}

/* ---------- cups ---------- */
// Three prints a third of a turn apart, so from any side exactly one of them faces you whole.
const FACES = [1 / 8, 1 / 8 + 1 / 3, 1 / 8 + 2 / 3];
// An initial is wider than a star: two of them, back to back, so no slice of the next one ever shows at the edge.
const BACKS = [1 / 8, 5 / 8];
const scratch = (g, R, W, H, n) => { for (let i = 0; i < n; i++) { g.strokeStyle = R() > 0.4 ? `rgba(255,255,255,${0.04 + R() * 0.12})` : `rgba(0,0,0,${0.04 + R() * 0.09})`; g.lineWidth = 0.7 + R() * 1.3; const x = R() * W, y = R() * H, l = 6 + R() * 46, a = (R() - 0.5) * 1.6; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } };
export function cupPrint(color, letter, pattern) {
  const W = 1024, H = 512, [c, g] = make(W, H), pale = isPale(color), main = pale ? C.navy : '#fff8ea', edge = pale ? '#fff8ea' : 'rgba(7,10,34,.88)'; g.fillStyle = color; g.fillRect(0, 0, W, H); if (pattern) { g.save(); pattern(g, W, H, color); g.restore(); }
  const sh = g.createLinearGradient(0, 0, 0, H); sh.addColorStop(0, 'rgba(255,255,255,.1)'); sh.addColorStop(0.45, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(20,0,20,.24)'); g.fillStyle = sh; g.fillRect(0, 0, W, H);
  g.fillStyle = main; g.globalAlpha = 0.92; g.fillRect(0, 128, W, 7); g.fillRect(0, 408, W, 7); g.globalAlpha = 1;
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.miterLimit = 2;
  for (const u of letter ? BACKS : FACES) { const x = u * W; g.save();
    if (letter) { const s = letter.length > 1 ? 196 : 316; g.font = `${s}px ${SLAB}`; g.translate(x, 268 + s * 0.35); g.scale(Math.min(1, 240 / g.measureText(letter).width), 1); if (pattern) { g.lineWidth = 58; g.strokeStyle = color; g.strokeText(letter, 0, 0); } g.lineWidth = 30; g.strokeStyle = edge; g.strokeText(letter, 0, 5); g.fillStyle = main; g.fillText(letter, 0, 0); }
    else { g.fillStyle = main; star(g, x, 278, 118); g.fill(); g.fillStyle = color; star(g, x, 278, 86); g.fill(); g.fillStyle = main; star(g, x, 278, 64); g.fill(); }
    g.restore(); }
  scratch(g, rng(color.charCodeAt(2) * 7 + (letter.charCodeAt(0) || 5)), W, H, 70); return tex(c, { aniso: 8 });
}
export function giantPrint() {
  const W = 1536, H = 768, [c, g] = make(W, H), R = rng(33), red = '#cc1229', cream = '#fbf3e2'; g.fillStyle = red; g.fillRect(0, 0, W, H); const sh = g.createLinearGradient(0, 0, 0, H); sh.addColorStop(0, 'rgba(255,255,255,.08)'); sh.addColorStop(1, 'rgba(60,0,20,.34)'); g.fillStyle = sh; g.fillRect(0, 0, W, H);
  for (const u of FACES) for (const [col, r] of [[cream, 52], [red, 40], [cream, 30]]) { g.fillStyle = col; star(g, u * W, 256, r); g.fill(); } /* small and high: whole in every shot. Any lower and only its point looks out over the name, like a spike on the N */ g.fillStyle = cream; g.fillRect(0, 186, W, 11); g.fillRect(0, 598, W, 22); g.fillRect(0, 632, W, 7);
  // the fill mark, printed small under the lip
  g.fillStyle = cream; g.textAlign = 'center'; for (const u of FACES) { const x = u * W; g.font = `40px ${SLAB}`; g.fillText('500 GAL', x + 14, 172); g.fillRect(x - 170, 156, 84, 6); g.fillRect(x + 110, 156, 84, 6); }
  // rubbed print: the cream has cracked where the plastic flexed
  for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(190,16,38,${0.25 + R() * 0.5})`; g.lineWidth = 0.8 + R() * 1.8; let x = R() * W, y = 200 + R() * 420; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 4; k++) g.lineTo((x += (R() - 0.5) * 26), (y += 5 + R() * 13)); g.stroke(); }
  scratch(g, R, W, H, 220); return tex(c, { aniso: 8 });
}

/* ---------- cans ---------- */
// Bare brushed aluminium at both ends and in the pinstripes, translucent ink between, cold beads and runs on top.
const canCache = new Map();
export const canPrint = (col) => { if (!canCache.has(col)) canCache.set(col, paintCan(col)); return canCache.get(col); };
function paintCan(col) {
  const W = 1024, H = 512, [c, g] = make(W, H), [o, r] = make(W / 2, H / 2), [h, k] = make(W / 2, H / 2, true), R = rng(col.charCodeAt(1)); r.scale(0.5, 0.5); k.scale(0.5, 0.5); g.fillStyle = '#d9dce0'; g.fillRect(0, 0, W, H); r.fillStyle = 'rgb(255,72,255)'; r.fillRect(0, 0, W, H); k.fillStyle = '#000'; k.fillRect(0, 0, W, H);
  const brush = (a) => { for (let i = 0; i < 900; i++) { const y = R() * H, x = R() * W, l = 60 + R() * 380; g.fillStyle = `rgba(${R() > 0.5 ? '255,255,255' : '40,44,56'},${a * R()})`; g.fillRect(x, y, l, 0.7 + R()); g.fillRect(x - W, y, l, 0.7 + R()); } }; brush(0.2);
  g.fillStyle = col; g.fillRect(0, 44, W, 424); r.fillStyle = 'rgb(255,78,170)'; r.fillRect(0, 44, W, 424); brush(0.09);
  const wave = (q, up, dn) => { q.beginPath(); for (let x = 0; x <= W; x += 16) q.lineTo(x, up - Math.sin((x / W) * Math.PI * 4) * 26); for (let x = W; x >= 0; x -= 16) q.lineTo(x, dn - Math.sin((x / W) * Math.PI * 4) * 26); q.fill(); };
  g.fillStyle = '#dfe2e6'; wave(g, 212, 386); r.fillStyle = 'rgb(255,66,255)'; wave(r, 212, 386); g.fillStyle = '#fbf3e2'; wave(g, 224, 374); r.fillStyle = 'rgb(255,100,0)'; wave(r, 224, 374);
  g.textAlign = 'center'; for (const x of [256, 768]) { g.fillStyle = C.navy; fit(g, 'SENDY', 330, 112); g.fillText('SENDY', x, 340); g.fillStyle = '#fbf3e2'; star(g, x, 128, 52); g.fill(); g.font = `600 36px ${SANS}`; g.fillText('ice cold', x, 432); }
  g.fillStyle = '#e8ad38'; for (const y of [60, 446]) { g.fillRect(0, y, W, 7); r.fillStyle = 'rgb(255,60,255)'; r.fillRect(0, y, W, 7); }
  const bead = (x, y, s, t = 1.25) => { k.fillStyle = '#fff'; k.beginPath(); k.ellipse(x, y, s, s * t, 0, 0, 7); k.fill(); r.fillStyle = 'rgba(255,14,40,.85)'; r.beginPath(); r.ellipse(x, y, s, s * t, 0, 0, 7); r.fill(); g.fillStyle = 'rgba(8,10,40,.16)'; g.beginPath(); g.ellipse(x, y + s * 0.3, s, s * t, 0, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.3)'; g.beginPath(); g.arc(x - s * 0.3, y - s * 0.4, s * 0.34, 0, 7); g.fill(); };
  for (let i = 0; i < 700; i++) bead(R() * W, 40 + R() * 430, 0.9 + R() ** 2 * 2.4); for (let i = 0; i < 70; i++) bead(R() * W, 50 + R() * 400, 3.4 + R() ** 2 * 6, 1.1 + R() * 0.4);
  for (let i = 0; i < 9; i++) { const x = R() * W, y = 80 + R() * 160, l = 60 + R() * 150; r.fillStyle = 'rgba(255,16,60,.7)'; r.fillRect(x - 2.4, y, 4.8, l); k.fillStyle = 'rgba(255,255,255,.45)'; k.fillRect(x - 2, y, 4, l); g.fillStyle = 'rgba(8,10,40,.13)'; g.fillRect(x - 2.4, y, 4.8, l); bead(x, y + l, 7, 1.5); }
  return { map: tex(c, { aniso: 8 }), orm: tex(o, { srgb: false }), normalMap: normalMap(h, 2.4, { soft: [0, 1] }) };
}

/* ---------- tags ---------- */
export function nameTag(name, color) {
  const [c, g] = make(512, 256); g.translate(0, 80); g.font = `36px ${SLAB}`; // a name that would come out tiny is cut instead: it stands in full on the panel
  if (g.measureText(name).width > 412) { const s = [...name]; while (s.length > 3 && g.measureText(`${s.join('')}…`).width > 412) s.pop(); name = `${s.join('').trimEnd()}…`; }
  g.font = `52px ${SLAB}`; const w = Math.min(474, Math.max(150, g.measureText(name).width + 70)), s = fit(g, name, w - 60, 52), tail = (y, k) => { g.beginPath(); g.moveTo(240, y); g.lineTo(272, y); g.quadraticCurveTo(259, y + 16 * k, 257, y + 70 * k); g.lineTo(255, y + 70 * k); g.quadraticCurveTo(253, y + 16 * k, 240, y); g.fill(); }, shape = () => { round(g, 256 - w / 2, 10, w, 94, 47); g.fill(); tail(100, 1); up(24, 24); }, up = (r, k) => { g.beginPath(); g.moveTo(256 - r, 12); g.lineTo(253, 12 - k); g.quadraticCurveTo(256, 10 - k, 259, 12 - k); g.lineTo(256 + r, 12); g.fill(); };
  g.save(); g.shadowColor = 'rgba(10,6,30,.5)'; g.shadowBlur = 8; g.shadowOffsetY = 3; g.fillStyle = '#fbf4e6'; shape(); g.restore(); g.fillStyle = '#fbf4e6'; shape();
  g.lineWidth = 8; g.strokeStyle = g.fillStyle = color; round(g, 256 - w / 2 + 6, 16, w - 12, 82, 41); g.stroke(); up(19, 19); // from below it points up in the colour of the rim: cream was lost on the cream ring round the tile
  g.fillStyle = C.navy; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(name, 256, 58 + s * 0.36);
  const t = tex(c, { aniso: 2 }); t.userData.half = (w / 2 + 4) / 512; tagSide(t, false); return t;
}
// The plate is painted with a tail at both ends; the sprite shows it with one of them: pointing down at a cup, or up from below.
export function tagSide(t, up) { t.repeat.y = (up ? 123 : 168) / 256; t.offset.y = up ? 73 / 256 : 0; }
// How many cups are piled up here: a brass tag with a navy number.
export function countTag(n) {
  const [c, g] = make(96), q = g.createLinearGradient(20, 10, 76, 90); q.addColorStop(0, '#ffe9ad'); q.addColorStop(0.5, '#e9bf66'); q.addColorStop(1, '#a8742a'); g.fillStyle = 'rgba(20,8,20,.45)'; g.beginPath(); g.arc(48, 51, 43, 0, 7); g.fill(); g.fillStyle = q; g.beginPath(); g.arc(48, 47, 42, 0, 7); g.fill(); g.lineWidth = 4; g.strokeStyle = '#6d430f'; g.beginPath(); g.arc(48, 47, 40, 0, 7); g.stroke();
  g.fillStyle = C.navy; g.textAlign = 'center'; g.font = `${n > 9 ? 42 : 52}px ${SLAB}`; g.fillText(n, 48, n > 9 ? 62 : 66); return tex(c, { aniso: 1 });
}
// The rolled number, on a crimped bottle cap.
export function resultTag(n) {
  const [c, g] = make(256), cap = () => { g.beginPath(); for (let i = 0; i <= 126; i++) { const a = (i / 126) * Math.PI * 2, r = 116 + Math.sin(a * 21) * 6; g.lineTo(128 + Math.cos(a) * r, 126 + Math.sin(a) * r); } g.closePath(); };
  g.save(); g.shadowColor = 'rgba(10,4,20,.55)'; g.shadowBlur = 6; g.shadowOffsetY = 4; g.fillStyle = '#8e0a1c'; cap(); g.fill(); g.restore(); const q = g.createLinearGradient(40, 20, 210, 240); q.addColorStop(0, '#ff5266'); q.addColorStop(0.45, '#d5142e'); q.addColorStop(1, '#86091a'); g.fillStyle = q; cap(); g.fill();
  g.lineWidth = 7; g.strokeStyle = '#fff3dc'; g.beginPath(); g.arc(128, 126, 96, 0, 7); g.stroke(); g.lineWidth = 3; g.strokeStyle = 'rgba(80,0,14,.6)'; g.beginPath(); g.arc(128, 129, 101, 0, 7); g.stroke(); g.textAlign = 'center'; g.font = `140px ${SLAB}`; g.fillStyle = 'rgba(70,0,14,.7)'; g.fillText(n, 128, 181); g.fillStyle = '#fff8ea'; g.fillText(n, 128, 176); return tex(c, { aniso: 2 });
}
