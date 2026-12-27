// Every way a cup can move. Timings follow docs/research/game-feel.md: anticipation, action, overshoot, settle.
import * as THREE from 'three';
import * as T from '../textures.js';
import { V, clamp, lerp, ease, rand, tilePos, groundAt, SHELF_Y, SHELF_Z } from './common.js';
import { cupGeo, cupMaterial, createLiquid, liqY, liqR, CUP_H } from './cups.js';
import { forget } from './shade.js';
import { sfx, buzz } from '../audio.js';

const arc = (k) => 4 * k * (1 - k), hash = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h % 1000) / 1000; };
export function createCups(ctx) {
  const { scene, clock, stairs, fx, cam, quality } = ctx, cups = ctx.cups, geo = cupGeo(quality.seg), liquid = createLiquid(); let lobbyOn = true, calm = false, mode = 'full', leader = null, focus = null, sad = null;
  const SLOTS = { 1: [1, [[0, 0.02]]], 2: [0.8, [[-0.25, 0], [0.25, 0]]], 3: [0.7, [[-0.24, 0.18], [0.24, 0.18], [0, -0.22]]], 4: [0.68, [[-0.24, -0.23], [0.24, -0.23], [-0.24, 0.23], [0.24, 0.23]]] };
  const slotsFor = (n) => { if (SLOTS[n]) return SLOTS[n]; const cols = n <= 9 ? 3 : 4, rows = Math.ceil(n / cols), s = n <= 6 ? 0.58 : n <= 9 ? 0.5 : 0.39, dx = n <= 9 ? 0.33 : 0.25, dz = n <= 6 ? 0.42 : n <= 9 ? 0.32 : 0.25; return (SLOTS[n] = [s, Array.from({ length: n }, (_, i) => { const row = Math.floor(i / cols), w = row === rows - 1 ? n - row * cols : cols; return [((i % cols) - (w - 1) / 2) * dx, (row - (rows - 1) / 2) * dz]; })]); };
  const ghosts = [];
  function goal(c) {
    if (c.stand) return [c.stand, 1.25];
    if (lobbyOn) { const a = [...cups.values()], i = a.indexOf(c), n = a.length, per = n <= 6 ? n : Math.ceil(n / 2), r = Math.floor(i / per), inRow = Math.min(per, n - r * per), d = Math.min(0.95, 5.4 / per); return [V((i % per - (inRow - 1) / 2) * d, 0, 7.75 - r * 0.76), n <= 6 ? 1.08 : 0.84]; }
    const mates = [...cups.values()].filter((o) => o.tile === c.tile && !o.stand), [s, sl] = slotsFor(mates.length), [x, z] = sl[Math.max(0, mates.indexOf(c))], p = tilePos(c.tile); return [V(p.x + x, p.y + stairs.tiles[c.tile].off, p.z + z), s * 1.12];
  }
  function add(p, drop = true) {
    const look = ctx.style?.(p) || {}, map = T.cupPrint(p.color, p.tag || '?', look.pattern), mat = cupMaterial(map), g = new THREE.Group(), body = new THREE.Mesh(geo.all, mat), root = new THREE.Group(), pivot = new THREE.Group(); body.castShadow = body.receiveShadow = true; g.add(body);
    const liq = new THREE.Mesh(liquid.geo, liquid.mat); liq.receiveShadow = true; g.add(liq); look.dress?.(g, p); pivot.add(g); root.add(pivot); scene.add(root);
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.nameTag(p.name, p.color), transparent: true, depthTest: false, toneMapped: false, opacity: 0 })); tag.center.set(0.5, 0); tag.renderOrder = 8; tag.visible = false; scene.add(tag);
    const h = hash(p.id), c = { id: p.id, phi: h * 6.283, root, pivot, g, liq, tag, mat, tile: p.pos || 0, level: 1, want: 1, busy: false, sq: 0, sv: 0, sqT: 0, lx: 0, lz: 0, lvx: 0, lvz: 0, wx: 0, wz: 0, wvx: 0, wvz: 0, md: 0, mv: 0, mood: 0, moodT: 0, sx: 0, sz: 0, svx: 0, svz: 0, pv: V(), lp: V(), tagOn: 0, tilt: 0, yaw: -Math.PI / 4 + (h - 0.5) * 0.24, woozy: 0, wait: rand(5, 8) };
    cups.set(p.id, c); g.rotation.y = c.yaw; const [q, s] = goal(c); root.position.copy(q); root.scale.setScalar(s); c.lp.copy(q);
    if (drop) { c.busy = true; const i = cups.size; root.position.y = q.y + 5; clock.tween(0.32, (k) => { root.position.y = q.y + (1 - k) * 5; root.rotation.z = (1 - k) * 0.9; }, ease.in2).then(() => { if (!cups.has(p.id)) return; c.busy = false; root.rotation.z = 0; c.sv = -8.5; fx.dustRing(root.position, 9, 1.4, 1.2); fx.puff(root.position, 5, p.color, 2.4, 0.2); sfx.add(i); buzz('hop'); for (const o of cups.values()) if (o !== c) { const d = o.root.position.distanceTo(root.position); if (d < 2) { o.sv += 2.4 / (0.6 + d); o.wvz += (o.root.position.x > root.position.x ? -1 : 1) * 1.4 / (0.6 + d); } } }); }
    return c;
  }
  function free(c) { scene.remove(c.root, c.tag); c.g.traverse((o) => { if (o.isMesh && o.userData.own) { o.geometry.dispose(); } }); c.mat.map.dispose(); forget(c.mat); c.tag.material.map.dispose(); c.tag.material.dispose(); }
  function remove(id, now) { const c = cups.get(id); if (!c) return; cups.delete(id); c.tag.visible = false; if (now) free(c); else { ghosts.push({ c, t: 0, y: c.root.position.y, s: c.root.scale.x }); sfx.leave?.(); } }
  const settle = (c) => { c.busy = false; c.root.rotation.set(0, 0, 0); c.pivot.rotation.set(0, 0, 0); c.air = 0; };
  const nudge = (from, k = 1.2, r = 1.7) => { if (cups.size > 8) return; for (const o of cups.values()) if (o !== from && !o.busy) { const dx = o.root.position.x - from.root.position.x, dz = o.root.position.z - from.root.position.z, d = Math.hypot(dx, dz); if (d < r) { o.wvz -= (dx / (d || 1)) * k / (1 + d) * 1.6; o.wvx += (dz / (d || 1)) * k / (1 + d) * 1.6; o.sv += k * 1.3 / (1 + d); } } };
  function land(c, hard = 6.5, dust = 6) { c.sq = 0.1; c.sv = -hard; stairs.press(c.tile, hard * -0.42, hard * 0.32); stairs.tiles[c.tile].glow = Math.max(stairs.tiles[c.tile].glow, 0.4); fx.dustRing(c.root.position, dust, 0.9 + hard * 0.07, 1); nudge(c, hard / 6); if (hard > 8) fx.splash(c.root.position.clone().add(V(0, CUP_H * c.root.scale.x * c.level, 0)), Math.round((hard - 6) * 1.4), 0.42, 0.4); }
  async function travel(c, to, d, h, { spin = 0, flip = 0, air = 0.12, along = (k) => k, each } = {}) {
    const a = c.root.position.clone(), s0 = c.root.scale.x; c.busy = true; if (to !== null) c.tile = to; const [b, s1] = goal(c);
    await clock.tween(d, (k) => { const m = along(k); c.root.position.lerpVectors(a, b, m); c.root.position.y = lerp(a.y, b.y, m) + arc(k) * h; c.root.scale.setScalar(lerp(s0, s1, k)); if (!calm) { c.root.rotation.y = spin * k * Math.PI * 2; c.pivot.rotation.x = -flip * ease.io(k) * Math.PI * 2; } c.sq = (calm ? 0.5 : 1) * air * Math.abs(Math.cos(Math.PI * k)); c.sv = 0; each?.(k); }); c.root.rotation.y = 0; c.pivot.rotation.x = 0; c.busy = false;
  }
  /* ----- moves the game calls ----- */
  async function hop(id, to, step = 0, { h, t, quiet, last } = {}) {
    const c = cups.get(id); if (!c) return; if (t) { c.sv = -5; await clock.wait(0.05); await travel(c, to, t * 0.8, h, { air: 0.18, along: ease.io }); land(c, 9, 9); if (!quiet) { sfx.hop(step); buzz('hop'); } return; }
    c.sv = -4.8; const dir = tilePos(to).x - tilePos(c.tile).x; await clock.wait(0.04); stairs.press(c.tile, 1.4); c.lvz -= dir * 1.6;
    await travel(c, to, last ? 0.215 : 0.2, last ? 1.12 : 0.95, { air: last ? 0.15 : 0.12 }); land(c, last ? 9 : 6.5, last ? 10 : 5); if (last) { clock.hold?.(35); cam.kick(0, -0.06, 0); sfx.hop(step); sfx.land(); buzz('land'); } else { sfx.hop(step); buzz('hop'); }
  }
  async function drink(id, amount = 0.3) {
    const c = cups.get(id); if (!c) return; c.busy = true; const y0 = c.root.position.y, face = c.g.rotation.y; cam.push(0.05); c.sv = -4;
    await clock.tween(0.16, (k) => { c.root.position.y = y0 + k * 0.75; c.pivot.rotation.x = k * -0.18; }, ease.out); const gulps = amount > 0.7 ? 4 : amount > 0.35 ? 3 : 2, a = c.want, b = Math.max(0, c.want - amount);
    for (let i = 0; i < gulps; i++) { sfx.gulp(i); buzz('tap'); c.sv += 2.5; await clock.tween(0.16, (k) => { c.pivot.rotation.x = lerp(i ? 0.5 : -0.18, 0.5, Math.min(1, k * 2)) + Math.sin(k * Math.PI) * (0.34 + i * 0.08); c.root.position.y = y0 + 0.75 + Math.sin(k * Math.PI) * 0.07; c.level = c.want = lerp(a, b, (i + k) / gulps); }); }
    await clock.tween(0.15, (k) => { c.pivot.rotation.x = 0.5 * (1 - k); c.root.position.y = y0 + 0.75 * (1 - k); }, ease.in2); c.g.rotation.y = face; settle(c); clock.hold?.(30); land(c, 8 + gulps * 0.8, 6); fx.splash(c.root.position.clone().add(V(0, 0.6, 0.1)), 10, 0.55); sfx.splash(); buzz('land'); c.wvz += rand(1.6, 2.4) * (Math.random() < 0.5 ? -1 : 1); c.woozy = Math.min(1, c.woozy + amount * 0.25); cam.push(0);
  }
  const refill = (id) => { const c = cups.get(id); if (c && c.want < 0.98) { sfx.pour?.(); clock.tween(0.5, (k) => { c.want = Math.max(c.want, k); c.level = Math.max(c.level, k); }).then(() => { c.svx += 1.6; }); } };
  async function slideBack(id, to) {
    const c = cups.get(id); if (!c) return; c.busy = true; await clock.tween(0.08, (k) => { c.pivot.rotation.x = -0.26 * k; }, ease.out); const T5 = [0.14, 0.12, 0.105, 0.095, 0.085]; let i = 0;
    while (c.tile > to) { const a = c.root.position.clone(), from = c.tile; stairs.press(from, 1.5, 3); c.tile--; const [b] = goal(c); sfx.bonk(i); buzz('tap'); cam.kick(0, 0, 0.1); await clock.tween(T5[Math.min(4, i)], (k) => { c.root.position.lerpVectors(a, b, k); c.root.position.y = lerp(a.y, b.y, b.y < a.y ? k * k : k) + arc(k) * 0.16; if (!calm) { c.root.rotation.z = Math.sin((k + i) * Math.PI) * 0.42 * (i % 2 ? 1 : -1); c.pivot.rotation.x = -0.26 - (i + k) * 0.12; } }); c.sv = -3; stairs.press(c.tile, -2, 4); fx.dustRing(b, 4, 1, 1); fx.splash(b.clone().add(V(0, 0.6, 0)), 3, 0.5); i++; }
    settle(c); clock.hold?.(45); land(c, 9.5, 12); c.wvz += 2.6; c.mood = -0.12; c.moodT = 1.2; cam.shake(0.4); sfx.land(); buzz('back');
  }
  async function launch(id, to) {
    const c = cups.get(id); if (!c) return; sfx.charge?.(); stairs.press(c.tile, -4.5); c.sv = -11; await clock.wait(0.12); clock.hold?.(50); sfx.boost(); buzz('boost'); cam.shake(0.5); cam.kick(0, 0.15, 0); stairs.tiles[c.tile].vel = 7; stairs.tiles[c.tile].glow = 1; fx.dustRing(c.root.position, 14, 2.6, 1.6); fx.puff(c.root.position, 20, '#ffc76a', 4, 0.34, 1.6); const col = [new THREE.Color('#ff3a4e'), new THREE.Color('#fff1dc'), new THREE.Color('#3f78ff')]; let n = 0;
    await travel(c, to, 0.62, 2.7, { flip: 1, air: 0.2, along: ease.io, each: () => { for (let j = 0; j < 2; j++) fx.emit(c.root.position, fx.ball(0.5), col[n++ % 3], 0.42, 0.55, 1.2, 1.5, 1.8); } }); clock.hold?.(40); land(c, 11, 14); cam.shake(0.4); cam.kick(0, -0.1, 0); sfx.land(); buzz('land');
  }
  async function swap(a, b) {
    const A = cups.get(a), B = cups.get(b); if (!A || !B) return; for (const c of [A, B]) { c.sv = -6; c.busy = true; } sfx.swap(); await clock.wait(0.12); const ta = A.tile; A.tile = B.tile; B.tile = ta; const set = [[A, 1, new THREE.Color('#ff3a4e')], [B, -1, new THREE.Color('#3f78ff')]].map(([c, d, col]) => { const [g, s] = goal(c); return { c, d, col, p: c.root.position.clone(), g, s0: c.root.scale.x, s }; });
    await clock.tween(0.76, (_, raw) => { const k = ease.io(raw), o = Math.sin(raw * Math.PI); for (const { c, d, col, p, g, s0, s } of set) { c.root.position.lerpVectors(p, g, k); const w = raw * Math.PI * 2; c.root.position.y += o * 1.9; c.root.position.x += o * (Math.cos(w) * 0.4 + 0.75) * d; c.root.position.z += Math.sin(w) * 0.55 * d * o; if (!calm) c.root.rotation.y = k * Math.PI * 4 * d; c.root.scale.setScalar(lerp(s0, s, k)); c.sq = 0.12 * Math.abs(Math.cos(Math.PI * raw)); c.sv = 0; for (let j = 0; j < 2; j++) fx.emit(c.root.position, fx.ball(0.16), col, 0.36, 0.6, 0, 1.5, 1.7); } });
    for (const { c } of set) { settle(c); land(c, 8, 9); } clock.hold?.(50); cam.shake(0.35); sfx.land(); buzz('swap'); const up = A.tile > B.tile ? A : B, dn = up === A ? B : A; up.wvz += 2.4; up.mood = 0.06; up.moodT = 1; dn.mood = -0.08; dn.moodT = 1; await clock.wait(0.17);
  }
  async function gather() { // everyone in for a toast
    const all = [...cups.values()], mid = all.reduce((s, c) => s.add(c.root.position), V()).divideScalar(all.length || 1), from = all.map((c) => c.root.position.clone()); mid.y = Math.max(...from.map((p) => p.y)) + 1.15; mid.x *= 0.4; for (const c of all) { c.busy = true; c.sv = -5; } await clock.wait(0.1); const n = all.length, R = n < 2 ? 0 : Math.max(0.42, (n * 0.6) / 6.283);
    const spot = all.map((_, i) => { const a = (i / n) * 6.283 + 0.4; return V(mid.x + Math.cos(a) * R, mid.y, mid.z + Math.sin(a) * R * 0.8); }), tilt = all.map((_, i) => (i / n) * 6.283 + 0.4), s0 = all.map((c) => c.root.scale.x);
    const pose = (k, lean) => all.forEach((c, i) => { c.root.position.lerpVectors(from[i], spot[i], k); c.root.position.y += arc(k) * 0.5; c.root.scale.setScalar(lerp(s0[i], n > 8 ? 0.72 : 0.95, k)); c.root.rotation.z = Math.cos(tilt[i]) * lean; c.root.rotation.x = -Math.sin(tilt[i]) * lean; });
    await clock.tween(0.3, (k) => pose(k, -0.16 * k), ease.out); await clock.tween(0.1, (k) => pose(1, lerp(-0.16, 0.3, k)), ease.in2); clock.hold?.(50); sfx.cheers(); buzz('cheers'); cam.shake(0.3); fx.party(2.4); all.forEach((c) => { c.sv = 6; fx.splash(c.root.position.clone().add(V(0, 0.7, 0)), n > 8 ? 3 : 7, 0.7, 0.5); }); fx.puff(mid, 24, '#ffd98a', 3.4, 0.4, 1.6); sfx.splash();
    await clock.tween(0.34, (k) => pose(1 - k, 0.3 * (1 - k)), ease.io); all.forEach((c) => { settle(c); land(c, 7, 3); c.level = c.want = Math.max(0.15, c.want - 0.12); });
  }
  async function wobbleEdge(id) { const c = cups.get(id); if (!c) return; clock.hold?.(40); cam.kick(0, 0, -0.12); cam.shake(0.4); sfx.clonk?.(); c.busy = true; await clock.tween(0.18, (k, r) => { c.pivot.rotation.x = -Math.sin(r * Math.PI * 1.5) * 0.3; c.root.rotation.z = Math.sin(r * Math.PI * 3) * 0.12; }); settle(c); c.mood = -0.1; c.moodT = 1.4; }
  async function pushups(id) { const c = cups.get(id); if (!c) return; c.busy = true; const y = c.root.position.y; await clock.tween(0.08, (k) => { c.pivot.rotation.x = k * 1.15; c.root.position.y = y + k * 0.22; }); for (let i = 0; i < 2; i++) { sfx.rep?.(i); buzz('tap'); await clock.tween(0.2, (_, r) => { const k = Math.sin(r * Math.PI); c.pivot.rotation.x = 1.15 + k * 0.28; c.root.position.y = y + 0.22 - k * 0.14; }); fx.dustRing(c.root.position, 4, 1, 1); cam.kick(0, -0.03, 0); } await clock.tween(0.09, (k) => { c.pivot.rotation.x = 1.15 * (1 - k); c.root.position.y = y + 0.22 * (1 - k); }); settle(c); c.sv = 7; }
  const cheer = (id, k = 1) => { const c = cups.get(id); if (!c) return; if (k > 0) { c.mood = 0.07; c.moodT = 1.5; c.hopT = 0; c.hops = calm ? 0 : 1; } else { c.mood = -0.13; c.moodT = 1.3; c.droop = 1.3; } };
  /* ----- per frame ----- */
  const w = V(), look = V();
  function step(dt, real, time, camera) {
    const ids = [...cups.values()], target = ctx.watch, h = 1 / 120, n = Math.min(12, Math.ceil(dt / h - 1e-4)), hh = n ? dt / n : 0;
    for (let i = ghosts.length - 1; i >= 0; i--) { const q = ghosts[i]; q.t += real / 0.28; const k = Math.min(1, q.t); q.c.root.position.y = q.y + Math.sin(k * 2) * 0.8; q.c.root.scale.setScalar(Math.max(0.001, q.s * (1 - k * k))); q.c.root.rotation.y = k * 6.28; if (k >= 1) { free(q.c); ghosts.splice(i, 1); } }
    for (const c of ids) {
      const [g, s] = goal(c); if (!c.busy && dt > 0) { const k = 1 - Math.exp(-dt * 13); c.root.position.lerp(g, k); c.root.scale.setScalar(lerp(c.root.scale.x, s, k)); if (Math.abs(c.root.position.y - g.y) < 0.2) c.root.position.y = g.y; }
      if (c.moodT > 0) { c.moodT -= dt; if (c.moodT <= 0) { c.mood = 0; c.droop = 0; } } const cur = focus === c.id, live = calm ? 0 : 1, many = cups.size > 8 ? 0.5 : 1; let tx = 0, tz = 0;
      if (target && target !== c && !c.busy) { look.copy(target.root ? target.root.position : target).sub(c.root.position); const l = Math.hypot(look.x, look.z) || 1; tx = 0.1 * (look.z / l) * many * live; tz = -0.1 * (look.x / l) * many * live; }
      tz += live * (0.016 * Math.sin(time * 1.07 + c.phi) + 0.009 * Math.sin(time * 1.82 + 1.7 * c.phi) + 0.05 * c.woozy * Math.sin(time * 2.5 + c.phi)); if (c.droop > 0) tx += 0.16; if (leader === c.id) c.sqT = 0.02; else c.sqT = sad === c.id ? -0.025 : 0; const br = live * (cur ? 0.034 * Math.sin(time * 2.8 + c.phi) : 0.012 * Math.sin(time * 1.76 + c.phi));
      if (cur && !c.busy && !calm) { c.wait -= dt; if (c.wait < 0) { c.wait = rand(4, 7); c.hops = 1; c.hopT = 0; } } let hopY = 0; if (c.hops > 0 && !c.busy) { c.hopT = (c.hopT || 0) + dt / 0.28; if (c.hopT >= 1) { c.hops--; c.hopT = 0; c.sv = -5; stairs.press(c.tile, -1.4); } else hopY = arc(c.hopT) * 0.24; }
      w.copy(c.root.position).sub(c.lp).divideScalar(Math.max(dt, 1e-3)); if (dt === 0) w.copy(c.pv); c.lp.copy(c.root.position); const ax = clamp(w.x - c.pv.x, -14, 14), az = clamp(w.z - c.pv.z, -14, 14); c.pv.copy(w); c.svz += 0.5 * ax; c.svx -= 0.5 * az;
      for (let i = 0; i < n; i++) { c.sv += (-(c.sq - c.sqT - br - c.mood) * 330 - c.sv * 15) * hh; c.sq = clamp(c.sq + c.sv * hh, -0.36, 0.36); c.lvx += ((tx - c.lx) * 60 - c.lvx * 11) * hh; c.lx += c.lvx * hh; c.lvz += ((tz - c.lz) * 60 - c.lvz * 11) * hh; c.lz += c.lvz * hh; c.wvx += (-c.wx * 90 - c.wvx * 5) * hh; c.wx += c.wvx * hh; c.wvz += (-c.wz * 90 - c.wvz * 5) * hh; c.wz += c.wvz * hh; c.svx += (-c.sx * 169 - c.svx * 3.1) * hh; c.sx = clamp(c.sx + c.svx * hh, -0.42, 0.42); c.svz += (-c.sz * 169 - c.svz * 3.1) * hh; c.sz = clamp(c.sz + c.svz * hh, -0.42, 0.42); }
      c.g.scale.set(1 - c.sq * 0.5, 1 + c.sq, 1 - c.sq * 0.5); c.g.position.y = hopY / c.root.scale.x; c.g.rotation.set(clamp(c.lx + c.wx, -0.4, 0.4), c.yaw, clamp(c.lz + c.wz, -0.4, 0.4), 'ZXY');
      const y = liqY(c.level), rr = liqR(y) * 0.985, tx2 = c.sx - c.pivot.rotation.x * 0.55, tz2 = c.sz; c.liq.position.y = y; c.liq.scale.set(rr, 0.55, rr); c.liq.rotation.set(clamp(tx2, -0.42, 0.42), -c.yaw, clamp(tz2, -0.42, 0.42)); c.liq.visible = c.level > 0.03;
      const o = c.tag.material; o.opacity = lerp(o.opacity, c.tagOn, 1 - Math.exp(-real * 9)); c.tag.visible = o.opacity > 0.02; if (c.tag.visible) { const d = camera.position.distanceTo(c.root.position), ts = d * 0.047; c.tag.scale.set(ts * 3.55, ts, 1); c.tag.position.set(c.root.position.x, c.root.position.y + hopY + CUP_H * c.root.scale.x + 0.14 + Math.sin(time * 3) * 0.035 * live, c.root.position.z); }
    }
  }
  return {
    add, remove, goal, hop, drink, refill, slideBack, launch, swap, gather, wobbleEdge, pushups, cheer, land, travel, settle, step, liquid,
    halt() { for (const c of cups.values()) { settle(c); c.stand = null; c.hops = 0; } }, lobby(v) { lobbyOn = v; }, get inLobby() { return lobbyOn; }, calm(v) { calm = v; }, focus(id) { focus = id; const c = cups.get(id); if (c) c.wait = 6; }, ranks(a, b) { leader = a; sad = b; },
    contacts(k) { for (const c of cups.values()) { const p = c.root.position, g = c.stand ? c.stand.y : groundAt(p.x, p.z) + (Math.abs(p.x) < 3.2 && p.z < 0.625 && p.z > -8.2 ? 0.15 : 0), s = c.root.scale.x; k.add(p.x, g, p.z, 0.215 * s, Math.max(0, p.y + c.g.position.y * s - g), 1); } for (const q of ghosts) { const p = q.c.root.position; k.add(p.x, groundAt(p.x, p.z), p.z, 0.2 * q.s, Math.max(0, p.y - q.y), 1 - q.t); } },
  };
}
