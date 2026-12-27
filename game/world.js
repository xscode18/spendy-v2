// Assembles the 3D world and exposes the same calls the game has always used. The parts live in ./world.
import * as THREE from 'three';
import * as T from './textures.js';
import { WIN } from './board.js';
import { throwDie, dieTurn, DIE_HALF } from './physics.js';
import { sfx, buzz } from './audio.js';
import { V, clamp, lerp, ease, rand, tilePos, groundAt, roundedShape, TRAY, SHELF_Y, SHELF_Z, TH } from './world/common.js';
import { U, gradeU, std, setShadowTier } from './world/shade.js';
import { createBaker } from './world/bake.js';
import { createPost } from './world/post.js';
import { createSky } from './world/sky.js';
import { createStairs } from './world/stairs.js';
import { createTable } from './world/table.js';
import { createPool } from './world/themes/pool.js';
import { createRooftop } from './world/themes/rooftop.js';
import { createBeach } from './world/themes/beach.js';
import { createCabin } from './world/themes/cabin.js';
import { createFx } from './world/fx.js';
import { createCamera } from './world/camera.js';
import { createCards } from './world/cards.js';
import { createCups } from './world/moves.js';
import { createDie } from './world/die.js';
import { createContacts } from './world/contacts.js';
import { createHero } from './world/hero.js';
import { tex, loaded } from './world/assets.js';
import { TIERS, guessTier } from './world/tiers.js';

