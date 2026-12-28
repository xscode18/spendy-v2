// Every way a cup can move, how it behaves when nobody is touching it, and the big set pieces
// (dice roll, tile bursts, winning). Timings follow docs/research/game-feel.md section 4:
// anticipation, action, overshoot, settle, and only the first two ever hold up play.
import * as THREE from 'three';
import * as T from '../textures.js';
import { WIN } from '../board.js';
import { throwDie, dieTurn, DIE_HALF } from '../physics.js';
import { V, clamp, lerp, pull, ease, rand, tilePos, groundAt, PX, TRAY, SHELF_Y, SHELF_Z } from './common.js';
import { cupGeo, cupShade, cupMaterial, createLiquid, liqY, liqR, CUP_H } from './cups.js';
import { createBatch } from './batch.js';
import { createCan } from './fx.js';
import { createSeats } from './seats.js';
import { forget, std, U } from './shade.js';
import { sfx, buzz } from '../audio.js';

const arc = (k) => 4 * k * (1 - k), backN = (s) => (k) => 1 + (s + 1) * (k - 1) ** 3 + s * (k - 1) ** 2, sin = Math.sin, PI = Math.PI;
const hash = (s) => { let h = 7; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h % 1000) / 1000; };
const HALF = CUP_H / 2, UPY = V(0, 1, 0), X = V(1, 0, 0), Z = V(0, 0, 1), RED = '#e3203b', CREAM = '#fff1dc', BLUE = '#2f6bff';

