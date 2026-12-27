// Assembles the 3D world and exposes the same calls the game has always used. The parts live in ./world.
import * as THREE from 'three';
import * as T from './textures.js';
import { WIN } from './board.js';
import { throwDie, dieTurn, DIE_HALF } from './physics.js';
import { sfx, buzz } from './audio.js';
import { V, clamp, lerp, ease, rand, tilePos, groundAt, roundedShape, TRAY, SHELF_Y, SHELF_Z, TH } from './world/common.js';
import { U, gradeU, glows } from './world/shade.js';
import { createShadows } from './world/shadow.js';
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
import { tex, loaded, shrink, setAssetLimit } from './world/assets.js';
import { TIERS, guessTier } from './world/tiers.js';

export { TRAY, tilePos };
const THEMES = { pool: createPool, rooftop: createRooftop, beach: createBeach, cabin: createCabin };
export async function createWorld(canvas, clock, opts = {}) {
  let tierName = opts.tier || guessTier(), Q = TIERS[tierName] || TIERS[(tierName = 'medium')], ratio = Q.ratio; const quality = { ...Q }; setAssetLimit(Q.scan, Q.aniso);
  // The post chain has its own antialiased target, so the canvas only needs one when the chain is off.
  const direct = !Q.post, renderer = new THREE.WebGLRenderer({ canvas, antialias: direct, depth: direct, alpha: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.manual }); renderer.toneMapping = THREE.CustomToneMapping; renderer.toneMappingExposure = 1; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.autoClear = false; renderer.debug.checkShaderErrors = !!opts.manual;
  const wantsPost = (q) => (q.post || !direct) && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
  const scene = new THREE.Scene(), cups = new Map(), ctx = { scene, clock, cups, quality, diePos: null, watch: null, style: opts.style }; let mode = 'full', time = 0, W = 1, H = 1, calm = !!opts.calm, tick = 0, dieBusy = false;
  const cam = createCamera(ctx), camera = cam.camera; ctx.cam = cam; cam.setCalm(calm);
  const sky = createSky(scene, renderer), baker = createBaker(renderer), stairs = createStairs(scene), table = createTable(scene), fx = createFx(scene, { quality }), contacts = createContacts(scene), hero = createHero(scene, clock, fx); Object.assign(ctx, { stairs, fx, sky });
  const crew = createCups(ctx), die = createDie(scene), cards = createCards(ctx, clock); crew.calm(calm); cards.setCalm(calm);
  let setting = null, post = wantsPost(Q) ? createPost(renderer) : null; post?.setup(Q); const shadows = createShadows(renderer, sky.sun); shadows.setup(Q.shadow, Q.taps, Q.soft);
  fx.rest([[-3.9, 4.6], [-4.3, 0.4], [3.8, -1.4], [4.2, 5.2], [3.7, 1.2]]);
  // markers: a soft ring on the current tile, a gold one on the target
  const og = (() => { const s = roundedShape(1.2, 1.2, 0.24); s.holes.push(roundedShape(1.07, 1.07, 0.19)); const g = new THREE.ShapeGeometry(s, 8); g.rotateX(-Math.PI / 2); return g; })(), ring = (c) => { const m = new THREE.Mesh(og, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.7), transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.renderOrder = 2; scene.add(m); return m; }, here = ring('#fff0d2'), aim = ring('#ffc02e'); let hereI = -1, aimI = -1;
  const resTag = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false })), resMaps = [0, 1, 2, 3, 4, 5, 6].map((n) => (n ? T.resultTag(n) : null)); resTag.visible = false; resTag.renderOrder = 9; scene.add(resTag);

  let hour = 0.15;
  // Always baked at the opening hour, so a picture that is rebuilt later is the same picture.
  function bakeAll() { if (!setting) return; const now = sky.tod; sky.time(0.15, true); sky.bakeEnv({ floor: setting.envFloor }); sky.time(now, true); sky.time(hour); cards.env(scene.environment); baker.run(scene, fx.steps, setting.bounce); shadows.redraw(); }
  const linear = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), limit = (p, ms) => Promise.race([p, sleep(ms)]);
  // Builds every shader in `root` without blocking, for the target it will really be drawn to: three keeps
  // separate programs for the canvas and for an HDR target.
  function compile(root, cam2 = camera, home = null) { const old = renderer.getRenderTarget(); if (root === cards.scene) prime(); const wait = renderer.extensions.has('KHR_parallel_shader_compile'); renderer.setRenderTarget(post ? linear : null); const p = wait ? renderer.compileAsync(root, cam2, home) : renderer.compile(root, cam2, home); renderer.setRenderTarget(old); return limit(p, 15000); }
  // The front of the card has no picture until one is dealt; lend it the back's so its shader can be built.
  function prime() { let full = null; const bare = []; cards.scene.traverse((o) => { const m = o.material; if (m?.alphaMap) { if (m.map) full = m; else bare.push(m); } }); if (full) for (const m of bare) for (const k of MAPS) m[k] ||= full[k]; }
  const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'alphaMap', 'emissiveMap', 'aoMap'];
  function textures(root, out = new Set()) { root.traverse((o) => { for (const m of o.material ? [].concat(o.material) : []) { for (const k of MAPS) if (m[k]) out.add(m[k]); for (const u of [m.uniforms, m.userData.uniforms]) for (const k in u || {}) if (u[k]?.value?.isTexture) out.add(u[k].value); } }); return out; }
  // Sends textures to the GPU a few at a time, so the screen behind a loading sign keeps moving.
  async function upload(root) { let t = performance.now(); for (const x of textures(root)) if (x.image && !x.isRenderTargetTexture && !x.isDepthTexture) { renderer.initTexture(x); if (performance.now() - t > 12) { await sleep(0); t = performance.now(); } } }
  // Models are small on screen: their textures are cut to size before they reach the GPU, and still ones
  // are skipped whenever they are out of view of the camera or the sun.
  function trim(root) { root.traverse((o) => { if (!o.isInstancedMesh || !o.castShadow || !o.name) return; o.computeBoundingSphere(); o.frustumCulled = true; for (const m of [].concat(o.material)) for (const k of MAPS) { const x = m[k]; if (x?.image && !x.userData.cut) { x.userData.cut = true; x.source.data = shrink(x.image, Q.props); x.needsUpdate = true; } } }); }
  // Painted and model normal maps need two channels, like the scanned ones.
  function slim(root) { root.traverse((o) => { for (const m of o.material ? [].concat(o.material) : []) { const x = m.normalMap; if (x?.image && !x.isDataTexture && x.format === THREE.RGBAFormat) { x.format = THREE.RGFormat; x.needsUpdate = true; } } }); }
  let themeName = '', themeRun = 0;
  // Builds the new setting first and only then drops the old one, so there is never an empty frame.
  async function setTheme(name = 'pool') {
    if (!THEMES[name]) name = 'pool'; if (name === themeName) return; const run = ++themeRun, next = THEMES[name](scene, { quality }), L = next.light || {}, first = !setting && !opts.manual; next.group.visible = false; if (L.tex) tex(L.tex); if (L.front) tex(L.front, { clamp: true });
    // On the very first load the game starts as soon as its surfaces are there. Models still on their way are
    // held back, prepared, and put in place together.
    const late = first ? holdBack(next.group) : null, models = Promise.resolve(next.ready); await limit(late ? loaded().then(() => limit(models, 350)) : Promise.all([loaded(), models]), 12000); if (late) models.then(() => late.place());
    if (run !== themeRun) { drop(next); return; } ready(next.group); await upload(next.group); if (setting) await compile(next.group, camera, scene); if (run !== themeRun) { drop(next); return; }
    const old = setting; setting = next; themeName = name; if (old) drop(old); next.group.visible = true; sky.theme(next.light); table.felt(next.felt); fx.setBulbs(next.bulbs); fx.motes(next.motes || 'pollen'); hero.theme(next); await limit(loaded(), 6000); bakeAll();
  }
  const ready = (root) => { trim(root); slim(root); glows(root); };
  function holdBack(group) {
    const wait = []; let shown = false; group.add = (...o) => { if (shown || !o[0]?.isInstancedMesh || !o[0].name) THREE.Object3D.prototype.add.apply(group, o); else wait.push(...o); return group; };
    return { async place() { if (!wait.length) { delete group.add; return; } const box = new THREE.Group(); box.add(...wait); ready(box); if (setting) { await upload(box); await compile(box, camera, scene); } delete group.add; shown = true; if (group.parent) { group.add(...wait); shadows.redraw(); } } };
  }
  function drop(t) {
    scene.remove(t.group); const mine = textures(t.group); t.dispose?.(); const kept = textures(scene); for (const x of mine) if (!kept.has(x)) x.dispose();
    t.group.traverse((o) => { if (o.isMesh || o.isPoints || o.isSprite) { if (!o.isSprite) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); for (const m of [].concat(o.material)) m.dispose(); } });
  }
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
  function marker(m, i, k, real) { const on = i >= 0 ? k * (0.72 + Math.sin(time * 6) * (calm ? 0 : 0.28)) : 0; m.material.opacity = lerp(m.material.opacity, on, 1 - Math.exp(-real * 10)); if (i >= 0) { tilePos(i, wq); m.position.set(wq.x, wq.y - TH + 0.012, wq.z); const s = 1 + (m === aim && !calm ? Math.sin(time * 6) * 0.025 + 0.02 : 0); m.scale.set(s, 1, s); } m.visible = m.material.opacity > 0.01; }
  function step(dt, real = dt) {
    time += real; U.uTime.value = time; stairs.step(dt); sky.step(real); fx.step(real, time, sky);
    marker(here, hereI, 0.8, real); marker(aim, aimI, 1, real);
    for (const c of cups.values()) if (c.party && !c.busy && !(c.hops > 0) && Math.sin(time * 9 + c.phi) > 0.9) c.hops = 1;
    crew.step(dt, real, time, camera); hero.step(dt, time); setting?.step(real, time, sky, sky.bulbK); cards.step(real, time); cam.step(real, time);
    contacts.begin(); crew.contacts(contacts); fx.contacts(contacts); hero.contacts(contacts); if (die.group.visible) { const p = die.group.position, g = groundAt(p.x, p.z) + (p.z > TRAY.z0 && p.z < TRAY.z1 && Math.abs(p.x) < TRAY.x1 ? TRAY.y : 0); contacts.add(p.x, g, p.z, 0.4 * die.group.scale.x, Math.max(0, p.y - DIE_HALF - g), 1); } contacts.end();
  }
  function render() {
    const sh = cam.shot?.name; clockGpu(true); renderer.toneMappingExposure = gradeU.uExpose.value;
    if (post) {
      const f = post.final, d = Q.dof && !cards.visible ? (sh === 'close' ? 1 : sh === 'cup' ? 0.55 : sh === 'lobby' || sh === 'win' ? 0.4 : 0) : 0, v = f.dof.value; v.w += (d - v.w) * 0.12; v.x = cam.focus; v.y = sh === 'lobby' ? 5 : 2.6; v.z = sh === 'close' ? 7 : 16; f.dim.value = cards.dim * 0.72; f.blurK.value = Q.levels ? cards.dim : 0; f.bloom.value = 0.34 + sky.night * 0.12;
      post.render(scene, camera, time); if (cards.visible) post.overlay(cards.scene, cards.camera);
    } else {
      renderer.setRenderTarget(null); renderer.clear(); renderer.render(scene, camera); lens.m.uniforms.dim.value = cards.dim * 0.72; renderer.render(lens.scene, lens.camera);
      if (cards.visible) { renderer.clearDepth(); renderer.render(cards.scene, cards.camera); }
    }
    clockGpu(false);
  }
  // Low has no post chain: one multiplied rectangle gives it the same vignette and the same dimming behind a card.
  const lens = (() => { const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, uniforms: { dim: { value: 0 } }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 u; uniform float dim; void main(){ vec2 q = (u - vec2(.5, .54)) * vec2(1.05, .92); vec3 c = mix(vec3(1.), vec3(.16, .19, .36), dim) * (1. - .42 * smoothstep(.18, .82, dot(q, q) * 1.7)); gl_FragColor = vec4(pow(c, vec3(1. / 2.2)), 1.); }' }), o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), q = new THREE.Scene(); o.frustumCulled = false; q.add(o); return { m, scene: q, camera: new THREE.Camera(), o }; })();
  // How long the GPU spends on a frame, where the browser is willing to say. Sampled about twice a second.
  const timer = { ext: null, q: null, wait: false, on: false, n: 0, ms: NaN };
  function clockGpu(start) {
    const gl = renderer.getContext(), T2 = timer; if (!opts.manual && T2.ext === null) T2.ext = renderer.extensions.has('EXT_disjoint_timer_query_webgl2') && renderer.extensions.get('EXT_disjoint_timer_query_webgl2'); if (!T2.ext) return;
    if (!start) { if (T2.on) { gl.endQuery(T2.ext.TIME_ELAPSED_EXT); T2.on = false; T2.wait = true; } return; }
    if (T2.wait) { if (!gl.getQueryParameter(T2.q, gl.QUERY_RESULT_AVAILABLE)) return; if (!gl.getParameter(T2.ext.GPU_DISJOINT_EXT)) { const v = gl.getQueryParameter(T2.q, gl.QUERY_RESULT) / 1e6; T2.ms = T2.ms > 0 ? T2.ms + (v - T2.ms) * 0.3 : v; } T2.wait = false; }
    if (++T2.n % 24) return; T2.q ||= gl.createQuery(); gl.beginQuery(T2.ext.TIME_ELAPSED_EXT, T2.q); T2.on = true;
  }
  function resize(w, h) { W = w; H = h; const r = Math.min(window.devicePixelRatio || 1, ratio); renderer.setDrawingBufferSize(w, h, r); cam.size(w, h); cards.size(w, h); post?.size(w * r, h * r); fx.scale((r * h) / (2 * Math.tan((camera.fov * Math.PI) / 360))); }
  function setRatio(r) { ratio = r; resize(W, H); }
  // Everything that differs between levels is a uniform or a target size, so a switch builds no shaders,
  // except when it turns the post chain on or off.
  function setTier(name) {
    if (!TIERS[name] || name === tierName) return; tierName = name; Q = TIERS[name]; ratio = Q.ratio; quality.fx = Q.fx; shadows.setup(Q.shadow, Q.taps, Q.soft);
    if (wantsPost(Q)) { const fresh = !post; post ||= createPost(renderer); post.setup(Q); if (fresh) { compile(scene); compile(cards.scene, cards.camera); } } else { if (post) { post.dispose(); post = null; compile(scene); compile(cards.scene, cards.camera); } } resize(W, H);
  }
  // Everything on the GPU belongs to the context that just died. Letting go of it now, while that is still
  // free, means nothing old is touched later; three uploads it all again when it is next drawn.
  function release() { for (const s of [scene, cards.scene, lens.scene]) { for (const x of textures(s)) x.dispose(); s.traverse((o) => { if (o.isMesh || o.isPoints) o.geometry.dispose(); if (o.isInstancedMesh) o.dispatchEvent({ type: 'dispose' }); for (const m of o.material ? [].concat(o.material) : []) m.dispose(); }); } for (const x of resMaps) x?.dispose(); linear.dispose(); post?.release(); shadows.dispose(); baker.release(); sky.dispose(); }
  const lost = (e) => { e.preventDefault(); api.lost = true; release(); }, back = () => { timer.q = null; timer.wait = timer.on = false; timer.ext = null; shadows.install(); shadows.setup(Q.shadow, Q.taps, Q.soft, true); api.lost = false; bakeAll(); resize(W, H); }; canvas.addEventListener('webglcontextlost', lost); canvas.addEventListener('webglcontextrestored', back);
  const sample = new THREE.Mesh(crew.liquid.geo, crew.liquid.mat); sample.receiveShadow = true;
  // Draws everything there is once, even what is hidden, so nothing is set up during play.
  function warm() {
    resTag.material.map ||= resMaps[1]; cards.warm?.(renderer); prime(); scene.add(sample); const seen = []; for (const s of [scene, cards.scene]) s.traverse((o) => { if (o.isLight) return; if (!o.visible || o.frustumCulled) seen.push(o, o.visible, o.frustumCulled); o.visible = true; o.frustumCulled = false; }); fx.warm?.();
    const t = post ? linear : null, was = renderer.getRenderTarget(); shadows.redraw(); renderer.setRenderTarget(t); renderer.render(scene, camera); renderer.render(cards.scene, cards.camera); if (post) post.warm(); else renderer.render(lens.scene, lens.camera); renderer.setRenderTarget(was); for (const x of resMaps) if (x) renderer.initTexture(x);
    for (let i = 0; i < seen.length; i += 3) { seen[i].visible = seen[i + 1]; seen[i].frustumCulled = seen[i + 2]; } scene.remove(sample); shadows.redraw();
  }

  // Labels float in front of everything: they take the same tone curve on every level and no shade from what is behind.
  function label(m) { m.toneMapped = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; }
  label(resTag.material); glows(scene); slim(scene); slim(cards.scene); setMode('full'); cam.look('lobby'); await setTheme(opts.theme); sky.time(hour, true); scene.add(sample); await Promise.all([compile(scene), compile(cards.scene, cards.camera)]); scene.remove(sample);
  const api = {
    step, render, resize, setRatio, setTier, get tier() { return tierName; }, snap: cam.snap, setMode, roll, clearDie, burst, celebrate, calmDown, pickTile, pokeSign, renderer, scene, camera, cam, sky, fx, crew, cards, table, hero, stairs, die, cups, lost: false, dieSettled: false,
    look(name, id, t) { cam.look(name, id, t); if (name === 'cup' || name === 'close') ctx.watch = cups.get(id); }, addCup(p, d) { const c = crew.add(p, d); label(c.tag.material); return c; }, removeCup: crew.remove, hop: crew.hop, drink: crew.drink, refill: crew.refill, slideBack: crew.slideBack, launch: crew.launch, swap: crew.swap, cheers: crew.gather, bounce: crew.wobbleEdge, pushups: crew.pushups, halt() { crew.halt(); cards.clear(); resTag.visible = false; die.group.visible = false; ctx.watch = null; ctx.diePos = null; },
    moveSign: hero.move, showCard: cards.show, hideCard: cards.hide, flipCard: cards.flip, moveCard: cards.move, cardRect: cards.rect, tilt: cards.tilt, peek: cam.peek, shake: cam.shake, get ratio() { return ratio; },
    setCalm(v) { calm = v; cam.setCalm(v); crew.calm(v); cards.setCalm(v); }, setSafe: cam.setSafe, setLobby: crew.lobby, mark(i) { hereI = i; }, target(i) { aimI = i; }, glow(i, v = 1) { stairs.tiles[i].glow = v; }, tag(id) { for (const c of cups.values()) c.tagOn = c.id === id ? 1 : 0; ctx.turn = id || ctx.turn; crew.focus(id); }, tagAll(v) { for (const c of cups.values()) c.tagOn = v; }, moveTo(id, i) { cups.get(id).tile = i; },
    // Tells the scene how the game stands: the sky darkens as the leader closes in on Win.
    progress(list) { if (!list.length) return; const s = [...list].sort((a, b) => b.pos - a.pos), top = s[0].pos; crew.ranks(top > 0 && s.length > 1 && s[1].pos < top ? s[0].id : null, s.length > 2 && s[s.length - 1].pos < s[s.length - 2].pos ? s[s.length - 1].id : null); sky.time((hour = 0.15 + 2.75 * (top / WIN) ** 1.15)); stairs.tiles[WIN].hold = top >= 28 ? 0.35 : 0; },
    warm, shadows, get gpuMs() { return timer.ms; }, get post() { return post; },
    setTheme, get theme() { return themeName; }, get setting() { return setting; },
    dispose() { canvas.removeEventListener('webglcontextlost', lost); canvas.removeEventListener('webglcontextrestored', back); post?.dispose(); shadows.dispose(); baker.dispose(); sky.dispose(); linear.dispose(); for (const s of [scene, cards.scene, lens.scene]) { for (const x of textures(s)) x.dispose(); s.traverse((o) => { o.geometry?.dispose?.(); for (const m of o.material ? [].concat(o.material) : []) m.dispose(); }); } renderer.dispose(); },
  };
  return api;
}
