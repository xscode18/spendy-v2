// All artwork is painted in code onto canvases: wood, felt, grass, sky, tiles, cards.
import * as THREE from 'three';
import { face, card } from './board.js';

export const C = { red: '#d5142e', blue: '#1b46c9', navy: '#0b1a47', white: '#ffffff', gold: '#f3b52e', beer: '#f0a21c' };
export const SLAB = '"Alfa Slab One", Rockwell, Georgia, serif';
export const SANS = 'Barlow, "Helvetica Neue", Arial, sans-serif';

export const make = (w, h = w) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export function tex(c, { srgb = true, repeat, aniso = 8 } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  t.anisotropy = aniso;
  return t;
}
// Turn a greyscale height canvas into a normal map.
export function normalMap(c, strength, opts) {
  const w = c.width, h = c.height, src = c.getContext('2d').getImageData(0, 0, w, h).data;
  const [o, g] = make(w, h), im = g.createImageData(w, h), d = im.data;
  const at = (x, y) => src[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = (at(x - 1, y) - at(x + 1, y)) * strength, dy = (at(x, y + 1) - at(x, y - 1)) * strength, l = 1 / Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
    d[i] = (dx * l * 0.5 + 0.5) * 255; d[i + 1] = (dy * l * 0.5 + 0.5) * 255; d[i + 2] = (l * 0.5 + 0.5) * 255; d[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  return tex(o, { srgb: false, ...opts });
}

export function wood({ base, dark, light, planks = 4, seed = 1, paint = 0, screws = true, repeat = [1, 1], size = 1024 }) {
  const R = rng(seed), [c, g] = make(size), [b, k] = make(size), ph = size / planks;
  k.fillStyle = '#999'; k.fillRect(0, 0, size, size);
  for (let i = 0; i < planks; i++) {
    const y = i * ph;
    g.save(); k.save();
    for (const q of [g, k]) { q.beginPath(); q.rect(0, y, size, ph); q.clip(); }
    g.fillStyle = base; g.fillRect(0, y, size, ph);
    g.globalAlpha = 0.16 + R() * 0.2; g.fillStyle = R() > 0.5 ? dark : light; g.fillRect(0, y, size, ph);
    const kx = R() * size, ky = y + ph * (0.25 + R() * 0.5), kr = ph * (0.05 + R() * 0.06), knot = R() > 0.35;
    for (let j = 0; j < 58; j++) {
      const yy = y + (j / 58) * ph, a = R() * 6, amp = 2 + R() * 3;
      for (const [q, s, al] of [[g, R() > 0.35 ? dark : light, 0.08 + R() * 0.26], [k, R() > 0.5 ? '#555' : '#ccc', 0.35]]) {
        q.globalAlpha = al * (1 - paint * 0.6); q.strokeStyle = s; q.lineWidth = 0.8 + R() * 2.2; q.beginPath();
        for (let x = -20; x <= size + 20; x += 24) {
          // Two full waves across the texture, so the ends line up when it repeats.
          let v = yy + Math.sin((x / size) * Math.PI * 4 + a) * amp;
          if (knot) { const dx = (x - kx) / (kr * 4), dy = v - ky; v += Math.sign(dy || 1) * kr * 1.5 * Math.exp(-dx * dx) * Math.exp(-Math.abs(dy) / (kr * 2.4)); }
          q.lineTo(x, v);
        }
        q.stroke();
      }
    }
    if (knot) { g.globalAlpha = 0.75 * (1 - paint * 0.5); const gr = g.createRadialGradient(kx, ky, 0, kx, ky, kr * 1.3); gr.addColorStop(0, dark); gr.addColorStop(0.6, dark); gr.addColorStop(1, 'transparent'); g.fillStyle = gr; g.beginPath(); g.ellipse(kx, ky, kr * 1.9, kr, 0, 0, 7); g.fill(); }
    g.restore(); k.restore();
    // seam and screws
    g.globalAlpha = 0.85; g.fillStyle = '#120a08'; g.fillRect(0, y, size, 5); g.globalAlpha = 0.35; g.fillStyle = light; g.fillRect(0, y + 5, size, 3);
    k.globalAlpha = 1; k.fillStyle = '#111'; k.fillRect(0, y, size, 7);
    if (screws) for (const x of [size * 0.04, size * 0.96]) for (const f of [0.25, 0.75]) {
      g.globalAlpha = 0.8; g.fillStyle = '#2b2422'; g.beginPath(); g.arc(x, y + ph * f, ph * 0.035, 0, 7); g.fill();
      g.globalAlpha = 0.5; g.fillStyle = '#c9c4bd'; g.beginPath(); g.arc(x - 1.5, y + ph * f - 1.5, ph * 0.018, 0, 7); g.fill();
      k.fillStyle = '#222'; k.beginPath(); k.arc(x, y + ph * f, ph * 0.04, 0, 7); k.fill();
    }
  }
  // scuffs
  for (let i = 0; i < 60; i++) { g.globalAlpha = 0.05 + R() * 0.12; g.strokeStyle = R() > 0.5 ? '#fff' : '#000'; g.lineWidth = 1; g.beginPath(); const x = R() * size, y = R() * size; g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 90, y + (R() - 0.5) * 30); g.stroke(); }
  g.globalAlpha = 1;
  return { map: tex(c, { repeat }), normalMap: normalMap(b, 2.2, { repeat }) };
}

export function felt() {
  const R = rng(7), [c, g] = make(512), [b, k] = make(256);
  g.fillStyle = '#1740b4'; g.fillRect(0, 0, 512, 512); k.fillStyle = '#808080'; k.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 9000; i++) { g.globalAlpha = 0.12; g.strokeStyle = R() > 0.5 ? '#3d68e6' : '#0c2a85'; const x = R() * 512, y = R() * 512, a = R() * 7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7); g.stroke(); }
  for (let i = 0; i < 7000; i++) { k.globalAlpha = 0.4; k.fillStyle = R() > 0.5 ? '#fff' : '#000'; k.fillRect(R() * 256, R() * 256, 2, 2); }
  g.globalAlpha = 1; g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 5; round(g, 26, 26, 460, 460, 34); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.9)'; star(g, 256, 256, 74); g.fill();
  for (const [x, y] of [[74, 74], [438, 74], [74, 438], [438, 438]]) { star(g, x, y, 19); g.fill(); }
  return { map: tex(c), normalMap: normalMap(b, 1.1, { repeat: [3, 3] }) };
}

