// Camera director. Every moment has a framing; the camera glides between them on critically damped
// springs, with kicks, shake and slow pushes added on top. With reduced motion it cuts instead.
import * as THREE from 'three';
import { V, clamp, lerp, deg, damp, SHELF_Y, SHELF_Z, tilePos, groundAt } from './common.js';

export function createCamera(ctx) {
  const camera = new THREE.PerspectiveCamera(33, 1, 0.5, 260);
  const cam = { p: V(0, 4, 20), t: V(0, 1, 0), gp: V(0, 4, 20), gt: V(0, 1, 0), vp: V(), vt: V(), time: 0.5, yaw: 0, pitch: 0, peek: 0, trauma: 0, k: V(), kv: V(), push: 0, pushV: 0, pushTo: 0 };
  let shot = null, safe = { top: 70, bottom: 120 }, calm = false, W = 1, H = 1, time = 0, free = null, cut = false, since = 0, tense = 0, tenseTo = 0, dodge = 0;
  const d = V(), f = V(), r = V(), u = V(), q = V(), t = V(), look = V(), UP = V(0, 1, 0), sway = () => (calm ? 0 : 1);

  // Finds the closest camera for which every point is inside the part of the screen the interface leaves
  // free. Writes the answer to `out`. `align` slides the subject up (-1) or down (+1) in spare room.
  const pts = Array.from({ length: 6 }, () => V()); let np = 0; const pt = (x, y, z) => { pts[np++].set(x, y, z); };
  function fit(list, pitch, yaw, sideK = 0.95, align = 0, n = list.length, op = V(), ot = V()) {
    d.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)); f.copy(d).negate(); r.crossVectors(f, UP).normalize(); u.crossVectors(r, f);
    const tv = Math.tan((camera.fov * deg) / 2), th = tv * camera.aspect, yb = -1 + (2 * safe.bottom) / H, yt = Math.max(yb + 0.25, 1 - (2 * safe.top) / H); t.set(0, 0, 0); for (let i = 0; i < n; i++) t.add(list[i]); t.divideScalar(n); let D = 16;
    for (let i = 0; i < 24; i++) {
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (let j = 0; j < n; j++) { q.copy(list[j]).sub(t).addScaledVector(d, -D); const z = Math.max(0.5, q.dot(f)), x = q.dot(r) / z / th, y = q.dot(u) / z / tv; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const room = Math.max(0, (yt - yb - (y1 - y0)) / 2) * align; t.addScaledVector(r, ((x0 + x1) / 2) * D * th).addScaledVector(u, ((y0 + y1) / 2 - (yb + yt) / 2 - room) * D * tv); D = clamp(D * Math.max((x1 - x0) / (2 * sideK), (y1 - y0) / (yt - yb)) ** 0.85, 3, 90);
    }
    ot.copy(t); op.copy(t).addScaledVector(d, D); return { p: op, t: ot };
  }
  const aim = (pitch, yaw, side, align) => fit(pts, pitch, yaw, side, align, np, cam.gp, cam.gt);
  const subject = () => { const c = ctx.cups.get(shot.id); if (!c) return null; tilePos(c.tile, look); return c; };

  const SHOTS = {
    lobby() { pt(-3.4, 0, 5.7); pt(3.4, 0, 5.7); pt(-3.3, 3.3, 5.7); pt(3.3, 3.3, 5.7); pt(0, -0.3, 8.7); aim(13 * deg, Math.sin(time * 0.25) * 0.08 + cam.yaw, 0.97, -0.8); },
    board() { pt(-3.35, 0, 1.2); pt(3.35, 0, 1.2); pt(-3.1, SHELF_Y + 1.5, SHELF_Z); pt(3.1, SHELF_Y + 1.5, SHELF_Z); aim((44 + cam.pitch * 20) * deg, Math.sin(time * 0.21) * 0.014 + cam.yaw, 0.985, 0); },
    // Starts on the whole tray, follows the die across it, and closes in as it settles.
    dice() { const z = ctx.diePos, on = z && !calm ? 1 : 0, k = on * (ctx.dieK || 0), x = on * clamp(z?.x || 0, -2.2, 2.2), w = lerp(2.95, 2.0, k * k * on), mx = clamp(x * (0.2 + 0.55 * k), -1.1, 1.1), mz = on * clamp((z?.z ?? 3) - 3, -1.4, 1.4) * 0.45 * k; pt(-w + mx, 0, lerp(5.1, 4.5, k * on) + mz); pt(w + mx, 0, lerp(5.1, 4.5, k * on) + mz); pt(-w + mx, 0.6, lerp(0.6, 1.5, k * on) + mz); pt(w + mx, 1.2, lerp(0.6, 1.5, k * on) + mz); aim((52 + 5 * k * on) * deg, mx * 0.09 + cam.yaw, 0.97, -0.35); },
    cup() { const c = subject(); if (!c) return; const o = c.root.position, x = clamp(lerp(o.x, look.x, c.busy ? 0.35 : 0), -1.5, 1.5), y = c.busy ? look.y : o.y, z = o.z; pt(x - 2.3, y - 0.4, z + 1.5); pt(x + 2.3, y - 0.4, z + 1.5); pt(x, y + 1.9, z - 2.4); pt(x, y + 1.6, z); aim((33 + cam.pitch * 20) * deg, x * -0.08 + Math.sin(time * 0.19) * 0.022 + cam.yaw, 0.97, -0.7); },
    close() { const c = subject(); if (!c) return; const o = c.root.position, x = clamp(o.x, -2.4, 2.4), y = look.y, z = o.z; pt(x - 1.3, y - 0.25, z + 0.6); pt(x + 1.3, y - 0.25, z + 0.6); pt(x, y + 1.95, z); aim((23 + cam.pitch * 20) * deg, x * -0.1 + dodge + Math.sin(time * 0.3) * 0.02 + cam.yaw, 0.95, -0.2); },
    // Everyone's cups in the air, seen from just above so you look into the drinks.
    toast() { const o = ctx.toast, R = (ctx.toastR || 1) + 0.3; pt(o.x - R, o.y, o.z + R); pt(o.x + R, o.y, o.z + R); pt(o.x - R, o.y + 1.7, o.z); pt(o.x + R, o.y + 1.7, o.z); pt(o.x, o.y - 0.8, o.z); aim(38 * deg, Math.sin(time * 0.3) * 0.03 + cam.yaw, 0.86, -0.1); },
    // Swings round and rises while the winner lands, then drifts.
    win() { const k = calm ? 1 : 1 - Math.exp(-since * 1.15), z = calm ? 1 : 1 - Math.exp(-since * 0.8); pt(-3.1, SHELF_Y - 0.5, SHELF_Z + 1); pt(3.1, SHELF_Y - 0.5, SHELF_Z + 1); pt(-2.5, lerp(7, 7.9, z), -11); pt(2.5, lerp(7, 7.9, z), -11); aim(lerp(20, 6.5, k) * deg, lerp(-0.62, 0, k) + Math.sin(time * 0.3) * 0.15 * k * sway() + cam.yaw, 0.97, 0); },
  };
  // For the close-up: the smallest turn that keeps other cups from standing in front of the drinker.
  function clearView(id) {
    const me = ctx.cups.get(id); if (!me) return 0; tilePos(me.tile, look); let best = 0, low = 1e9; for (const a of [0.12, -0.12, 0.3, -0.3, 0.46, -0.46]) { let s = Math.abs(a) * 0.5; const yaw = clamp(look.x, -2.4, 2.4) * -0.1 + a, dx = Math.sin(yaw), dz = Math.cos(yaw); for (const o of ctx.cups.values()) { if (o === me) continue; tilePos(o.tile, q); const x = (o.tile === me.tile ? o.root.position.x : q.x) - me.root.position.x, z = (o.tile === me.tile ? o.root.position.z : q.z) - me.root.position.z, along = x * dx + z * dz, off = Math.abs(x * dz - z * dx); if (along > 0.1 && along < 3) s += clamp(1 - off / 0.62) * (along < 1.6 ? 2 : 0.7); } if (s < low) { low = s; best = a; } } return best;
  }
  function goal() { if (free) { cam.gp.copy(free.p); cam.gt.copy(free.t); return; } if (!shot) return; np = 0; SHOTS[shot.name](); }
  function snap() { goal(); cam.p.copy(cam.gp); cam.t.copy(cam.gt); cam.vp.set(0, 0, 0); cam.vt.set(0, 0, 0); }
  return {
    camera, cam, fit, get shot() { return shot; }, get focus() { return cam.p.distanceTo(cam.t) * (1 - cam.push); }, get calm() { return calm; },
    look(name, id, s = 0.42) { const same = shot && shot.name === name && shot.id === id; if (name === 'close') dodge = clearView(id); if (!same || name === 'win') since = 0; shot = { name, id }; cam.time = s; cam.pitch = 0; cam.yaw = 0; cam.pushTo = 0; if (calm && !same) cut = true; },
    setSafe(top, bottom) { safe.top = top; safe.bottom = bottom; }, setCalm(v) { calm = v; if (v) { cam.trauma = 0; cam.k.set(0, 0, 0); cam.kv.set(0, 0, 0); cam.push = cam.pushV = cam.pushTo = 0; } }, setFree(v) { free = v; },
    shake(k) { if (!calm && k > 0.05) cam.trauma = Math.min(1, cam.trauma + k); }, kick(x, y, z) { if (!calm) cam.kv.add(q.set(x, y, z).multiplyScalar(30)); }, push(k) { if (!calm) cam.pushTo = k; }, tense(k) { tenseTo = k; },
    peek(dx, dy) { cam.yaw = clamp(cam.yaw - dx * 0.006, -0.7, 0.7); cam.pitch = clamp(cam.pitch + dy * 0.004, -0.55, 0.9); cam.peek = 2.4; },
    size(w, h) { W = w; H = h; camera.aspect = w / h; camera.updateProjectionMatrix(); }, snap,
    step(dt, now) {
      time = calm ? 0 : now; since += dt; if (cam.peek > 0) cam.peek -= dt; else { cam.yaw *= Math.exp(-dt * 2.4); cam.pitch *= Math.exp(-dt * 2.4); }
      if (cut) { cut = false; snap(); } else { goal(); const st = shot?.name === 'win' ? lerp(cam.time, 0.42, clamp(since - 1.1)) : cam.time; damp(cam.p, cam.gp, cam.vp, st, dt); damp(cam.t, cam.gt, cam.vt, st, dt); }
      tense += (tenseTo * (shot?.name === 'cup' ? 0.06 : 0) * sway() - tense) * (1 - Math.exp(-dt * 1.6));
      for (let n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; n--;) { cam.kv.addScaledVector(cam.k, -200 * h).multiplyScalar(Math.exp(-17 * h)); cam.k.addScaledVector(cam.kv, h); cam.pushV += ((cam.pushTo - cam.push) * 70 - cam.pushV * 16.7) * h; cam.push += cam.pushV * h; } cam.k.clampLength(0, 0.35);
      cam.trauma = Math.max(0, cam.trauma - dt * 1.5); const k = cam.trauma ** 2, w = now * 30;
      camera.position.lerpVectors(cam.p, cam.t, cam.push + tense).add(cam.k).add(q.set(Math.sin(w * 1.7) + Math.sin(w * 0.9 + 1) * 0.5, Math.sin(w * 2.3) + Math.sin(w * 1.3 + 2) * 0.5, 0).multiplyScalar(k * 0.22));
      // Never inside the stairs, the table or the ground, wherever a drag or a kick has taken it.
      camera.position.y = Math.max(camera.position.y, groundAt(camera.position.x, camera.position.z) + 0.9); q.copy(cam.t).add(cam.k); camera.lookAt(q); camera.rotateZ(Math.sin(w * 1.1) * k * 0.03);
    },
  };
}
