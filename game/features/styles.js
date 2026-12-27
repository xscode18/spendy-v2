// Dressing up the cups: printed patterns, stickers, lids, straws and hats.
// Shapes are built once and shared by every cup that wears them, so nothing here needs freeing per cup. Each comes in
// a full and a light version, and everything solid shares one material, so batch.js can draw each kind in one call.
import * as THREE from 'three';
import * as T from '../textures.js';
import { std, phys } from '../world/shade.js';
import { tex } from '../world/assets.js';
import { CUP_H } from '../world/cups.js';
import { V, at, clamp, lathe, lerp, merge, rng, smooth, tint } from '../world/common.js';
import { PLAIN } from './catalog.js';

const TAU = Math.PI * 2, CREAM = '#f6ecd8', RED = '#d5142e', BLUE = '#1b46c9', NAVY = '#0b1a47', GOLD = '#f3b52e', FRONT = Math.PI / 4;

/* ---------- prints: painted under the initial, which cupPrint() outlines in the cup's own colour ---------- */
const lum = (c) => { const k = new THREE.Color(c).convertLinearToSRGB(); return 0.3 * k.r + 0.59 * k.g + 0.11 * k.b; };
const ink = (c) => (lum(c) < 0.2 ? T.shadeHex(c, 2.6) : T.shadeHex(c, 0.5)), pale = 'rgba(255,246,228,.93)';
// Screen printing is never perfect: pinholes and thin spots let the plastic through.
function worn(g, W, H, color, seed) { const R = rng(seed); g.fillStyle = color; for (let i = 0; i < 420; i++) { g.globalAlpha = 0.25 + R() * 0.6; g.beginPath(); g.arc(R() * W, R() * H, 0.6 + R() * R() * 3, 0, TAU); g.fill(); } g.globalAlpha = 1; }
const wrap = (W, f) => { for (const o of [-W, 0, W]) f(o); };
function blob(g, x, y, r, R, rough = 0.35, n = 12) { const p = Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, q = r * (1 - rough / 2 + R() * rough); return [x + Math.cos(a) * q * 1.25, y + Math.sin(a) * q]; }); g.beginPath(); for (let i = 0; i <= n; i++) { const a = p[i % n], b = p[(i + 1) % n], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; i ? g.quadraticCurveTo(a[0], a[1], m[0], m[1]) : g.moveTo(m[0], m[1]); } g.fill(); }
const PRINT = {
  stripes(g, W, H, c) { for (let i = 0; i < 32; i++) { g.fillStyle = i % 2 ? pale : ink(c); const x = (i * W) / 32; g.fillRect(x + (i % 2 ? 3 : 10), 0, i % 2 ? 26 : 12, H); } },
  stars(g, W, H, c) { const R = rng(4); g.fillStyle = ink(c); g.fillRect(0, 0, W, 74); g.fillRect(0, H - 96, W, 96); for (let i = 0; i < 16; i++) for (const y of [38, H - 50]) { g.fillStyle = pale; T.star(g, i * 64 + 32, y, 24, 5, 0.42, -Math.PI / 2 + (R() - 0.5) * 0.25); g.fill(); } g.fillStyle = pale; g.fillRect(0, 76, W, 7); g.fillRect(0, H - 105, W, 7); for (let i = 0; i < 3; i++) for (const [dx, y, r] of [[-26, 168, 15], [22, 214, 24], [-20, 286, 21], [24, 352, 15]]) { T.star(g, (i + 1) * 341.3 - 42 + dx, y, r); g.fill(); } },
  dots(g, W, H, c) { for (let r = 0; r < 8; r++) for (let i = 0; i < 16; i++) { const x = (i + (r % 2) / 2) * 64 + 16, y = r * 66 + 26; g.fillStyle = (i + r * 3) % 5 === 0 ? ink(c) : pale; wrap(W, (o) => { g.beginPath(); g.arc(x + o, y, 19, 0, TAU); g.fill(); }); } },
  checker(g, W, H, c) { const s = 32; for (let y = 0; y < H / s; y++) for (let x = 0; x < W / s; x++) if ((x + y) % 2 && (y < 3 || y > 11)) { g.fillStyle = pale; g.fillRect(x * s, y * s, s, s); } g.fillStyle = ink(c); g.fillRect(0, 3 * s, W, 8); g.fillRect(0, 12 * s - 8, W, 8); },
  flames(g, W, H) { for (const [col, h, sh, n] of [['#ffcf3a', 1, 0, 8], ['#ff7a1a', 0.74, 6, 8], ['#c8172c', 0.45, 12, 8]]) { const w = W / n; g.fillStyle = col; g.beginPath(); g.moveTo(-w, H); for (let i = -1; i <= n; i++) { const x = i * w + sh, k = (((i % 2) + 2) % 2 ? 196 : 268) * h, y = H - 60 * h; g.bezierCurveTo(x + w * 0.02, y - k * 0.45, x + w * 0.44, y - k * 0.5, x + w * 0.3, y - k); g.bezierCurveTo(x + w * 0.8, y - k * 0.62, x + w * 0.9, y - k * 0.2, x + w, y); } g.lineTo(W + w, H); g.closePath(); g.fill(); g.strokeStyle = 'rgba(40,6,10,.3)'; g.lineWidth = 3; g.stroke(); } },
  camo(g, W, H, c) { const R = rng(31), cols = [T.shadeHex(c, 0.62), ink(c), T.shadeHex(c, 1.32), 'rgba(246,236,216,.55)']; for (let i = 0; i < 74; i++) { const x = R() * W, y = R() * H, r = 26 + R() * 48, s = R() * 1e6; g.fillStyle = cols[i % 9 === 8 ? 3 : i % 3]; wrap(W, (o) => { const Q = rng(s); blob(g, x + o, y, i % 9 === 8 ? r * 0.55 : r, Q, 0.7, 9); }); } },
  splatter(g, W, H, c) { const R = rng(77), cols = [CREAM, GOLD, lum(c) > 0.42 ? BLUE : '#6cc3cf', lum(c) < 0.3 ? '#ff5b4a' : NAVY]; for (let i = 0; i < 26; i++) { const x = R() * W, y = R() * H, r = 12 + R() * R() * 46, s = R() * 1e6; g.fillStyle = cols[i % 4]; wrap(W, (o) => { const Q = rng(s); blob(g, x + o, y, r, Q, 0.6, 14); for (let j = 0; j < 13; j++) { const a = Q() * TAU, d = r * (1.1 + Q() * 1.7), z = (1 - (d / r - 1.1) / 2) * r * 0.2 * (0.4 + Q()); g.beginPath(); g.ellipse(x + o + Math.cos(a) * d, y + Math.sin(a) * d, z * 1.7, z, a, 0, TAU); g.fill(); } if (Q() > 0.5) { const w = r * 0.18, l = r * (0.9 + Q() * 1.6), dx = (Q() - 0.5) * r; T.round(g, x + o + dx - w / 2, y, w, l, w / 2); g.fill(); g.beginPath(); g.arc(x + o + dx, y + l, w * 0.8, 0, TAU); g.fill(); } }); } },
  waves(g, W, H, c) { const row = (y, amp, col, th) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, H + 9); for (let x = 0; x <= W; x += 8) g.lineTo(x, y + Math.sin((x / W) * TAU * 8) * amp + Math.sin((x / W) * TAU * 16 + 1.2) * amp * 0.25); g.lineTo(W, H + 9); g.fill(); if (th) { g.strokeStyle = pale; g.lineWidth = th; g.stroke(); } }; row(338, 15, T.shadeHex(c, 0.78), 9); row(384, 15, ink(c), 8); row(430, 13, pale, 0); row(466, 11, c, 0); for (let i = 0; i < 16; i++) { g.strokeStyle = pale; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.arc(i * 64 + 32, 58, 20, Math.PI, TAU); g.stroke(); g.beginPath(); g.arc(i * 64, 34, 20, 0, Math.PI); g.stroke(); if (!i) { g.beginPath(); g.arc(W, 34, 20, 0, Math.PI); g.stroke(); } } },
};
const painter = (id) => PRINT[id] && ((g, W, H, c) => { g.save(); PRINT[id](g, W, H, c); worn(g, W, H, c, id.length * 13 + 5); g.restore(); });