export function grass() {
  const R = rng(3), [c, g] = make(512);
  g.fillStyle = '#23582c'; g.fillRect(0, 0, 512, 512);
  const cols = ['#173f22', '#2f7a35', '#499943', '#3c8c3a', '#1d4d28', '#5aa644'];
  for (let i = 0; i < 9000; i++) {
    const x = R() * 512, y = R() * 512, l = 7 + R() * 13, a = -1.57 + (R() - 0.5) * 1.5;
    g.globalAlpha = 0.5; g.strokeStyle = cols[(R() * 6) | 0]; g.lineWidth = 1 + R();
    for (const ox of [0, -512]) for (const oy of [0, 512]) { g.beginPath(); g.moveTo(x + ox, y + oy); g.lineTo(x + ox + Math.cos(a) * l, y + oy + Math.sin(a) * l); g.stroke(); }
  }
  g.globalAlpha = 1;
  return tex(c, { repeat: [22, 22] });
}

export function sky() {
  const [c, g] = make(16, 1024), gr = g.createLinearGradient(0, 0, 0, 1024);
  [[0, '#0a1a5c'], [0.22, '#1b3fae'], [0.36, '#4f7be0'], [0.43, '#b9c9f2'], [0.465, '#ffd9cf'], [0.49, '#ff8f78'], [0.52, '#e84a4f'], [1, '#7c1f3c']].forEach(([p, k]) => gr.addColorStop(p, k));
  g.fillStyle = gr; g.fillRect(0, 0, 16, 1024);
  return tex(c, { aniso: 1 });
}

export function envSky() {
  const [c, g] = make(8, 256), gr = g.createLinearGradient(0, 0, 0, 256); [[0, '#7f9cf0'], [0.42, '#dfe6fb'], [0.5, '#fbeae4'], [0.56, '#a08f86'], [1, '#5b5048']].forEach(([p, k]) => gr.addColorStop(p, k));
  g.fillStyle = gr; g.fillRect(0, 0, 8, 256); return tex(c, { aniso: 1 });
}

// A backyard skyline: trees, houses with lit windows, then a fence in front.
export function skyline() {
  const W = 2048, H = 512, R = rng(21), [c, g] = make(W, H);
  const tree = (x, s, col) => { g.fillStyle = col; g.fillRect(x - s * 0.06, H - s * 0.9, s * 0.12, s); for (let i = 0; i < 26; i++) { const a = R() * 7, r = Math.sqrt(R()) * s * 0.36; g.beginPath(); g.arc(x + Math.cos(a) * r, H - s * 1.05 + Math.sin(a) * r * 0.95, s * (0.09 + R() * 0.12), 0, 7); g.fill(); } };
  for (let i = 0; i < 24; i++) tree(R() * W, 190 + R() * 110, '#3a3f86');
  const house = (x, w, h, col) => {
    g.fillStyle = col; g.fillRect(x, H - h, w, h);
    g.beginPath(); g.moveTo(x - 18, H - h); g.lineTo(x + w / 2, H - h - w * 0.36); g.lineTo(x + w + 18, H - h); g.fill();
    g.fillRect(x + w * 0.72, H - h - w * 0.34, w * 0.1, w * 0.3);
    for (let r = 0; r < 2; r++) for (let q = 0; q < 3; q++) { if (R() < 0.25) continue; const wx = x + w * (0.14 + q * 0.28), wy = H - h + 18 + r * h * 0.42; g.fillStyle = '#ffe9b8'; g.fillRect(wx, wy, w * 0.15, h * 0.22); g.fillStyle = col; g.fillRect(wx + w * 0.07, wy, 3, h * 0.22); g.fillRect(wx, wy + h * 0.1, w * 0.15, 3); }
  };
  house(150, 210, 190, '#1f2766'); house(720, 250, 210, '#1c2360'); house(1230, 190, 180, '#222a6b'); house(1700, 230, 200, '#1c2360');
  for (let i = 0; i < 17; i++) tree(((i + R() * 0.8) / 17) * W, 120 + R() * 110, '#161d52');
  // fence
  for (let x = 0; x < W; x += 32) { g.fillStyle = (x / 32) % 2 ? '#e9ecfb' : '#d8def5'; g.beginPath(); g.moveTo(x + 2, H); g.lineTo(x + 2, H - 92); g.lineTo(x + 16, H - 112); g.lineTo(x + 30, H - 92); g.lineTo(x + 30, H); g.fill(); g.fillStyle = 'rgba(20,30,90,.25)'; g.fillRect(x + 26, H - 92, 4, 92); }
  g.fillStyle = '#c3cbee'; g.fillRect(0, H - 76, W, 9); g.fillRect(0, H - 28, W, 9);
  const t = tex(c, { repeat: [3, 1] });
  return t;
}

