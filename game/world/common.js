// Shared measurements, maths and shape helpers. Nothing in here touches the scene.
import * as THREE from 'three';
import { COLS } from '../board.js';

// How far every ground runs on towards the camera and past it. With a tall panel on a short screen (lobby, 375x667) the camera backs off to z = 62,
// and at the foot of the picture it used to see over the edge.
export const FRONT = 80;
export const PX = 1.2, PZ = 1.25, RISE = 0.45, TH = 0.15, SHELF_Y = 3.6, SHELF_Z = -9.05, FLOOR_Y = -5, STAIR_W = 6.5;
export const TRAY = { x0: -2.72, x1: 2.72, z0: 1.3, z1: 4.75, y: 0.06 };
export const TABLE = { x: 4.9, z0: -15, z1: 8.8 };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, k) => a + (b - a) * k;
// How far something `half` wide, with its middle at x, has to move to stay inside the picture. Everything from -1 to 1 across the
// picture, with a little air at the edge. It never moves by more than 0.8 of `half`, so a plate does not leave its cup.
export const pull = (x, half, edge = 0.975) => { const over = Math.abs(x) + half - edge; return over > 0 ? -Math.sign(x) * Math.min(over, half * 0.8) : 0; };
export const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
export const rand = (a, b) => a + Math.random() * (b - a);
export const deg = Math.PI / 180;
export function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const ease = {
  out: (k) => 1 - (1 - k) ** 3, in: (k) => k * k * k, in2: (k) => k * k, out2: (k) => 1 - (1 - k) ** 2, out4: (k) => 1 - (1 - k) ** 4, out5: (k) => 1 - (1 - k) ** 5,
  io: (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2), back: (k) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2,
  elastic: (k) => (k <= 0 ? 0 : k >= 1 ? 1 : 2 ** (-10 * k) * Math.sin((k * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
};
export function tilePos(i, out = V()) { const r = Math.floor(i / COLS), k = i % COLS, c = r % 2 ? COLS - 1 - k : k; return out.set((c - 2) * PX, (r + 1) * RISE + TH, -r * PZ); }
export function groundAt(x, z) {
  if (Math.abs(x) > STAIR_W / 2) return Math.abs(x) < TABLE.x && z < TABLE.z1 && z > TABLE.z0 ? 0 : FLOOR_Y;
  if (z > PZ / 2) return z > TABLE.z1 ? FLOOR_Y : 0;
  const r = Math.floor((PZ / 2 - z) / PZ); return r < 7 ? (r + 1) * RISE : z > SHELF_Z - 0.75 ? SHELF_Y : z > TABLE.z0 ? 0 : FLOOR_Y;
}
export function roundedShape(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0); s.lineTo(x + w, y + h - r); s.absarc(x + w - r, y + h - r, r, 0, Math.PI / 2); s.lineTo(x + r, y + h); s.absarc(x + r, y + h - r, r, Math.PI / 2, Math.PI); s.lineTo(x, y + r); s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
  return s;
}
export function planarUV(g, w, h) { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w + 0.5, p.getY(i) / h + 0.5); return g; }
// A box whose edges are rounded, so they catch the light. UVs are in world units divided by `uv`.
// Low asks for fewer sides everywhere: 1 trims rounded edges, 2 drops them (for things far behind the table).
export const LITE = { v: 0 };
export function softBox(w, h, d, r = 0.03, uv = 1, seg = 2) {
  if (LITE.v) seg = LITE.v > 1 ? 0 : 1;
  const g = new THREE.BoxGeometry(w, h, d, seg * 2 + 1, seg * 2 + 1, seg * 2 + 1), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, a = V(), b = V(), half = V(w / 2, h / 2, d / 2), N = seg * 2 + 1;
  const remap = (v, H) => { if (!seg) return v; const i = Math.round(((v + H) / (2 * H)) * N), k = i <= seg ? i / seg : (N - i) / seg, off = r * (1 - Math.cos((k * Math.PI) / 2)) ; return i <= seg ? -H + (k >= 1 ? r : off) : H - (k >= 1 ? r : off); };
  for (let i = 0; i < p.count; i++) {
    const nx = n.getX(i), ny = n.getY(i), nz = n.getZ(i); a.set(remap(p.getX(i), half.x), remap(p.getY(i), half.y), remap(p.getZ(i), half.z));
    if (seg) { b.set(clamp(a.x, -half.x + r, half.x - r), clamp(a.y, -half.y + r, half.y - r), clamp(a.z, -half.z + r, half.z - r));
    const dx = a.clone().sub(b); if (dx.lengthSq() < 1e-10) dx.set(nx, ny, nz); dx.normalize(); b.addScaledVector(dx, r); p.setXYZ(i, b.x, b.y, b.z); n.setXYZ(i, dx.x, dx.y, dx.z); }
    if (Math.abs(nx) > 0.5) u.setXY(i, a.z / uv, a.y / uv); else if (Math.abs(ny) > 0.5) u.setXY(i, a.x / uv, -a.z / uv); else u.setXY(i, a.x / uv, a.y / uv);
  }
  return g;
}
export function lathe(pts, seg = 40, exact = false) { if (LITE.v && !exact) seg = Math.max(8, Math.round(seg * 0.6)); return new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg); }
export function damp(cur, goal, vel, st, dt) { const w = 2 / st, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x); for (const a of ['x', 'y', 'z']) { const ch = cur[a] - goal[a], tm = (vel[a] + w * ch) * dt; vel[a] = (vel[a] - w * tm) * e; cur[a] = goal[a] + (ch + tm) * e; } }
// Merge geometries (positions, normals, uvs, optional vertex colours) into one. The index is kept, so the graphics chip
// works out each shared corner once instead of up to six times and the shape takes a third of the memory.
export function merge(list) {
  let n = 0, k = 0, v = 0, o = 0; for (const g of list) { n += g.attributes.position.count; k += g.index ? g.index.count : g.attributes.position.count; } const out = new THREE.BufferGeometry(), I = n > 65535 ? new Uint32Array(k) : new Uint16Array(k), A = { position: [3, 0], normal: [3, 0], uv: [2, 0] }; if (list.some((g) => g.attributes.color)) A.color = [3, 1];
  for (const w in A) { const a = new Float32Array(n * A[w][0]).fill(A[w][1]); let i = 0; for (const g of list) { if (g.attributes[w]) a.set(g.attributes[w].array, i); i += g.attributes.position.count * A[w][0]; } out.setAttribute(w, new THREE.BufferAttribute(a, A[w][0])); }
  for (const g of list) { const c = g.attributes.position.count; if (g.index) for (let i = 0; i < g.index.count; i++) I[o++] = g.index.array[i] + v; else for (let i = 0; i < c; i++) I[o++] = i + v; v += c; } out.setIndex(new THREE.BufferAttribute(I, 1)); return out;
}
export function tint(g, color) { const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
export const at = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, s = 1) => { const m = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), typeof s === 'number' ? V(s, s, s) : V(...s)); return g.applyMatrix4(m); };