/* ---------- shape helpers ---------- */
// A grid surface from f(u, v) -> [x, y, z]. `loop` joins the u ends without a visible seam.
function surf(nu, nv, f, loop = true) {
  const P = [], U = [], I = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { P.push(...f(i / nu, j / nv)); U.push(i / nu, j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; I.push(a, b, d, a, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  if (loop) { const n = g.attributes.normal, a = V(), b = V(); for (let j = 0; j <= nv; j++) { const p = j * (nu + 1), q = p + nu; a.fromBufferAttribute(n, p).add(b.fromBufferAttribute(n, q)).normalize(); n.setXYZ(p, a.x, a.y, a.z); n.setXYZ(q, a.x, a.y, a.z); } } return g;
}
const tube = (pts, r, seg, sides = 7, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), seg, r, sides, closed);
const wallR = (y) => 0.2079 + 0.0925 * y; // the cup's radius at a height
// Bends a flat shape (x = distance around, y = height, z = thickness) around the cup.
function bendOn(g, lift) { const p = g.attributes.position, R0 = 0.27; for (let i = 0; i < p.count; i++) { const a = p.getX(i) / R0, y = p.getY(i), r = wallR(y) + lift + p.getZ(i); p.setXYZ(i, Math.sin(a) * r, y, Math.cos(a) * r); } g.computeVertexNormals(); return g; }
const once = (f) => { let v; return () => (v ||= f()); };
const canvas = (w, h, paint, o) => { const [c, g] = T.make(w, h); paint(g, w, h); return T.tex(c, { aniso: 4, ...o }); };
const fibre = (g, w, h, seed, n = 900) => { const R = rng(seed); for (let i = 0; i < n; i++) { g.strokeStyle = R() > 0.5 ? `rgba(255,255,255,${R() * 0.1})` : `rgba(40,20,20,${R() * 0.1})`; g.lineWidth = 0.6 + R(); const x = R() * w, y = R() * h, a = R() * TAU, l = 3 + R() * 12; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } };

/* ---------- materials ---------- */
// One material for everything solid. What sets felt apart from gold is written into the shape itself:
// colour, roughness, metal, coat and its roughness, how much light comes through, and the weave [u, v, depth].
const LOOK = {
  felt: { own: true, a: [0.96, 0, 0, 0], weave: [3, 2, 0.9] }, lid: { color: '#f4ecdc', a: [0.36, 0, 0.5, 0.2], thru: 0.22 }, stripe: { map: 'stripe', a: [0.42, 0, 0.35, 0.2], thru: 0.12 }, crazy: { color: '#ff3f86', a: [0.12, 0, 1, 0.05], thru: 0.5 },
  wood: { color: '#d9b27c', a: [0.75, 0, 0, 0] }, gold: { color: '#ffc04a', a: [0.3, 0.82, 0.6, 0.12] }, gem: { own: true, a: [0.08, 0, 1, 0.03], thru: 0.35 }, frame: { color: '#15131a', a: [0.24, 0, 1, 0.08] }, lens: { own: true, a: [0.05, 0.35, 1, 0.02] },
  paper: { map: 'paper', a: [0.62, 0, 0.25, 0.35], thru: 0.08 }, cap: { map: 'cap', a: [0.92, 0, 0, 0], weave: [4, 2, 0.7] }, parasol: { map: 'parasol', a: [0.8, 0, 0, 0], thru: 0.3 },
};
// Printed parts share one picture: [x, y, width, height] in it, with a margin so nothing bleeds in from next door.
const SHEET = 1024, AREA = { cap: [0, 8, 1024, 256], stripe: [0, 280, 1024, 64], paper: [8, 360, 496, 248], parasol: [520, 360, 496, 496], plain: [8, 880, 128, 128] };
const PAINT = {
  cap: [1024, 256, (g, w, h) => {
    for (let i = 0; i < 6; i++) { g.fillStyle = i % 2 ? CREAM : BLUE; g.fillRect((i * w) / 6, 0, w / 6 + 1, h); } fibre(g, w, h, 21, 2600); g.fillStyle = RED; g.fillRect(0, h - 34, w, 34);
    for (let i = 0; i < 6; i++) { const x = (i * w) / 6; for (const d of [-9, 9]) { g.strokeStyle = 'rgba(12,16,50,.55)'; g.lineWidth = 2.5; g.setLineDash([9, 6]); g.beginPath(); g.moveTo(x + d, 0); g.lineTo(x + d, h - 36); g.stroke(); } g.setLineDash([]); g.strokeStyle = 'rgba(10,10,40,.5)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); g.fillStyle = 'rgba(10,14,50,.85)'; g.strokeStyle = 'rgba(255,240,210,.7)'; g.lineWidth = 4; g.beginPath(); g.arc(x + w / 12, 84, 8, 0, TAU); g.fill(); g.stroke(); }
    // The gap over the strap, which is what makes it backwards.
    g.fillStyle = '#1a1420'; g.beginPath(); g.ellipse(w / 2, h - 32, 92, 92, 0, Math.PI, TAU); g.fill(); g.strokeStyle = CREAM; g.lineWidth = 7; g.stroke(); g.fillStyle = RED; g.fillRect(w / 2 - 100, h - 34, 200, 34); for (let i = 0; i < 7; i++) { g.fillStyle = 'rgba(40,4,12,.75)'; g.beginPath(); g.arc(w / 2 - 66 + i * 22, h - 17, 5, 0, TAU); g.fill(); }
  }],
  paper: [512, 256, (g, w, h) => { g.fillStyle = CREAM; g.fillRect(0, 0, w, h); const cols = [RED, BLUE, GOLD]; for (let i = -2; i < 8; i++) { g.fillStyle = cols[((i % 3) + 3) % 3]; const x = (i * w) / 6; g.beginPath(); g.moveTo(x, h); g.lineTo(x + 46, h); g.lineTo(x + 46 + 170, 0); g.lineTo(x + 170, 0); g.fill(); } for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { g.fillStyle = cols[(i + j) % 3]; const x = ((i * w) / 6 + 66 + j * 57 + w) % w; T.star(g, x, h - 36 - j * 82, 11); g.fill(); } fibre(g, w, h, 8); const k = g.createLinearGradient(0, h, 0, h - 26); k.addColorStop(0, 'rgba(60,20,30,.4)'); k.addColorStop(1, 'rgba(60,20,30,0)'); g.fillStyle = k; g.fillRect(0, h - 26, w, 26); g.strokeStyle = 'rgba(40,20,30,.28)'; g.lineWidth = 2; g.beginPath(); g.moveTo(3, 0); g.lineTo(3, h); g.stroke(); }],
  parasol: [512, 512, (g, w) => { const c = w / 2; g.translate(c, c); const ring = (r, col) => { g.fillStyle = col; g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); }; ring(400, '#1f7f9c'); ring(224, CREAM); ring(206, RED); ring(112, GOLD); ring(96, RED); ring(30, CREAM); for (let i = 0; i < 8; i++) { g.save(); g.rotate((i / 8) * TAU + TAU / 16); g.fillStyle = CREAM; for (let k = 0; k < 5; k++) { g.save(); g.translate(158, 0); g.rotate((k / 5) * TAU); g.beginPath(); g.ellipse(15, 0, 15, 9, 0, 0, TAU); g.fill(); g.restore(); } g.fillStyle = GOLD; g.beginPath(); g.arc(158, 0, 9, 0, TAU); g.fill(); g.restore(); g.save(); g.rotate((i / 8) * TAU); g.strokeStyle = 'rgba(60,20,20,.4)'; g.lineWidth = 4; g.beginPath(); g.moveTo(0, 0); g.lineTo(260, 0); g.stroke(); g.restore(); } g.setTransform(1, 0, 0, 1, 0, 0); fibre(g, w, w, 14, 1500); }],
};
function sheet() {
  const [c, g] = T.make(SHEET, SHEET); g.fillStyle = CREAM; g.fillRect(0, 0, SHEET, SHEET);
  for (const k in PAINT) { const [w, h, f] = PAINT[k], [q, p] = T.make(w, h), [x, y, W, H] = AREA[k]; p.save(); f(p, w, h); p.restore(); const m = 8; g.drawImage(q, 0, 0, w, 1, x, y - m, W, m); g.drawImage(q, 0, h - 1, w, 1, x, y + H, W, m); if (W < SHEET) { const l = k === 'paper' ? w - 1 : 0, r = w - 1 - l; g.drawImage(q, l, 0, 1, h, x - m, y, m, H); g.drawImage(q, r, 0, 1, h, x + W, y, m, H); } g.drawImage(q, x, y, W, H); }
  // the straw's stripes, fifteen turns along its length
  { const [, y, , h] = AREA.stripe, s = SHEET / 15; g.save(); g.beginPath(); g.rect(0, y - 8, SHEET, h + 16); g.clip(); g.fillStyle = CREAM; g.fillRect(0, y - 8, SHEET, h + 16); g.fillStyle = RED; for (let i = -3; i < 17; i++) { const x = i * s; g.beginPath(); g.moveTo(x - (4 / 64 + 0.25) * s, y - 16); g.lineTo(x + (1.25 - 4 / 64) * s, y + 80); g.lineTo(x + (1.25 - 36 / 64) * s, y + 80); g.lineTo(x - (36 / 64 + 0.25) * s, y - 16); g.fill(); } g.restore(); }
  g.fillStyle = '#fff'; g.fillRect(0, 872, SHEET, SHEET - 872); return T.tex(c, { aniso: 4 });
}
const blank = (r, g, b, srgb) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
const DRESS = once(() => {
  const m = phys({ vertexColors: true, roughness: 1, clearcoat: 1, clearcoatRoughness: 0.1, side: THREE.DoubleSide, map: blank(255, 255, 255, true), normalMap: blank(128, 128, 255) }, { key: 'dress',
    vertPars: 'attribute vec4 pa, pb; attribute vec2 weave; varying vec4 vA, vB;', extraVert: 'vA = pa; vB = pb; vNormalMapUv = weave;', extraPars: 'varying vec4 vA, vB;',
    extraLight: 'if (vB.x > 0.) reflectedLight.indirectDiffuse += material.diffuseColor * uWarm * vB.x * (.35 + .65 * pow(1. - saturate(dot(normal, geometryViewDir)), 1.5));' });
  const f = m.onBeforeCompile; m.onBeforeCompile = (s) => { f(s); let c = s.fragmentShader; for (const [a, b] of [['#include <roughnessmap_fragment>', 'float roughnessFactor = vA.x;'], ['#include <metalnessmap_fragment>', 'float metalnessFactor = vA.y;'], ['#include <normal_fragment_maps>', '{ vec3 mapN = sNrm(texture2D(normalMap, vNormalMapUv)); mapN.xy *= vB.y; normal = normalize(tbn * mapN); }'], ['#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat = vA.z; material.clearcoatRoughness = min(1., max(vA.w, .0525) + geometryRoughness);']]) c = c.replace(a, b); s.fragmentShader = c; }; return m;
});
// The pictures are painted a moment after the game is up, or when the first cup is dressed, whichever comes first.
const paint = once(() => { const m = DRESS(); m.map = sheet(); m.normalMap = tex('felt_n'); return true; });
// Clear plastic: nearly invisible face on, bright at grazing angles, and always solid where something glints.
const CLEAR = once(() => phys({ color: '#eef6fb', roughness: 0.07, clearcoat: 1, clearcoatRoughness: 0.04, transparent: true, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.5 }, { key: 'pet', extraEnd: 'float dF = pow(1. - abs(dot(normal, normalize(vViewPosition))), 2.4); vec3 dS = reflectedLight.directSpecular + reflectedLight.indirectSpecular; gl_FragColor.a = clamp(.07 + dF * .5 + max(dS.r, max(dS.g, dS.b)) * .75, 0., .96);' }));
// Puts the parts of one thing together: all that is solid in one shape, clear plastic in another.
function bake(parts) {
  const solid = parts.filter(([, k]) => k !== 'clear'), clear = parts.filter(([, k]) => k === 'clear'), out = [];
  if (solid.length) {
    const g = merge(solid.map(([q, k]) => (LOOK[k].own ? q : tint(q, LOOK[k].color || '#fff')))), n = g.attributes.position.count, A = new Uint8Array(n * 4), B = new Uint8Array(n * 4), W = new Float32Array(n * 2), uv = g.attributes.uv; let i = 0;
    for (const [q, k] of solid) { const L = LOOK[k], [x, y, w, h] = AREA[L.map || 'plain'], [wu, wv, wd] = L.weave || [0, 0, 0]; for (const e = i + q.attributes.position.count; i < e; i++) { const u = uv.getX(i), v = uv.getY(i); W[i * 2] = u * wu; W[i * 2 + 1] = v * wv; for (let j = 0; j < 4; j++) A[i * 4 + j] = Math.round(L.a[j] * 255); B[i * 4] = Math.round((L.thru || 0) * 255); B[i * 4 + 1] = Math.round(wd * 255); if (L.map) uv.setXY(i, (x + u * w) / SHEET, 1 - (y + (1 - v) * h) / SHEET); else uv.setXY(i, (x + w / 2) / SHEET, 1 - (y + h / 2) / SHEET); } }
    g.setAttribute('pa', new THREE.BufferAttribute(A, 4, true)); g.setAttribute('pb', new THREE.BufferAttribute(B, 4, true)); g.setAttribute('weave', new THREE.BufferAttribute(W, 2)); out.push([g, 'solid']);
  }
  if (clear.length) out.push([merge(clear.map(([q]) => q)), 'clear']); return out;
}
// `f` builds the parts and asks few() how many sides to use: half as many for the light version, which is drawn when a
// cup is about a finger wide on screen, and into the shadow map.
let half = false; const few = (k, light = Math.ceil(k / 2)) => (half ? light : k);
const both = (f) => { const v = [], get = (far) => { if (v[far]) return v[far]; half = !!far; try { const r = f(), l = Array.isArray(r); v[far] = l ? { parts: bake(r) } : { ...r, parts: bake(r.parts) }; } finally { half = false; } return v[far]; }; return () => { const a = get(0), b = get(1); return { ...a, light: b.parts }; }; };

/* ---------- lids ---------- */
const SNAP = [[0.306, 0.768], [0.322, 0.77], [0.328, 0.782], [0.326, 0.822], [0.32, 0.846], [0.308, 0.856], [0.296, 0.853], [0.288, 0.838]];
const LID = {
  flat: both(() => { const g = lathe([...SNAP, [0.27, 0.828], [0.22, 0.829], [0.214, 0.836], [0.2, 0.837], [0.194, 0.829], [0.07, 0.829], [0.064, 0.838], [0.052, 0.838], [0.047, 0.829], [0.001, 0.829]], few(40)), press = [0, 1, 2].map((i) => at(new THREE.SphereGeometry(0.026, few(12), few(4), 0, TAU, 0, Math.PI / 2), Math.sin(i * 0.62 - 0.62) * 0.135, 0.828, Math.cos(i * 0.62 - 0.62) * 0.135, 0, 0, 0, [1, 0.62, 1])); return [[merge([g, ...press]), 'lid']]; }),
  dome: both(() => { const p = [], k = few(13); for (let i = 0; i <= k; i++) { const a = (i / k) * 1.33; p.push([Math.cos(a) * 0.288, 0.85 + Math.sin(a) * 0.235]); } const hole = p[p.length - 1]; return [[lathe([...SNAP.slice(0, 7), ...p], few(40)), 'clear'], [merge([at(new THREE.TorusGeometry(hole[0], 0.007, few(6, 4), few(24)), 0, hole[1], 0, Math.PI / 2), at(new THREE.TorusGeometry(0.31, 0.009, few(6, 4), few(40)), 0, 0.854, 0, Math.PI / 2)]), 'clear']]; }),
};

/* ---------- straws: built around the point where they leave the cup, then leaned ---------- */
const STRAW = {
  bendy: both(() => { const g = tube([V(0, -0.72), V(0, -0.3), V(0, 0.1), V(0, 0.2), V(0.008, 0.255), V(0.05, 0.31), V(0.12, 0.35), V(0.21, 0.385)], 0.0235, few(64, 18), few(9)), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const t = u.getX(i), k = smooth(0.74, 0.76, t) * (1 - smooth(0.87, 0.89, t)) * Math.sin(t * 64 * Math.PI) * few(0.0052, 0); p.setXYZ(i, p.getX(i) + n.getX(i) * k, p.getY(i) + n.getY(i) * k, p.getZ(i) + n.getZ(i) * k); } g.computeVertexNormals(); return [[g, 'stripe']]; }),
  crazy: both(() => { const p = [V(0, -0.72), V(0, -0.35), V(0, 0)], R = 0.088; for (let i = 0; i <= 26; i++) { const a = (i / 13) * TAU; p.push(V(R * (1 - Math.cos(a)), 0.1 + (i / 13) * 0.15 + R * Math.sin(a), -0.03 + (i / 26) * 0.07)); } p.push(V(0.005, 0.47, 0.04), V(0.05, 0.54, 0.04), V(0.13, 0.57, 0.04)); return [[tube(p, 0.0195, few(120, 52), few(7)), 'crazy']]; }),
  umbrella: both(() => { const n = few(48, 32), f = (o) => (u, v) => { const a = u * TAU, seg = Math.abs(Math.cos(a * 4)), r = v * (0.225 - (1 - seg) * 0.022), y = 0.085 * (1 - v ** 1.5) - (1 - seg) * 0.012 * v; return [Math.cos(a) * r, 0.33 + y + o, Math.sin(a) * r]; }, c = surf(n, few(5), f(0)), p = c.attributes.position, w = c.attributes.uv; for (let i = 0; i < p.count; i++) w.setXY(i, 0.5 + p.getX(i) * 2.15, 0.5 + p.getZ(i) * 2.15); const ribs = Array.from({ length: few(8, 0) }, (_, i) => { const a = (i / 8) * TAU; return tube([V(0.012, 0.35, 0), V(0.11, 0.352, 0), V(0.21, 0.322, 0)].map((q) => q.applyAxisAngle(V(0, 1), a)), 0.004, 4, 4); }); return [[c, 'parasol'], [merge([at(new THREE.CylinderGeometry(0.011, 0.009, 1.05, few(7)), 0, -0.09), at(new THREE.SphereGeometry(0.017, few(8), few(6)), 0, 0.435), at(new THREE.CylinderGeometry(0.02, 0.02, 0.03, few(10)), 0, 0.3), ...ribs]), 'wood']]; }),
};

/* ---------- hats: y = 0 is the rim ---------- */
const fluff = (r, seed) => { const g = new THREE.IcosahedronGeometry(r, few(5, 2)), p = g.attributes.position, n = g.attributes.normal, d = V(); for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i).normalize(); const s = Math.sin(d.x * 91.7 + d.y * 57.3 + d.z * 133.1 + seed) * 43758.5, k = r * (0.8 + 0.36 * Math.abs(s - Math.floor(s))); p.setXYZ(i, d.x * k, d.y * k, d.z * k); n.setXYZ(i, d.x, d.y, d.z); } return g; };
const HAT = {
  party: both(() => { const h = 0.52, TUFT = few(110, 44), cone = surf(few(40), few(5, 2), (u, v) => { const a = u * TAU, r = lerp(0.3, 0.012, v); return [Math.sin(a) * r, v * h, Math.cos(a) * r]; }), R = rng(3), tufts = []; for (let i = 0; i < TUFT; i++) { const a = (i / TUFT) * TAU + R() * 0.05, l = 0.07 + R() * 0.05, g = new THREE.ConeGeometry(few(0.011, 0.019), l, 3, 1, true); at(g, 0, l / 2, 0); at(g, Math.sin(a) * 0.3, 0.012, Math.cos(a) * 0.3, 0, 0, 0); const p = g.attributes.position, drop = 0.6 + R() * 1.1; for (let k = 0; k < p.count; k++) { const y = p.getY(k) - 0.012; p.setXYZ(k, p.getX(k) + Math.sin(a) * y * 0.8, 0.018 - y * drop * 0.55 + (i % 2) * 0.01, p.getZ(k) + Math.cos(a) * y * 0.8); } g.computeVertexNormals(); tufts.push(tint(g, [CREAM, GOLD, '#ffe6a6', RED][i % 4])); } return { parts: [[cone, 'paper'], [merge([tint(at(fluff(0.088, 1), 0, h + 0.03, 0), '#e8283f'), ...tufts]), 'felt']], h: h + 0.12, lean: [0.03, 0, -0.1] }; }),
  cowboy: both(() => {
    const IN = 0.252, f = (u, v) => {
      const a = u * TAU, s = Math.sin(a), c = Math.cos(a), side = s * s; if (v <= 0.42) { const k = 1 - v / 0.42, w = 0.175 * k; return [s * (IN + w * (1 - 0.42 * side * k)), 0.004 + side * side * 0.2 * k ** 1.7 - (1 - side) * 0.045 * k, c * (IN * 1.06 + w * 1.15)]; }
      if (v <= 0.8) { const k = (v - 0.42) / 0.38, dent = Math.exp(-(((Math.abs(a > Math.PI ? a - TAU : a) - 0.62) / 0.3) ** 2)) * k * 0.05, r = lerp(IN, 0.2, k ** 0.8) - dent; return [s * r * 0.98, k * 0.255 + c * 0.022 * k, c * r * 1.1]; }
      const k = 1 - (v - 0.8) / 0.2, dent = Math.exp(-(((Math.abs(a > Math.PI ? a - TAU : a) - 0.62) / 0.3) ** 2)) * 0.05, r = (0.2 - dent) * k, x = s * r * 0.98, z = c * r * 1.1; return [x, 0.255 + c * 0.022 * k + 0.035 * Math.sqrt(Math.max(0, 1 - k * k)) - 0.085 * Math.exp(-((x / 0.062) ** 2)) * smooth(1, 0.72, k), z];
    };
    const g = tint(surf(few(56, 32), few(22), f), '#9a5b2c'), col = g.attributes.color, pos = g.attributes.position; for (let i = 0; i < pos.count; i++) { const y = pos.getY(i), r = Math.hypot(pos.getX(i), pos.getZ(i)), k = 0.86 + 0.3 * smooth(0.1, 0.3, y) + 0.25 * smooth(0.36, 0.43, r); col.setXYZ(i, col.getX(i) * k, col.getY(i) * k, col.getZ(i) * k); }
    const ring = (v, lift, r, sides) => tube(Array.from({ length: 40 }, (_, i) => { const p = f(i / 40, v); return V(p[0] * lift, p[1], p[2] * lift); }), r, few(60, 24), few(sides, 3), true), band = surf(few(48), 1, (u, v) => { const p = f(u, 0.44 + v * 0.085); return [p[0] * 1.02, p[1], p[2] * 1.02]; }), buckle = [];
    for (const [w, h2, x, y] of [[0.074, 0.012, 0, 0.026], [0.074, 0.012, 0, -0.026], [0.012, 0.064, -0.034, 0], [0.012, 0.064, 0.034, 0]]) buckle.push(at(new THREE.BoxGeometry(w, h2, 0.012), x, 0.041 + y, 0.283));
    return { parts: [[merge([g, tint(ring(0.004, 1, 0.0085, 5), '#5a2f14'), tint(band, '#2c1610')]), 'felt'], [merge(buckle), 'gold']], h: 0.32, lean: [-0.05, 0.22, 0.09] };
  }),
  cap: both(() => {
    const dome = surf(few(48), few(9), (u, v) => { const a = u * TAU - Math.PI, k = v * 1.5, r = 0.33 * Math.cos(k) ** 0.8, y = 0.25 * Math.sin(k); return [Math.sin(a) * r, y - 0.05, Math.cos(a) * r * 1.03]; }), bill = [];
    for (const o of [0, -0.013]) bill.push(surf(few(18), few(6), (u, v) => { const a = Math.PI + (u - 0.5) * 2.1, x = Math.sin(a) * 0.325, z = Math.cos(a) * 0.335, w = v * 0.24 * Math.cos((u - 0.5) * 2.7) ** 0.6; return [x * (1 + v * 0.06), -0.035 + o - v * 0.035 - (x / 0.33) ** 2 * 0.055 * (0.4 + v), z - w]; }, false));
    const edge = tube(Array.from({ length: 19 }, (_, i) => { const u = i / 18, a = Math.PI + (u - 0.5) * 2.1, x = Math.sin(a) * 0.325; return V(x * 1.06, -0.0765 - (x / 0.33) ** 2 * 0.077, Math.cos(a) * 0.335 - 0.24 * Math.max(0, Math.cos((u - 0.5) * 2.7)) ** 0.6); }), 0.0085, few(30, 12), few(5));
    return { parts: [[dome, 'cap'], [merge([...bill.map((g) => tint(g, RED)), tint(edge, '#7d0d1c'), tint(at(new THREE.SphereGeometry(0.03, few(12), few(6)), 0, 0.2, 0, 0, 0, 0, [1, 0.55, 1]), RED)]), 'felt']], h: 0.24, lean: [-0.09, -0.42, 0.05] };
  }),
  crown: both(() => {
    const N = 7, top = (u) => { const t = Math.abs(((u * N) % 1) - 0.5) * 2; return 0.1 + 0.13 * t ** 1.35; }, R = (y) => 0.299 + y * 0.22, f = (d) => (u, v) => { const a = u * TAU, y = v * top(u), r = R(y) + d; return [Math.sin(a) * r, y, Math.cos(a) * r]; }, S = N * few(10, 6);
    const rim = tube(Array.from({ length: S }, (_, i) => { const u = i / S, a = u * TAU, y = top(u); return V(Math.sin(a) * R(y), y, Math.cos(a) * R(y)); }), 0.0075, S, few(4, 3), true), hoop = (y, r) => at(new THREE.TorusGeometry(R(y) + 0.003, r, few(5, 4), few(36)), 0, y, 0, Math.PI / 2), balls = [], gems = [];
    for (let i = 0; i < N; i++) { const a = (i / N) * TAU, y = 0.238; balls.push(at(new THREE.SphereGeometry(0.0245, few(10, 6), few(6, 4)), Math.sin(a) * R(y), y, Math.cos(a) * R(y))); const b = ((i + 0.5) / N) * TAU, q = 0.05; for (const [an, s, c] of [[a, 0.034, i % 2 ? '#2f62ff' : '#ff1f3d'], [b, 0.017, '#fff3dc']]) gems.push(tint(at(at(new THREE.SphereGeometry(s, few(8, 5), few(5)), 0, 0, 0, 0, 0, 0, [0.85, 1, 0.5]), Math.sin(an) * (R(q) + 0.004), q, Math.cos(an) * (R(q) + 0.004), 0, an, 0), c)); }
    return { parts: [[merge([surf(S, few(3, 1), f(0)), surf(S, few(3, 1), f(-0.01)), rim, hoop(0.008, 0.012), hoop(0.094, 0.008), ...balls]), 'gold'], [merge(gems), 'gem']], h: 0.26, lean: [0.05, 0, -0.07] };
  }),
  shades: both(() => {
    const half = (s, z = 1) => { const q = (x, y) => [s * (0.118 + (x - 0.118) * z), 0.7 + (y - 0.7) * z], p = new THREE.Path(), P = [q(0.024, 0.752), q(0.2, 0.766), q(0.232, 0.756), q(0.214, 0.67), q(0.2, 0.632), q(0.12, 0.626), q(0.05, 0.63), q(0.036, 0.672)]; p.moveTo(...P[0]); p.quadraticCurveTo(s * 0.12, 0.7 + 0.066 * z, ...P[1]); p.quadraticCurveTo(...P[2], ...P[3]); p.quadraticCurveTo(...P[4], ...P[5]); p.quadraticCurveTo(...P[6], ...P[7]); p.closePath(); return p.getPoints(few(9, 4)); };
    const parts = [], lenses = []; for (const s of [-1, 1]) { const o = new THREE.Shape(half(s)), hole = new THREE.Path(half(s, 0.79)); o.holes.push(hole); parts.push(bendOn(new THREE.ExtrudeGeometry(o, { depth: 0.016, bevelEnabled: !half, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 6 }), 0.012)); const l = bendOn(new THREE.ShapeGeometry(new THREE.Shape(half(s, 0.82)), 6), 0.017), y = l.attributes.position, c = new Float32Array(y.count * 3), a = new THREE.Color('#0b0d1c'), b = new THREE.Color('#e0702a'), k = new THREE.Color(); for (let i = 0; i < y.count; i++) k.copy(a).lerp(b, smooth(0.72, 0.63, y.getY(i)) * 0.8).toArray(c, i * 3); l.setAttribute('color', new THREE.BufferAttribute(c, 3)); lenses.push(l); }
    const strip = (x0, x1, y0, y1, h) => { const g = new THREE.BoxGeometry(x1 - x0, h, 0.016, few(14), 1, 1); at(g, (x0 + x1) / 2, 0, 0.012); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + lerp(y0, y1, clamp((p.getX(i) - x0) / (x1 - x0)))); return bendOn(g, 0.012); };
    parts.push(strip(-0.034, 0.034, 0.742, 0.742, 0.024), strip(0.2, 0.62, 0.742, 0.735, 0.022), strip(-0.62, -0.2, 0.735, 0.742, 0.022)); return { parts: [[merge(parts), 'frame'], [merge(lenses), 'lens']], h: 0, on: 'cup' };
  }),
};