export function glow() { const [c, g] = make(64), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64); return tex(c, { aniso: 1 }); }

export function wear() { // shared roughness map: light scratches and smudges
  const R = rng(9), [c, g] = make(256); g.fillStyle = '#5c5c5c'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 26; i++) { const x = R() * 256, y = R() * 256, r = 14 + R() * 40, gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(170,170,170,${0.12 + R() * 0.2})`); gr.addColorStop(1, 'rgba(170,170,170,0)'); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); }
  for (let i = 0; i < 90; i++) { g.strokeStyle = `rgba(230,230,230,${0.1 + R() * 0.35})`; g.lineWidth = 0.6 + R(); g.beginPath(); const x = R() * 256, y = R() * 256, a = R() * 7, l = 8 + R() * 50; g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  return tex(c, { srgb: false });
}

/* ---------- drawing helpers ---------- */
export function round(g, x, y, w, h, r) { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); }
export function star(g, x, y, r, n = 5, k = 0.42, rot = -Math.PI / 2) { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = rot + (i * Math.PI) / n, q = i % 2 ? r * k : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.closePath(); }
export function fit(g, s, w, size, font = SLAB) { do g.font = `${size}px ${font}`; while (g.measureText(s).width > w && (size -= 2) > 10); return size; }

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
export const LOOK = { // background, main, accent, words
  blue: [C.blue, '#fff', '#fff'], red: [C.red, '#fff', C.navy], navy: [C.navy, '#fff', C.red], white: ['#fff', C.blue, C.red],
  whitered: ['#fff', C.red, C.navy], stripe: [C.red, '#fff', '#fff'], gold: [C.gold, C.navy, C.red],
};

export function art(g, f, x, y, s) {
  const [bg, fg, ac] = LOOK[f.look];
  g.save(); g.translate(x, y); g.scale(s, s);
  if (f.num) { g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.font = `108px ${SLAB}`; const w = g.measureText(f.num).width; if (w > 112) g.scale(112 / w, 1); g.fillText(f.num, 0, 39); } else ICONS[f.icon](g, fg, ac, f.look === 'stripe' ? C.navy : bg);
  g.restore();
}
export function ground(g, look, w, h) {
  g.fillStyle = LOOK[look][0]; g.fillRect(0, 0, w, h);
  if (look === 'stripe') { g.save(); g.translate(w / 2, h / 2); g.rotate(-0.7); g.fillStyle = '#a80c22'; for (let i = -12; i < 12; i++) g.fillRect(i * w * 0.2, -h, w * 0.1, h * 2); g.restore(); }
}

const tileCache = new Map();
export function tile(type, mode) {
  const f = face(type, mode), key = JSON.stringify(f);
  if (tileCache.has(key)) return tileCache.get(key);
  const S = 320, [c, g] = make(S), [bg, fg] = LOOK[f.look];
  ground(g, f.look, S, S);
  if (bg !== '#fff') { g.globalAlpha = 0.1; g.fillStyle = '#fff'; for (let y = 0; y < 6; y++) for (let x = 0; x < 6; x++) { star(g, x * 62 + (y % 2) * 31, y * 62 + 8, 10); g.fill(); } g.globalAlpha = 1; }
  g.strokeStyle = bg === '#fff' ? fg : '#fff'; g.lineWidth = 7; g.globalAlpha = 0.9; round(g, 23, 23, S - 46, S - 46, 40); g.stroke(); g.globalAlpha = 1;
  art(g, f, S / 2, f.num ? 124 : 122, f.num ? 1.62 : 1.5);
  g.fillStyle = f.look === 'gold' ? C.navy : bg === '#fff' ? (f.look === 'whitered' ? C.red : C.blue) : '#fff';
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; fit(g, f.word, S - 72, 64); g.fillText(f.word, S / 2, 274);
  const t = tex(c); tileCache.set(key, t); return t;
}

/* ---------- cards ---------- */
const CW = 840, CH = 1160;
function paper(g, w, h, seed, a = 0.05) { const R = rng(seed); for (let i = 0; i < 5200; i++) { g.globalAlpha = a * R(); g.fillStyle = R() > 0.5 ? '#000' : '#fff'; g.fillRect(R() * w, R() * h, 1 + R() * 3, 1 + R() * 2); } g.globalAlpha = 1; }
function wrap(g, text, max) { // narrow the lines as far as they go without adding one, so no word is left alone
  const n = lines(g, text, max).length; let w = max; while (w > 200 && lines(g, text, w - 12).length === n) w -= 12; return lines(g, text, w);
}
function lines(g, text, w) { const out = []; let l = ''; for (const s of text.split(' ')) { const n = l ? l + ' ' + s : s; if (g.measureText(n).width > w && l) { out.push(l); l = s; } else l = n; } out.push(l); return out; }

export function cardFront(type, mode, text) {
  const f = face(type, mode), info = card(type, mode), [c, g] = make(CW, CH), [bg, fg] = LOOK[f.look], body = text || info.text;
  g.fillStyle = '#fff'; g.fillRect(0, 0, CW, CH);
  // art panel
  g.save(); round(g, 38, 38, CW - 76, 600, 40); g.clip();
  const dark = bg === '#fff', pbg = dark ? (f.look === 'whitered' ? C.red : C.blue) : bg;
  g.fillStyle = pbg; g.fillRect(0, 0, CW, 700);
  g.globalAlpha = 0.13; g.fillStyle = f.look === 'gold' ? '#fff' : '#fff';
  for (let i = 0; i < 24; i++) { g.beginPath(); g.moveTo(CW / 2, 340); const a = (i / 24) * Math.PI * 2; g.arc(CW / 2, 340, 900, a, a + Math.PI / 24); g.fill(); }
  g.globalAlpha = 1;
  const pf = { ...f, look: dark ? (f.look === 'whitered' ? 'red' : 'blue') : f.look };
  g.shadowColor = 'rgba(0,0,0,.28)'; g.shadowOffsetY = 14; g.shadowBlur = 0;
  g.save(); g.beginPath(); art(g, pf.look === 'blue' && !f.num ? { ...pf, look: 'blue' } : pf, CW / 2, f.num ? 330 : 338, f.num ? 4.2 : 4.1); g.restore();
  g.shadowColor = 'transparent';
  g.restore();
  // words
  g.fillStyle = f.look === 'gold' ? C.navy : pbg; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  fit(g, info.title, CW - 110, 132); g.fillText(info.title, CW / 2, 790);
  let size = 64, lines; g.fillStyle = C.navy;
  do { g.font = `600 ${size}px ${SANS}`; lines = wrap(g, body, CW - 130); } while (lines.length * size * 1.2 > 236 && (size -= 3) > 24);
  const top = 842 + (236 - lines.length * size * 1.2) * 0.42;
  lines.forEach((l, i) => g.fillText(l, CW / 2, top + size * 0.86 + i * size * 1.2));
  g.globalAlpha = 0.9; g.fillStyle = f.look === 'gold' ? C.gold : pbg; for (const x of [66, CW - 66]) { star(g, x, CH - 62, 24); g.fill(); } g.globalAlpha = 1;
  paper(g, CW, CH, 5);
  return tex(c, { aniso: 4 });
}
export function cardBack() {
  const [c, g] = make(CW, CH); g.fillStyle = '#fff'; g.fillRect(0, 0, CW, CH);
  g.save(); round(g, 38, 38, CW - 76, CH - 76, 40); g.clip(); g.fillStyle = C.red; g.fillRect(0, 0, CW, CH);
  g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 7; for (let i = -20; i < 40; i++) { g.beginPath(); g.moveTo(i * 60, 0); g.lineTo(i * 60 + CH, CH); g.moveTo(i * 60, 0); g.lineTo(i * 60 - CH, CH); g.stroke(); }
  g.restore();
  g.fillStyle = C.blue; g.beginPath(); g.arc(CW / 2, CH / 2, 250, 0, 7); g.fill(); g.lineWidth = 16; g.strokeStyle = '#fff'; g.stroke();
  g.fillStyle = '#fff'; g.textAlign = 'center'; fit(g, 'SENDY', 400, 130); g.fillText('SENDY', CW / 2, CH / 2 + 46);
  star(g, CW / 2, CH / 2 - 125, 44); g.fill(); star(g, CW / 2, CH / 2 + 135, 44); g.fill();
  paper(g, CW, CH, 6); return tex(c, { aniso: 4 });
}

/* ---------- players, dice, cans ---------- */
export function cupWrap(color, letter) {
  const [c, g] = make(1024, 256); g.fillStyle = color; g.fillRect(0, 0, 1024, 256);
  const sh = g.createLinearGradient(0, 0, 0, 256); sh.addColorStop(0, 'rgba(255,255,255,.12)'); sh.addColorStop(1, 'rgba(0,0,0,.22)'); g.fillStyle = sh; g.fillRect(0, 0, 1024, 256);
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const x of [128, 384, 640, 896]) { g.save(); g.translate(x, 122); g.scale(1.75, 1); g.fillStyle = '#fff'; g.font = `${letter.length > 1 ? 54 : 112}px ${SLAB}`; g.fillText(letter, 0, 0); g.restore(); }
  g.fillStyle = 'rgba(255,255,255,.5)'; for (let i = 0; i < 5; i++) { g.save(); g.translate(i * 256, 118); g.scale(1.8, 1); star(g, 0, 0, 17); g.fill(); g.restore(); }
  return tex(c);
}
export function giantWrap() {
  const [c, g] = make(2048, 1024); g.fillStyle = C.red; g.fillRect(0, 0, 2048, 1024);
  const sh = g.createLinearGradient(0, 0, 0, 1024); sh.addColorStop(0, 'rgba(255,255,255,.1)'); sh.addColorStop(1, 'rgba(60,0,10,.35)'); g.fillStyle = sh; g.fillRect(0, 0, 2048, 1024);
  g.fillStyle = '#fff'; for (const x of [256, 768, 1280, 1792]) { star(g, x, 440, 190); g.fill(); }
  g.fillRect(0, 700, 2048, 26); g.fillRect(0, 744, 2048, 10);
  return tex(c);
}
export function liquid(dry) {
  const R = rng(17), [c, g] = make(256), gr = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  if (dry) { gr.addColorStop(0, '#ff5f86'); gr.addColorStop(1, '#d3174a'); } else { gr.addColorStop(0, '#ffb62e'); gr.addColorStop(1, '#e58600'); }
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) { const a = R() * 7, d = 128 - Math.abs(R() + R() - 1) * 46, r = 2 + R() * 9; g.fillStyle = `rgba(255,250,236,${0.45 + R() * 0.5})`; g.beginPath(); g.arc(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, r, 0, 7); g.fill(); }
  for (let i = 0; i < 46; i++) { g.fillStyle = 'rgba(255,250,236,.7)'; g.beginPath(); g.arc(R() * 256, R() * 256, 1 + R() * 4, 0, 7); g.fill(); }
  return tex(c);
}
export function dieFace(n) {
  const [c, g] = make(256), [b, k] = make(256); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 256); k.fillStyle = '#fff'; k.fillRect(0, 0, 256, 256);
  const P = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]] }[n];
  for (const [x, y] of P) {
    const X = 128 + x * 56, Y = 128 + y * 56, r = n === 1 ? 46 : 25;
    g.fillStyle = n % 2 ? C.red : C.blue; if (n === 1) star(g, X, Y + 3, r * 1.3); else { g.beginPath(); g.arc(X, Y, r, 0, 7); } g.fill();
    for (let i = 0; i < 6; i++) { k.fillStyle = `rgb(${220 - i * 30},0,0)`; if (n === 1) star(k, X, Y + 3, r * (1.32 - i * 0.05)); else { k.beginPath(); k.arc(X, Y, r * (1.05 - i * 0.05), 0, 7); } k.fill(); }
  }
  return { map: tex(c), normalMap: normalMap(b, 1.6) };
}
export function canWrap(col) {
  const [c, g] = make(1024, 512); g.fillStyle = col; g.fillRect(0, 0, 1024, 512); g.fillStyle = '#fff'; g.fillRect(0, 200, 1024, 150); g.fillStyle = col; g.fillRect(0, 214, 1024, 8); g.fillRect(0, 328, 1024, 8);
  g.textAlign = 'center'; for (const x of [256, 768]) { g.fillStyle = C.navy; fit(g, 'SENDY', 330, 110); g.fillText('SENDY', x, 314); g.fillStyle = '#fff'; star(g, x, 110, 52); g.fill(); g.font = `600 34px ${SANS}`; g.fillText('ice cold', x, 420); }
  return tex(c);
}
export function nameTag(name, color) {
  const [c, g] = make(512, 144); g.font = `52px ${SLAB}`; const w = Math.min(490, Math.max(150, g.measureText(name).width + 70)), s = fit(g, name, w - 60, 52);
  g.fillStyle = '#fff'; round(g, 256 - w / 2, 10, w, 94, 47); g.fill(); g.beginPath(); g.moveTo(232, 100); g.lineTo(280, 100); g.lineTo(256, 134); g.fill();
  g.lineWidth = 8; g.strokeStyle = color; round(g, 256 - w / 2 + 6, 16, w - 12, 82, 41); g.stroke();
  g.fillStyle = C.navy; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(name, 256, 58 + s * 0.36);
  return tex(c, { aniso: 2 });
}
export function resultTag(n) { const [c, g] = make(256); g.fillStyle = C.red; star(g, 128, 128, 126, 14, 0.84); g.fill(); g.lineWidth = 8; g.strokeStyle = '#fff'; g.stroke(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `140px ${SLAB}`; g.fillText(n, 128, 178); return tex(c, { aniso: 2 }); }

// One tile, painted three ways: colour, height (for the raised icon) and roughness/metal.
export function tileFace(cg, hg, rg, type, mode) {
  const f = face(type, mode), S = 340, [bg, fg] = LOOK[f.look], light = bg === '#fff', ink = light ? (f.look === 'whitered' ? C.red : C.blue) : f.look === 'gold' ? C.navy : '#fff';
  const base = { white: '#f6efe2', whitered: '#f6efe2', gold: '#f0b63a' }[f.look] || bg; cg.fillStyle = base; cg.fillRect(0, 0, S, S);
  if (f.look === 'stripe') { cg.save(); cg.beginPath(); cg.rect(0, 0, S, S); cg.clip(); cg.translate(S / 2, S / 2); cg.rotate(-0.75); cg.fillStyle = '#8f0d20'; for (let i = -8; i < 8; i++) cg.fillRect(i * 62, -S, 31, S * 2); cg.restore(); }
  if (type === 'shotgun') { cg.save(); cg.globalAlpha = 0.9; for (const y of [0, S - 34]) for (let i = -1; i < 14; i++) { cg.fillStyle = i % 2 ? C.navy : '#f3b52e'; cg.beginPath(); cg.moveTo(i * 28, y); cg.lineTo(i * 28 + 28, y); cg.lineTo(i * 28 + 12, y + 34); cg.lineTo(i * 28 - 16, y + 34); cg.fill(); } cg.restore(); }
  const R = rng(type.length * 31 + type.charCodeAt(0)); // brush marks and scuffs
  for (let i = 0; i < 120; i++) { cg.globalAlpha = 0.015 + R() * 0.03; cg.strokeStyle = R() > 0.5 ? '#fff' : '#000'; cg.lineWidth = 1 + R() * 3; const y = R() * S; cg.beginPath(); cg.moveTo(-5, y); cg.quadraticCurveTo(S / 2, y + (R() - 0.5) * 16, S + 5, y + (R() - 0.5) * 8); cg.stroke(); } cg.globalAlpha = 1;
  const border = (g, c, w) => { g.strokeStyle = c; g.lineWidth = w; round(g, 25, 25, S - 50, S - 50, 38); g.stroke(); }, plain = type !== 'shotgun';
  if (plain) { border(cg, light ? fg : f.look === 'gold' ? '#fff3cf' : 'rgba(255,255,255,.92)', 7); border(hg, '#8a8a8a', 9); }
  const long = f.word.length > 6, words = (g, c) => { g.fillStyle = c; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const s = fit(g, f.word, S - 66, long ? 62 : 72); g.fillText(f.word, S / 2, type === 'shotgun' ? 291 : 296 - (72 - s) * 0.2); }, y = f.num ? 133 : 130, k = f.num ? 1.86 : 1.72;
  cg.save(); cg.shadowColor = 'rgba(0,0,0,.3)'; cg.shadowOffsetY = 4; cg.shadowBlur = 3; art(cg, { ...f }, S / 2, y, k); cg.shadowColor = 'transparent'; words(cg, ink); cg.restore();
  // height: whatever the artwork covers is raised
  const [m, mg] = make(S); art(mg, f, S / 2, y, k); words(mg, '#fff'); mg.globalCompositeOperation = 'source-in'; mg.fillStyle = '#fff'; mg.fillRect(0, 0, S, S); hg.save(); hg.filter = 'blur(2px)'; hg.drawImage(m, 0, 0, S, S); hg.restore();
  const [rough, metal] = { blue: [0.3, 0], red: [0.3, 0], navy: [0.34, 0], white: [0.38, 0], whitered: [0.38, 0], stripe: [0.42, 0], gold: [0.27, 1] }[f.look]; rg.fillStyle = `rgb(255,${rough * 255},${metal * 255})`; rg.fillRect(0, 0, S, S);
  for (let i = 0; i < 46; i++) { rg.globalAlpha = 0.18 + R() * 0.3; rg.strokeStyle = `rgb(255,170,${metal * 255})`; rg.lineWidth = 1 + R() * 2; const x = R() * S, q = R() * S, a = R() * 7, l = 14 + R() * 70; rg.beginPath(); rg.moveTo(x, q); rg.lineTo(x + Math.cos(a) * l, q + Math.sin(a) * l); rg.stroke(); } rg.globalAlpha = 1;
  if (f.look === 'gold') { rg.globalCompositeOperation = 'source-over'; const [d, dg] = make(S); art(dg, f, S / 2, y, k); words(dg, '#fff'); dg.globalCompositeOperation = 'source-in'; dg.fillStyle = 'rgb(255,100,0)'; dg.fillRect(0, 0, S, S); rg.drawImage(d, 0, 0, S, S); }
}

// Cup print, high resolution: colour, a bold initial on four sides and small stars between.
export function cupPrint(color, letter, pattern) {
  const W = 1024, H = 512, [c, g] = make(W, H); g.fillStyle = color; g.fillRect(0, 0, W, H); pattern?.(g, W, H, color);
  const sh = g.createLinearGradient(0, 0, 0, H); sh.addColorStop(0, 'rgba(255,255,255,.08)'); sh.addColorStop(0.5, 'rgba(255,255,255,0)'); sh.addColorStop(1, 'rgba(20,0,20,.22)'); g.fillStyle = sh; g.fillRect(0, 0, W, H);
  g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; const s = letter.length > 1 ? 122 : 196;
  if (letter) for (const x of [128, 384, 640, 896]) { g.save(); g.font = `${s}px ${SLAB}`; g.translate(x, 282 + s * 0.34 - 40); g.scale(Math.min(1, 166 / g.measureText(letter).width), 1); g.lineWidth = 20; g.strokeStyle = 'rgba(8,12,40,.42)'; g.strokeText(letter, 0, 5); g.fillStyle = '#fffaf0'; g.fillText(letter, 0, 0); g.restore(); }
  else { g.fillStyle = '#fffaf0'; for (const x of [128, 384, 640, 896]) { star(g, x, 250, 92); g.fill(); } }
  g.fillStyle = 'rgba(255,250,240,.75)'; for (let i = 0; i < 5; i++) { star(g, i * 256, 250, 17); g.fill(); }
  const R = rng(color.charCodeAt(2) * 7 + letter.charCodeAt(0) || 5); for (let i = 0; i < 70; i++) { g.strokeStyle = R() > 0.4 ? `rgba(255,255,255,${0.05 + R() * 0.14})` : `rgba(0,0,0,${0.05 + R() * 0.1})`; g.lineWidth = 0.7 + R() * 1.4; const x = R() * W, y = R() * H, l = 8 + R() * 60, a = (R() - 0.5) * 0.9; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  return tex(c, { aniso: 8 });
}

// Card faces as a full material set: colour, embossing, and foil (blue channel) with roughness (green).
const FOIL = 'rgb(255,70,255)';
export function cardSet(type, mode, text) {
  const f = face(type, mode), info = card(type, mode), [c, g] = make(CW, CH), [h, k] = make(CW / 2, CH / 2), [o, r] = make(CW / 2, CH / 2), [bg] = LOOK[f.look], light = bg === '#fff', pbg = light ? (f.look === 'whitered' ? C.red : C.blue) : bg, body = text || info.text; k.scale(0.5, 0.5); r.scale(0.5, 0.5);
  g.fillStyle = '#fbf5e9'; g.fillRect(0, 0, CW, CH); k.fillStyle = '#000'; k.fillRect(0, 0, CW, CH); r.fillStyle = 'rgb(255,150,0)'; r.fillRect(0, 0, CW, CH); paper(g, CW, CH, 5, 0.06);
  // foil rules
  for (const [q, s] of [[g, '#d99a26'], [r, FOIL], [k, '#777']]) { q.strokeStyle = s; q.lineWidth = 9; round(q, 24, 24, CW - 48, CH - 48, 46); q.stroke(); }
  g.save(); round(g, 50, 50, CW - 100, 590, 32); g.clip(); const gr = g.createRadialGradient(CW / 2, 330, 40, CW / 2, 340, 560); gr.addColorStop(0, shadeHex(pbg, 1.22)); gr.addColorStop(1, shadeHex(pbg, 0.6)); g.fillStyle = gr; g.fillRect(0, 0, CW, 700);
  g.globalAlpha = 0.12; g.fillStyle = '#fff'; for (let i = 0; i < 24; i++) { g.beginPath(); g.moveTo(CW / 2, 340); const a = (i / 24) * Math.PI * 2; g.arc(CW / 2, 340, 900, a, a + Math.PI / 24); g.fill(); } g.globalAlpha = 1; g.restore();
  for (const [q, s] of [[g, '#e5ab37'], [r, FOIL], [k, '#999']]) { q.strokeStyle = s; q.lineWidth = 8; round(q, 50, 50, CW - 100, 590, 32); q.stroke(); }
  const pf = { ...f, look: light ? (f.look === 'whitered' ? 'red' : 'blue') : f.look }, y = f.num ? 334 : 342, s = f.num ? 4.2 : 4.1; g.save(); g.shadowColor = 'rgba(0,0,20,.42)'; g.shadowOffsetY = 16; g.shadowBlur = 22; art(g, pf, CW / 2, y, s); g.restore();
  { const [m, mg] = make(CW, CH); art(mg, pf, CW / 2, y, s); mg.globalCompositeOperation = 'source-in'; mg.fillStyle = '#fff'; mg.fillRect(0, 0, CW, CH); k.save(); k.filter = 'blur(2px)'; k.drawImage(m, 0, 0); k.restore(); }
  for (const x of [94, CW - 94]) for (const yy of [94, 596]) for (const [q, col] of [[g, '#f0bb4a'], [r, FOIL], [k, '#fff']]) { q.fillStyle = col; star(q, x, yy, 22); q.fill(); }
  g.fillStyle = f.look === 'gold' ? C.navy : pbg; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; k.textAlign = 'center'; const ts = fit(g, info.title, CW - 130, 132); g.fillText(info.title, CW / 2, 786); k.font = `${ts}px ${SLAB}`; k.fillStyle = '#bbb'; k.fillText(info.title, CW / 2, 786);
  let size = 64, ls; g.fillStyle = '#131f4a'; do { g.font = `600 ${size}px ${SANS}`; ls = wrap(g, body, CW - 150); } while (ls.length * size * 1.2 > 226 && (size -= 3) > 24); const top = 838 + (226 - ls.length * size * 1.2) * 0.42; ls.forEach((l, i) => g.fillText(l, CW / 2, top + size * 0.86 + i * size * 1.2));
  for (const x of [84, CW - 84]) for (const [q, col] of [[g, '#dca02c'], [r, FOIL], [k, '#fff']]) { q.fillStyle = col; star(q, x, CH - 82, 22); q.fill(); }
  return { map: tex(c, { aniso: 8 }), normalMap: normalMap(h, 2.4), orm: tex(o, { srgb: false }) };
}
export function shadeHex(h, k) { const c = new THREE.Color(h).convertLinearToSRGB(); return `rgb(${[c.r, c.g, c.b].map((v) => Math.round(Math.min(1, v * k) * 255)).join(',')})`; }
export function cardBackSet() {
  const [c, g] = make(CW, CH), [o, r] = make(CW / 2, CH / 2), [h, k] = make(CW / 2, CH / 2); r.scale(0.5, 0.5); k.scale(0.5, 0.5); g.fillStyle = '#fbf5e9'; g.fillRect(0, 0, CW, CH); r.fillStyle = 'rgb(255,150,0)'; r.fillRect(0, 0, CW, CH); k.fillStyle = '#000'; k.fillRect(0, 0, CW, CH);
  g.save(); round(g, 38, 38, CW - 76, CH - 76, 40); g.clip(); g.fillStyle = C.red; g.fillRect(0, 0, CW, CH); g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 7; for (let i = -20; i < 40; i++) { g.beginPath(); g.moveTo(i * 60, 0); g.lineTo(i * 60 + CH, CH); g.moveTo(i * 60, 0); g.lineTo(i * 60 - CH, CH); g.stroke(); } g.restore();
  g.fillStyle = C.blue; g.beginPath(); g.arc(CW / 2, CH / 2, 250, 0, 7); g.fill(); for (const [q, s] of [[g, '#e5ab37'], [r, FOIL], [k, '#aaa']]) { q.strokeStyle = s; q.lineWidth = 16; q.beginPath(); q.arc(CW / 2, CH / 2, 250, 0, 7); q.stroke(); q.lineWidth = 9; round(q, 38, 38, CW - 76, CH - 76, 40); q.stroke(); }
  for (const [q, s] of [[g, '#fff6e2'], [k, '#fff']]) { q.fillStyle = s; q.textAlign = 'center'; fit(q, 'SENDY', 400, 130); q.fillText('SENDY', CW / 2, CH / 2 + 46); star(q, CW / 2, CH / 2 - 125, 44); q.fill(); star(q, CW / 2, CH / 2 + 135, 44); q.fill(); } paper(g, CW, CH, 6); return { map: tex(c, { aniso: 4 }), normalMap: normalMap(h, 2), orm: tex(o, { srgb: false }) };
}
export function giantPrint() {
  const W = 2048, H = 1024, [c, g] = make(W, H), R = rng(33); g.fillStyle = '#cc1229'; g.fillRect(0, 0, W, H); const sh = g.createLinearGradient(0, 0, 0, H); sh.addColorStop(0, 'rgba(255,255,255,.08)'); sh.addColorStop(1, 'rgba(60,0,20,.34)'); g.fillStyle = sh; g.fillRect(0, 0, W, H);
  g.fillStyle = '#fbf3e2'; for (const x of [256, 768, 1280, 1792]) { star(g, x, 455, 196); g.fill(); } g.fillStyle = '#cc1229'; for (const x of [256, 768, 1280, 1792]) { star(g, x, 455, 150); g.fill(); } g.fillStyle = '#fbf3e2'; for (const x of [256, 768, 1280, 1792]) { star(g, x, 455, 118); g.fill(); } g.fillRect(0, 716, W, 30); g.fillRect(0, 762, W, 10); g.fillRect(0, 130, W, 12);
  for (let i = 0; i < 260; i++) { g.strokeStyle = R() > 0.35 ? `rgba(255,255,255,${0.04 + R() * 0.13})` : `rgba(40,0,10,${0.08 + R() * 0.14})`; g.lineWidth = 0.8 + R() * 2; const x = R() * W, y = R() * H, l = 10 + R() * 120, a = (R() - 0.5) * 0.9; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5, y + Math.sin(a) * l * 0.5 + 6, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } return tex(c, { aniso: 8 });
}
// Can label with bare brushed metal showing at the ends, and beads of condensation.
export function canPrint(col) {
  const W = 1024, H = 512, [c, g] = make(W, H), [o, r] = make(W / 2, H / 2), [h, k] = make(W / 2, H / 2), R = rng(col.charCodeAt(1)); r.scale(0.5, 0.5); k.scale(0.5, 0.5); g.fillStyle = '#d5d9df'; g.fillRect(0, 0, W, H); r.fillStyle = 'rgb(255,80,255)'; r.fillRect(0, 0, W, H); k.fillStyle = '#000'; k.fillRect(0, 0, W, H);
  g.fillStyle = col; g.fillRect(0, 44, W, 424); r.fillStyle = 'rgb(255,74,150)'; r.fillRect(0, 44, W, 424); g.fillStyle = '#fbf3e2'; g.beginPath(); g.moveTo(0, 236); for (let x = 0; x <= W; x += 16) g.lineTo(x, 226 - Math.sin((x / W) * Math.PI * 4) * 26); for (let x = W; x >= 0; x -= 16) g.lineTo(x, 372 - Math.sin((x / W) * Math.PI * 4) * 26); g.fill(); r.fillStyle = 'rgb(255,100,0)'; r.fillRect(0, 210, W, 150);
  g.textAlign = 'center'; for (const x of [256, 768]) { g.fillStyle = C.navy; fit(g, 'SENDY', 330, 112); g.fillText('SENDY', x, 340); g.fillStyle = '#fbf3e2'; star(g, x, 132, 54); g.fill(); g.font = `600 34px ${SANS}`; g.fillText('ice cold', x, 432); } g.fillStyle = '#e8ad38'; g.fillRect(0, 60, W, 7); g.fillRect(0, 446, W, 7);
  for (let i = 0; i < 420; i++) { const x = R() * W, y = 30 + R() * 440, s = 1.5 + R() ** 3 * 8; k.fillStyle = `rgba(255,255,255,${0.4 + R() * 0.6})`; k.beginPath(); k.ellipse(x, y, s, s * (1 + R() * 0.7), 0, 0, 7); k.fill(); r.fillStyle = 'rgba(255,14,60,.8)'; r.beginPath(); r.ellipse(x, y, s, s * 1.3, 0, 0, 7); r.fill(); g.fillStyle = 'rgba(255,255,255,.14)'; g.beginPath(); g.arc(x - s * 0.3, y - s * 0.4, s * 0.4, 0, 7); g.fill(); }
  return { map: tex(c, { aniso: 8 }), orm: tex(o, { srgb: false }), normalMap: normalMap(h, 2) };
}
