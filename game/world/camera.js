// Camera director: frames each moment, glides between them on springs, adds kick and shake.
import * as THREE from 'three';
import { V, clamp, lerp, deg, damp, SHELF_Y, SHELF_Z, tilePos } from './common.js';
export function createCamera(ctx) {
  const camera = new THREE.PerspectiveCamera(33, 1, 0.5, 260), cam = { p: V(0, 4, 20), t: V(0, 1, 0), gp: V(0, 4, 20), gt: V(0, 1, 0), vp: V(), vt: V(), time: 0.5, yaw: 0, pitch: 0, peek: 0, trauma: 0, k: V(), kv: V(), push: 0, pushTo: 0 };
  let shot = null, safe = { top: 70, bottom: 120 }, calm = false, W = 1, H = 1, time = 0, free = null; const d = V(), f = V(), r = V(), u = V(), q = V(), UP = V(0, 1, 0);
  function fit(pts, pitch, yaw, sideK = 0.95, align = 0) {
    d.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)); f.copy(d).negate(); r.crossVectors(f, UP).normalize(); u.crossVectors(r, f);
    const tv = Math.tan((camera.fov * deg) / 2), th = tv * camera.aspect, yb = -1 + (2 * safe.bottom) / H, yt = 1 - (2 * safe.top) / H, t = V(); pts.forEach((p) => t.add(p)); t.divideScalar(pts.length); let D = 16;
    for (let i = 0; i < 24; i++) { let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (const p of pts) { q.copy(p).sub(t).addScaledVector(d, -D); const z = Math.max(0.5, q.dot(f)), x = q.dot(r) / z / th, y = q.dot(u) / z / tv; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } const room = Math.max(0, (yt - yb - (y1 - y0)) / 2) * align; t.addScaledVector(r, ((x0 + x1) / 2) * D * th).addScaledVector(u, ((y0 + y1) / 2 - (yb + yt) / 2 - room) * D * tv); D = clamp(D * Math.max((x1 - x0) / (2 * sideK), (y1 - y0) / (yt - yb)) ** 0.85, 3, 90); }
    return { p: t.clone().addScaledVector(d, D), t };
  }
  const P = (x, y, z) => V(x, y, z);
  const SHOTS = {
    lobby: () => fit([P(-3.4, 0, 5.7), P(3.4, 0, 5.7), P(-3.3, 3.3, 5.7), P(3.3, 3.3, 5.7), P(0, -0.3, 8.7)], 13 * deg, Math.sin(time * 0.25) * 0.08 + cam.yaw, 0.97, -0.8),
    board: () => fit([P(-3.35, 0, 1.2), P(3.35, 0, 1.2), P(-3.1, SHELF_Y + 1.5, SHELF_Z), P(3.1, SHELF_Y + 1.5, SHELF_Z)], (44 + cam.pitch * 20) * deg, cam.yaw, 0.985),
    dice: () => { const z = ctx.diePos; const x = z ? clamp(z.x, -2, 2) * 0.12 : 0; return fit([P(-2.95 + x, 0, 5.1), P(2.95 + x, 0, 5.1), P(-2.95 + x, 0.6, 0.6), P(2.95 + x, 1.1, 0.6)], 52 * deg, x * 0.25, 0.97, -0.35); },
    cup: () => { const c = ctx.cups.get(shot.id), o = c ? c.root.position : V(), y = c ? (c.busy ? tilePos(c.tile).y : o.y) : 0, p = V(clamp(o.x, -1.5, 1.5), y, o.z); return fit([p.clone().add(P(-2.3, -0.4, 1.5)), p.clone().add(P(2.3, -0.4, 1.5)), p.clone().add(P(0, 1.9, -2.4)), p.clone().add(P(0, 1.6, 0))], (33 + cam.pitch * 20) * deg, p.x * -0.08 + cam.yaw, 0.97, -0.7); },
    close: () => { const c = ctx.cups.get(shot.id), o = c ? c.root.position : V(); const p = V(clamp(o.x, -2, 2), tilePos(c?.tile || 0).y, o.z); return fit([p.clone().add(P(-1.25, -0.2, 0.6)), p.clone().add(P(1.25, -0.2, 0.6)), p.clone().add(P(0, 1.7, 0))], 21 * deg, p.x * -0.1 + 0.12 + cam.yaw, 0.95, -0.2); },
    win: () => fit([P(-3.5, SHELF_Y - 1.3, SHELF_Z + 1), P(3.5, SHELF_Y - 1.3, SHELF_Z + 1), P(-2.7, 8.6, -12), P(2.7, 8.6, -12)], 6 * deg, Math.sin(time * 0.3) * 0.17 + cam.yaw, 0.97),
  };
  function goal() { if (free) { cam.gp.copy(free.p); cam.gt.copy(free.t); return; } if (!shot) return; const g = SHOTS[shot.name](); cam.gp.copy(g.p); cam.gt.copy(g.t); }
  return {
    camera, cam, fit, get shot() { return shot; }, get focus() { return cam.p.distanceTo(cam.t); },
    look(name, id, t = 0.42) { shot = { name, id }; cam.time = calm ? Math.min(t, 0.3) : t; cam.pitch = 0; cam.yaw = 0; cam.pushTo = 0; }, setSafe(top, bottom) { safe = { top, bottom }; }, setCalm(v) { calm = v; }, setFree(v) { free = v; },
    shake(k) { if (!calm && k > 0.05) cam.trauma = Math.min(1, cam.trauma + k); }, kick(x, y, z) { if (!calm) cam.kv.add(q.set(x, y, z).multiplyScalar(30)); }, push(k) { if (!calm) cam.pushTo = k; },
    peek(dx, dy) { cam.yaw = clamp(cam.yaw - dx * 0.006, -0.7, 0.7); cam.pitch = clamp(cam.pitch + dy * 0.004, -0.55, 0.9); cam.peek = 2.4; },
    size(w, h) { W = w; H = h; camera.aspect = w / h; camera.updateProjectionMatrix(); }, snap() { goal(); cam.p.copy(cam.gp); cam.t.copy(cam.gt); cam.vp.set(0, 0, 0); cam.vt.set(0, 0, 0); },
    step(dt, now) {
      time = calm ? 0 : now; if (cam.peek > 0) cam.peek -= dt; else { cam.yaw *= Math.exp(-dt * 2.4); cam.pitch *= Math.exp(-dt * 2.4); }
      goal(); damp(cam.p, cam.gp, cam.vp, cam.time, dt); damp(cam.t, cam.gt, cam.vt, cam.time, dt); cam.push += (cam.pushTo - cam.push) * (1 - Math.exp(-dt * 7));
      for (let n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; n--;) { cam.kv.addScaledVector(cam.k, -200 * h).multiplyScalar(Math.exp(-17 * h)); cam.k.addScaledVector(cam.kv, h); } cam.k.clampLength(0, 0.35);
      cam.trauma = Math.max(0, cam.trauma - dt * 1.5); const k = cam.trauma ** 2, t = now * 30;
      camera.position.lerpVectors(cam.p, cam.t, cam.push).add(cam.k).add(q.set(Math.sin(t * 1.7), Math.sin(t * 2.3), 0).multiplyScalar(k * 0.3)); q.copy(cam.t).add(cam.k); camera.lookAt(q); camera.rotateZ(Math.sin(t * 1.1) * k * 0.03);
    },
  };
}