/* ---------- stickers: die-cut vinyl with a white border ---------- */
const S = 256, CUT = {
  bolt: (g) => { g.beginPath(); for (const [x, y] of [[150, 26], [66, 142], [118, 142], [98, 230], [192, 104], [138, 104], [168, 26]]) g.lineTo(x, y); g.closePath(); },
  heart: (g) => { g.beginPath(); g.moveTo(128, 220); g.bezierCurveTo(20, 140, 26, 44, 84, 44); g.bezierCurveTo(112, 44, 124, 62, 128, 78); g.bezierCurveTo(132, 62, 144, 44, 172, 44); g.bezierCurveTo(230, 44, 236, 140, 128, 220); g.closePath(); },
  smile: (g) => { g.beginPath(); g.arc(128, 128, 96, 0, TAU); }, eight: (g) => { g.beginPath(); g.arc(128, 128, 96, 0, TAU); },
  flame: (g) => { g.beginPath(); g.moveTo(132, 22); g.bezierCurveTo(150, 74, 214, 104, 206, 164); g.bezierCurveTo(200, 214, 160, 234, 126, 234); g.bezierCurveTo(84, 234, 48, 206, 50, 158); g.bezierCurveTo(52, 128, 74, 112, 78, 82); g.bezierCurveTo(94, 92, 100, 104, 102, 118); g.bezierCurveTo(124, 94, 134, 62, 132, 22); g.closePath(); },
  hello: (g) => T.round(g, 24, 58, 208, 140, 22),
};
const FILL = {
  bolt: (g) => { g.fillStyle = GOLD; g.fill(); g.clip(); g.fillStyle = '#ffe28a'; g.beginPath(); g.moveTo(150, 26); g.lineTo(66, 142); g.lineTo(96, 142); g.lineTo(162, 26); g.fill(); },
  heart: (g) => { const k = g.createLinearGradient(0, 40, 0, 220); k.addColorStop(0, '#ff4157'); k.addColorStop(1, '#b30f26'); g.fillStyle = k; g.fill(); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 11; g.lineCap = 'round'; g.beginPath(); g.arc(88, 94, 27, 3.2, 4.6); g.stroke(); },
  smile: (g) => { g.fillStyle = '#ffd02e'; g.fill(); g.fillStyle = '#1c1730'; for (const x of [98, 158]) { g.beginPath(); g.ellipse(x, 106, 10, 19, 0, 0, TAU); g.fill(); } g.strokeStyle = '#1c1730'; g.lineWidth = 11; g.lineCap = 'round'; g.beginPath(); g.arc(128, 126, 56, 0.35, Math.PI - 0.35); g.stroke(); },
  eight: (g) => { const k = g.createRadialGradient(98, 90, 8, 128, 128, 100); k.addColorStop(0, '#5a5670'); k.addColorStop(0.4, '#1d1a28'); k.addColorStop(1, '#08070c'); g.fillStyle = k; g.fill(); g.fillStyle = CREAM; g.beginPath(); g.arc(128, 128, 46, 0, TAU); g.fill(); g.fillStyle = '#111'; g.font = `62px ${T.SLAB}`; g.textAlign = 'center'; g.fillText('8', 128, 150); },
  flame: (g) => { g.fillStyle = '#e8283a'; g.fill(); g.clip(); g.fillStyle = '#ff8b1f'; g.beginPath(); g.ellipse(126, 206, 58, 76, 0.1, 0, TAU); g.fill(); g.fillStyle = '#ffd84a'; g.beginPath(); g.ellipse(124, 222, 34, 48, 0.1, 0, TAU); g.fill(); },
  hello: (g, name) => { g.fillStyle = '#fffaf0'; g.fill(); g.save(); g.clip(); g.fillStyle = RED; g.fillRect(0, 50, S, 62); g.fillRect(0, 184, S, 20); g.restore(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = `700 24px ${T.SANS}`; g.fillText('HELLO', 128, 82); g.font = `600 15px ${T.SANS}`; g.fillText('MY NAME IS', 128, 102); g.fillStyle = '#1a2348'; T.fit(g, name, 178, 50, 'Barlow, "Helvetica Neue", Arial, sans-serif'); g.save(); g.translate(128, 163); g.rotate(-0.04); g.transform(1, 0, -0.18, 1, 0, 0); g.fillText(name, 0, 0); g.restore(); },
};
// All stickers in use share one picture, each in a square of its own, and one material: `cell` picks the square.
const patch = (n) => once(() => { const w = 0.215, g = new THREE.PlaneGeometry(w, w, n, n); at(g, 0, 0.43, 0); return bendOn(g, 0.0045); }), PATCH = patch(10), PATCH_FAR = patch(6), stuck = new Map(), MOST = 25; let stale = false;
function sticker(g, id, name, k) { g.lineJoin = 'round'; g.save(); g.shadowColor = 'rgba(20,10,30,.35)'; g.shadowBlur = 6; g.fillStyle = g.strokeStyle = '#fbf5e8'; CUT[id](g); g.lineWidth = 26; g.stroke(); g.fill(); g.restore(); g.save(); CUT[id](g); FILL[id](g, name); g.restore(); const R = rng(k.length * 9); g.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 16; i++) { g.strokeStyle = `rgba(255,255,255,${0.1 + R() * 0.3})`; g.lineWidth = 0.8 + R(); const x = R() * S, y = R() * S; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 60, y + (R() - 0.5) * 34); g.stroke(); } }
const DECAL = once(() => phys({ map: blank(255, 255, 255, true), transparent: true, alphaTest: 0.04, roughness: 0.4, clearcoat: 0.6, clearcoatRoughness: 0.15, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }, { key: 'decal', uniforms: { uGrid: { value: 1 } }, vertPars: 'attribute float cell; uniform float uGrid;', extraVert: 'vMapUv = (vMapUv + vec2(mod(cell, uGrid), uGrid - 1. - floor(cell / uGrid + .001))) / uGrid;' }));
// Says which square a sticker is in. The picture is painted again, once, after new ones have joined.
function decal(id, name) { const k = id === 'hello' ? `hello:${name}` : id, e = stuck.get(k) || { id, name, at: 0 }; if (stuck.has(k)) stuck.delete(k); else stale = true; stuck.set(k, e); if (stuck.size > MOST) { stuck.delete(stuck.keys().next().value); stale = true; } return () => { if (!stuck.has(k)) { stuck.set(k, e); stale = true; } if (stale) repaint(); return e.at; }; }
function repaint() {
  stale = false; const m = DECAL(), n = Math.ceil(Math.sqrt(stuck.size)), [c, g] = T.make(n * S, n * S); let i = 0; for (const [k, e] of stuck) { const [q, p] = T.make(S, S); sticker(p, e.id, e.name, k); g.drawImage(q, (i % n) * S, Math.floor(i / n) * S); e.at = i++; }
  m.map.dispose(); m.map = T.tex(c, { aniso: 4 }); m.userData.uniforms.uGrid.value = n; changed();
}
let changed = () => {};

