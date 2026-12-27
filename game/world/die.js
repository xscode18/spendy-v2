// One resin die with recessed, painted pips. Opposite faces add to seven.
import * as THREE from 'three';
import * as T from '../textures.js';
import { DIE_HALF, FACE } from '../physics.js';
import { lit } from './shade.js';
import { V, clamp, rng } from './common.js';

const PIPS = { 1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]], 4: [[-1, -1], [1, 1], [-1, 1], [1, -1]], 5: [[-1, -1], [1, 1], [-1, 1], [1, -1], [0, 0]], 6: [[-1, -1], [1, 1], [-1, 1], [1, -1], [-1, 0], [1, 0]] };
export const SKINS = { classic: ['#fbf6ea', '#d5142e', '#1b46c9'], cherry: ['#c3142b', '#fff6e6', '#fff6e6'], midnight: ['#14235e', '#ffd36a', '#fff6e6'], gold: ['#e0a02a', '#0b1a47', '#0b1a47'] };
function atlas([bg, a, b]) {
  const S = 256, [c, g] = T.make(S * 3, S * 2), [h, k] = T.make(S * 3, S * 2), R = rng(12); g.fillStyle = bg; g.fillRect(0, 0, S * 3, S * 2); k.fillStyle = '#fff'; k.fillRect(0, 0, S * 3, S * 2);
  for (let i = 0; i < 90; i++) { const x = R() * S * 3, y = R() * S * 2, r = 30 + R() * 90, q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, R() > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(80,40,20,.03)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, r * 2, r * 2); }
  FACE.forEach((n, i) => { const ox = (i % 3) * S + S / 2, oy = Math.floor(i / 3) * S + S / 2; for (const [x, y] of PIPS[n]) { const X = ox + x * 55, Y = oy + y * 55, r = n === 1 ? 50 : 26, path = (q, z) => { if (n === 1) T.star(q, X, Y + 3, z * 1.25); else { q.beginPath(); q.arc(X, Y, z, 0, 7); } }; g.fillStyle = n % 2 ? a : b; path(g, r); g.fill(); g.save(); path(g, r); g.clip(); const q = g.createLinearGradient(X, Y - r, X, Y + r); q.addColorStop(0, 'rgba(0,0,0,.42)'); q.addColorStop(0.45, 'rgba(0,0,0,0)'); q.addColorStop(1, 'rgba(255,255,255,.16)'); g.fillStyle = q; g.fillRect(X - 80, Y - 80, 160, 160); g.restore(); for (let j = 0; j < 9; j++) { const v = 255 - j * 26; k.fillStyle = `rgb(${v},${v},${v})`; path(k, r * (1.09 - j * 0.035)); k.fill(); } } });
  return { map: T.tex(c, { aniso: 8 }), normalMap: T.normalMap(h, 2.6) };
}
function dieGeo() {
  const g = new THREE.BoxGeometry(DIE_HALF * 2, DIE_HALF * 2, DIE_HALF * 2, 12, 12, 12), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, r = 0.115, lim = DIE_HALF - r, a = V(), b = V(), per = p.count / 6;
  for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i); b.set(clamp(a.x, -lim, lim), clamp(a.y, -lim, lim), clamp(a.z, -lim, lim)); a.sub(b).normalize(); n.setXYZ(i, a.x, a.y, a.z); b.addScaledVector(a, r); p.setXYZ(i, b.x, b.y, b.z); const f = Math.floor(i / per); u.setXY(i, ((f % 3) + clamp(u.getX(i), 0.004, 0.996)) / 3, (1 - Math.floor(f / 3) + clamp(u.getY(i), 0.004, 0.996)) / 2); }
  g.clearGroups(); return g;
}
export function createDie(scene) {
  const group = new THREE.Group(), mat = lit(new THREE.MeshPhysicalMaterial({ ...atlas(SKINS.classic), roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.1, normalScale: new THREE.Vector2(1, 1) }), { key: 'die', translucent: 0.2 }), inner = new THREE.Mesh(dieGeo(), mat); inner.castShadow = inner.receiveShadow = true; group.add(inner); group.visible = false; scene.add(group);
  return { group, inner, mat, skin(s) { const a = atlas(SKINS[s] || SKINS.classic); mat.map.dispose(); mat.normalMap.dispose(); Object.assign(mat, a); mat.needsUpdate = true; } };
}
