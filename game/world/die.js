// One resin die: slightly milky, with recessed painted pips, handled edges and fine scratches. Opposite faces add to seven.
import * as THREE from 'three';
import * as T from '../textures.js';
import { DIE_HALF, FACE } from '../physics.js';
import { lit } from './shade.js';
import { V, clamp, rng } from './common.js';

const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]] };
export const SKINS = { classic: ['#fbf4e6', '#d5142e', '#1b46c9'], cherry: ['#b80f27', '#fff6e6', '#fff6e6'], midnight: ['#14235e', '#ffd36a', '#fff6e6'], gold: ['#e3a12b', '#0b1a47', '#0b1a47'] };
function atlas([bg, a, b], metal) {
  const S = 256, [c, g] = T.make(S * 3, S * 2), [h, k] = T.make(S * 3, S * 2, true), [o, r] = T.make(S * 3, S * 2), R = rng(12), W = S * 3, H = S * 2; g.fillStyle = bg; g.fillRect(0, 0, W, H); k.fillStyle = '#fff'; k.fillRect(0, 0, W, H); r.fillStyle = `rgb(255,82,${metal ? 235 : 0})`; r.fillRect(0, 0, W, H);
  // swirls frozen into the resin
  for (let i = 0; i < 60; i++) { const x = R() * W, y = R() * H, q = 30 + R() * 90, z = g.createRadialGradient(x, y, 0, x, y, q); z.addColorStop(0, R() > 0.5 ? 'rgba(255,255,255,.07)' : 'rgba(80,40,20,.045)'); z.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = z; g.fillRect(x - q, y - q, q * 2, q * 2); }
  for (let i = 0; i < 46; i++) { g.strokeStyle = R() > 0.45 ? 'rgba(255,255,255,.12)' : 'rgba(110,60,30,.05)'; g.lineWidth = 2 + R() * 7; let x = R() * W, y = R() * H; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + R() * 80 - 40, y + R() * 80 - 40, x + R() * 120 - 60, y + R() * 120 - 60, x + R() * 160 - 80, y + R() * 160 - 80); g.stroke(); }
  for (let i = 0; i < 130; i++) { r.strokeStyle = `rgba(255,${120 + R() * 90},${metal ? 235 : 0},${0.15 + R() * 0.4})`; r.lineWidth = 0.5 + R(); const x = R() * W, y = R() * H, q = R() * 7, l = 6 + R() * 40; r.beginPath(); r.moveTo(x, y); r.lineTo(x + Math.cos(q) * l, y + Math.sin(q) * l); r.stroke(); }
  FACE.forEach((n, i) => { const x0 = (i % 3) * S, y0 = Math.floor(i / 3) * S, ox = x0 + S / 2, oy = y0 + S / 2;
    // edges rubbed smooth by hands: a touch darker and duller
    g.save(); g.beginPath(); g.rect(x0, y0, S, S); g.clip(); g.strokeStyle = 'rgba(120,70,40,.09)'; for (const w of [34, 20, 9]) { g.lineWidth = w; g.strokeRect(x0, y0, S, S); } g.restore(); r.strokeStyle = `rgba(255,140,${metal ? 235 : 0},.5)`; r.lineWidth = 22; r.strokeRect(x0, y0, S, S);
    for (const [x, y] of PIPS[n]) { const X = ox + x * 55, Y = oy + y * 55, q = n === 1 ? 50 : n === 6 ? 23 : 27, path = (p, z) => { if (n === 1) T.star(p, X, Y + 3, z * 1.25); else { p.beginPath(); p.arc(X, Y, z, 0, 7); } }; g.fillStyle = 'rgba(60,20,20,.28)'; path(g, q * 1.07); g.fill(); g.fillStyle = n % 2 ? a : b; path(g, q); g.fill(); g.save(); path(g, q); g.clip(); const z = g.createLinearGradient(X, Y - q, X, Y + q); z.addColorStop(0, 'rgba(0,0,0,.45)'); z.addColorStop(0.45, 'rgba(0,0,0,0)'); z.addColorStop(1, 'rgba(255,255,255,.2)'); g.fillStyle = z; g.fillRect(X - 80, Y - 80, 160, 160); g.restore(); r.fillStyle = 'rgb(255,60,0)'; path(r, q); r.fill(); for (let j = 0; j < 9; j++) { const v = 255 - j * 26; k.fillStyle = `rgb(${v},${v},${v})`; path(k, q * (1.09 - j * 0.035)); k.fill(); } } });
  const orm = T.tex(o, { srgb: false, aniso: 4 }); return { map: T.tex(c, { aniso: 8 }), normalMap: T.normalMap(h, 2.6), roughnessMap: orm, metalnessMap: orm };
}
function dieGeo() {
  const g = new THREE.BoxGeometry(DIE_HALF * 2, DIE_HALF * 2, DIE_HALF * 2, 10, 10, 10), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, r = 0.115, lim = DIE_HALF - r, a = V(), b = V(), per = p.count / 6;
  for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i); b.set(clamp(a.x, -lim, lim), clamp(a.y, -lim, lim), clamp(a.z, -lim, lim)); a.sub(b).normalize(); n.setXYZ(i, a.x, a.y, a.z); b.addScaledVector(a, r); p.setXYZ(i, b.x, b.y, b.z); const f = Math.floor(i / per); u.setXY(i, ((f % 3) + clamp(u.getX(i), 0.004, 0.996)) / 3, (1 - Math.floor(f / 3) + clamp(u.getY(i), 0.004, 0.996)) / 2); }
  g.clearGroups(); return g;
}
export function createDie(scene) {
  const group = new THREE.Group(), mat = lit(new THREE.MeshPhysicalMaterial({ ...atlas(SKINS.classic), roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 1.15, normalScale: new THREE.Vector2(1, 1) }), { key: 'die', translucent: 0.24 }), inner = new THREE.Mesh(dieGeo(), mat); inner.castShadow = inner.receiveShadow = true; group.add(inner); group.visible = false; scene.add(group);
  // How far it is turned on the table, from whichever of its edges lies flattest. A quarter turn looks the same.
  const ax = V(), best = V();
  function yaw() { let m = -1; for (let i = 0; i < 3; i++) { ax.set(+(i === 0), +(i === 1), +(i === 2)).applyQuaternion(group.quaternion); const l = Math.hypot(ax.x, ax.z); if (l > m) { m = l; best.copy(ax); } } return Math.atan2(-best.z, best.x); }
  return { group, inner, mat, yaw, skin(s) { const a = atlas(SKINS[s] || SKINS.classic, s === 'gold'); for (const k of ['map', 'normalMap', 'roughnessMap']) mat[k].dispose(); Object.assign(mat, a); mat.needsUpdate = true; } };
}