/* ---------- putting it on ---------- */
// batch.js takes these meshes off again and draws every cup's lid, hat and so on together. `lo` is the light shape.
const MATS = { solid: DRESS, clear: CLEAR };
function hang(parent, thing, shadow = true) { thing.parts.forEach(([g, m], i) => { const o = new THREE.Mesh(g, MATS[m]()), see = m === 'clear'; o.castShadow = shadow && !see; o.receiveShadow = !see; if (see) o.renderOrder = 2; o.userData.lo = thing.light[i][0]; parent.add(o); }); return parent; }
function dress(g, p, st) {
  const w = new THREE.Group(); w.rotation.y = FRONT; g.add(w); let tall = 0; paint();
  const lid = LID[st.lid]?.(), hat = HAT[st.hat]?.(), dome = st.lid === 'dome', worn = hat && hat.on !== 'cup'; if (lid) { hang(w, lid); tall = dome ? 0.25 : 0.02; }
  if (hat) { const h = hang(new THREE.Group(), hat, worn), k = dome && worn ? 0.73 : 1; if (worn) { h.position.y = dome ? 1.0 : lid ? 0.858 : 0.834; h.rotation.set(...hat.lean); h.scale.setScalar(k); tall = h.position.y - CUP_H + hat.h * k; } w.add(h); }
  const straw = STRAW[st.straw]?.();
  if (straw) { const s = hang(new THREE.Group(), straw), brolly = st.straw === 'umbrella'; if (worn || !lid) { s.position.set(0.2, dome ? 0.96 : 0.83, -0.135); s.rotation.set(-0.15, 0, brolly ? -0.42 : -0.2, 'ZXY'); } else { s.position.set(dome ? 0 : 0.05, dome ? 1.07 : 0.84, -0.03); s.rotation.set(-0.04, 0, brolly ? -0.24 : -0.08, 'ZXY'); } if (brolly) s.rotation.x = 0.16; w.add(s); tall = Math.max(tall, s.position.y - CUP_H + (st.straw === 'bendy' ? 0.38 : 0.55)); }
  if (CUT[st.sticker]) { const d = new THREE.Group(), o = new THREE.Mesh(PATCH(), DECAL()); o.receiveShadow = true; o.userData = { lo: PATCH_FAR(), cell: decal(st.sticker, p.name || '') }; d.add(o); d.rotation.y = 0.98; w.add(d); }
  g.userData.tall = tall;
}
// One tiny piece in each material, so their shaders are built with all the others and not when the first hat goes on.
function parts(fresh) {
  if (fresh) changed = fresh; const tri = () => new THREE.BoxGeometry(0.01, 0.01, 0.01), solid = bake([[tri(), 'wood']])[0][0], list = [[solid, DRESS()], [tri(), CLEAR()], [tri(), DECAL()]].map(([g, m]) => new THREE.Mesh(g, m)); list.forEach((o, i) => { o.receiveShadow = i !== 1; o.userData.lo = o.geometry; if (i === 2) o.userData.cell = () => 0; }); return list;
}
// What createWorld asks for each time it builds a cup.
export function lookOf(p) { const s = p.style ? { ...PLAIN, ...p.style } : PLAIN, bare = ['lid', 'straw', 'hat', 'sticker'].every((k) => s[k] === 'none'); return { pattern: painter(s.pattern), dress: bare ? undefined : (g, q) => dress(g, q || p, s), trail: s.trail === 'none' ? undefined : s.trail }; }
Object.assign(lookOf, { parts, paint });
export const PATTERNS = Object.keys(PRINT);