export function createCups(ctx) {
  const { scene, clock, stairs, fx, cam, quality } = ctx, cups = ctx.cups, geo = cupGeo(quality.seg), far = cupGeo(Math.min(24, quality.seg), 'far'), liquid = createLiquid(), can = createCan(scene, fx), ghosts = [];
  // Everything a cup has except its own printed body is drawn together with the same part of the others.
  const batch = createBatch(scene), WET = batch.slot({ geometry: liquid.geo, material: liquid.mat, receiveShadow: true }, liquid.far), WALL = { s: batch.slot({ geometry: cupShade(), material: std({ side: THREE.DoubleSide }), castShadow: true }).s }; for (const m of ctx.style?.parts?.(ctx.fresh) || []) batch.adopt(new THREE.Group().add(m));
  let tagK = 0.88, lobbyOn = true, calm = false, leader = null, focus = null, sad = null, frame = 0, stretch = 0;
  const glowC = new THREE.Color(); ctx.toast = V(); const p0 = V(), p1 = V(), p2 = V(), p3 = V(), look = V(), goalP = V(), qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), qi = new THREE.Quaternion();

  /* ----- where a cup belongs ----- */
  const seats = createSeats({ scene, cups, stairs, turn: () => ctx.turn, ctx });
  // Writes the resting place into `out` and returns the resting size.
  function home(c, out) {
    if (c.stand) { if (c.sat !== null) seats.leave(c); out.copy(c.stand); return c.cheer || 2.55; }
    let i = 0, n = 0; if (lobbyOn) { for (const o of cups.values()) { if (o === c) i = n; n++; } const per = n <= 6 ? n : Math.ceil(n / 2), r = Math.floor(i / per), row = Math.min(per, n - r * per), d = Math.min(0.95, 5.4 / per); out.set(((i % per) - (row - 1) / 2) * d, 0, 8.46 - r * 0.74); return n <= 6 ? 1.17 : 0.88; }
    return seats.home(c, out);
  }
  const goal = (c) => { const v = V(), s = home(c, v); return [v, s]; };

  /* ----- coming and going ----- */
  function add(p, drop = true) {
    const style = ctx.style?.(p) || {}, map = T.cupPrint(p.color, p.tag || '?', style.pattern), mat = cupMaterial(map), g = new THREE.Group(), body = new THREE.Mesh(geo.all, mat), root = new THREE.Group(), pivot = new THREE.Group(); body.receiveShadow = true; g.add(body);
    const liq = new THREE.Object3D(); g.add(liq); style.dress?.(g, p); const parts = batch.adopt(g); pivot.add(g); root.add(pivot); scene.add(root);
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.nameTag(p.name, p.color), transparent: true, depthTest: false })); tag.center.set(0.5, 0); tag.renderOrder = 8; tag.visible = false; scene.add(tag);
    const h = hash(p.id), c = {
      id: p.id, phi: h * 2 * PI, color: p.color, trail: style.trail, root, pivot, g, body, parts, near: true, px: 0, liq, tag, mat, tile: p.pos || 0, dest: null, stand: null, busy: false, seen: 0, level: 1, want: 1, tagOn: 0, tagP: 0, tagW: 0, named: 0, hush: false, cheer: false, tip: false, spill: false, up: V(0, 1, 0),
      sq: 0, sv: 0, sqT: 0, lx: 0, lz: 0, lvx: 0, lvz: 0, wx: 0, wz: 0, wvx: 0, wvz: 0, sx: 0, sz: 0, svx: 0, svz: 0, pv: V(), lp: V(), tp: V(),
      yaw: -PI / 4 + (h - 0.5) * 0.24, turn: 0, tv: 0, turnT: 0, mood: 0, moodT: 0, droop: 0, flop: false, woozy: 0, hops: 0, hopT: 0, hopH: 0.22, hopD: 0.28, wait: rand(5, 8), fidget: rand(2, 9), shiver: 0, rain: 0, pourT: 0, pour: null,
      sat: null, slot: 0, lvl: 0, over: null, came: 0, fan: 0, pass: false, mv: 1, from: V(), // its place on a shared tile, see seats.js
    };
    cups.set(p.id, c); if (!drop && !lobbyOn) seats.reset(c.tile); g.rotation.y = c.yaw; const s = home(c, root.position); c.mv = 1; root.scale.setScalar(s); c.lp.copy(root.position); c.tp.copy(root.position); if (drop) dropIn(c, p.color); return c;
  }
  function dropIn(c, color) {
    const y = c.root.position.y, i = cups.size, away = c.root.position.clone(); c.busy = true; c.seen = frame; c.root.position.y = y + 5;
    clock.tween(0.32, (k, raw) => { c.seen = frame; away.x = lerp(away.x, home(c, goalP) && goalP.x, 0.3); c.root.position.set(away.x, y + (1 - k) * 5, goalP.z); c.pivot.rotation.z = calm ? 0 : (1 - raw) * 0.7; c.sq = calm ? 0 : 0.16 * raw; c.sv = 0; }, ease.in2).then(() => {
      if (!cups.has(c.id)) return; settle(c); c.sq = 0.1; c.sv = -9; c.wvz += rand(1, 2) * (i % 2 ? 1 : -1); fx.dustRing(c.root.position, 9, 0.9, 1); p0.copy(c.root.position).y += CUP_H * c.root.scale.x; fx.splash(p0, 9, 0.6, 0.35); fx.puff(c.root.position, 5, color, 1.8, 0.2, 1); sfx.add(i); buzz('hop');
      for (const o of cups.values()) if (o !== c && !o.busy) { const dx = o.root.position.x - c.root.position.x, d = o.root.position.distanceTo(c.root.position); if (d < 2) { o.wvz -= Math.sign(dx || 1) * 1.6 / (0.6 + d); if (!calm && !o.hops) { o.hops = 1; o.hopT = -d * 0.12; o.hopH = 0.1; o.hopD = 0.22; } } }
    });
  }
  function free(c) { scene.remove(c.root, c.tag); c.g.traverse((o) => { if (o.isMesh && o.userData.own) o.geometry.dispose(); }); c.mat.map.dispose(); forget(c.mat); c.tag.material.map.dispose(); c.tag.material.dispose(); }
  function remove(id, now) { const c = cups.get(id); if (!c) return; seats.leave(c); cups.delete(id); c.tag.visible = false; if (can.cup === c) can.clear(); if (now) free(c); else { ghosts.push({ c, t: 0, y: c.root.position.y, s: c.root.scale.x, popped: false }); sfx.leave?.(); } }
  // Someone leaves: a crouch, a spin upwards, and a pop of foam where they were. Runs outside the clock,
  // because removing a player may stop the clock.
  function stepGhosts(real) {
    for (let i = ghosts.length - 1; i >= 0; i--) { const q = ghosts[i], { root, g } = q.c; q.t += real; const a = clamp(q.t / 0.07), k = clamp((q.t - 0.07) / 0.23); g.scale.set(1 + a * 0.1 * (1 - k), 1 - a * 0.2 * (1 - k * 2), 1 + a * 0.1 * (1 - k)); root.position.y = q.y + ease.out(k) * 0.85; root.scale.setScalar(Math.max(0.001, q.s * (1 - k ** 3))); root.rotation.y = calm ? 0 : k * k * 2 * PI; if (k > 0.75 && !q.popped) { q.popped = true; p0.copy(root.position).y += 0.2; fx.puff(p0, 8, q.c.color, 2, 0.24, 1.1); fx.splash(p0, 7, 0.55, 0.4); } if (k >= 1) { free(q.c); ghosts.splice(i, 1); } }
  }

  /* ----- building blocks ----- */
  // A busy cup must be touched every frame. If its move is cut off, step() notices and sends it home.
  const hold = (list, secs) => clock.tween(secs, () => { for (const c of list) c.seen = frame; });
  // `dest` is set while a move is under way, so one that is cut off still ends on the right tile.
  function settle(c) { if (c.dest !== null) { c.tile = c.dest; c.dest = null; } c.busy = c.hush = c.pass = c.tip = false; c.root.rotation.set(0, 0, 0); c.pivot.rotation.set(0, 0, 0); c.pivot.position.set(0, 0, 0); }
  // Rotates the whole cup about its middle, so a flip looks thrown and not hinged at the base.
  function spinMid(c, q) { c.pivot.quaternion.copy(q); p2.set(0, HALF, 0).applyQuaternion(q); c.pivot.position.set(-p2.x, HALF - p2.y, -p2.z); }
  // Tips the cup over the edge of its base, on the side given by the sign of `a`.
  function tipZ(c, a) { const r = 0.2 * Math.sign(a); c.pivot.rotation.z = -a; c.pivot.position.set(r - r * Math.cos(a), Math.abs(r * sin(a)), 0); }
  const nudge = (from, k = 1.2, r = 1.7) => { if (cups.size > 8) return; for (const o of cups.values()) if (o !== from && !o.busy) { const dx = o.root.position.x - from.root.position.x, dz = o.root.position.z - from.root.position.z, d = Math.hypot(dx, dz) || 1; if (d < r) { o.wvz -= (dx / d) * k * 1.6 / (1 + d); o.wvx += (dz / d) * k * 1.6 / (1 + d); o.sv += k * 1.3 / (1 + d); } } };
  function land(c, hard = 6.5, dust = 6) {
    const m = calm ? 0.5 : 1, pos = c.root.position; c.sq = 0.1 * m; c.sv = -hard * m; stairs.press(c.tile, hard * -0.42, hard * 0.32); stairs.tiles[c.tile].glow = Math.max(stairs.tiles[c.tile].glow, 0.4); fx.dustRing(pos, dust, 0.6 + hard * 0.06, 0.75 + hard * 0.03); nudge(c, hard / 6); if (c.woozy > 0.2) c.wvz += c.woozy * rand(-3, 3);
    if (hard > 8) { p0.copy(pos).y += CUP_H * c.root.scale.x * lerp(0.6, 1, c.level); fx.splash(p0, Math.round((hard - 6) * 2.2), 0.42, 0.35); }
  }
  // One flight from here to a tile. `flip` and `spin` are whole turns; `h` is the height of the arc.
  async function travel(c, to, d, h, { spin = 0, flip = 0, air = 0.12, along = (k) => k, each } = {}) {
    const trip = (c.trip = (c.trip || 0) + 1), a = c.root.position.clone(), b = V(), s0 = c.root.scale.x, last = V().copy(a), vel = V(); c.busy = true; c.seen = frame; if (h > 1.5) c.hush = true; if (to !== null) c.tile = c.dest = to; const s1 = home(c, b), dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1, m = calm ? 0.5 : 1; let t0 = 0; if (calm) h *= 0.6;
    await clock.tween(d, (k) => {
      if (c.trip !== trip) return; c.seen = frame; home(c, b); const q = along(k), pos = c.root.position; pos.lerpVectors(a, b, q); pos.y = lerp(a.y, b.y, q) + arc(k) * h; c.root.scale.setScalar(lerp(s0, s1, k)); if (!calm) { c.root.rotation.y = spin * ease.io(k) * 2 * PI; if (flip) spinMid(c, qa.setFromAxisAngle(X, -flip * ease.io(clamp(k * 1.12 - 0.04)) * 2 * PI)); }
      const lean = calm ? 0 : Math.cos(PI * k) * Math.min(0.16, 0.05 + len * 0.05); c.lx = (dz / len) * lean; c.lz = -(dx / len) * lean; c.lvx = c.lvz = 0; c.sq = m * air * Math.abs(Math.cos(PI * k)); c.sv = 0;
      const dt = (k - t0) * d; t0 = k; if (dt > 0) { vel.copy(pos).sub(last).divideScalar(dt); if (c.trail) { p1.copy(pos); fx.trail(c.trail, p1, vel, pos.distanceTo(last), c.color); } last.copy(pos); each?.(k, vel); }
    });
    if (c.trip === trip) settle(c); // otherwise it was sent somewhere else on the way, and that flight started from where it was
  }

  /* ----- moves the game calls ----- */
  async function hop(id, to, step = 0, { h, t, quiet, last } = {}) {
    const c = cups.get(id); if (!c) return; c.trip = (c.trip || 0) + 1; c.dest = to; c.hops = 0; c.droop = 0; c.flop = false; c.pass = !last && !t;
    if (t) { c.busy = c.hush = true; c.sv = -6.5; await hold([c], 0.07); fx.dustRing(c.root.position, 6, 0.9, 1); await travel(c, to, t * 0.8, h, { air: 0.18, flip: cups.size > 8 ? 0 : 1, along: ease.io }); land(c, 9, 9); if (!quiet) { sfx.hop(step); buzz('hop'); } return; }
    // The last few tiles before Win play a touch slower, and the camera leans in.
    const near = to > c.tile && to >= WIN - 3 && !calm ? 1 : 0; if (near) cam.push(0.05 + (to - WIN + 3) * 0.035); tilePos(to, p0); tilePos(c.tile, p1); const dir = p0.x - p1.x; c.busy = true; c.sv = -4.8; c.lvz += dir * 0.9; await hold([c], 0.04); stairs.press(c.tile, 1.4);
    await travel(c, to, (last ? 0.215 : 0.2) + near * 0.03, last ? 1.32 : 0.92, { air: last ? 0.21 : 0.17 }); land(c, last ? 10.5 : 7, last ? 15 : 6); c.lvz -= dir * (last ? 1.5 : 0.8);
    if (last) { clock.hold?.(35); cam.kick(0, -0.06, 0); sfx.hop(step); sfx.land(); buzz('land'); if (near) cam.push(0); } else { sfx.hop(step); buzz('hop'); }
  }
  async function drink(id, amount = 0.3) {
    const c = cups.get(id); if (!c) return; if (can.on && can.cup === c && can.phase !== 'toss') return shotgunDrink(c, amount);
    const y0 = c.root.position.y, top = calm ? 0.45 : 0.62, gulps = amount > 0.7 ? 4 : amount > 0.35 ? 3 : 2, a = c.want, b = Math.max(0, a - amount), tilt = clamp(0.5 + (1 - b) * 0.42, 0.55, 0.95); let drips = 0; c.busy = c.hush = c.tip = true; c.hops = 0; cam.look('close', id, 0.3); cam.push(0.05); c.sv = -4;
    await clock.tween(0.16, (k) => { c.seen = frame; c.root.position.y = y0 + k * top; tipX(c, k * -0.16); }, ease.out);
    for (let i = 0; i < gulps; i++) { sfx.gulp(i); buzz('tap'); c.sv += 3.2; const from = i ? tilt * 0.82 : -0.16; await clock.tween(0.16, (k) => { c.seen = frame; const s = sin(k * PI); tipX(c, lerp(from, tilt * 0.82, Math.min(1, k * 2)) + s * tilt * 0.22); c.root.position.y = y0 + top + s * 0.06; c.level = c.want = lerp(a, b, (i + k) / gulps); if (c.spill && drips < i * 2 + (k > 0.5 ? 2 : 1)) { drips++; fx.bead(lip(c, p0), p1.set(rand(-0.12, 0.12), -0.15, rand(0.05, 0.25)), rand(0.016, 0.028), fx.drink, 0, 11); } }); }
    await clock.tween(0.15, (k) => { c.seen = frame; tipX(c, tilt * 0.82 * (1 - k)); c.root.position.y = y0 + top * (1 - k); }, ease.in2); slam(c, 8 + gulps * 0.8, amount);
  }
  // The drink stays level while the cup turns round it: it runs to the low side of the wall, up to the lip, and
  // `spill` says when it is at the lip. A cup turning over in mid-air is spinning, so there it stays put.
  const FLAT = V(), QL = new THREE.Quaternion(), BX = V(), BZ = V(), MB = new THREE.Matrix4(), LIP = 0.8, WA = 0.20005, WK = 0.089, CHORD = [-0.9, -0.7, -0.5, -0.25, 0, 0.25, 0.5, 0.7, 0.9].map((x) => [x, Math.sqrt(1 - x * x)]);
  const held = (h, s, R) => { let v = 0; for (const [x, w] of CHORD) v += w * clamp(h + s * x * R - 0.045, 0, 0.9); return v; };
  function surface(c, yaw) {
    const l = c.liq, y0 = liqY(c.level); QL.copy(c.root.quaternion).multiply(c.pivot.quaternion).multiply(c.g.quaternion).invert(); FLAT.set(-c.sz, 1, c.sx).normalize().applyQuaternion(QL); let th = Math.acos(clamp(FLAT.y, -1, 1));
    const flat = Math.hypot(FLAT.x, FLAT.z) || 1, ux = -FLAT.x / flat, uz = -FLAT.z / flat; if (c.tip) th = Math.min(th, 1.2); else th = Math.min(th, 0.42) * (1 - clamp((th - 1) / 0.8)); const s = Math.tan(th); let h = y0; c.up.set(ux, 0, uz);
    // Tipped far, less of it lies over the floor of the cup: find the height that holds the same amount.
    if (c.tip && s > 0.02) { const R = liqR(y0 * 0.6), want = held(y0, 0, R); let a = -0.6, b = 1; for (let i = 0; i < 13; i++) { h = (a + b) / 2; if (held(h, s, R) > want) b = h; else a = h; } }
    let d1 = (WA + WK * h) / (1 - WK * s), y1 = h + s * d1; c.spill = c.tip && y1 >= LIP; if (y1 > LIP) { d1 = WA + WK * LIP; h = LIP - s * d1; } const d2 = (WA + WK * h) / (1 + WK * s), e = (d1 - d2) / 2, yc = h + s * e, co = Math.cos(th), r = WA + WK * yc, across = Math.sqrt(Math.max(0.0004, r * r - e * e)) * 0.985, along = ((d1 + d2) / 2 / co) * 0.985;
    l.position.set(ux * e, yc, uz * e);
    if (c.tip) { BZ.set(ux * co, Math.sin(th), uz * co); FLAT.set(-ux * Math.sin(th), co, -uz * Math.sin(th)); BX.crossVectors(FLAT, BZ); l.quaternion.setFromRotationMatrix(MB.makeBasis(BX, FLAT, BZ)); l.scale.set(across, 0.55, along); }
    else { FLAT.set(-ux * Math.sin(th), co, -uz * Math.sin(th)); QL.setFromAxisAngle(UPY, -yaw); l.quaternion.setFromUnitVectors(UPY, FLAT).multiply(QL); const m = (across + along) / 2; l.scale.set(m, 0.55, m); }
  }
  // The lowest point of the lip, in the world: where a tipped cup drips from.
  function lip(c, out) { c.g.updateWorldMatrix(true, false); return c.g.localToWorld(out.set(c.up.x * 0.31, 0.812, c.up.z * 0.31)); }
  // Leans the cup towards the camera around its middle, the way a hand would tip it.
  function tipX(c, a) { spinMid(c, qa.setFromAxisAngle(X, a)); }
  function slam(c, hard, amount) { settle(c); clock.hold?.(30); land(c, hard, 8); sfx.splash(); sfx.land(); buzz('land'); c.wvz += rand(1.8, 2.8) * (Math.random() < 0.5 ? -1 : 1); c.woozy = Math.min(1, c.woozy + amount * 0.25); cam.push(0); cam.kick(0, -0.07, 0); }

  /* the shotgun: before the card the can drops in and bursts; after it, it empties into the cup */
  function shotgun(id) {
    const c = cups.get(id); if (!c) return; c.shiver = 0.24; c.hops = 0; c.sv = -4;
    can.start(c, () => { sfx.can(); buzz('can'); clock.hold?.(70); cam.shake(0.75); cam.kick(0, 0, -0.25); c.sv = -11; c.wvz -= 3.2; c.lvx -= 1.6; stairs.press(c.tile, -4, 4); p0.copy(c.root.position).y += 0.75; fx.splash(p0, 12, 0.7, 0.4); nudge(c, 2, 2.4); const a = c.level; clock.tween(0.16, (k) => { c.level = c.want = Math.min(a, lerp(a, 0.42, k)); }, ease.out); }); ctx.lean = can.side; cam.look('close', id, 0.13); // the blast knocks most of the drink out, so there is room for what is in the can
  }
  async function shotgunDrink(c, amount) {
    const y0 = c.root.position.y, a = Math.min(c.want, 0.45), b = 1; c.busy = true; c.hops = 0; cam.look('close', c.id, 0.3); cam.push(0.06); can.pour(); c.sv = -5; await hold([c], 0.2);
    for (let i = 0; i < 4; i++) { sfx.gulp(i); buzz('tap'); c.sv += 4; const k0 = can.crush; await clock.tween(0.16, (k) => { c.seen = frame; const s = sin(k * PI); c.root.position.y = y0 + s * 0.09; c.pivot.rotation.z = calm ? 0 : sin(k * 2 * PI) * 0.06; can.crush = Math.max(k0, lerp(k0, 0.12 + (i + 1) * 0.14, ease.out(k))); c.level = c.want = lerp(a, b, ease.out2((i + k) / 4)); }); }
    sfx.crush?.(); await clock.tween(0.1, (k) => { c.seen = frame; can.crush = lerp(0.68, 1, k); }, ease.in2); clock.hold?.(40); p0.copy(c.root.position).y += 1.4; fx.splash(p0, 6, 0.6, 0.8); can.toss(); slam(c, 11, amount); c.level = c.want = 0.97; c.mood = 0.06; c.moodT = 0.9;
  }

  const refill = (id) => { const c = cups.get(id); if (!c || c.want >= 0.98) return; sfx.pour?.(); const from = c.level; let rope = null; clock.tween(0.5, (k) => { c.level = c.want = Math.max(from, k); if (k < 0.86) { rope ||= fx.ribbon(fx.drink, { w: 0.05, life: 0.26, foam: 0.12, g: 14 }); p0.copy(c.root.position); p0.x += 0.03; p0.y += 1.55; fx.feed(rope, p0, p1.set(0, -3.4, 0), 0.8 + 0.2 * sin(k * 60)); } }).then(() => { c.svx += 1.6; c.sv += 3; c.level = c.want = 1; }); };

  // Back 5: over the edge, end over end down the steps, a bonk on every tile.
  // `lead` opens the picture up for the whole way down. The game calls it while the card is still leaving, so the camera is there first.
  function lead(id, to) { const c = cups.get(id); if (!c || cam.shot?.name !== 'cup' || cam.shot.id !== id) return; ctx.slide = { id, from: c.tile, to }; cam.look('cup', id, 0.17); }
  async function slideBack(id, to) {
    const c = cups.get(id); if (!c) return; if (ctx.slide?.id !== id) lead(id, to); c.busy = c.hush = true; c.dest = to; c.hops = 0; const T5 = [0.14, 0.12, 0.105, 0.095, 0.085], n = Math.max(1, c.tile - to), a = V(), b = V(), axis = V(); let i = 0; qi.identity(); await clock.tween(0.08, (k) => { c.seen = frame; tipZ(c, (c.root.position.x > 0 ? 1 : -1) * 0.24 * k); }, ease.out);
    while (c.tile > to) {
      a.copy(c.root.position); stairs.press(c.tile, 1.5, 3); c.tile--; c.pass = c.tile > to; const s0 = c.root.scale.x, s1 = home(c, b), last = c.tile === to, angle = (2 * PI) / n; axis.set(b.z - a.z, 0, -(b.x - a.x)).normalize(); qb.setFromAxisAngle(axis, angle).multiply(qi); if (last) qb.identity(); const from = qi.clone(); sfx.bonk(i); buzz('tap'); cam.kick(0, 0, 0.1);
      await clock.tween(T5[Math.min(4, i)], (k) => { c.seen = frame; c.root.position.lerpVectors(a, b, k); c.root.position.y = lerp(a.y, b.y, b.y < a.y - 0.1 ? k * k : k) + arc(k) * 0.24; c.root.scale.setScalar(lerp(s0, s1, k)); if (!calm) { spinMid(c, qa.copy(from).slerp(qb, k)); c.pivot.position.y += 0.1 * Math.abs(sin(2 * c.pivot.rotation.z)) + 0.1 * Math.abs(sin(2 * c.pivot.rotation.x)); } });
      qi.copy(qb); c.sq = 0; c.sv = -3.4; stairs.press(c.tile, -2.4, 5); stairs.tiles[c.tile].glow = Math.max(stairs.tiles[c.tile].glow, 0.35); fx.dustRing(b, 4, 0.8, 0.8); p0.copy(b).y += 0.5; fx.splash(p0, 5, 0.5, 0.3); i++;
    }
    settle(c); clock.hold?.(45); land(c, 9.5, 12); c.wvz += 3.4; c.mood = -0.12; c.moodT = 1.2; c.droop = 1.2; cam.shake(0.4); sfx.land(); buzz('back'); const m = ctx.slide; clock.wait(0.14).then(() => { if (!m || ctx.slide !== m) return; ctx.slide = null; if (cam.shot?.name === 'cup' && cam.shot.id === id) cam.look('cup', id, 0.42); });
  }

  // Boost: the tile is squeezed like a spring, then the cup leaves on a rope of its own drink.
  async function launch(id, to) {
    const c = cups.get(id); if (!c) return; c.busy = c.hush = true; c.dest = to; c.hops = 0; const from = c.tile, pad = stairs.tiles[from], y = c.root.position.y; sfx.charge?.(); stairs.press(from, -3); pad.glow = 1; c.sv = -9;
    await clock.tween(0.12, (k) => { c.seen = frame; pad.off = Math.min(pad.off, -0.1 * k); pad.vel = 0; c.root.position.y = y + pad.off; if (!calm) c.wz = sin(k * 40) * 0.03; }, ease.out); clock.hold?.(50);
    sfx.boost(); buzz('boost'); cam.shake(0.5); cam.kick(0, 0.15, 0); pad.vel = 7; pad.glow = 1; p0.copy(c.root.position); fx.dustRing(p0, 16, 1.7, 1.5); fx.splash(p0, 16, 0.8, 0.5); fx.puff(p0, 14, '#ffc76a', 3.4, 0.34, 1.6);
    const main = fx.ribbon(fx.drink, { w: 0.075, life: 0.46, foam: 0, g: 3.2 }), side = calm ? [] : [RED, CREAM, BLUE].map((x) => fx.ribbon(x, { w: 0.034, life: 0.4, foam: 0, g: 1.6 }));
    await travel(c, to, 0.62, 2.7, { flip: 1, air: 0.2, along: ease.io, each: (k, v) => { const pos = c.root.position; p0.copy(pos).y += 0.3; p1.copy(v).multiplyScalar(0.06); fx.feed(main, p0, p1, Math.min(1, 0.35 + k * 3) * (1 - k * 0.45)); side.forEach((r, i) => { const w = k * 15 + i * 2.094; p2.set(p0.x + Math.cos(w) * 0.27, p0.y + sin(w * 1.0) * 0.1, p0.z + sin(w) * 0.27); fx.feed(r, p2, p1, 1 - k * 0.5); }); if (Math.random() < 0.3 && k < 0.6) fx.smoke(pos, p1, DUSTY, 0.12, 0.45, { alpha: 0.32 }); } });
    clock.hold?.(40); land(c, 11, 14); cam.shake(0.4); cam.kick(0, -0.1, 0); sfx.land(); buzz('land');
  }

  // Swap: one goes high and in front, the other low and behind, each trailing one short ribbon in its own colour,
  // so you can follow both all the way across.
  async function swap(a, b) {
    const A = cups.get(a), B = cups.get(b); if (!A || !B) return; const ta = A.tile, tb = B.tile; A.dest = tb; B.dest = ta; for (const c of [A, B]) { c.sv = -6; c.busy = c.hush = true; c.hops = 0; } sfx.swap();
    p0.copy(B.root.position).sub(A.root.position).normalize(); A.lvz -= p0.x * 1.4; A.lvx += p0.z * 1.4; B.lvz += p0.x * 1.4; B.lvx -= p0.z * 1.4; await hold([A, B], 0.12); A.tile = tb; B.tile = ta;
    const set = [[A, 1], [B, -1]].map(([c, d]) => { const [g, s] = goal(c); fx.dustRing(c.root.position, 7, 1, 1); return { c, d, p: c.root.position.clone(), g, s0: c.root.scale.x, s, last: c.root.position.clone(), rope: calm ? null : fx.ribbon(c.color, { w: 0.058, life: 0.2, foam: 0, g: 2.4 }) }; }); const far = clamp(set[0].p.distanceTo(set[0].g) * 0.22, 0.75, 1.5);
    await clock.tween(0.76, (_, raw) => {
      const k = ease.io(raw), o = sin(raw * PI); for (const q of set) { const { c, d } = q, pos = c.root.position; c.seen = frame; home(c, q.g); pos.lerpVectors(q.p, q.g, k); if (!calm) { const w = raw * 2 * PI; pos.x = clamp(pos.x + o * (Math.cos(w) * 0.2 + 0.72) * d * far, -3.4, 3.4); pos.z += o * (d > 0 ? 0.85 : -0.12); pos.y += o * (d > 0 ? 2.5 : 1.15); c.root.rotation.y = k * 2 * PI * d; c.pivot.rotation.z = -o * 0.3 * d; } else pos.y += o * (0.9 + d * 0.4); c.root.scale.setScalar(lerp(q.s0, q.s, k)); c.sq = 0.12 * Math.abs(Math.cos(PI * raw)); c.sv = 0;
        p0.copy(pos).y += 0.36 * c.root.scale.x; fx.feed(q.rope, p0, null, 0.5 + o * 0.5); if (c.trail) fx.trail(c.trail, p0, p2.set(0, 0, 0), pos.distanceTo(q.last), c.color); q.last.copy(pos); }
    });
    for (const { c } of set) { settle(c); land(c, 8.5, 10); } clock.hold?.(50); cam.shake(0.35); sfx.land(); buzz('swap'); const up = A.tile > B.tile ? A : B, dn = up === A ? B : A, side = Math.sign(dn.root.position.x - up.root.position.x) || 1; up.wvz -= side * 3; up.mood = 0.07; up.moodT = 1.2; dn.turnT = 0.7 * side; dn.mood = -0.09; dn.moodT = 1.2; dn.droop = 0.8; await clock.wait(0.17);
  }

  // Everyone flies in, leans back, clinks in the middle, and goes home wet. `water`: the water round, which ends with full cups.
  async function gather(water = false) {
    const wet = water ? fx.water : fx.drink, froth = water ? 0 : 0.45;
    const all = [...cups.values()], n = all.length; if (!n) return; const mid = all.reduce((s, c) => s.add(c.root.position), V()).divideScalar(n), from = all.map((c) => c.root.position.clone()), size = n > 8 ? 0.95 : 1.3, LEAN = calm ? 0 : 0.36, HIT = calm ? 0 : 0.24, FAT = 1 / Math.sqrt(1 - HIT), ring = n < 2 ? 0 : (0.307 * size) / sin(PI / n), rad = n < 2 ? 0 : ring + 0.83 * size * sin(LEAN), // leaning in, every lip touches the next: one tight ring
      PRESS = n < 2 ? 0 : ring * (FAT * 0.97 - 1) - 0.83 * size * sin(LEAN) * HIT; // squashed, a cup is wider but its lip hangs lower and further out: this keeps them pressed together
     mid.y = Math.max(...from.map((p) => p.y)) + 1.2; mid.x *= 0.35; mid.z += 0.8; ctx.toast.copy(mid); ctx.toastR = rad + 0.35 * size; cam.look('toast', null, 0.22); cam.push(0.05);
    // Keep left-hand cups on the left, so nobody flies through anybody.
    const seat = all.map((c, i) => i).sort((a, b) => Math.atan2(from[a].z - mid.z, from[a].x - mid.x) - Math.atan2(from[b].z - mid.z, from[b].x - mid.x)), ang = []; seat.forEach((who, i) => { ang[who] = -PI + ((i + 0.5) / n) * 2 * PI; }); if (n === 2) { const l = from[0].x <= from[1].x ? 0 : 1; ang[l] = PI; ang[1 - l] = 0; } // two stand side by side, so the clink is not hidden behind the front one
    const spot = all.map((_, i) => V(mid.x + Math.cos(ang[i]) * rad, mid.y, mid.z + sin(ang[i]) * rad)), s0 = all.map((c) => c.root.scale.x); for (const c of all) { c.busy = c.hush = true; c.hops = 0; c.dest = c.tile; c.sv = -5; } await hold(all, 0.1); all.forEach((c) => { stairs.press(c.tile, 1.5); if (n < 9) fx.dustRing(c.root.position, 4, 0.8, 0.8); });
    const pose = (k, lean, out, up = arc(k) * 0.5) => all.forEach((c, i) => { c.seen = frame; const pos = c.root.position; pos.lerpVectors(from[i], spot[i], k); pos.x += Math.cos(ang[i]) * out; pos.z += sin(ang[i]) * out; pos.y += up; c.root.scale.setScalar(lerp(s0[i], size, k)); if (!calm) { c.pivot.rotation.z = Math.cos(ang[i]) * lean; c.pivot.rotation.x = -sin(ang[i]) * lean; } });
    await clock.tween(0.26, (k) => pose(k, -0.2 * k, 0.16 * k), ease.out); await clock.tween(0.09, (k) => pose(1, lerp(-0.2, LEAN, k), 0.16 * (1 - k)), ease.in2); sfx.cheers(); buzz('cheers'); cam.shake(0.22); if (!water) fx.party(2.4);
    // The hit, all in one frame: lips pressed together, every cup squashed fat, hot flecks where each pair of lips meets, and the
    // drink already leaving those same spots. Then the picture is held, so you see where the splash came from.
    // Leaning and squashed, the lips are well below where they would be on a cup standing straight, and a little further out.
    cam.kick(0, -0.13, -0.08); sfx.splash(); p0.copy(mid).y += 0.82 * size * (1 - HIT) * Math.cos(LEAN) + 0.03; for (let i = 0; i < n && n > 1; i++) { const w = -PI + (i / n) * 2 * PI, d = n === 2 ? 0 : ring * FAT * 0.97 * Math.cos(PI / n); p2.set(mid.x + Math.cos(w) * d, p0.y, mid.z + sin(w) * d); if (n < 9 && !calm) fx.emit(p2, p1.set(0, 0, 0), GOLD, 2.9, 0.12, 0, 1, 1.1); // a glint the size of a thumb at each touch: anything wider washes out the letters, and on Low the whole picture
      for (let j = 0; j < (n < 9 ? 5 : 1); j++) { const s = fx.emit(p2, p1.set(rand(-1.4, 1.4), rand(1.2, 2.8), rand(-1.4, 1.4)), GOLD, rand(0.35, 0.55), rand(0.18, 0.3), 6, 1.5, 2.2); s.len = 0.05; } if (n < 9) for (let j = 0; j < 5; j++) fx.bead(p2, p1.set(rand(-0.8, 0.8), rand(1.8, 3.8), rand(-0.8, 0.8)), rand(0.035, 0.07), wet, 0, 13); if (n === 2) break; }
    for (let i = 0; i < 5; i++) { const w = i * 1.257 + 0.5, x = Math.cos(w), z = sin(w), r = Math.min(0.3, ring * 0.3); p1.set(mid.x + x * r, p0.y - 0.1, mid.z + z * r); fx.lash(p1, p2.set(x * rand(1, 1.8), rand(5.2, 6.6), z * rand(1, 1.8)).multiplyScalar(n > 8 ? 1.25 : 1), wet, rand(0.1, 0.14) * (n > 8 ? 1.7 : 1)); } // one crown of drink out of the middle
    fx.splash(p0, 24, 1.3, froth, !!water); for (let i = 0; i < 26 * quality.fx; i++) { const w = rand(0, 6.28), r = rand(0.1, 1.1); fx.bead(p1.copy(p0).add(p2.set(Math.cos(w) * ring * 0.4, 0, sin(w) * ring * 0.4)), p2.set(Math.cos(w) * r * 1.3, rand(3.6, 7), sin(w) * r * 1.3), rand(0.04, 0.1), wet, 0, 13); } const press = () => { pose(1, LEAN, PRESS); for (const c of all) { c.sq = -HIT; c.sv = c.lx = c.lz = c.wx = c.wz = c.lvx = c.lvz = c.wvx = c.wvz = 0; } }; press(); clock.hold?.(75); await clock.tween(0.05, press);
    // Then it lets go.
    all.forEach((c) => { c.sv = 9; c.svx += rand(-3, 3); c.svz += rand(-3, 3); p1.copy(c.root.position).y += CUP_H * size; if (n < 9) fx.splash(p1, 5, 0.6, froth, !!water); });
    await clock.tween(0.15, (k) => pose(1, lerp(LEAN, -0.16, ease.out(k)), lerp(PRESS, 0.24, ease.out(k)))); all.forEach((c, i) => { spot[i].copy(c.root.position); s0[i] = c.root.scale.x; }); // they spring apart, leaning back
    cam.push(0); await clock.tween(0.24, (k) => all.forEach((c, i) => { c.seen = frame; const s = home(c, goalP), pos = c.root.position; pos.lerpVectors(spot[i], goalP, k); pos.y = lerp(spot[i].y, goalP.y, k * k) + arc(k) * 0.3; c.root.scale.setScalar(lerp(s0[i], s, k)); if (!calm) c.pivot.rotation.set(-sin(ang[i]) * -0.16 * (1 - k), 0, Math.cos(ang[i]) * -0.16 * (1 - k)); }), (k) => k); all.forEach((c) => { settle(c); land(c, 7.5, n > 8 ? 2 : 5); c.level = c.want = water ? 1 : Math.max(0.15, c.want - 0.12); }); sfx.land();
  }
  // The runners-up, and anyone standing so high on the steps that the result panel would cut them in half, hop up onto
  // the letters to cheer. The second and the third stand a little taller than the rest. They go one after another, every other one higher, so nobody
  // passes through anybody. `now` puts them there without the jump.
  function crowd(id, now) {
    const win = cups.get(id); if (!win?.stand) return; const list = [...cups.values()].filter((c) => c !== win).sort((a, b) => b.tile - a.tile || (a.out || 99) - (b.out || 99)).filter((c, i) => i < 2 || c.tile >= 25).slice(0, 5);
    list.forEach((c, i) => { const up = () => { seats.leave(c); c.stand = ctx.perch(i); }; c.cheer = i === 0 ? 1.55 : i === 1 ? 1.35 : 1.08; if (now) { up(); home(c, c.root.position); c.lp.copy(c.root.position); c.root.scale.setScalar(c.cheer); c.mv = 1; return; } clock.wait(0.1 + i * 0.24).then(() => { if (cups.get(c.id) !== c || !c.cheer) return; up(); return travel(c, null, 0.5, i % 2 ? 1.6 : 2.6, { flip: calm ? 0 : 1, along: ease.io }).then(() => { if (!c.stand) return; c.sq = 0.1; c.sv = -7; fx.dustRing(c.root.position, 6, 0.9, 0.9); }); }); });
  }
  // For a picture that will be kept: everyone has both feet on the ground.
  function ground() { for (const c of cups.values()) if (!c.busy) { c.hops = 0; c.hopT = 0; c.twirl = 0; } }
  // Water round: a wave runs up the board and everyone gets a splash. Runs under the card, never waits. When the card is gone they all clink (gather).
  function waterRound() { let i = 0; for (const c of [...cups.values()].sort((a, b) => a.tile - b.tile)) { c.woozy = 0; c.rain = 0.03 + i++ * Math.min(0.09, 0.7 / cups.size); } }

  // Too many steps: the cup touches Win, the trophy light stutters and dies, and it slips off the edge.
  async function wobbleEdge(id) {
    const c = cups.get(id); if (!c) return; c.busy = true; const pos = c.root.position, x = pos.x, y = pos.y, z = pos.z, tile = stairs.tiles[c.tile]; clock.hold?.(40); cam.kick(0, 0, -0.12); cam.shake(0.4); sfx.clonk?.(); fx.flicker(pos, 0.85); tile.glow = 1; p0.set(x, y, z + 0.2); fx.smoke(p0, p1.set(0, 0.2, 1), DUSTY, 0.14, 0.6, {}); fx.dustRing(pos, 6, 0.9, 0.9);
    await clock.tween(0.18, (_, r) => { c.seen = frame; const slip = ease.out(r); pos.z = z - 0.4 * slip; if (!calm) { spinMid(c, qa.setFromAxisAngle(X, -0.52 * sin(Math.min(1, r * 1.15) * PI * 0.62))); c.root.rotation.z = sin(r * PI * 3) * 0.2 * (1 - r); } stairs.press(c.tile, 0, 0.6); });
    c.root.rotation.z = 0; settle(c); c.wvx += 3; c.sv = -4; c.mood = -0.1; c.moodT = 1.4; c.droop = 1.4; cam.push(0);
  }
  // Push-ups are done along the step, so you see them from the side, onto the emptier neighbour tile.
  async function pushups(id) {
    const c = cups.get(id); if (!c) return; c.busy = c.hush = true; c.hops = 0; const x = c.root.position.x, taken = (q) => { for (const o of cups.values()) if (o !== c && Math.abs(o.root.position.x - q) < 0.5 && Math.abs(o.root.position.z - c.root.position.z) < 0.5) return true; return Math.abs(q) > 2.9; }, d = taken(x - Math.sign(x || 1) * PX) && !taken(x + Math.sign(x || 1) * PX) ? Math.sign(x || 1) : -Math.sign(x || 1), UPA = 0.98, LOW = 1.4;
    await clock.tween(0.09, (k) => { c.seen = frame; tipZ(c, d * UPA * k); }, ease.in2); stairs.press(c.tile, -2, 3);
    for (let i = 0; i < 2; i++) { sfx.rep?.(i); await clock.tween(0.16, (k) => { c.seen = frame; const s = sin(k * PI) ** 0.8; tipZ(c, d * lerp(UPA, LOW, s)); c.sq = -0.07 * s; c.sv = 0; }); buzz('tap'); p0.copy(c.root.position); p0.x += d * 0.85; fx.dustRing(p0, 4, 0.6, 0.7); cam.kick(0, -0.03, 0); }
    await clock.tween(0.09, (k) => { c.seen = frame; tipZ(c, d * UPA * (1 - k)); }, ease.io); settle(c); land(c, 6, 5); c.mood = 0.06; c.moodT = 0.8; if (!calm) { c.hops = 1; c.hopT = -0.35; c.hopH = 0.25; c.hopD = 0.26; }
  }
  // Rolled a six: jump for joy. Rolled a one: flop.
  function cheer(id, k = 1) {
    const c = cups.get(id); if (!c) return; c.droop = 0;
    if (k > 0) { c.mood = 0.07; c.moodT = 1.5; c.hopT = 0; c.hopH = 0.42; c.hopD = 0.3; c.hops = calm ? 0 : 1; c.twirl = calm ? 0 : 1; c.sv = -6; } else { c.mood = -0.2; c.moodT = 1; c.droop = 1.1; c.flop = !calm; c.sv = -9; c.wvz += c.phi > PI ? 3 : -3; p0.copy(c.root.position).y += 0.6; fx.smoke(p0, p1.set(0, 0.5, 0), FOAMY, 0.14, 0.7, { alpha: 0.3 }); }
  }

  /* ----- per frame: springs, looking around, breathing, fidgets ----- */
  // The springs of one cup, on their own so the browser can turn them into fast code that throws no numbers away.
  function springs(c, n, hh, tx, ty, tz, br) {
    for (let i = 0; i < n; i++) {
      c.sv += (-(c.sq - c.sqT - br - c.mood) * 330 - c.sv * 15) * hh; c.sq = clamp(c.sq + c.sv * hh, -0.36, 0.36); c.lvx += ((tx - c.lx) * 60 - c.lvx * 11) * hh; c.lx += c.lvx * hh; c.lvz += ((tz - c.lz) * 60 - c.lvz * 11) * hh; c.lz += c.lvz * hh; c.tv += ((ty - c.turn) * 46 - c.tv * 9) * hh; c.turn += c.tv * hh;
      c.wvx += (-c.wx * 90 - c.wvx * 5) * hh; c.wx += c.wvx * hh; c.wvz += (-c.wz * 90 - c.wvz * 5) * hh; c.wz += c.wvz * hh; c.svx += (-c.sx * 169 - c.svx * 3.1) * hh; c.sx = clamp(c.sx + c.svx * hh, -0.42, 0.42); c.svz += (-c.sz * 169 - c.svz * 3.1) * hh; c.sz = clamp(c.sz + c.svz * hh, -0.42, 0.42);
    }
  }
  function step(dt, real, time, camera) {
    if (dt > 0) frame++; const target = ctx.watch, h = 1 / 120, n = Math.min(14, Math.ceil(dt / h - 1e-4)), hh = n ? dt / n : 0, live = calm ? 0 : 1, many = cups.size > 8 ? 0.5 : 1; stepGhosts(real); can.step(dt, time, calm);
    let top = 0; if (!lobbyOn) for (const c of cups.values()) if (!c.out) top = Math.max(top, c.tile); const hot = !lobbyOn && top >= 28 && top < WIN && !ctx.over ? 1 : 0; if (hot !== stretch) { stretch = hot; fx.tense(hot); cam.tense?.(hot); }
    tagK += ((cam.shot?.name === 'board' ? 0.53 : cam.shot?.name === 'cup' ? 0.56 : cam.shot?.name === 'win' ? 0.7 : 0.78) - tagK) * (1 - Math.exp(-real * 7));
    { const s = cam.shot?.name === 'board' ? (cups.size > 8 ? 0.79 : 0.757) : cam.shot?.name === 'cup' || cups.size > 8 ? 0.86 : 1; ctx.snug = Math.abs(s - (ctx.snug || s)) < 0.004 ? s : lerp(ctx.snug || s, s, 1 - Math.exp(-real * 6)); } // from above, shorter cups hide less of the row behind
    ctx.pour = can.on && can.phase === 'pour' ? 1 : 0; ctx.lean = can.on && (can.phase === 'in' || can.phase === 'spray') ? can.side : 0; // the camera makes room for the spray
    if (can.on && can.phase === 'spray' && focus && focus !== can.cup.id) can.toss();
    for (const c of cups.values()) {
      // Cut off mid-move (the clock was cleared): drop everything and walk home.
      if (c.busy && dt > 0 && frame - c.seen > 3) { settle(c); c.level = c.want; } const s = home(c, goalP), pos = c.root.position; if (c.busy) c.mv = 1; else if (dt > 0) {
        const k = 1 - Math.exp(-dt * 13); c.root.scale.setScalar(lerp(c.root.scale.x, s, k)); if (c.mv < 1) { c.mv = Math.min(1, c.mv + dt / 0.3); const y = c.from.y; pos.lerpVectors(c.from, goalP, ease.io(c.mv)); pos.y = lerp(y, goalP.y, c.mv) + arc(c.mv) * (calm ? 0.25 : 0.55); if (c.mv === 1) { c.sv = -5; stairs.press(c.tile, -1); } } else { pos.lerp(goalP, k); if (!c.lvl && Math.abs(pos.y - goalP.y) < 0.2) pos.y = goalP.y; }
      }
      const under = !!c.over && !c.busy && !c.over.busy && c.over.mv >= 1, firm = under ? 0 : c.lvl ? 0.4 : 1; if (under) c.hops = 0;
     
      if (c.moodT > 0 && (c.moodT -= dt) <= 0) c.mood = 0; if (c.droop > 0 && (c.droop -= dt) <= 0) c.flop = false; if (c.shiver > 0) c.shiver -= dt; if (c.turnT && c.moodT <= 0) c.turnT = 0; const cur = focus === c.id, proud = leader === c.id, blue = sad === c.id; let tx = 0, tz = 0, ty = c.turnT + c.fan; if (c.stand && ctx.over) ty = Math.atan2(camera.position.x - pos.x, camera.position.z - pos.z) - c.yaw - PI / 4; // on the letters everybody faces the camera
      // Everybody watches the die, then whoever is moving.
      if (target && target !== c && !c.busy && live) { look.copy(target.root ? target.root.position : target).sub(pos); const l = Math.hypot(look.x, look.z) || 1, f = c.stand ? 0 : (target.root ? 0.1 : 0.14) * many; tx += (f * look.z) / l; tz -= (f * look.x) / l; ty += clamp(look.x * 0.07, -0.22, 0.22); }
      if (live) { tz += 0.016 * sin(time * 1.07 + c.phi) + 0.009 * sin(time * 1.82 + 1.7 * c.phi) + 0.05 * c.woozy * sin(time * 2.5 + c.phi); if (hot && c.tile === top && !c.busy) tz += 0.014 * sin(time * 56); if (c.shiver > 0) tz += 0.09 * sin(time * 150); if (proud) tx -= 0.045; }
      if (c.droop > 0) { tx += 0.2; tz += (c.phi > PI ? 1 : -1) * (c.flop ? 0.34 : 0.12); } else if (blue) tx += 0.075; c.sqT = proud ? 0.026 : blue ? -0.045 : 0; const slow = blue || c.droop > 0 ? 0.55 : 1, br = live * firm * (cur ? 0.034 * sin(time * 2.8 + c.phi) : 0.013 * sin(time * 1.76 * slow + c.phi));
      if (c.rain > 0 && (c.rain -= dt) <= 0) { p0.copy(pos).y += 1.05 * c.root.scale.x; c.pourT = 0.2; c.pour = fx.ribbon(fx.water, { w: 0.075, life: 0.24, foam: 0, g: 15 }); }
      if (c.pourT > 0) { c.pourT -= dt; p0.copy(pos).y += 1.75; fx.feed(c.pour, p0, p1.set(0, -4.2, 0)); if (c.pourT <= 0) { p0.y = pos.y + CUP_H * c.root.scale.x; fx.splash(p0, 10, 0.6, 0, true); c.sv = -6; c.level = c.want = 1; if (live) { c.hops = 1; c.hopT = 0; c.hopH = 0.18; c.hopD = 0.26; } } }
      if (live && !c.busy && !under && !c.party && !(c.hops > 0)) fidget(c, dt, cur, proud, blue, many);
      let hopY = 0; if (c.hops > 0 && !c.busy) { c.hopT += dt / c.hopD; if (c.hopT >= 1) { c.hops--; c.hopT = 0; c.twirl = 0; c.sv = -14 * Math.sqrt(c.hopH) * 0.75; stairs.press(lobbyOn ? -1 : c.tile, -1.4); if (c.hopH > 0.3) fx.dustRing(pos, 4, 0.7, 0.7); } else if (c.hopT > 0) hopY = arc(c.hopT) * c.hopH; } else if (c.busy) { c.hops = 0; c.twirl = 0; }
      // Drink sloshes with acceleration, never with position.
      p0.copy(pos).sub(c.lp).divideScalar(Math.max(dt, 1e-3)); if (dt === 0) p0.copy(c.pv); c.lp.copy(pos); c.svz += 0.5 * clamp(p0.x - c.pv.x, -14, 14); c.svx -= 0.5 * clamp(p0.z - c.pv.z, -14, 14); c.pv.copy(p0);
      springs(c, n, hh, tx, ty, tz, br);
      const fat = 1 / Math.sqrt(1 + c.sq), ax = clamp(c.lx + c.wx, -0.42, 0.42) * firm, az = clamp(c.lz + c.wz, -0.42, 0.42) * firm, yaw = c.yaw + c.turn + (c.twirl && c.hopT > 0 ? ease.io(clamp(c.hopT)) * 2 * PI : 0); c.g.scale.set(fat, 1 + c.sq, fat);
      // A leaning cup stands on the edge of its base, so it is lifted by just that much and never sinks in.
      c.g.position.y = hopY / c.root.scale.x + 0.2 * fat * sin(Math.min(0.6, Math.hypot(ax, az))); c.g.rotation.set(ax, yaw, az, 'ZXY');
      surface(c, yaw); c.liq.visible = c.level > 0.03 && !under; if (c.covered !== under) { c.covered = under; for (let j = 2; j < c.g.children.length; j++) c.g.children[j].visible = !under; } // no drink or hat inside a pile
      { const r = c.mat.userData.uniforms.uRim.value, w = c.stand && !c.cheer && !c.busy ? 1 : 0; if (w || r.r > 0) { r.lerp(w ? RIM : NONE, 1 - Math.exp(-real * 5)); if (!w && r.r < 0.02) r.setRGB(0, 0, 0); } }
      // Name plates pop up whole and duck away whole, a beat after a landing. Half see-through, the splash behind broke up the letters.
      { const m = c.mat.userData.uniforms.uMark, w = cur && c.shared && !c.busy && !c.stand && !lobbyOn && !ctx.over ? 1 : 0; if (m.value !== w) m.value = Math.abs(m.value - w) < 0.01 ? w : lerp(m.value, w, 1 - Math.exp(-real * 9)); }
      { const f = c.mat.userData.uniforms.uFoot; f.value = c.stand && !c.busy ? 1 : 0; }
      // Whoever's turn it is stands out: the others are in a little less light.
      { const u = c.mat.userData.uniforms.uDim, w = focus && !cur && !c.busy && !ctx.over && cups.has(focus) && !lobbyOn ? (c.shared && c.tile === cups.get(focus).tile ? 0.6 : 0.74) : c.stand && c.cheer && ctx.over ? 0.8 : 1; if (u.value !== w) u.value = Math.abs(u.value - w) < 0.004 ? w : lerp(u.value, w, 1 - Math.exp(-real * 5)); }
      // Once the name on a turn has been read it steps back, so the tiles behind it can be read too. The banner, the ring and the light still say who it is.
      if (cur && c.tagOn > 0.5) c.named += real;
      const above = cam.shot?.name === 'board' || cam.shot?.name === 'cup', low = above && !c.stand && !lobbyOn && c.named >= 0; if (c.hush || c.busy || c.pass) c.tagW = c.hush ? 0.2 : 0.09; else if (c.tagW > 0) c.tagW -= real; const shown = c.tagOn > 0.5 && !(cur && !low && c.named > 2.6 && !cam.free) && !c.hush && c.tagW <= 0 && !(can.on && can.cup === c); c.tagP = calm ? +shown : clamp(c.tagP + (shown ? real / 0.24 : -real / 0.09)); c.tag.visible = c.tagP > 0;
      if (c.tag.visible) { c.tp.lerp(pos, c.tp.distanceToSquared(pos) > 9 ? 1 : 1 - Math.exp(-real * 26)); const ts = camera.position.distanceTo(pos) * 0.047 * tagK * (low ? 1 : clamp(600 / (cam.high || 600), 1, 1.5)) * (0.6 + 0.4 * (shown ? ease.back(c.tagP) : c.tagP)); c.tag.scale.set(ts * 3.55, ts * (low ? 0.781 : 1.165), 1); c.tag.center.x = 0.5; T.tagSide(c.tag.material.map, low); c.tag.center.y = low ? 0.745 : 0; // up over the front edge of its own tile, short of the word on it, so the tile below keeps its top
        // On the board the plate hangs on the riser under the tile, over the bulbs: small enough to cover nothing on the step below or behind.
        // Its tail stands under the cup it belongs to. If somebody stands on the row below, the plate makes room for their cup.
        c.tagD = 0; if (low) { tilePos(c.tile, p2); p2.z += 0.5; const wide = ts * 3.55, h = c.tag.material.map.userData.half, room = beside(c, p2, wide * h, camera), far = wide * Math.max(h * 0.62, h - 0.12), at = clamp(pos.x - p2.x, room - far, room + far); p2.z -= 0.5; c.tag.position.set(p2.x + at, p2.y, p2.z + 0.5); c.tagD = (at - room) / wide; } else c.tag.position.set(c.tp.x, c.tp.y + hopY + (CUP_H + (c.g.userData.tall || 0)) * c.root.scale.x + 0.1 + sin(time * 3) * 0.035 * live, c.tp.z); } else c.tp.copy(pos);
    }
    seats.step(lobbyOn || ctx.over || cam.shot?.name === 'toast', camera);
  }
  // Run right before the picture is drawn: works out who is seen and how large, and hands the parts to batch.js.
  // `high` is the height of the picture in pixels.
  // Only the few largest cups are drawn in full detail, however many stand close, and none while the picture is soft behind a card.
  const CLOSE = 5, sizes = []; let near = 150, best = false; // `best`: a photo has everybody in full detail
  const FR = new THREE.Frustum(), BALL = new THREE.Sphere();
  // A name plate near the side of the picture slides in until all of it can be read. Its tail stays over the cup.
  function inside(tag, camera, full, set = 0) {
    const m = tag.material, half = (m.map?.userData.half || 0) * tag.scale.x, P = camera.projectionMatrix.elements; p2.copy(tag.position).applyMatrix4(camera.matrixWorldInverse); if (p2.z > -0.5 || !half) return;
    // `full` is one piece of a larger picture: there the edge that counts is the edge of the whole
    const k = (full ? 1 / (Math.tan((camera.fov * PI) / 360) * camera.aspect) : P[0]) / -p2.z, x = (p2.x - set * tag.scale.x) * k - (full ? 0 : P[8]), far = (half / tag.scale.x) * 0.8, d = clamp(set - pull(x, half * k) / k / tag.scale.x, -far, far); tag.center.x = 0.5 + d; if (m.userData.tail) m.userData.tail.value = d;
  }
  // Where the middle of a low plate goes, measured from `p`, where it hangs: as near to the cup it belongs to as it can without lying over
  // a cup on the row below. Beside that cup on the left, or on the right if the picture ends there. In a crowd it takes the spot that hides least, and it never
  // leaves its tile: some of the plate stays under it.
  const sides = new Float32Array(48); // the left and right edge of each cup
  function beside(c, p, half, camera) {
    const P = camera.projectionMatrix.elements, q = p3.copy(p).applyMatrix4(camera.matrixWorldInverse), x0 = q.x, z0 = q.z, far = half + 0.42, hi = Math.max(-far, Math.min(far, ((P[8] + 0.975) * -z0) / P[0] - x0 - half)), lo = Math.min(hi, Math.max(-far, ((P[8] - 0.975) * -z0) / P[0] - x0 + half)); let n = 0;
    for (const o of cups.values()) { const b = o.root.position, dz = b.z - p.z, s = o.root.scale.x; if (o === c || dz < 0 || dz > 1.1 || n > 46) continue; q.copy(b).y += 0.8 * s; q.applyMatrix4(camera.matrixWorldInverse); const k = z0 / q.z, x = q.x * k - x0, r = 0.33 * s * k; sides[n++] = x - r; sides[n++] = x + r; }
    let best = clamp(0.1, lo, hi), cost = 1e9; for (let i = -1; i < n; i++) { const x = clamp(i < 0 ? 0.1 : i % 2 ? sides[i] + 0.09 + half : sides[i] - 0.09 - half, lo, hi); let v = Math.abs(x - 0.1) + (x > 0.1 ? 0.25 : 0) - (Math.abs(x - c.tagX) < 0.05 ? 0.1 : 0); for (let j = 0; j < n; j += 2) v += 20 * Math.max(0, Math.min(x + half, sides[j + 1]) - Math.max(x - half, sides[j])); if (v < cost) { cost = v; best = x; } }
    return (c.tagX = best);
  }
  // `from` is where the picture starts, from the bottom up (-1 to 1): what lies lower is under a panel. Gives back what is in view.
  function draw(camera, high, full, from = -1) {
    camera.updateMatrixWorld(); for (const c of cups.values()) if (c.tag.visible) inside(c.tag, camera, full, c.tagD); MB.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); if (from > -1) { const e = MB.elements; for (let i = 1; i < 16; i += 4) e[i] = (2 * e[i] - (1 + from) * e[i + 2]) / (1 - from); } FR.setFromProjectionMatrix(MB); const k = (high * CUP_H) / (2 * Math.tan((camera.fov * PI) / 360)); near = quality.near || 150;
    if (cups.size > CLOSE) { let n = 0; for (const c of cups.values()) sizes[n++] = c.px; sizes.length = n; sizes.sort((a, b) => b - a); near = Math.max(near, sizes[CLOSE] * 1.12); } best = !!full; batch.begin(); for (const c of cups.values()) lay(c, camera, k); for (const q of ghosts) lay(q.c, camera, k); batch.end(); return FR;
  }
  function lay(c, camera, k) {
    c.root.updateMatrixWorld(); const s = c.root.scale.x; BALL.center.copy(c.root.position).y += 0.6 * s; BALL.radius = 1.3 * s; const seen = FR.intersectsSphere(BALL), px = (k * s) / Math.max(0.1, camera.position.distanceTo(BALL.center)); c.px = seen ? px : 0; c.near = best || !ctx.soft && px > (c.id === ctx.turn ? quality.near || 150 : near) * (c.near ? 0.9 : 1.1); c.body.geometry = c.near ? geo.all : far.all;
    batch.put(WALL, c.g.matrixWorld, false, false); if (c.liq.visible) batch.put(WET, c.liq.matrixWorld, c.near, seen); if (!c.covered) for (const p of c.parts) batch.put(p.slot, p.node.matrixWorld, c.near, seen, p.cell?.());
  }
  // Cheering: a squash and a rock from side to side, once a beat, with the base on the ground the whole time. The win
  // is seen from nearly level, where a hopping cup shows no shadow and looks as if it hangs in the air. On the narrow letters the
  // beat is nearly all squash: tipped any further, sky shows under the raised edge.
  function bop(c, time) { const beat = Math.floor((time * 9 + c.phi) / (2 * PI)), m = calm ? 0.4 : 1; if (beat === c.beat) return; c.beat = beat; c.sv = (c.stand ? -9.5 : -7) * m; c.wvz += (beat % 2 ? 1 : -1) * (c.stand ? 0.7 : 2.6) * m; }
  function fidget(c, dt, cur, proud, blue, many) {
    if (cur) { c.wait -= dt; if (c.wait < 0) { c.wait = c.shared ? rand(1.8, 2.8) : rand(3.5, 6.5); c.hops = Math.random() < 0.3 ? 2 : 1; c.hopT = 0; c.hopH = 0.2; c.hopD = 0.27; c.sv = -4; } return; }
    c.fidget -= dt * many; if (c.fidget > 0) return; c.fidget = rand(4, 11); const r = Math.random();
    if (blue) { c.sv = -3.5; c.wvx += 1.4; } // a sigh
    else if (proud && r < 0.5) { c.hops = 1; c.hopT = 0; c.hopH = 0.14; c.hopD = 0.24; c.tv += 5; }
    else if (r < 0.35) c.tv += r < 0.17 ? 4.5 : -4.5; // a shuffle on the spot
    else if (r < 0.6) c.wvz += r < 0.48 ? 1.9 : -1.9;
    else if (r < 0.8) { c.svx += 3; c.sv += 2.2; } else { c.hops = 1; c.hopT = 0; c.hopH = 0.1; c.hopD = 0.22; }
  }
  return {
    add, remove, goal, hop, drink, refill, lead, slideBack, launch, swap, gather, crowd, ground, waterRound, wobbleEdge, pushups, cheer, bop, shotgun, land, travel, settle, step, draw, liquid, can, hold,
    halt() { for (const c of cups.values()) { settle(c); c.stand = null; c.cheer = false; c.hops = 0; c.party = false; c.level = c.want; c.droop = c.shiver = c.rain = c.pourT = 0; } can.clear(); cam.push(0); fx.spot(null); ctx.over = false; ctx.slide = null; }, lobby(v) { lobbyOn = v; }, get inLobby() { return lobbyOn; }, calm(v) { calm = v; fx.calm?.(v); }, get isCalm() { return calm; },
    badges: seats.badges,
    focus(id) { focus = id; const c = cups.get(id); if (!c) return; c.wait = c.shared ? 1.6 : 5; c.named = 0; for (const o of new Set([...cups.values()].map((x) => x.sat))) seats.settle(o); }, ranks(a, b) { leader = a; sad = b; }, placed(list) { for (const p of list) { const c = cups.get(p.id); if (c) c.out = p.done || 0; } }, // who has made it to Win and is out
    place(id, i) { const c = cups.get(id); if (c) { c.tile = i; c.dest = null; } }, warm() { can.warm(); },
    contacts(k) { let up = 0; for (const f of ctx.feet) f.z = 0; for (const c of cups.values()) { if (c.stand && !c.busy && up < ctx.feet.length) ctx.feet[up++].set(c.root.position.x, 0.21 * c.root.scale.x, 0.85); const p = c.root.position, g = c.stand && !c.busy ? c.stand.y : groundAt(p.x, p.z) + (Math.abs(p.x) < 3.2 && p.z < 0.625 && p.z > -8.2 ? 0.15 : 0), s = c.root.scale.x; k.add(p.x, g, p.z, 0.215 * s, Math.max(0, p.y + c.g.position.y * s - g), 1, 1, 0, 0, glowC.set(c.color).multiplyScalar(0.012 * ctx.sky.sun.intensity)); } can.contacts(k); for (const q of ghosts) { const p = q.c.root.position; k.add(p.x, groundAt(p.x, p.z), p.z, 0.2 * q.s, Math.max(0, p.y - q.y), 1 - clamp(q.t / 0.3)); } },
  };
}
const RIM = new THREE.Color(0.7, 0.46, 0.25), NONE = new THREE.Color(0, 0, 0), DUSTY = new THREE.Color('#d9b48a'), FOAMY = new THREE.Color('#fff3df');

