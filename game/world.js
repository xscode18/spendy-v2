// Assembles the 3D world and exposes the same calls the game has always used. The parts live in ./world.
import * as THREE from 'three';
import * as T from './textures.js';
import { WIN } from './board.js';
import { throwDie, dieTurn, DIE_HALF } from './physics.js';
import { sound, sfx, buzz } from './audio.js';
import { LITE, V, clamp, lerp, ease, rand, tilePos, groundAt, roundedShape, TRAY, SHELF_Y, SHELF_Z, TH } from './world/common.js';
import { U, gradeU, glows, plain } from './world/shade.js';
import { createShadows } from './world/shadow.js';
import { createBaker } from './world/bake.js';
import { createPost } from './world/post.js';
import { createSky } from './world/sky.js';
import { createStairs } from './world/stairs.js';
import { createTable, paintTable } from './world/table.js';
import { createPool } from './world/themes/pool.js';
import { createRooftop } from './world/themes/rooftop.js';
import { createBeach } from './world/themes/beach.js';
import { createCabin } from './world/themes/cabin.js';
import { createFx } from './world/fx.js';
import { createCamera } from './world/camera.js';
import { createCards } from './world/cards.js';
import { createCups, createShow } from './world/moves.js';
import { createDie } from './world/die.js';
import { createContacts } from './world/contacts.js';
import { createHero } from './world/hero.js';
import { thin } from './world/shapes.js';
import { tex, loaded, shrink, setAssetLimit, startQuick, sharpen, curtain, discard } from './world/assets.js';
import { setupPack, holdPacking, packs, packed, pack, brief, revive } from './world/pack.js';
import { TIERS, guessTier } from './world/tiers.js';

