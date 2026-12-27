// A small rigid-body simulation for one die. The throw is simulated up front so the
// game knows every bounce, then the recording is played back in step with the camera.
import * as THREE from 'three';

const H = 0.42;            // half the die's width
const G = 34, DT = 1 / 240;
const INV_I = 1 / ((4 * H * H) / 6);
const CORNERS = [];
for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) CORNERS.push(new THREE.Vector3(x, y, z).multiplyScalar(H * 0.93));
const AXES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map((a) => new THREE.Vector3(...a));
const UP = new THREE.Vector3(0, 1, 0);

export const DIE_HALF = H;

export function throwDie(box, aim = { x: 0, z: 0 }) {
  for (let tries = 0; tries < 12; tries++) {
    const r = attempt(box, aim);
    if (r) return r;
  }
  return attempt(box, aim, true);
}

function attempt(box, aim, force) {
  const R = (a, b) => a + Math.random() * (b - a);
  const p = new THREE.Vector3(R(-0.35, 0.35) - aim.x * 1.5, 3.4, box.z1 + 1.2);
  const v = new THREE.Vector3(aim.x * 7 + R(-1.1, 1.1) * (1 - Math.abs(aim.x) * 0.6), R(-1, 1) - aim.z * 2, -R(6.6, 8.4) - aim.z * 7);
  const w = new THREE.Vector3(R(-14, -8), R(-6, 6), R(-6, 6) - aim.x * 9).multiplyScalar(0.85 + aim.z * 0.8);
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(R(0, 6), R(0, 6), R(0, 6)));
  const planes = [
    { n: new THREE.Vector3(0, 1, 0), d: box.y, e: 0.42, mu: 0.42 },
    { n: new THREE.Vector3(1, 0, 0), d: box.x0, e: 0.55, mu: 0.1 },
    { n: new THREE.Vector3(-1, 0, 0), d: -box.x1, e: 0.55, mu: 0.1 },
    { n: new THREE.Vector3(0, 0, 1), d: box.z0, e: 0.55, mu: 0.1 },
    { n: new THREE.Vector3(0, 0, -1), d: -box.z1, e: 0.4, mu: 0.1 },
  ];
  const c = new THREE.Vector3(), r = new THREE.Vector3(), vc = new THREE.Vector3(), t = new THREE.Vector3(), rn = new THREE.Vector3(), J = new THREE.Vector3(), dq = new THREE.Quaternion();
  const frames = [], hits = [];
  let still = 0, lastHit = -1, inBox = false;
  for (let i = 0; i < 240 * 5; i++) {
    v.y -= G * DT;
    p.addScaledVector(v, DT);
    const wl = w.length();
    if (wl > 1e-5) q.premultiply(dq.setFromAxisAngle(t.copy(w).divideScalar(wl), wl * DT)).normalize();
    if (p.z < box.z1 - H * 1.5) inBox = true;       // the front wall only exists once the die is inside
    let hit = 0;
    for (let k = 0; k < planes.length; k++) {
      if (k === 4 && !inBox) continue;
      const pl = planes[k];
      let deep = 0;
      for (const c0 of CORNERS) {
        r.copy(c0).applyQuaternion(q);
        const pen = pl.d - c.copy(r).add(p).dot(pl.n);
        if (pen <= 0) continue;
        deep = Math.max(deep, pen);
        vc.crossVectors(w, r).add(v);
        const vn = vc.dot(pl.n);
        if (vn >= 0) continue;
        rn.crossVectors(r, pl.n);
        const jn = (-(1 + (vn < -1.2 ? pl.e : 0)) * vn) / (1 + rn.lengthSq() * INV_I);
        t.copy(vc).addScaledVector(pl.n, -vn);
        const vt = t.length();
        J.copy(pl.n).multiplyScalar(jn);
        if (vt > 1e-4) { t.divideScalar(vt); rn.crossVectors(r, t); J.addScaledVector(t, -Math.min(pl.mu * jn, vt / (1 + rn.lengthSq() * INV_I))); }
        v.add(J);
        w.addScaledVector(rn.crossVectors(r, J), INV_I);
        hit = Math.max(hit, -vn);
      }
      if (deep) p.addScaledVector(pl.n, deep * 0.6);
    }
    w.multiplyScalar(0.9985);
    if (hit > 1.4 && i - lastHit > 12) { hits.push({ t: i * DT, power: Math.min(1, hit / 13), p: p.clone() }); lastHit = i; }
    if (i % 2 === 0) frames.push([p.x, p.y, p.z, q.x, q.y, q.z, q.w]);
    still = v.lengthSq() < 0.05 && w.lengthSq() < 0.12 ? still + 1 : 0;
    if (still > 14) break;
    if (!force && i > 240 * 1.75) return null; // too long to watch: throw again
  }
  // Which of the die's own axes ended up on top?
  let best = -1, up = null;
  for (const a of AXES) { const d = t.copy(a).applyQuaternion(q).dot(UP); if (d > best) { best = d; up = a; } }
  if (best < 0.985 && !force) return null;
  const flat = new THREE.Quaternion().setFromUnitVectors(t.copy(up).applyQuaternion(q), UP).multiply(q);
  const last = frames[frames.length - 1];
  for (let i = 1; i <= 10; i++) {
    const k = i / 10, qq = q.clone().slerp(flat, k);
    frames.push([p.x, last[1] + (box.y + H - last[1]) * k, p.z, qq.x, qq.y, qq.z, qq.w]);
  }
  return { frames, hits, up: up.clone(), rate: 120, time: frames.length / 120 };
}

// BoxGeometry face order is +x -x +y -y +z -z. Opposite faces add to seven.
export const FACE = [3, 4, 1, 6, 2, 5];
const NORMALS = AXES;
// How to turn the die inside its own frame so that `n` is the side that ends up on top.
export function dieTurn(n, up, quarter = Math.floor(Math.random() * 4)) {
  return new THREE.Quaternion().setFromAxisAngle(up, (quarter * Math.PI) / 2).multiply(new THREE.Quaternion().setFromUnitVectors(NORMALS[FACE.indexOf(n)], up));
}
// Which number is facing up, given the group's and the inner turn's rotations.
export function topFace(outer, inner) {
  let best = -2, n = 0; NORMALS.forEach((a, i) => { const d = a.clone().applyQuaternion(inner).applyQuaternion(outer).y; if (d > best) { best = d; n = FACE[i]; } }); return n;
}