export { TRAY, tilePos };
const THEMES = { pool: createPool, rooftop: createRooftop, beach: createBeach, cabin: createCabin };
export async function createWorld(canvas, clock, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.manual }); renderer.toneMapping = THREE.CustomToneMapping; renderer.toneMappingExposure = 1; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.autoClear = false;
  let tierName = opts.tier || guessTier(renderer), Q = TIERS[tierName], ratio = Q.ratio; const quality = { ...Q }; setShadowTier(Q.taps, Q.soft);
  const scene = new THREE.Scene(), cups = new Map(), ctx = { scene, clock, cups, quality, diePos: null, watch: null, style: opts.style }; let mode = 'full', time = 0, W = 1, H = 1, calm = !!opts.calm, tick = 0, dieBusy = false;
  const cam = createCamera(ctx), camera = cam.camera; ctx.cam = cam; cam.setCalm(calm);
  const sky = createSky(scene, renderer), baker = createBaker(renderer), stairs = createStairs(scene), table = createTable(scene), fx = createFx(scene, { quality }), contacts = createContacts(scene), hero = createHero(scene, clock, fx); Object.assign(ctx, { stairs, fx, sky });
  const crew = createCups(ctx), die = createDie(scene), cards = createCards(ctx, clock); crew.calm(calm); cards.setCalm(calm);
  let setting = null, post = Q.post ? createPost(renderer) : null; post?.setup(Q); sky.sun.shadow.mapSize.setScalar(Q.shadow);
  fx.rest([[-3.9, 4.6], [-4.3, 0.4], [3.8, -1.4], [4.2, 5.2], [3.7, 1.2]]);
  // markers: a soft ring on the current tile, a gold one on the target
  const og = (() => { const s = roundedShape(1.2, 1.2, 0.24); s.holes.push(roundedShape(1.07, 1.07, 0.19)); const g = new THREE.ShapeGeometry(s, 8); g.rotateX(-Math.PI / 2); return g; })(), ring = (c) => { const m = new THREE.Mesh(og, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.7), transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.renderOrder = 2; scene.add(m); return m; }, here = ring('#fff0d2'), aim = ring('#ffc02e'); let hereI = -1, aimI = -1;
  const resTag = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, toneMapped: false })), resMaps = [0, 1, 2, 3, 4, 5, 6].map((n) => (n ? T.resultTag(n) : null)); resTag.visible = false; resTag.renderOrder = 9; scene.add(resTag);

  function bakeAll() { if (!setting) return; sky.bakeEnv({ floor: setting.envFloor }); cards.env(scene.environment); baker.run(scene, fx.steps, setting.bounce); }
  let themeName = '', themeRun = 0;
  // Builds the new setting first and only then drops the old one, so there is never an empty frame.
  async function setTheme(name = 'pool') {
    if (!THEMES[name]) name = 'pool'; if (name === themeName) return; const run = ++themeRun, next = THEMES[name](scene, { quality }); next.group.visible = !setting; await Promise.race([Promise.all([loaded(), next.ready]), new Promise((r) => setTimeout(r, 12000))]);
    if (run !== themeRun) { drop(next); return; } const old = setting; setting = next; themeName = name; if (old) drop(old); next.group.visible = true; sky.theme(next.light); table.felt(next.felt); fx.setBulbs(next.bulbs); fx.motes(next.motes || 'pollen'); hero.theme(next); bakeAll();
  }
  function drop(t) { scene.remove(t.group); t.dispose?.(); t.group.traverse((o) => { if (o.isMesh || o.isPoints) { o.geometry.dispose(); for (const m of [].concat(o.material)) m.dispose(); } }); }
  function setMode(m) { mode = m; stairs.setMode(m); cards.setMode(m); crew.liquid.dry(m === 'dry'); fx.drinkColor(m === 'dry' ? '#ff3d6e' : '#ffa51f'); }

  /* ----- dice ----- */
  async function roll(n, aimV) {
    const r = throwDie(TRAY, aimV); die.group.visible = true; die.group.scale.setScalar(1); resTag.visible = false; dieBusy = true; api.dieSettled = false; die.inner.quaternion.copy(dieTurn(n, r.up)); ctx.watch = die.group.position; ctx.diePos = die.group.position; let h = 0, lastBuzz = -1; sfx.throwIt(); const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
    await clock.tween(r.time, (_, raw) => { const t = raw * r.time, f = t * r.rate, i = Math.min(r.frames.length - 1, Math.floor(f)), A = r.frames[i], B = r.frames[Math.min(r.frames.length - 1, i + 1)], k = f - i; die.group.position.set(lerp(A[0], B[0], k), lerp(A[1], B[1], k), lerp(A[2], B[2], k)); die.group.quaternion.copy(qa.set(A[3], A[4], A[5], A[6]).slerp(qb.set(B[3], B[4], B[5], B[6]), clamp(k)));
      while (h < r.hits.length && r.hits[h].t <= t) { const x = r.hits[h++]; sfx.die(x.power); if (x.power > 0.3 && t - lastBuzz > 0.06) { lastBuzz = t; buzz(x.power > 0.6 ? 'hard' : 'tap'); } if (x.power > 0.55) cam.shake(x.power * 0.45); if (x.power > 0.3) fx.dustRing(x.p.clone().add(V(0, -DIE_HALF, 0)), 4, 1.2, 1); } });
    api.dieSettled = true; const p = die.group.position.clone(), six = n === 6, one = n === 1, me = cups.get(ctx.turn); resTag.material.map = resMaps[n]; resTag.material.needsUpdate = true; resTag.visible = true; resTag.material.opacity = 1; resTag.material.rotation = 0; sfx.result(n); buzz(six ? 'six' : one ? 'one' : 'result'); fx.puff(p, six ? 34 : one ? 4 : 14, six ? '#ffd23f' : '#ffe2a8', six ? 5 : 3, six ? 0.42 : 0.28, 1.6);
    if (six) { cam.shake(0.4); clock.hold?.(60); fx.party(1.6); if (me) crew.cheer(me.id, 1); for (let i = 0; i < 22; i++) fx.conf1(p.clone().add(V(0, 0.5, 0)), V(rand(-3, 3), rand(5, 9), rand(-3, 2))); } if (one && me) { crew.cheer(me.id, -1); cam.kick(0, -0.05, 0); }
    const big = six ? 1.75 : one ? 1.05 : 1.4; await clock.tween(six ? 0.24 : 0.22, (k, raw) => { resTag.position.set(p.x, p.y + 0.95 + (one ? (1 - ease.in2(raw)) * 0.6 : k * 0.45), p.z); resTag.scale.setScalar(Math.max(0.01, (one ? 1 : k) * big)); die.group.scale.setScalar(1 + Math.sin(raw * Math.PI) * 0.12); }, ease.back);
    if (one) clock.tween(0.24, (k) => { resTag.material.rotation = -0.22 * k; }, ease.back); await clock.wait(0.25); ctx.diePos = null; clock.tween(0.3, (k) => { resTag.material.opacity = 1 - k; resTag.scale.setScalar(big + k * 0.5); }).then(() => { resTag.visible = false; }); dieBusy = false; return n;
  }
  function clearDie() { ctx.diePos = null; if (!die.group.visible) return; const y = die.group.position.y; clock.tween(0.24, (k) => { die.group.scale.setScalar(Math.max(0.001, 1 - k)); die.group.position.y = y + k * 0.6; }, ease.in2).then(() => { die.group.visible = false; die.group.scale.setScalar(1); }); }
  function burst(kind, id) {
    const c = cups.get(id), p = c ? c.root.position.clone().add(V(0, 0.65, 0)) : V(0, 2, 0);
    if (kind === 'can') { sfx.can(); cam.shake(0.75); cam.kick(0, 0, -0.25); clock.hold?.(80); buzz('can'); fx.splash(p, 60, 1.35, 0.7); fx.puff(p, 26, '#fff2dc', 4.5, 0.5, 1.1); hero.can?.(p, clock); if (c) { c.sv = -11; c.wvz += 3; } }
    if (kind === 'pushups') crew.pushups(id); if (kind === 'safe') { sfx.safe(); fx.puff(p, 22, '#8fb2ff', 2.6, 0.32, 1.5); if (c) { c.sv = 5; c.lvx -= 1.4; } } if (kind === 'camera') { sfx.camera(); if (!calm) { fx.emit(p.clone().add(V(0, 0.4, 0.4)), V(), new THREE.Color('#fff'), 9, 0.26, 0, 1, 2.4); U.uFlash.value.set(1.3, 1.3, 1.4); } }
    if (kind === 'spark') { sfx.spark?.(); fx.puff(p, 18, '#ff7d5d', 3, 0.34, 1.5); } if (kind === 'party') fx.party(1.6);
  }
  async function celebrate(id) {
    const c = cups.get(id); if (!c) return; crew.focus(null); ctx.watch = null; c.sv = -11; fx.dim(0.08); sky.dim(0.45); cam.look('win', id, 0.9); sfx.riser?.(); await clock.wait(0.14); const b = hero.podium(); c.stand = b; await crew.travel(c, null, 0.9, 3, { spin: 2, air: 0.18, along: ease.io, each: () => fx.emit(c.root.position, fx.ball(0.4), new THREE.Color('#ffd36a'), 0.5, 0.7, 1, 1.5, 2) });
    clock.hold?.(100); c.tagOn = 1; c.sq = 0.1; c.sv = -11; hero.thump(3); cam.shake(0.7); sfx.win(); buzz('win'); fx.dim(1); sky.dim(1); fx.party(1e9); fx.show(1); fountain(46); fx.puff(b, 40, '#ffd36a', 6, 0.5, 2); for (let i = 0; i < 120 * quality.fx; i++) fx.conf1(V(rand(-2.4, 2.4), 7.2, -12.2), V(rand(-2.6, 2.6), rand(6, 12), rand(1, 6))); for (const o of cups.values()) if (o !== c) o.party = true; await clock.wait(0.46);
  }
  function fountain(n) { let i = 0; const f = () => { if (i++ >= n) return; fx.spawn(fx.pong, V(rand(-1.4, 1.4), 7, -12.4 + rand(-1, 1)), V(rand(-1.9, 1.9), rand(7, 10), rand(3.2, 6.4)), {}); clock.wait(0.055).then(f); }; f(); }
  function calmDown() { fx.show(0); fx.partyOff(); fx.dim(1); sky.dim(1); for (const c of cups.values()) { c.stand = null; c.party = false; } fx.clearPong(); }

  /* ----- pointer ----- */
  const ray = new THREE.Raycaster(), P2 = new THREE.Vector2(), setRay = (x, y) => { P2.set((x / W) * 2 - 1, 1 - (y / H) * 2); ray.setFromCamera(P2, camera); };
  function pickTile(x, y) { setRay(x, y); stairs.mesh.computeBoundingSphere(); const h = ray.intersectObject(stairs.mesh, false)[0]; if (!h) return -1; stairs.press(h.instanceId, -2.4, 4); stairs.tiles[h.instanceId].glow = 0.8; return h.instanceId; }
  function pokeSign(x, y) { setRay(x, y); return hero.poke(ray); }

  /* ----- frame ----- */
  const wq = V();
  function step(dt, real = dt) {
    time += real; U.uTime.value = time; stairs.step(dt); sky.step(real); fx.step(real, time, sky);
    for (const [m, i, k] of [[here, hereI, 0.8], [aim, aimI, 1]]) { const on = i >= 0 ? k * (0.72 + Math.sin(time * 6) * (calm ? 0 : 0.28)) : 0; m.material.opacity = lerp(m.material.opacity, on, 1 - Math.exp(-real * 10)); if (i >= 0) { tilePos(i, wq); m.position.set(wq.x, wq.y - TH + 0.012, wq.z); const s = 1 + (m === aim && !calm ? Math.sin(time * 6) * 0.025 + 0.02 : 0); m.scale.set(s, 1, s); } m.visible = m.material.opacity > 0.01; }
    for (const c of cups.values()) if (c.party && !c.busy && !(c.hops > 0) && Math.sin(time * 9 + c.phi) > 0.9) c.hops = 1;
    crew.step(dt, real, time, camera); hero.step(dt, time); setting?.step(real, time, sky, sky.bulbK); cards.step(real, time); cam.step(real, time);
    contacts.begin(); crew.contacts(contacts); fx.contacts(contacts); hero.contacts(contacts); if (die.group.visible) { const p = die.group.position, g = groundAt(p.x, p.z) + (p.z > TRAY.z0 && p.z < TRAY.z1 && Math.abs(p.x) < TRAY.x1 ? TRAY.y : 0); contacts.add(p.x, g, p.z, 0.4 * die.group.scale.x, Math.max(0, p.y - DIE_HALF - g), 1); } contacts.end();
  }
  function render() {
    const sh = cam.shot?.name;
    renderer.toneMappingExposure = gradeU.uExpose.value; if (post) { const f = post.final, d = Q.dof && !cards.visible ? (sh === 'close' ? 1 : sh === 'cup' ? 0.55 : sh === 'lobby' || sh === 'win' ? 0.4 : 0) : 0; f.dof.value.w += (d - f.dof.value.w) * 0.12; f.dof.value.x = cam.focus; f.dof.value.y = sh === 'lobby' ? 5 : 2.6; f.dof.value.z = sh === 'close' ? 7 : 16; f.dim.value = cards.dim * 0.72; f.blurK.value = Q.dof ? cards.dim : 0; f.bloom.value = 0.34 + sky.night * 0.12; post.render(scene, camera, time); }
    else { renderer.setRenderTarget(null); renderer.clear(); renderer.render(scene, camera); if (cards.dim > 0) veil(); }
    if (cards.visible) { renderer.setRenderTarget(null); renderer.clearDepth(); renderer.render(cards.scene, cards.camera); }
  }
  let vs; function veil() { if (!vs) { vs = new THREE.Scene(); vs.cam = new THREE.Camera(); vs.m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.MeshBasicMaterial({ color: '#070d28', transparent: true, depthTest: false, depthWrite: false })); vs.m.frustumCulled = false; vs.add(vs.m); } vs.m.material.opacity = cards.dim * 0.66; renderer.render(vs, vs.cam); }
  function resize(w, h) { W = w; H = h; const r = Math.min(window.devicePixelRatio || 1, ratio); renderer.setPixelRatio(r); renderer.setSize(w, h, false); cam.size(w, h); cards.size(w, h); post?.size(w * r, h * r); fx.scale((r * h) / (2 * Math.tan((camera.fov * Math.PI) / 360))); }
  function setRatio(r) { ratio = r; resize(W, H); }
  function setTier(name) { if (!TIERS[name] || name === tierName) return; tierName = name; Q = TIERS[name]; ratio = Q.ratio; Object.assign(quality, { fx: Q.fx }); setShadowTier(Q.taps, Q.soft); sky.sun.shadow.mapSize.setScalar(Q.shadow); sky.sun.shadow.map?.dispose(); sky.sun.shadow.map = null; if (Q.post) { post ||= createPost(renderer); post.setup(Q); } else { post?.dispose(); post = null; } resize(W, H); }
  const lost = (e) => { e.preventDefault(); api.lost = true; }, back = () => { api.lost = false; bakeAll(); resize(W, H); }; canvas.addEventListener('webglcontextlost', lost); canvas.addEventListener('webglcontextrestored', back);

  setMode('full'); cam.look('lobby'); await setTheme(opts.theme); sky.time(0.15, true);
  const api = {
    step, render, resize, setRatio, setTier, get tier() { return tierName; }, snap: cam.snap, setMode, roll, clearDie, burst, celebrate, calmDown, pickTile, pokeSign, renderer, scene, camera, cam, sky, fx, crew, cards, table, hero, stairs, die, cups, lost: false, dieSettled: false,
    look(name, id, t) { cam.look(name, id, t); if (name === 'cup' || name === 'close') ctx.watch = cups.get(id); }, addCup: crew.add, removeCup: crew.remove, hop: crew.hop, drink: crew.drink, refill: crew.refill, slideBack: crew.slideBack, launch: crew.launch, swap: crew.swap, cheers: crew.gather, bounce: crew.wobbleEdge, pushups: crew.pushups, halt() { crew.halt(); cards.clear(); resTag.visible = false; die.group.visible = false; ctx.watch = null; ctx.diePos = null; },
    moveSign: hero.move, showCard: cards.show, hideCard: cards.hide, flipCard: cards.flip, moveCard: cards.move, cardRect: cards.rect, tilt: cards.tilt, peek: cam.peek, shake: cam.shake, get ratio() { return ratio; },
    setCalm(v) { calm = v; cam.setCalm(v); crew.calm(v); cards.setCalm(v); }, setSafe: cam.setSafe, setLobby: crew.lobby, mark(i) { hereI = i; }, target(i) { aimI = i; }, glow(i, v = 1) { stairs.tiles[i].glow = v; }, tag(id) { for (const c of cups.values()) c.tagOn = c.id === id ? 1 : 0; ctx.turn = id || ctx.turn; crew.focus(id); }, tagAll(v) { for (const c of cups.values()) c.tagOn = v; }, moveTo(id, i) { cups.get(id).tile = i; },
    // Tells the scene how the game stands: the sky darkens as the leader closes in on Win.
    progress(list) { if (!list.length) return; const s = [...list].sort((a, b) => b.pos - a.pos), top = s[0].pos; crew.ranks(top > 0 && s.length > 1 && s[1].pos < top ? s[0].id : null, s.length > 2 && s[s.length - 1].pos < s[s.length - 2].pos ? s[s.length - 1].id : null); sky.time(0.15 + 2.75 * (top / WIN) ** 1.15); stairs.tiles[WIN].hold = top >= 28 ? 0.35 : 0; },
    warm() { const v = [die.group, resTag, here, aim].map((o) => [o, o.visible]); resTag.material.map = resMaps[1]; v.forEach(([o]) => { o.visible = true; }); fx.warm?.(); renderer.compile(scene, camera); cards.warm?.(renderer); v.forEach(([o, x]) => { o.visible = x; }); },
    setTheme, get theme() { return themeName; }, get setting() { return setting; },
    dispose() { canvas.removeEventListener('webglcontextlost', lost); canvas.removeEventListener('webglcontextrestored', back); post?.dispose(); baker.dispose(); sky.dispose(); scene.traverse((o) => { o.geometry?.dispose?.(); }); renderer.dispose(); },
  };
  return api;
}