export { TRAY, tilePos };
// The hour for the leader's tile: a long golden afternoon, sunset two rows from the top, night on the last row.
const HOURS = [[0, 0.1], [14, 0.35], [22, 0.75], [27, 1.15], [29, 1.7], [31, 2.6], [34, 2.95]];
const dayAt = (i) => { let k = 1; while (k < HOURS.length - 1 && i > HOURS[k][0]) k++; const [a, x] = HOURS[k - 1], [b, y] = HOURS[k]; return lerp(x, y, clamp((i - a) / (b - a))); };
const THEMES = { pool: createPool, rooftop: createRooftop, beach: createBeach, cabin: createCabin };
export async function createWorld(canvas, clock, opts = {}) {
  let tierName = opts.tier || guessTier(), Q = TIERS[tierName] || TIERS[(tierName = 'medium')], ratio = Q.ratio; const quality = { ...Q }; setAssetLimit(Q.scan, Q.aniso); LITE.v = Q.lite ? 1 : 0;
  startQuick(!opts.manual); holdPacking(!opts.manual); // A message comes back sooner than the shortest timer, and still lets a touch or a key go first.
  const post0 = new MessageChannel(), waits = []; post0.port1.onmessage = () => waits.shift()?.(); const breathe = () => new Promise((r) => { waits.push(r); post0.port2.postMessage(0); });
  // Runs something that paints in small steps, a few milliseconds at a time.
  async function bit(steps) { let t = performance.now(); for (const _ of steps) if (!opts.manual && performance.now() - t > 40) { await breathe(); t = performance.now(); } }
  // The post chain has its own antialiased target, so the canvas only needs one when the chain is off.
  const direct = !Q.post, renderer = new THREE.WebGLRenderer({ canvas, antialias: direct, depth: direct, alpha: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.manual }); renderer.toneMapping = THREE.NoToneMapping; renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.toneMappingExposure = 0; /* the shaders do both themselves, see shade.js */ renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.autoClear = false; renderer.debug.checkShaderErrors = !!opts.manual; if (opts.size) renderer.setDrawingBufferSize(...opts.size, Math.min(window.devicePixelRatio || 1, ratio)); setupPack(renderer);
  const small = () => (Q.lite ? 0.42 : 0), canHdr = renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'), wantsPost = (q) => (q.post || !direct) && canHdr;
  const scene = new THREE.Scene(), cups = new Map(), ctx = { scene, clock, cups, quality, diePos: null, fresh() { soon = Math.max(soon, 0.4); }, watch: null, style: opts.style }; let mode = 'full', time = 0, W = 1, H = 1, calm = !!opts.calm, tick = 0, dieBusy = false;
  const extra = { beat: 0, calm: false }, cam = createCamera(ctx), camera = cam.camera; ctx.cam = cam; cam.setCalm(calm);
  // Most of this paints pictures. A breath between the parts keeps the loading screen moving.
  // The setting comes first, so its pictures and models travel while the table is painted.
  const sky = createSky(scene, renderer), baker = createBaker(renderer); let opening = open(opts.theme, !opts.manual); await breathe(); const stairs = createStairs(scene); await breathe(); await bit(paintTable(opening.next.felt)); const table = createTable(scene, opening.next.felt); await breathe(); const fx = createFx(scene, { quality }), contacts = createContacts(scene), hero = createHero(scene, clock, fx); Object.assign(ctx, { stairs, fx, sky, podium: hero.podium(), perch: hero.perch, feet: hero.feet }); fx.behind(ctx.podium.x); await breathe();
  const crew = createCups(ctx), die = createDie(scene); await breathe(); const cards = createCards(ctx, clock); await breathe(); crew.calm(calm); cards.setCalm(calm);
  let setting = null, chain = null, post = wantsPost(Q) ? (chain = createPost(renderer)) : null; post?.setup(Q); const shadows = createShadows(renderer, sky.sun); shadows.setup(Q.shadow, Q.taps, Q.soft, false, small()); shadows.whole(!!opts.manual);
  fx.rest([[-3.9, 4.6], [-4.3, 0.4], [3.8, -1.4], [4.2, 5.2], [3.7, 1.2]]);
  // markers: a soft ring on the current tile, a gold one on the target
  const og = (() => { const s = roundedShape(1.2, 1.2, 0.24); s.holes.push(roundedShape(1.07, 1.07, 0.19)); const g = new THREE.ShapeGeometry(s, 8); g.rotateX(-Math.PI / 2); return g; })(), ring = (c) => { const m = new THREE.Mesh(og, new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.7), transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); m.renderOrder = 2; scene.add(m); return m; }, here = ring('#fff0d2'), aim = ring('#ffc02e'); let hereI = -1, aimI = -1;

  let hour = 0.15;
  // Always baked at the opening hour, so a picture that is rebuilt later is the same picture.
  function bakeAll() { if (!setting) return; const now = sky.tod; sky.time(0.15, true); sky.bakeEnv({ floor: setting.envFloor }); sky.time(now, true); sky.time(hour); cards.env(scene.environment); baker.run(scene, fx.steps, setting.bounce); shadows.redraw(); }
  const linear = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType }), sleep = (ms) => new Promise((r) => setTimeout(r, ms)), limit = (p, ms) => Promise.race([p, sleep(ms)]);
  // Hands the shaders of everything in `list` to the graphics chip and goes on without asking whether they are done: asking is
  // what makes a page wait. `done` asks in a way that does not. Where the browser has no such way nothing is ordered ahead for
  // the first picture and warm() builds a few at a time: asked for all at once, the first question would wait for every one.
  const patient = renderer.extensions.has('KHR_parallel_shader_compile'), aside = canHdr ? linear : null;
  async function order(list) { let t = performance.now(); for (const { o, s, c } of list) { if (!o.parent) continue; renderer.compile(o, c, s); if (performance.now() - t > 10) { await breathe(); t = performance.now(); } } }
  const done = (list) => (patient ? limit(Promise.all(list.filter((x) => x.o.parent).map(({ o, s, c }) => renderer.compileAsync(o, c, s))), 15000) : null);
  // The front of the card has no picture until one is dealt; lend it the back's so its shader can be built.
  function prime() { let full = null; const bare = []; cards.scene.traverse((o) => { const m = o.material; if (m?.name === 'face') { if (m.map) full = m; else bare.push(m); } }); if (full) for (const m of bare) for (const k of MAPS) m[k] ||= full[k]; }
  const MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'alphaMap', 'emissiveMap', 'aoMap'];
  function textures(root, out = new Set()) { root.traverse((o) => { for (const m of o.material ? [].concat(o.material) : []) { for (const k of MAPS) if (m[k]) out.add(m[k]); for (const u of [m.uniforms, m.userData.uniforms]) for (const k in u || {}) if (u[k]?.value?.isTexture) out.add(u[k].value); } }); return out; }
  // Sends textures to the GPU a few at a time, so the screen behind a loading sign keeps moving.
  async function upload(root, now) { const small = Promise.all(squeeze(root)); if (!now) await limit(small, 4000); let t = performance.now(); for (const x of textures(root)) if (x.image && !x.isRenderTargetTexture && !x.isDepthTexture) { renderer.initTexture(x); if (performance.now() - t > 12) { await sleep(0); t = performance.now(); } } }
  // Models are small on screen: their textures are cut to size before they reach the GPU, and still ones
  // are skipped whenever they are out of view of the camera or the sun.
  function trim(root) { root.traverse((o) => { if (quality.lite && o.isInstancedMesh && o.name) thin(o.geometry); if (!o.isInstancedMesh || !o.castShadow || !o.name) return; o.computeBoundingSphere(); o.frustumCulled = true; if (o.count > 1) o.userData.sieve = true; for (const m of [].concat(o.material)) for (const k of MAPS) { const x = m[k]; if (x?.image && !x.userData.cut) { x.userData.cut = true; if (packs()) x.userData.max = Q.props; else { x.source.data = shrink(x.image, Q.props); x.needsUpdate = true; } } } }); }
  // Packs every picture in `root` that is not packed yet (pack.js). Labels stay as painted: they are small and all text.
  function squeeze(root) {
    const out = []; root.traverse((o) => { if (o.isSprite) return; for (const m of o.material ? [].concat(o.material) : []) { const clear = !!o.name && m.alphaTest > 0, go = (x, kind) => { const p = x?.isTexture && pack(x, { kind, max: x.userData.max, clear }); if (p) out.push(p); };
      for (const k of MAPS) go(m[k], k === 'normalMap' ? 'n' : undefined); for (const u of [m.uniforms, m.userData.uniforms]) for (const k in u || {}) go(u[k]?.value); } }); return out;
  }
  // Things painted during play (a new cup, a dealt card) are packed shortly after they first appear.
  let known = -1, soon = 0; function tidy(dt) { const n = renderer.info.memory.textures; if (n !== known) { known = n; soon = 0.4; } else if (soon > 0 && (soon -= dt) <= 0) { squeeze(scene); squeeze(cards.scene); } }
  // Painted and model normal maps need two channels, like the scanned ones.
  function slim(root) { root.traverse((o) => { for (const m of o.material ? [].concat(o.material) : []) { const x = m.normalMap; if (x?.image && !x.isDataTexture && x.format === THREE.RGBAFormat) { x.format = THREE.RGFormat; x.needsUpdate = true; } } }); }
  // Instances with and without their own colours would need separate programs. A few white ones cost nothing.
  function whiten(root) { root.traverse((o) => { if (o.isInstancedMesh && !o.instanceColor && !Array.isArray(o.material) && plain(o.material)) o.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(o.count * 3).fill(1), 3); }); }
  let themeName = '', themeRun = 0; const WARM = 30; // a layer nothing else uses
  // Starts building a setting, out of sight. On the very first load the game starts as soon as its surfaces are there: models
  // are held back, prepared once the game is on screen, and put in place together.
  function open(name = 'pool', first = false) {
    if (!THEMES[name]) name = 'pool'; const lite = LITE.v; LITE.v = quality.lite ? 2 : 0; const next = THEMES[name](scene, { quality }), L = next.light || {}; LITE.v = lite; next.group.visible = false; if (L.tex) tex(L.tex); if (L.front) tex(L.front, { clamp: true });
    return { name, next, late: first ? holdBack(next.group) : null, models: Promise.resolve(next.ready) };
  }
  let arrive = null;
  function enter(name, next) { setting = next; if (calm) next.calm?.(true); themeName = name; next.group.visible = true; sky.theme(next.light); table.felt(next.felt); fx.setBulbs(next.bulbs); fx.motes(next.motes || 'pollen'); fx.skyline(next.skyline, next.shells); hero.theme(next); }
  // The first setting. Everything the first picture shows is in the scene before the wait for its files begins, so the
  // graphics chip can build the shaders in the meantime.
  async function begin() {
    const { name, next, late, models } = opening, run = ++themeRun; opening = null; if (late) ready(next.group); enter(name, next); if (patient) { sky.bakeEnv({ floor: next.envFloor }, true); cards.env(scene.environment); baker.order(); post?.order(); } const shaders = patient ? order(everything().filter(shown)) : null;
    await limit(late ? loaded().then(() => performance.mark?.('sendy-needs')) : Promise.all([loaded(), models]), 12000); if (late) arrive = () => models.then(() => late.place()); else ready(next.group); await shaders; if (opts.manual) await limit(packed(true), 4000); if (run !== themeRun) return; await upload(next.group, true); bakeAll();
  }
  // Builds the new setting first and only then drops the old one, so there is never an empty frame.
  async function setTheme(name = 'pool') {
    if (!THEMES[name]) name = 'pool'; if (name === themeName) return; const run = ++themeRun, { next, models } = open(name); await limit(Promise.all([loaded(), models]), 12000);
    if (run !== themeRun) { drop(next); return; } ready(next.group); await upload(next.group); { const l = everything(next.group); await order(l); await done(l); } if (run !== themeRun) { drop(next); return; }
    const old = setting; enter(name, next); if (old) drop(old); await limit(loaded(), 6000); bakeAll(); if (old) shade(next.group);
  }
  // The shadow map has shaders of its own (leaves with holes, thin things). They are built now, behind the wipe.
  function shade(root) { const cull = []; root.traverse((o) => { if (o.castShadow && o.frustumCulled) { cull.push(o); o.frustumCulled = false; } }); const c = camera.clone(), was = renderer.getRenderTarget(); c.layers.set(WARM); scene.traverse((o) => { if (o.isLight) o.layers.enable(WARM); }); shadows.redraw(); renderer.setRenderTarget(linear); renderer.render(scene, c); renderer.setRenderTarget(was); for (const o of cull) o.frustumCulled = true; shadows.redraw(); }
  const ready = (root) => { whiten(root); trim(root); slim(root); glows(root); };
  function holdBack(group) {
    const wait = []; let shown = false; group.add = (...o) => { if (shown || !o[0]?.isInstancedMesh || !o[0].name) THREE.Object3D.prototype.add.apply(group, o); else wait.push(...o); return group; };
    return { async place() { if (!wait.length) { delete group.add; return; } const box = new THREE.Group(); box.add(...wait); ready(box); if (setting) { await upload(box); const l = everything(box); await order(l); await done(l); } delete group.add; shown = true; if (group.parent) { group.add(...wait); shade(group); } } };
  }
  function drop(t) {
    scene.remove(t.group); const mine = textures(t.group); t.dispose?.(); const kept = textures(cards.scene, textures(scene)); for (const x of mine) if (!kept.has(x)) { x.dispose(); discard(x); }
    t.group.traverse((o) => { if (o.isMesh || o.isPoints || o.isSprite) { if (!o.isSprite) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); for (const m of [].concat(o.material)) m.dispose(); } });
  }
  function setMode(m) { mode = m; stairs.setMode(m); cards.setMode(m); crew.liquid.dry(m === 'dry'); fx.drinkColor(m === 'dry' ? '#ff3d6e' : '#ffa51f'); }

  /* ----- dice, bursts and the win: see moves.js ----- */
  const state = { dieSettled: false }, show = createShow(ctx, { crew, die, hero, state }), { roll, clearDie, burst, celebrate, calmDown } = show;

  /* ----- pointer ----- */
  const ray = new THREE.Raycaster(), P2 = new THREE.Vector2(), setRay = (x, y) => { P2.set((x / W) * 2 - 1, 1 - (y / H) * 2); ray.setFromCamera(P2, camera); };
  function pickTile(x, y) { setRay(x, y); stairs.mesh.computeBoundingSphere(); const h = ray.intersectObject(stairs.mesh, false)[0]; if (!h) return -1; stairs.press(h.instanceId, -2.4, 4); stairs.tiles[h.instanceId].glow = 0.8; return h.instanceId; }
  function pokeSign(x, y) { setRay(x, y); return hero.poke(ray); }

  /* ----- frame ----- */
  const wq = V(), winGlow = new THREE.Color(0.34, 0.17, 0.035);
  // A ring is gone within 80 ms of being told to leave, and only then shows up on another tile. The one under the cup springs out from below its tile.
  function marker(m, i, k, real) {
    const o = m.material, u = m.userData; if (i >= 0 && u.at !== i && o.opacity < 0.01) { u.at = i; u.t = 0; } const on = i >= 0 && u.at === i; u.t += real;
    o.opacity = on ? lerp(o.opacity, k * (0.72 + Math.sin(time * 6) * (calm ? 0 : 0.28)), 1 - Math.exp(-real * 14)) : Math.max(0, o.opacity - (real * k) / 0.08); if (!on && o.opacity === 0) u.at = -1;
    if (on) { tilePos(i, wq); m.position.set(wq.x, wq.y - TH + 0.012, wq.z); const s = calm ? 1 : m === aim ? 1.02 + Math.sin(time * 6) * 0.025 : 1 - 0.2 * Math.exp(-u.t * 9) * Math.cos(u.t * 22); m.scale.set(s, 1, s); } m.visible = o.opacity > 0.01;
  }
  // The ring never stays on a tile its cup has left: it goes at the first lift-off and waits for the next `mark`.
  let owner = null; const left = () => { const c = cups.get(ctx.turn); if (hereI < 0) owner = null; else if (c && c.tile === hereI && c.dest === null) owner = c; return !!owner && (owner.dest !== null || owner.tile !== hereI); };
  function step(dt, real = dt) {
    time += real; U.uTime.value = time; if (packs()) tidy(real); stairs.step(dt); sky.step(real); fx.step(real, time, sky, camera.position);
    marker(here, left() ? -1 : hereI, 0.8, real); marker(aim, aimI, 1, real);
    for (const c of cups.values()) if (c.party && !c.busy) crew.bop(c, time);
    crew.step(dt, real, time, camera); { const on = cam.shot?.name === 'win'; hero.winning = on ? (calm ? 2 : 1) : 0; extra.win = on; fx.clear = on && cam.since > 1.6; } hero.step(dt, time); extra.beat = sound?.beat || 0; extra.calm = calm; setting?.step(real, time, sky, sky.bulbK, extra); cards.step(real, time); cam.step(real, time);
    contacts.begin(); crew.contacts(contacts); fx.contacts(contacts); hero.contacts(contacts); show.contacts(contacts); tilePos(WIN, wq); contacts.add(wq.x, wq.y - TH + 0.004, wq.z, 0.55, 0, 0.35, 1, 0, 1, winGlow); if (die.group.visible) { const p = die.group.position, g = groundAt(p.x, p.z) + (p.z > TRAY.z0 && p.z < TRAY.z1 && Math.abs(p.x) < TRAY.x1 ? TRAY.y : 0); U.uShK.value.z = clamp((p.y - DIE_HALF * 1.3 - g) * 1.1, 0, 1.6); contacts.add(p.x, g, p.z, DIE_HALF * 1.02 * die.group.scale.x, Math.max(0, p.y - DIE_HALF - g), 1, 1, die.yaw(), 1); } contacts.end();
  }
  let resting = false;
  function render() { if (resting) return; clockGpu(true); paint(renderer.domElement.height); clockGpu(false); }
  // `high` is the height of the whole picture in pixels, which is more than the canvas has while a large one is drawn in pieces.
  // Between those pieces nothing may change (`still`).
  // The panels at the end cover more than half of the picture for as long as people read them. What lies wholly behind one is not
  // drawn. It leaves the camera's layer and nothing else, so it still throws its shadow. A picture (`still`) always has everything.
  const under = new Set(), covered = { at: -1, frames: 0 };
  function cover(still) { const b = cam.shot?.name === 'win' && !still && !cam.free && !cam.shift && !cards.visible ? cam.covered : 0; covered.frames = b === covered.at ? covered.frames + 1 : 0; covered.at = b; return b > 0.2 && covered.frames > 26 ? b * 2 - 1 : -1; }
  function tuck(o, from, view) { if (!o.visible) return; if ((o.isMesh || o.isPoints) && o.frustumCulled && !(from > -1 && !view.intersectsObject(o)) !== !under.has(o)) { if (under.has(o)) { under.delete(o); o.layers.enable(0); } else if (o.layers.isEnabled(0)) { under.add(o); o.layers.disable(0); } } const c = o.children; for (let i = 0; i < c.length; i++) tuck(c[i], from, view); }
  function paint(high, still) {
    const sh = cam.shot?.name; ctx.soft = !!post && Q.levels > 0 && cards.dim > 0.25; { const from = cover(still), view = crew.draw(camera, high, still, from); if (from > -1) tuck(scene, from, view); else if (under.size) { for (const o of under) o.layers.enable(0); under.clear(); } }
    if (post) {
      const f = post.final, d = Q.dof && !cards.visible ? (sh === 'close' ? 1 : sh === 'cup' ? 0.55 : sh === 'lobby' || sh === 'win' ? 0.4 : 0) : 0, v = f.dof.value; if (!still) v.w += (d - v.w) * 0.12; v.x = cam.focus; v.y = sh === 'lobby' ? 5 : 2.6; v.z = sh === 'close' ? 7 : 16; f.dim.value = cards.dim * 0.72; f.blurK.value = Q.levels ? cards.dim : 0; f.bloom.value = 0.34 + sky.night * 0.12;
      post.render(scene, camera, time); if (cards.visible) post.overlay(cards.scene, cards.camera);
    } else {
      renderer.toneMappingExposure = gradeU.uExpose.value; renderer.setRenderTarget(null); renderer.clear(); renderer.render(scene, camera); lens.m.uniforms.dim.value = cards.dim * 0.72; renderer.render(lens.scene, lens.camera);
      if (cards.visible) { renderer.clearDepth(); renderer.render(cards.scene, cards.camera); } renderer.toneMappingExposure = 0;
    }
  }
  // A picture larger than the screen (photo mode, the winner card) is drawn in pieces the size of the screen, so nothing on the
  // graphics chip has to grow for it. Each piece overlaps the last by more than a glow reaches, and that rim is thrown away.
  function picture(w, h, g) {
    const el = renderer.domElement, X = el.width, Y = el.height, k = Math.min(window.devicePixelRatio || 1, ratio), rim = post ? 96 : 64, step = (n) => Math.max(32, Math.floor((n - rim * 2) / 32) * 32), win = post ? post.final.win.value : lens.m.uniforms.win.value;
    shadows.redraw(); cam.size(w / k, h / k); fx.scale(h / (2 * Math.tan((camera.fov * Math.PI) / 360)));
    for (let y = 0; ; y += step(Y)) { for (let x = 0; ; x += step(X)) {
      camera.setViewOffset(w, h, x, y, X, Y); win.set(x / w, 1 - (y + Y) / h, X / w, Y / h); paint(h, true); const a = x ? rim : 0, b = y ? rim : 0; g.drawImage(el, a, b, X - a, Y - b, x + a, y + b, X - a, Y - b); if (x + X >= w) break; } if (y + Y >= h) break; }
    win.set(0, 0, 1, 1); camera.clearViewOffset();
  }
  // Low has no post chain: one rectangle over the picture gives it the same vignette. Behind a card it cannot blur, so what is there goes much
  // darker instead and a third of it turns to plain navy, which takes the colour and the edge off the words on the tiles round the card.
  const lens = (() => { const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, transparent: true, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, uniforms: { dim: { value: 0 }, win: { value: new THREE.Vector4(0, 0, 1, 1) } }, vertexShader: 'varying vec2 u; uniform vec4 win; void main(){ u = win.xy + uv * win.zw; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'varying vec2 u; uniform float dim; void main(){ vec2 q = (u - vec2(.5, .54)) * vec2(1.05, .92); float d = dim * 1.39, c = mix(1., .06, d) * (1. - .42 * smoothstep(.18, .82, dot(q, q) * 1.7)); gl_FragColor = vec4(vec3(.040, .044, .098) * d, pow(c, 1. / 2.2)); }' }), o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m), q = new THREE.Scene(); o.frustumCulled = false; q.add(o); return { m, scene: q, camera: new THREE.Camera(), o }; })();
  // How long the GPU spends on a frame, where the browser is willing to say. Sampled about twice a second.
  const timer = { ext: null, q: null, wait: false, on: false, n: 0, ms: NaN };
  function clockGpu(start) {
    const gl = renderer.getContext(), T2 = timer; if (!opts.manual && T2.ext === null) T2.ext = (gl.getExtension('EXT_disjoint_timer_query_webgl2') || false); if (!T2.ext) return;
    if (!start) { if (T2.on) { gl.endQuery(T2.ext.TIME_ELAPSED_EXT); T2.on = false; T2.wait = true; } return; }
    if (T2.wait) { if (!gl.getQueryParameter(T2.q, gl.QUERY_RESULT_AVAILABLE)) return; if (!gl.getParameter(T2.ext.GPU_DISJOINT_EXT)) { const v = gl.getQueryParameter(T2.q, gl.QUERY_RESULT) / 1e6; T2.ms = T2.ms > 0 ? T2.ms + (v - T2.ms) * 0.3 : v; } T2.wait = false; }
    if (++T2.n % 24) return; T2.q ||= gl.createQuery(); gl.beginQuery(T2.ext.TIME_ELAPSED_EXT, T2.q); T2.on = true;
  }
  // Asking for the size it already has would throw the picture away and wait for the graphics chip.
  function resize(w, h) { W = w; H = h; resting = false; const r = Math.min(window.devicePixelRatio || 1, ratio), el = renderer.domElement; if (el.width !== Math.floor(w * r) || el.height !== Math.floor(h * r) || renderer.getPixelRatio() !== r) renderer.setDrawingBufferSize(w, h, r); cam.size(w, h); cards.size(w, h); post?.size(w * r, h * r); fx.scale((r * h) / (2 * Math.tan((camera.fov * Math.PI) / 360))); }
  cam.cam.onLens = () => fx.scale((renderer.domElement.height) / (2 * Math.tan((camera.fov * Math.PI) / 360)));
  function setRatio(r) { ratio = r; resize(W, H); }
  // Everything that differs between levels is a uniform or a target size, so a switch builds no shaders. The post chain keeps
  // its own even while Low does without it, and a phone that starts on Low builds them ahead of time (warm).
  function setTier(name) {
    if (!TIERS[name] || name === tierName) return; tierName = name; Q = TIERS[name]; ratio = Q.ratio; quality.fx = Q.fx; quality.near = Q.near; quality.lite = Q.lite; shadows.setup(Q.shadow, Q.taps, Q.soft, false, small());
    if (wantsPost(Q)) { post = chain ||= createPost(renderer); post.setup(Q); } else { post?.free(); post = null; } resize(W, H);
  }
  // Everything on the GPU belongs to the context that just died. Letting go of it now, while that is still
  // free, means nothing old is touched later; three uploads it all again when it is next drawn.
  function release() { for (const s of [scene, cards.scene, lens.scene]) { for (const x of textures(s)) x.dispose(); s.traverse((o) => { if (o.isMesh || o.isPoints) o.geometry.dispose(); if (o.isInstancedMesh) o.dispatchEvent({ type: 'dispose' }); for (const m of o.material ? [].concat(o.material) : []) m.dispose(); }); } for (const x of show.maps) x?.dispose(); linear.dispose(); chain?.release(); shadows.dispose(); baker.release(); sky.dispose(); }
  const lost = (e) => { e.preventDefault(); api.lost = true; release(); }, back = () => { timer.q = null; timer.wait = timer.on = false; timer.ext = null; shadows.install(); shadows.setup(Q.shadow, Q.taps, Q.soft, true, small()); limit(revive(textures(cards.scene, textures(scene))), 8000).then(() => { api.lost = false; bakeAll(); resize(W, H); }); }; canvas.addEventListener('webglcontextlost', lost); canvas.addEventListener('webglcontextrestored', back);
  // Draws everything there is once, even what is hidden, so nothing is set up during play. A few things at a time: in one
  // go it would freeze the loading screen for as long as the graphics chip needs to finish every shader. A real start
  // only waits for what the first picture shows; the rest follows in the background while names are typed in.
  let sharpening = 0; function everything(root) { const out = []; for (const [s, c] of root ? [[scene, camera]] : [[scene, camera], [cards.scene, cards.camera]]) (root || s).traverse((o) => { if (o.material && !o.isLight) out.push({ o, s, c }); }); return out; }
  const shown = ({ o, s }) => { if (s !== scene) return false; if (o.isSprite) return true; for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  // One small picture of up to nine things, in the target they are really drawn to. All flags are put back at once.
  function piece(list, shadow) {
    const s = list[0].s, cam2 = list[0].c.clone(), was = [], back = renderer.getRenderTarget(), set = (o) => { was.push(o, o.visible, o.frustumCulled); o.visible = true; o.frustumCulled = false; }; cam2.layers.set(WARM); s.traverse((o) => { if (o.isLight) o.layers.enable(WARM); });
    for (const { o } of list) { for (let p = o; p; p = p.parent) if (!p.visible || p === o) set(p); if (!shadow) o.layers.enable(WARM); } shadows.pause(!shadow); if (shadow) shadows.redraw(); renderer.setRenderTarget(aside); renderer.render(s, cam2); renderer.setRenderTarget(back); shadows.pause(false);
    if (!shadow) for (const { o } of list) o.layers.disable(WARM); for (let i = was.length - 3; i >= 0; i -= 3) { was[i].visible = was[i + 1]; was[i].frustumCulled = was[i + 2]; }
  }
  async function pieces(list, gap = 0) { for (const s of [scene, cards.scene]) { const l = list.filter((x) => x.s === s && x.o.parent); for (let i = 0; i < l.length; i += opts.manual ? 9 : 4) { if (api.lost) return; piece(l.slice(i, i + (opts.manual ? 9 : 4))); await sleep(gap); } } }
  async function warm() {
    show.tag.material.map ||= show.maps[1]; if (opts.manual) { cards.warm?.(renderer); prime(); } const all = everything(), now = opts.manual ? all : all.filter(shown), rest = opts.manual ? [] : all.filter((x) => !shown(x));
    piece(all.filter((x) => x.s === scene && x.o.castShadow), true); await breathe(); await pieces(now); if (post) await post.warm(opts.manual); else { renderer.setRenderTarget(null); renderer.render(lens.scene, lens.camera); } shadows.redraw(); await breathe();
    clearTimeout(sharpening); sharpening = setTimeout(async () => { try { curtain(); holdPacking(false); const models = arrive?.(); arrive = null; cards.warm?.(renderer); prime(); await breathe(); if (rest.length) { if (patient) { await order(rest); await done(rest); } await pieces(rest, 50); shadows.redraw(); } if (canHdr) { if (!chain) (chain = createPost(renderer)).setup(TIERS.medium); if (patient) { chain.order(true); await sleep(600); } await chain.warm(true, () => sleep(50)); }
      if (small()) { shadows.setup(Q.shadow, Q.taps, Q.soft, false, 0); piece(everything().filter((x) => x.s === scene && x.o.castShadow), true); shadows.setup(Q.shadow, Q.taps, Q.soft, false, small()); } // small things throw no shadow on Low, but do after a step up
      for (const x of show.maps) if (x) { renderer.initTexture(x); await sleep(30); } opts.style?.paint?.(); await models; await sharpen(); } catch (e) { console.warn(e); } }, opts.manual ? 700 : 0);
  }

  // Labels float in front of everything: they take the same tone curve on every level and no shade from what is behind.
  // `tail` slides the pointed part of a name plate along the plate (moves.js, inside), so it still points at the cup when the plate cannot.
  const TAIL = '#ifdef USE_MAP\n vec2 lu = vMapUv; if (lu.y < .281 || lu.y > .648) lu.x -= uTail; diffuseColor *= texture2D(map, lu);\n#endif';
  function label(m) { const tail = (m.userData.tail = { value: 0 }); m.onBeforeCompile = (s) => { s.uniforms.uTail = tail; s.fragmentShader = `uniform float uTail;\n${s.fragmentShader.replace('#include <map_fragment>', TAIL)}`; }; m.customProgramCacheKey = () => 'label'; m.toneMapped = true; m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; }
  label(show.tag.material); for (const b of crew.badges) label(b.material); glows(scene); whiten(scene); slim(scene); slim(cards.scene); await bit(stairs.paintMode(opts.mode || 'full')); setMode(opts.mode || 'full'); squeeze(scene); squeeze(cards.scene); cam.look('lobby'); await begin(); sky.time(hour, true); prime(); if (opts.manual) await limit(packed(), 6000); else await done(everything().filter(shown)); // bumps are still being worked out: until they arrive a surface is smooth
  const api = {
    step, render, resize, setRatio, setTier, get tier() { return tierName; }, snap: cam.snap, setMode, roll, clearDie, burst, celebrate, calmDown, pickTile, pokeSign, renderer, scene, camera, cam, sky, fx, crew, cards, table, hero, stairs, die, cups, lost: false, get dieSettled() { return state.dieSettled; }, waterRound: crew.waterRound,
    look(name, id, t) { cam.look(name, id, t); if (name === 'cup' || name === 'close') ctx.watch = cups.get(id); }, hurry: false, addCup(p, d) { const c = crew.add(p, d); label(c.tag.material); if (api.hurry) brief(c.mat.map); return c; }, removeCup: crew.remove, hop: crew.hop, drink: crew.drink, refill: crew.refill, lead: crew.lead, slideBack: crew.slideBack, launch: crew.launch, swap: crew.swap, cheers: crew.gather, bounce: crew.wobbleEdge, pushups: crew.pushups, halt() { hero.halt?.(); crew.halt(); cards.clear(); show.clear(); },
    moveSign: hero.move, showCard: cards.show, hideCard: cards.hide, flipCard: cards.flip, moveCard: cards.move, cardRect: cards.rect, tilt: cards.tilt, peek: cam.peek, shake: cam.shake, get ratio() { return ratio; },
    setCalm(v) { calm = v; cam.setCalm(v); crew.calm(v); cards.setCalm(v); setting?.calm?.(v); }, setSafe: cam.setSafe, setShift: cam.setShift, setLobby: crew.lobby, mark(i) { if (i !== hereI) owner = null; hereI = i; }, target(i) { aimI = i; }, glow(i, v = 1) { stairs.tiles[i].glow = v; }, tag(id, plain) { for (const c of cups.values()) c.tagOn = c.id === id ? 1 : 0; if (plain) return; /* only the name, it is nobody's turn */ ctx.turn = id || ctx.turn; crew.focus(id); }, playing(id) { ctx.turn = id; }, tagAll(v) { for (const c of cups.values()) { c.tagOn = v; c.named = v ? -1e9 : 0; } }, moveTo: crew.place,
    // Tells the scene how the game stands: the sky darkens as the leader closes in on Win.
    progress(list, now) { if (!list.length) return; crew.placed(list); const top = Math.max(...list.map((p) => p.pos)), s = list.filter((p) => !p.done).sort((a, b) => b.pos - a.pos); if (s.length) crew.ranks(s[0].pos > 0 && s.length > 1 && s[1].pos < s[0].pos ? s[0].id : null, s.length > 2 && s[s.length - 1].pos < s[s.length - 2].pos ? s[s.length - 1].id : null); sky.time((hour = dayAt(top)), now); stairs.tiles[WIN].hold = top >= 28 ? 0.35 : 0; },
    warm, shadows, async settled() { for (let i = 0; i < 3; i++) { squeeze(scene); squeeze(cards.scene); await packed(); } }, get gpuMs() { return timer.ms; },
    // While it rests nothing is drawn and the last picture stays up: how meter.js finds out what the drawing costs.
    rest(v) { resting = v; }, get post() { return post; }, picture,
    setTheme, get theme() { return themeName; }, get setting() { return setting; },
    dispose() { clearTimeout(sharpening); post0.port1.close(); canvas.removeEventListener('webglcontextlost', lost); canvas.removeEventListener('webglcontextrestored', back); chain?.dispose(); shadows.dispose(); baker.dispose(); sky.dispose(); linear.dispose(); for (const s of [scene, cards.scene, lens.scene]) { for (const x of textures(s)) x.dispose(); s.traverse((o) => { o.geometry?.dispose?.(); for (const m of o.material ? [].concat(o.material) : []) m.dispose(); }); } renderer.dispose(); },
  };
  return api;
}
