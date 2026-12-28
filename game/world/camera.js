// Camera director. Every moment has a framing; the camera glides between them on critically damped
// springs, with kicks, shake and slow pushes added on top. With reduced motion it cuts instead.
import * as THREE from 'three';
import { V, clamp, lerp, smooth, deg, damp, PZ, RISE, TH, SHELF_Y, SHELF_Z, tilePos, groundAt } from './common.js';

export function createCamera(ctx) {
  // The lobby is shot on a wider lens, so the whole name, the board and the sky fit in half a portrait screen.
  const LENS = 33, WIDE = 46, LOBBY = 21.5, camera = new THREE.PerspectiveCamera(LENS, 1, 0.5, 260); let lens = LENS;
  const cam = { p: V(0, 4, 20), t: V(0, 1, 0), gp: V(0, 4, 20), gt: V(0, 1, 0), vp: V(), vt: V(), time: 0.5, yaw: 0, pitch: 0, peek: 0, trauma: 0, k: V(), kv: V(), push: 0, pushV: 0, pushTo: 0 };
  let shot = null, safe = { top: 70, bottom: 120 }, calm = false, W = 1, H = 1, time = 0, free = null, cut = false, shift = 0, shiftTo = 0, since = 0, tense = 0, tenseTo = 0, dodge = 0, brisk = 0, swift = 0.12;
  const d = V(), f = V(), r = V(), u = V(), q = V(), t = V(), look = V(), UP = V(0, 1, 0), sway = () => (calm ? 0 : 1);

  // Finds the closest camera for which every point is inside the part of the screen the interface leaves
  // free. Writes the answer to `out`. `align` slides the subject up (-1) or down (+1) in spare room.
  // A panel that leaves less than LEAST pixels (the cup editor on a very small phone) covers the foot of the picture instead: fitted into
  // what is left, the camera stood so far off that the table drowned in haze and the ground ran out. At the win the name comes first: it may get smaller.
  const LEAST = 130;
  const pts = Array.from({ length: 8 }, () => V()); let np = 0; const pt = (x, y, z) => { pts[np++].set(x, y, z); };
  function fit(list, pitch, yaw, sideK = 0.95, align = 0, n = list.length, op = V(), ot = V()) {
    d.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)); f.copy(d).negate(); r.crossVectors(f, UP).normalize(); u.crossVectors(r, f);
    const tv = Math.tan((lens * deg) / 2), th = tv * camera.aspect * (shot?.name === 'win' ? 1 - (2 * shiftTo) / W : 1), /* beside a panel the whole name has to fit into what is left */ yb = -1 + (2 * Math.min(safe.bottom, Math.max(0, H - safe.top - (shot?.name === 'win' ? 100 : LEAST)))) / H, yt = Math.max(yb + 0.25, 1 - (2 * safe.top) / H); t.set(0, 0, 0); for (let i = 0; i < n; i++) t.add(list[i]); t.divideScalar(n); let D = 16;
    for (let i = 0; i < 24; i++) {
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9; for (let j = 0; j < n; j++) { q.copy(list[j]).sub(t).addScaledVector(d, -D); const z = Math.max(0.5, q.dot(f)), x = q.dot(r) / z / th, y = q.dot(u) / z / tv; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const room = Math.max(0, (yt - yb - (y1 - y0)) / 2) * align; t.addScaledVector(r, ((x0 + x1) / 2) * D * th).addScaledVector(u, ((y0 + y1) / 2 - (yb + yt) / 2 - room) * D * tv); D = clamp(D * Math.max((x1 - x0) / (2 * sideK), (y1 - y0) / (yt - yb)) ** 0.85, 3, 90);
    }
    ot.copy(t); op.copy(t).addScaledVector(d, D); return { p: op, t: ot };
  }
  const aim = (pitch, yaw, side, align) => fit(pts, pitch, yaw, side, align, np, cam.gp, cam.gt);
  const subject = () => { const c = ctx.cups.get(shot.id); if (!c) return null; tilePos(c.tile, look); return c; };

  const SHOTS = {
    // High enough to look down onto the tiles, so the first screen shows what the board is. The words on the giant cup clear the tag at the top.
    lobby() { pt(-3.7, 0, 5.7); pt(3.7, 0, 5.7); pt(0, 7.3, -10.2); pt(0, -0.3, 8.7); aim((LOBBY + cam.pitch * 8) * deg, Math.sin(time * 0.25) * 0.05 + cam.yaw, 0.97, -0.9); },
    board() { pt(-3.35, 0, 1.2); pt(3.35, 0, 1.2); pt(-3.1, SHELF_Y + 1.5, SHELF_Z); pt(3.1, SHELF_Y + 1.5, SHELF_Z); aim((49 + cam.pitch * 20) * deg, Math.sin(time * 0.21) * 0.014 + cam.yaw, 0.985, 0); },
    // Starts on the whole tray, leans after the die and closes in a little as it settles: never so far that a side of the tray or a column of tiles is cut. At rest the tray sits lower in the picture: the cup that threw clears the bar at the top and less bare table shows below.
    dice() { const z = ctx.diePos, on = z && !calm ? 1 : 0, k = on * (ctx.dieK || 0), x = on * clamp(z?.x || 0, -2.2, 2.2), w = lerp(2.98, 2.88, k * k * on), mx = clamp(x * 0.05, -0.08, 0.08), mz = on * clamp((z?.z ?? 3) - 3, -1.4, 1.4) * 0.26 * k; pt(-w + mx, 0, lerp(5.1, 4.5, k * on) + mz); pt(w + mx, 0, lerp(5.1, 4.5, k * on) + mz); pt(-w + mx, 0.6, lerp(0.6, 1.5, k * on) + mz); pt(w + mx, 1.2, lerp(0.6, 1.5, k * on) + mz); aim((52 + 5 * k * on) * deg, mx * 0.3 + cam.yaw, 0.96, calm ? -0.8 : lerp(-0.35, -0.83, k * k * on)); },
    // Never half a tile beside the cup and never half a name. From the third row up that is the whole row with the whole name
    // above it. On the first two the name is right out of the picture, and four tiles of the row fit, with the way ahead on the longer side.
    cup() {
      const c = subject(); if (!c) return;
      // Going back down the board: both rows from edge to edge with a cup's width to spare, held still from before it tips over
      // until it has landed, so the turn at the end of a row never happens at the edge of the picture.
      const m = ctx.slide; if (m?.id === c.id) { tilePos(m.from, q); const x = q.x, y = q.y, z = q.z; tilePos(m.to, q); pt(-3.3, q.y, q.z + 0.3); pt(3.3, q.y, q.z + 0.3); pt((x + q.x) / 2, q.y - 0.4, q.z + 1.1); pt(-3.1, y + 1.4, z - 0.9); pt(3.1, y + 1.4, z - 0.9); aim(41 * deg, cam.yaw, 0.985, -0.35); return; }
      const row = Math.floor(c.tile / 5), high = row > 1, o = c.root.position, side = Math.abs(look.x) < 0.1 ? (row % 2 ? -1 : 1) : Math.sign(look.x), x = (high ? side * 0.04 : side * 0.58) + (ctx.lean || 0) * 0.7, half = high ? 2.96 : 2.62, y = c.busy ? look.y : o.y, z = o.z;
      if (high) { pt(-3.0, y - 0.55, z + 1.75); pt(3.0, y - 0.55, z + 1.75); } pt(x - half, y - 0.4, z + (high ? 0.5 : 0.75)); pt(x + half, y - 0.4, z + (high ? 0.5 : 0.75)); pt(x, y - 0.4, z + 1.5); if (high) { pt(-3.3, SHELF_Y + 1.55, SHELF_Z); pt(3.3, SHELF_Y + 1.55, SHELF_Z); } else { pt(x, y + 1.9, z - 2.4); pt(x, y + 1.6, z); }
      aim(((high ? 41 : row ? 51.5 : 45) + cam.pitch * 20) * deg, (high ? side * 0.035 : clamp(Math.atan2(x, z - SHELF_Z), -0.14, 0.14)) + Math.sin(time * 0.19) * 0.012 + cam.yaw, high ? 0.965 : 0.985, high ? -0.4 : -0.7); // low enough for the words on the giant cup to clear the bar at the top
      // Where the top of the tape would cut through a row of tiles, the picture moves down until that row is behind it and the tape meets a riser.
      if (high) { const tv = Math.tan((lens * deg) / 2), L = (-1 + (2 * (safe.bottom - 36)) / H) * tv, over = (py, pz) => { q.set(0, py, pz).sub(cam.gp); return q.dot(u) - L * q.dot(f); };
        for (let j = 0; j < row; j++) { const back = over((j + 1) * RISE + TH, -j * PZ - 0.5); if (back > 0 && over((j + 1) * RISE, 0.54 - j * PZ) < 0) { cam.gp.addScaledVector(u, back); cam.gt.addScaledVector(u, back); break; } } }
    },
    close() { const c = subject(); if (!c) return; const o = c.root.position, m = ctx.lean || 0, x = clamp(o.x, -2.4, 2.4) + m * 0.2, half = 1.3 + Math.abs(m) * 0.2, y = look.y, z = o.z; pt(x - half, y - 0.25, z + 0.6); pt(x + half, y - 0.25, z + 0.6); pt(x, y + (m ? 2.35 : 1.95), z); aim((23 + (ctx.pour || 0) * 13 + cam.pitch * 20) * deg, x * -0.1 + dodge + Math.sin(time * 0.3) * 0.02 + cam.yaw, 0.95, -0.2); },
    // Two cups about to trade places: both tiles, with air above for the higher one. It depends on nothing that moves, so
    // the distance holds still from take-off to landing.
    pair() { let x0 = 9, x1 = -9, lo = null, hi = null; for (const id of shot.id) { const c = ctx.cups.get(id); if (!c) return; tilePos(c.tile, q); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); if (!lo || q.z > lo.z) lo = q.clone(); if (!hi || q.z < hi.z) hi = q.clone(); } const x = clamp((x0 + x1) / 2, -1.2, 1.2), w = Math.max(2.3, (x1 - x0) / 2 + 1.25); pt(x - w, lo.y - 0.3, lo.z + 0.9); pt(x + w, lo.y - 0.3, lo.z + 0.9); pt(x - w, hi.y + 1.3, hi.z); pt(x + w, hi.y + 1.3, hi.z); pt((lo.x + hi.x) / 2, (lo.y + hi.y) / 2 + 3.3, (lo.z + hi.z) / 2 + 0.6); aim(43 * deg, x * -0.05 + cam.yaw, 0.96, -0.2); },
    // Everyone's cups in the air, seen from well above, so you look into the drinks and see every lip meet.
    toast() { const o = ctx.toast, R = (ctx.toastR || 1) + 0.3; pt(o.x - R, o.y, o.z + R); pt(o.x + R, o.y, o.z + R); pt(o.x - R, o.y + 1.7, o.z); pt(o.x + R, o.y + 1.7, o.z); pt(o.x, o.y - 0.8, o.z); aim(54 * deg, Math.sin(time * 0.3) * 0.03 + cam.yaw, 0.86, -0.1); },
    // Swings round and pulls back while the winner lands, then drifts. It ends on the whole name with the winner on its
    // last letter, taken from the left: the giant cup stands whole behind the name and open sky is left behind the winner.
    // It stays tight on the leap, a little ahead of the cup so it never runs out of the picture, and only opens up to the whole name once the winner is down.
    win() { const k = calm ? 1 : 1 - Math.exp(-since * 1.15), z = calm ? 1 : 1 - Math.exp(-Math.max(0, since - 0.95) * 1.5), o = ctx.podium, yaw = lerp(-0.75, -0.24, k) + Math.sin(time * 0.3) * 0.03 * k * sway(), top = o.y + 2.13 + 2.55 * (ctx.cups.get(shot.id)?.g.userData.tall || 0) + 0.55; pt(lerp(1.6, -3.8, z), SHELF_Y - 0.16, SHELF_Z + 0.5); pt(lerp(5, 3.42, z), SHELF_Y - 0.16, SHELF_Z + 0.5); pt(o.x - 0.8, top, o.z); pt(o.x + 1.28, top, o.z); aim(lerp(20, 7, k) * deg, yaw + cam.yaw, 0.985, -0.6);
      // The panel must not cut through the first row of tiles, seen from the edge there: its top meets the bare riser just under the bulbs. `e` is the height on that riser behind the panel's edge.
      q.copy(f).addScaledVector(u, (-1 + (2 * (safe.bottom - 10)) / H) * Math.tan((lens * deg) / 2)); const e = cam.gp.y + (q.y * (SHELF_Z + 0.77 - cam.gp.z)) / q.z, up = Math.max(0, SHELF_Y - 0.25 - e) * smooth(SHELF_Y - 0.95, SHELF_Y - 0.7, e) * z; cam.gp.y += up; cam.gt.y += up; },
  };
  // For the close-up: the smallest turn that keeps other cups from standing in front of the drinker.
  function clearView(id) {
    const me = ctx.cups.get(id); if (!me) return 0; tilePos(me.tile, look); let best = 0, low = 1e9; const m = ctx.lean; /* with a can beside the cup it is always taken from the can's side, looking in over the board */ for (const a of m ? [m * 0.3, m * 0.42, m * 0.2] : [0.12, -0.12, 0.3, -0.3, 0.46, -0.46]) { let s = Math.abs(a) * 0.5; const yaw = clamp(look.x, -2.4, 2.4) * -0.1 + a, dx = Math.sin(yaw), dz = Math.cos(yaw); for (const o of ctx.cups.values()) { if (o === me) continue; tilePos(o.tile, q); const x = (o.tile === me.tile ? o.root.position.x : q.x) - me.root.position.x, z = (o.tile === me.tile ? o.root.position.z : q.z) - me.root.position.z, along = x * dx + z * dz, off = Math.abs(x * dz - z * dx); if (along > 0.1 && along < 3) s += clamp(1 - off / 0.62) * (along < 1.6 ? 2 : 0.7); } if (s < low) { low = s; best = a; } } return best;
  }
  function goal() { if (free) { cam.gp.copy(free.p); cam.gt.copy(free.t); return; } if (!shot) return; np = 0; lens = shot.name === 'lobby' ? WIDE : LENS; SHOTS[shot.name](); }
  function zoom(v) { if (Math.abs(v - camera.fov) < 1e-3) return; camera.fov = v; camera.updateProjectionMatrix(); cam.onLens?.(); }
  function snap() { goal(); cam.p.copy(cam.gp); cam.t.copy(cam.gt); zoom(lens); cam.vp.set(0, 0, 0); cam.vt.set(0, 0, 0); }
  // Slides the picture sideways by this many pixels without squeezing it, so it stays centred in what a panel at the side leaves free.
  function slide(v) { shift = v; if (v) camera.setViewOffset(W, H, v, 0, W, H); else if (camera.view) camera.clearViewOffset(); }
  return {
    camera, cam, fit, get shift() { return shiftTo; }, setShift(v, now) { shiftTo = v; if ((now || calm) && v !== shift) slide(v); }, get shot() { return shot; }, get high() { return H; }, /* the part of the picture a panel at the bottom hides for certain: without its round corners */ get covered() { return Math.max(0, safe.bottom - 40) / H; }, get free() { return !!free; }, get since() { return since; }, get focus() { return cam.p.distanceTo(cam.t) * (1 - cam.push); }, get calm() { return calm; },
    look(name, id, s = 0.42) { const same = shot && shot.name === name && shot.id === id; if (name === 'close') dodge = clearView(id); if (!same || name === 'win') since = 0; shot = { name, id }; cam.time = s; cam.pitch = 0; cam.yaw = 0; cam.pushTo = 0; if (calm && !same) cut = true; },
    setSafe(top, bottom) { if (Math.abs(bottom - safe.bottom) > 20) { brisk = 0.9; swift = bottom > safe.bottom ? 0.12 : 0.17; } safe.top = top; safe.bottom = bottom; }, setCalm(v) { calm = v; if (v) { cam.trauma = 0; cam.k.set(0, 0, 0); cam.kv.set(0, 0, 0); cam.push = cam.pushV = cam.pushTo = 0; } }, setFree(v) { free = v; },
    shake(k) { if (!calm && k > 0.05) cam.trauma = Math.min(1, cam.trauma + k); }, kick(x, y, z) { if (!calm) cam.kv.add(q.set(x, y, z).multiplyScalar(30)); }, push(k) { if (!calm) cam.pushTo = k; }, tense(k) { tenseTo = k; },
    peek(dx, dy) { cam.yaw = clamp(cam.yaw - dx * 0.006, -0.7, 0.7); cam.pitch = clamp(cam.pitch + dy * 0.004, -0.55, 0.9); cam.peek = 2.4; },
    size(w, h) { W = w; H = h; camera.aspect = w / h; slide(shift); camera.updateProjectionMatrix(); }, snap,
    step(dt, now) {
      time = calm ? 0 : now; since += dt; if (shift !== shiftTo) slide(Math.abs(shiftTo - shift) < 0.5 ? shiftTo : shift + (shiftTo - shift) * (1 - Math.exp(-dt * 9))); if (cam.peek > 0) cam.peek -= dt; else { cam.yaw *= Math.exp(-dt * 2.4); cam.pitch *= Math.exp(-dt * 2.4); }
      if (cut) { cut = false; snap(); } else { goal(); const st = shot?.name === 'win' ? (since > 1.1 && brisk > 0 ? swift : lerp(cam.time, 0.42, clamp(since - 1.1))) : cam.time; /* a panel that changes size takes the picture along */ brisk -= dt; damp(cam.p, cam.gp, cam.vp, st, dt); damp(cam.t, cam.gt, cam.vt, st, dt); zoom(Math.abs(lens - camera.fov) < 0.02 ? lens : camera.fov + (lens - camera.fov) * (1 - Math.exp(-dt * 3.2 / st))); }
      tense += (tenseTo * (shot?.name === 'cup' ? 0.06 : 0) * sway() - tense) * (1 - Math.exp(-dt * 1.6));
      for (let n = Math.max(1, Math.ceil(dt * 120)), h = dt / n; n--;) { cam.kv.addScaledVector(cam.k, -200 * h).multiplyScalar(Math.exp(-17 * h)); cam.k.addScaledVector(cam.kv, h); cam.pushV += ((cam.pushTo - cam.push) * 70 - cam.pushV * 16.7) * h; cam.push += cam.pushV * h; } cam.k.clampLength(0, 0.35);
      cam.trauma = Math.max(0, cam.trauma - dt * 1.5); const k = cam.trauma ** 2, w = now * 30;
      camera.position.lerpVectors(cam.p, cam.t, cam.push + tense).add(cam.k).add(q.set(Math.sin(w * 1.7) + Math.sin(w * 0.9 + 1) * 0.5, Math.sin(w * 2.3) + Math.sin(w * 1.3 + 2) * 0.5, 0).multiplyScalar(k * 0.22));
      // Never inside the stairs, the table or the ground, wherever a drag or a kick has taken it.
      camera.position.y = Math.max(camera.position.y, groundAt(camera.position.x, camera.position.z) + 0.9); q.copy(cam.t).add(cam.k); camera.lookAt(q); camera.rotateZ(Math.sin(w * 1.1) * k * 0.03);
    },
  };
}