/* ----- set pieces: the dice roll, what a tile does, and winning ----- */
// `die` is from die.js, `hero` from hero.js. world.js passes the functions straight on to the game.
export function createShow(ctx, { crew, die, hero, state }) {
  const { scene, clock, cups, fx, cam, sky, quality } = ctx, calm = () => crew.isCalm;
  const tag = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false })), maps = [0, 1, 2, 3, 4, 5, 6].map((n) => (n ? T.resultTag(n) : null)); tag.visible = false; tag.renderOrder = 9; scene.add(tag);
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), a = V(), b = V();

  // Plays the recorded throw. Time runs slower for the last tumble, then skips the dead air at rest.
  async function roll(n, aim) {
    const r = throwDie(TRAY, aim), g = die.group; g.visible = true; g.scale.setScalar(1); tag.visible = false; state.dieSettled = false; die.inner.quaternion.copy(dieTurn(n, r.up)); ctx.watch = ctx.diePos = g.position; ctx.dieK = 0; let h = 0, lastBuzz = -1; sfx.throwIt(); if (aim && aim.z > 0.67) cam.shake(aim.z * 0.32);
    // the moment it stops turning: the last frame still more than about 6 degrees off its final pose
    const F = r.frames, Z9 = F[F.length - 1]; let e = F.length - 1; while (e > 0 && Math.abs(F[e][3] * Z9[3] + F[e][4] * Z9[4] + F[e][5] * Z9[5] + F[e][6] * Z9[6]) > 0.9986) e--; const end = e / r.rate, s0 = Math.max(0.2, end - 0.2), s1 = Math.max(s0 + 0.01, Math.min(r.time, end)), SLOW = calm() ? 1 : 0.55, TAIL = 2.4, d1 = s0, d2 = d1 + (s1 - s0) / SLOW, total = d2 + (r.time - s1) / TAIL;
    await clock.tween(total, (_, raw) => {
      const now = raw * total, t = now < d1 ? now : now < d2 ? s0 + (now - d1) * SLOW : s1 + (now - d2) * TAIL, f = t * r.rate, i = Math.min(r.frames.length - 1, Math.floor(f)), A = r.frames[i], B = r.frames[Math.min(r.frames.length - 1, i + 1)], k = clamp(f - i); ctx.dieK = clamp(t / s0); g.position.set(lerp(A[0], B[0], k), lerp(A[1], B[1], k), lerp(A[2], B[2], k)); g.quaternion.copy(qa.set(A[3], A[4], A[5], A[6]).slerp(qb.set(B[3], B[4], B[5], B[6]), k));
      while (h < r.hits.length && r.hits[h].t <= t) { const x = r.hits[h++]; sfx.die(x.power); if (x.power > 0.3 && t - lastBuzz > 0.06) { lastBuzz = t; buzz(x.power > 0.6 ? 'hard' : 'tap'); } if (x.power > 0.55) cam.shake(x.power * 0.45); if (x.power > 0.3) { a.copy(x.p).y -= DIE_HALF; fx.dustRing(a, 3 + Math.round(x.power * 6), 0.6 + x.power * 0.9, 0.8 + x.power * 0.5, x.p.z > TRAY.z0 && x.p.z < TRAY.z1 ? LINT : undefined); } }
    });
    state.dieSettled = true; ctx.dieK = 1; const p = g.position.clone(), six = n === 6, one = n === 1, me = ctx.turn; tag.material.map = maps[n]; tag.scale.setScalar(0.001); tag.position.copy(p); tag.visible = true; tag.material.opacity = 1; tag.material.rotation = 0; sfx.result(n); buzz(six ? 'six' : one ? 'one' : 'result'); a.copy(p).y += 0.2; fx.puff(a, six ? 40 : one ? 0 : 14, six ? '#ffd23f' : '#ffe2a8', six ? 5 : 3, six ? 0.42 : 0.3, 1.7);
    if (six) { cam.shake(0.4); clock.hold?.(60); fx.party(1.6); crew.cheer(me, 1); for (let i = 0; i < (calm() ? 10 : 36 * quality.fx + 8); i++) fx.conf1(b.set(p.x, p.y + 0.5, p.z), a.set(rand(-3.6, 3.6), rand(5, 10), rand(-3.4, 2.4))); } if (one) { crew.cheer(me, -1); cam.kick(0, -0.05, 0); a.copy(p).y = TRAY.y + 0.02; fx.dustRing(a, 8, 0.7, 1.4, LINT); }
    // It pops up beside the die, over the emptier half of the felt, and never in front of it.
    const big = six ? 1.4 : one ? 1.0 : 1.2, side = p.x > 0 ? -1 : 1, off = side * (DIE_HALF * 1.95 + big * 0.5), over = six ? backN(2.4) : ease.back; await clock.tween(six ? 0.24 : 0.22, (_, raw) => { const k = over(raw), y = one ? (1 - ease.in2(raw)) * 0.6 : k * 0.3, st = one || calm() ? 0 : (1 - raw) * 0.35; if (cam.free) tag.position.set(p.x, p.y + DIE_HALF + big * 0.5 + 0.2 + y, p.z - 0.2); else tag.position.set(p.x + off * Math.min(1, 0.55 + k * 0.45), p.y + 0.12 + y, p.z - 0.1); const s = Math.max(0.01, (one ? 1 : k) * big); tag.scale.set(s * (1 - st), s * (1 + st), 1); tag.material.rotation = one || calm() ? 0 : (1 - raw) * -0.5; g.scale.setScalar(1 + sin(raw * PI) * 0.12); });
    if (one) clock.tween(0.24, (k) => { tag.material.rotation = -0.22 * k; }, backN(3)); await clock.wait(0.25); ctx.diePos = null; clock.tween(0.3, (k) => { tag.material.opacity = 1 - k; tag.position.y += k * 0.02; tag.scale.setScalar(big * (1 - k * 0.25)); }, ease.in2).then(() => { tag.visible = false; }); return n;
  }
  function clearDie() { ctx.diePos = null; const g = die.group; if (!g.visible) return; const y = g.position.y; clock.tween(0.24, (k) => { g.scale.setScalar(Math.max(0.001, 1 - k)); g.position.y = y + k * 0.6; }, ease.in2).then(() => { g.visible = false; g.scale.setScalar(1); }); }

  function burst(kind, id) {
    const c = cups.get(id), p = c ? c.root.position.clone() : V(0, 2, 0); p.y += 0.65;
    if (kind === 'can') { if (c) crew.shotgun(id); }
    else if (kind === 'pushups') crew.pushups(id);
    else if (kind === 'safe') { sfx.safe(); if (c) { c.sv = 5; c.lvx -= 1.6; c.mood = -0.04; c.moodT = 0.5; } for (let i = 0; i < 14; i++) { const w = (i / 14) * 2 * PI; a.set(p.x + Math.cos(w) * 0.42, p.y - 0.5, p.z + sin(w) * 0.42); const s = fx.emit(a, b.set(0, rand(1.6, 3), 0), SAFE[i % 2], 0.42, rand(0.45, 0.75), -1, 1.6, 2); s.len = 0.09; } }
    else if (kind === 'camera') { sfx.camera(); if (!calm()) { a.set(p.x, p.y + 0.4, p.z + 0.4); fx.emit(a, b.set(0, 0, 0), FLASH, 6, 0.24, 0, 1, 2.2); U.uFlash.value.set(1.3, 1.3, 1.4); } if (c) { c.sv = 6; c.lvx -= 1; } }
    else if (kind === 'spark') { sfx.spark?.(); fx.puff(p, 18, '#ff8a5d', 3, 0.34, 1.7); if (c) c.sv = 4; }
    else if (kind === 'hush') fx.lull(1.4); // the sky holds its breath too
    else if (kind === 'first') { // the winner's place on the panel fills: up here the cup jumps for joy at the same moment
      if (!c?.stand) return; if (calm()) return; for (let i = 0; i < 50 * quality.fx; i++) fx.conf1(a.set(p.x + rand(-1.2, 1.2), p.y - 0.4, p.z + 0.3), b.set(rand(-2.4, 2.4), rand(5, 10), rand(0.5, 4)));
      c.sv = -11; crew.hold([c], 0.1).then(() => { if (c.stand) return crew.travel(c, null, 0.46, 1.1, { flip: 1, along: ease.io }).then(() => { if (!c.stand) return; fx.salute(3); c.sq = 0.1; c.sv = -10; hero.thump(4); cam.kick(0, -0.12, 0); fx.dustRing(c.root.position, 10, 1.2, 1.2); }); });
    }
    else if (kind === 'party') { fx.party(1.6); if (c && !calm()) { c.hops = 1; c.hopT = 0; c.hopH = 0.3; c.hopD = 0.3; } }
  }

  // Lights out, one long jump onto the letters, then everything goes off at once.
  async function celebrate(id) {
    const c = cups.get(id); if (!c) return; ctx.over = true; crew.focus(null); ctx.watch = c; c.busy = true; c.sv = -11; fx.dim(0.08); sky.dim(calm() ? 0.8 : 0.4); cam.push(0); cam.look('win', id, 0.9); sfx.riser?.(); await crew.hold([c], 0.14);
    const top = hero.podium(); fx.spot(top, 1, 0.8); fx.dustRing(c.root.position, 14, 1.6, 1.4); c.stand = top; const rope = fx.ribbon(fx.drink, { w: 0.064, life: 0.36, foam: 0, g: 2.6 });
    await crew.travel(c, null, 0.9, 3, { spin: 2, air: 0.18, along: ease.io, each: (k, v) => { a.copy(c.root.position).y += 0.35; b.copy(v).multiplyScalar(0.05); fx.feed(rope, a, b, 1 - k * 0.35); a.x += Math.cos(k * 20) * 0.32; a.z += sin(k * 20) * 0.32; if (Math.random() < 0.5 * quality.fx) fx.bead(a, b.set(rand(-0.5, 0.5), rand(-0.3, 0.9), rand(-0.5, 0.5)).addScaledVector(v, 0.12), rand(0.018, 0.045), fx.drink, 0, 7); if (!calm() && Math.random() < 0.6) fx.emit(a, b.set(rand(-1, 1), rand(-0.5, 1.5), rand(-1, 1)), GOLD, 0.5, 0.6, 5, 1.5, 2.6); } });
    clock.hold?.(100); c.tagOn = 1; c.sq = 0.1; c.sv = -11; hero.thump(4); cam.shake(0.7); cam.kick(0, -0.2, 0); sfx.win(); buzz('win'); fx.dim(1); sky.dim(0.72); fx.party(1e9); fx.show(1); fountain(calm() ? 14 : 46); fx.dustRing(top, 16, 1.6, 1.5); a.copy(top).y += 0.9; fx.splash(a, 34, 1.1, 0.5); fx.puff(a, 40, '#ffd36a', 6, 0.5, 2.2);
    for (let i = 0; i < 130 * quality.fx; i++) fx.conf1(a.set(rand(-2.4, 2.4), 7.2, -12.2), b.set(rand(-2.8, 2.8), rand(6, 12.5), rand(1, 6))); for (const o of cups.values()) if (o !== c) o.party = true; crew.crowd(id); ctx.watch = c; await clock.wait(0.46);
  }
  // The first second goes everywhere; after that the balls leave to the sides, clear of the name and the winner.
  function fountain(n) { let i = 0; const f = () => { if (i++ >= n) return; const s = i % 2 ? 1 : -1, wide = i > 14; fx.spawn(fx.pong, a.set(hero.giant.position.x + (wide ? s * rand(0.8, 1.6) : rand(-1.4, 1.4)), 0.82 * hero.giant.scale.x, hero.giant.position.z + 0.2 + rand(-1, 1)), wide ? b.set(s * rand(3.4, 5.4), rand(7, 10), rand(-1.5, 1.5)) : b.set(rand(-1.9, 1.9), rand(7, 10), rand(3.2, 6.4))); clock.wait(0.055).then(f); }; f(); }
  function calmDown() { ctx.over = false; fx.show(0); fx.partyOff(); fx.dim(1); fx.spot(null); sky.dim(1); for (const c of cups.values()) { c.stand = null; c.cheer = c.party = false; } fx.clearPong(); }
  return { contacts(k) { if (tag.visible) k.add(tag.position.x, TRAY.y, tag.position.z + 0.12, tag.scale.x * 0.4, Math.max(0, tag.position.y - DIE_HALF - 0.1), 0.9 * tag.material.opacity); }, roll, clearDie, burst, celebrate, calmDown, tag, maps, clear() { tag.visible = false; die.group.visible = false; ctx.diePos = null; ctx.watch = null; } };
}
const SAFE = [new THREE.Color('#7fa6ff'), new THREE.Color('#fff1dc')], FLASH = new THREE.Color('#ffffff'), GOLD = new THREE.Color('#ffd36a'), LINT = new THREE.Color('#8fa6e6');
