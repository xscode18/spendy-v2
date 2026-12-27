// Small geometry tools for the board pieces: drop faces nobody can see, and round the shading of bevels.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

// Keep only the triangles for which keep(centre, normal) is true. Every attribute survives; material groups are rebuilt.
export function cull(geo, keep) {
  const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), mid = new THREE.Vector3(), n = new THREE.Vector3(), use = [], groups = geo.groups.length ? geo.groups : [{ start: 0, count: p.count, materialIndex: 0 }], out = new THREE.BufferGeometry();
  for (const q of groups) { const start = use.length * 3; for (let i = q.start; i < q.start + q.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); mid.copy(a).add(b).add(c).divideScalar(3); n.copy(b).sub(a).cross(c.sub(a)).normalize(); if (keep(mid, n)) use.push(i); } if (geo.groups.length) out.addGroup(start, use.length * 3 - start, q.materialIndex); }
  for (const [k, at] of Object.entries(g.attributes)) { const s = at.itemSize, d = new Float32Array(use.length * 3 * s); use.forEach((i, j) => { for (let v = 0; v < 3 * s; v++) d[j * 3 * s + v] = at.array[i * s + v]; }); out.setAttribute(k, new THREE.BufferAttribute(d, s)); }
  geo.dispose(); return out;
}
// Smooth across bevels up to `angle` radians, sharp beyond it.
export const crease = (g, angle = 0.7) => { const groups = g.groups.map((q) => ({ ...q })), o = toCreasedNormals(g, angle); if (!o.groups.length) for (const q of groups) o.addGroup(q.start, q.count, q.materialIndex); return o; };
