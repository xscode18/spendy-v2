// The sun's shadow map. Everything that stands still is drawn once into `base`; each time something
// moves, `base` is copied and only the moving things are drawn on top. When nothing moves, nothing is drawn.
// Drawing the still ones again takes three frames, a third of them in each, so that no single frame has to carry all of it.
// What moves is learned by watching: an object joins the movers the first time its matrix changes and
// rejoins the still ones after a few quiet seconds.
import * as THREE from 'three';
import { U } from './shade.js';

const STILL = 4, MOVING = 5, STILL2 = 6, STILL3 = 7, QUIET = 240, TINY = 0.007, BIG = 0.045;
const target = (n) => {
  const d = new THREE.DepthTexture(n, n, THREE.UnsignedShortType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
  return new THREE.WebGLRenderTarget(n, n, { format: THREE.RGFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthTexture: d });
};
// three draws every shadow with one material and works out its shader again each time an instanced thing follows a plain one, many
// times a frame. With one material for each of the three kinds that question is asked once.
const DEPTH = [0, 1].map(() => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }));
const sortDepth = (o) => { if (o.isInstancedMesh && !o.customDepthMaterial && ![].concat(o.material).some((m) => m.alphaTest > 0 || m.alphaToCoverage)) o.customDepthMaterial = DEPTH[o.instanceColor ? 1 : 0]; };
// Lets a simple shape throw the shadow of a detailed one. It is on no layer, so only the shadow map sees it.
export function castBy(o, geo) {
  const s = o.isInstancedMesh ? new THREE.InstancedMesh(geo, o.material, o.count) : new THREE.Mesh(geo, o.material); o.castShadow = false; s.castShadow = true; s.frustumCulled = false; s.layers.disableAll();
  if (o.isInstancedMesh) { s.instanceMatrix = o.instanceMatrix; if (o.instanceColor) s.instanceColor = o.instanceColor; Object.defineProperty(s, 'count', { get: () => o.count, set() {} }); } o.add(s); return o;
}
export function createShadows(renderer, sun) {
  const only = { layers: new THREE.Layers() }, dirNow = new THREE.Vector3(), dirWas = new THREE.Vector3(9, 9, 9), stats = { still: 0, moving: 0, skipped: 0 }, noop = () => {};
  let base = null, live = null, size = 0, original = null, stale = true, force = true, since = 0, coarse = 0, paused = false, stillSum = 0, moveSum = 0, stillWas = -1, moveWas = -1, diff = 0, hook = null; const sets = new Set(), M4 = new THREE.Matrix4(), ball = new THREE.Sphere();
  // The third of the still things an object belongs to, so that all three are about as much work.
  // The last also has the moving things drawn on top, so it starts with a handicap.
  const THIRDS = [STILL, STILL2, STILL3], load = [0, 0, 90000]; let part = 0, whole = false; const eye = new THREE.Vector3(), aim = new THREE.Matrix4();
  function home(o) { const u = o.userData; if (u.third === undefined) { const g = o.geometry, n = ((g.index ? g.index.count : g.attributes.position?.count) || 0) * (o.isInstancedMesh ? o.count || 1 : 1) + 12000; const i = load.indexOf(Math.min(...load)); u.third = THIRDS[i]; load[i] += n; } return u.third; }
  // A set of models is spread all over the scene while the map covers the table, so a stand-in casts for the ones
  // whose shadow can land there.
  function standIn(o) { const t = new THREE.InstancedMesh(o.geometry, o.material, o.count); t.layers.set(home(t)); t.castShadow = true; t.frustumCulled = false; t.userData.of = o; sortDepth(t); o.castShadow = o.userData.sieve = false; o.geometry.boundingSphere || o.geometry.computeBoundingSphere(); o.parent.add(t); sets.add(t); }
  function strain(scene) {
    if (!sets.size) return; sun.shadow.updateMatrices(sun); const f = sun.shadow.getFrustum();
    for (const t of sets) { let top = t; while (top.parent) top = top.parent; if (top !== scene) { sets.delete(t); continue; } const o = t.userData.of; let k = 0; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M4); ball.copy(o.geometry.boundingSphere).applyMatrix4(M4).applyMatrix4(o.matrixWorld); if (f.intersectsSphere(ball)) t.setMatrixAt(k++, M4); } t.count = k; t.instanceMatrix.needsUpdate = true; }
  }
  // On Low, things smaller than a fist throw no shadow of their own; the soft one underneath stays.
  function tiny(o) { let v = o.userData.tiny; if (v === undefined) { const g = o.geometry; if (!g.boundingSphere) g.computeBoundingSphere(); let k = o.matrixWorld.getMaxScaleOnAxis(); if (o.isInstancedMesh && !o.userData.paced) { o.getMatrixAt(0, M4); k *= M4.getMaxScaleOnAxis(); } v = o.userData.tiny = !o.userData.paced && g.boundingSphere.radius * k < coarse; } if (v && o.userData.shadow) { o.layers.disable(home(o)); o.layers.disable(MOVING); o.userData.shadow = null; } return v; }
  function look(o) {
    if (!o.visible) return; if (o.userData.of) { stillSum += o.id; return; } if (o.userData.sieve && o.castShadow) standIn(o);
    if (o.castShadow && (o.isMesh || o.isInstancedMesh) && !(coarse && tiny(o))) {
      let e = o.userData.shadow; const a = o.matrixWorld.elements;
      if (!e) { e = o.userData.shadow = { m: new Float32Array(16), v: -1, n: 0, moving: false, quiet: 0 }; e.m.set(a); e.v = o.isInstancedMesh ? o.instanceMatrix.version : 0; e.n = o.count || 0; o.layers.enable(home(o)); sortDepth(o); }
      let d = 0; for (let i = 0; i < 16; i++) { const q = Math.abs(a[i] - e.m[i]); if (q > d) d = q; }
      // Instances that sway a little (batch.js) are measured, so breathing does not redraw the map every frame.
      if (o.isInstancedMesh && (o.instanceMatrix.version !== e.v || o.count !== e.n)) { if (!o.userData.paced || o.count !== e.n || !e.im) d = 1; else { const q = o.instanceMatrix.array, w = e.im; for (let i = 0, n = o.count * 16; i < n; i++) { const x = Math.abs(q[i] - w[i]); if (x > d) d = x; } } }
      if (e.moving) { if (d > TINY) { e.quiet = 0; if (d > diff) diff = d; } else if (++e.quiet > QUIET) { e.moving = false; o.layers.disable(MOVING); o.layers.enable(home(o)); stale = true; } }
      else if (d > TINY) { e.moving = true; e.quiet = 0; o.layers.disable(home(o)); o.layers.enable(MOVING); if (o.isInstancedMesh) o.frustumCulled = false; stale = true; }
      if (e.moving) moveSum += o.id; else stillSum += o.id;
    }
    const c = o.children; for (let i = 0; i < c.length; i++) look(c[i]);
  }
  function remember(o) { if (!o.visible) return; const e = o.userData.shadow; if (e) { e.m.set(o.matrixWorld.elements); if (o.isInstancedMesh) { e.v = o.instanceMatrix.version; e.n = o.count; if (o.userData.paced) { e.im ||= new Float32Array(o.instanceMatrix.array.length); e.im.set(o.instanceMatrix.array); } } } const c = o.children; for (let i = 0; i < c.length; i++) remember(c[i]); }
  function pass(map, layer, lights, scene, clear) { sun.shadow.map = map; only.layers.set(layer); original.scope.needsUpdate = true; const c = renderer.clear; if (!clear) renderer.clear = noop; original.render.call(original.scope, lights, scene, only); renderer.clear = c; }
  function copy() {
    const gl = renderer.getContext(), P = renderer.properties, s = renderer.state; renderer.initRenderTarget(live); renderer.initRenderTarget(base);
    s.bindFramebuffer(gl.READ_FRAMEBUFFER, P.get(base).__webglFramebuffer); s.bindFramebuffer(gl.DRAW_FRAMEBUFFER, P.get(live).__webglFramebuffer); gl.disable(gl.SCISSOR_TEST); gl.blitFramebuffer(0, 0, size, size, 0, 0, size, size, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); s.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
  }
  function render(lights, scene) {
    if (paused || !original.scope.enabled || !lights.length || !live) return; since++; stillSum = moveSum = diff = 0; if (original.scope.needsUpdate) force = true; original.scope.needsUpdate = false; look(scene);
    dirNow.copy(sun.position).sub(sun.target.position).normalize(); if (dirNow.distanceToSquared(dirWas) > 1.6e-5 || stillSum !== stillWas) stale = true;
    if (!(stale || part || force || moveSum !== moveWas || diff > BIG || (diff > TINY && since >= 4))) { stats.skipped++; return; }
    const back = renderer.getRenderTarget(); if (whole) force = true;
    if (force) part = 0;
    if (!part && (stale || force)) {
      // The picture on screen still belongs to the old map for two frames, so it keeps the old map's place in the world.
      aim.copy(sun.shadow.matrix); strain(scene); pass(base, STILL, lights, scene, true); dirWas.copy(dirNow); stats.still++; stale = false; stillWas = stillSum; if (!force) { part = 1; eye.setFromMatrixPosition(sun.matrixWorld); sun.shadow.matrix.copy(aim); return; }
    }
    // The other two are lit from where the sun was for the first one.
    const m = sun.matrixWorld.elements, [x, y, z] = [m[12], m[13], m[14]], again = part && stale; if (part) sun.matrixWorld.setPosition(eye);
    if (part === 1) { aim.copy(sun.shadow.matrix); pass(base, STILL2, lights, scene, false); sun.shadow.matrix.copy(aim); sun.matrixWorld.setPosition(x, y, z); part = 2; return; }
    if (force) pass(base, STILL2, lights, scene, false); if (part || force) pass(base, STILL3, lights, scene, false); part = 0;
    copy(); renderer.setRenderTarget(back); pass(live, MOVING, lights, scene, false); stats.moving++; sun.matrixWorld.setPosition(x, y, z);
    remember(scene); stale = !!again; force = false; since = 0; stillWas = stillSum; moveWas = moveSum;
  }
  // three builds a new shadow map object when a lost context comes back, so this runs again then.
  function install() { const scope = renderer.shadowMap; if (scope !== original?.scope) { original = { scope, render: scope.render }; hook = render; scope.render = hook; } scope.autoUpdate = false; force = stale = true; }
  install();
  return {
    stats, install, pause(v) { paused = v; }, redraw() { force = true; }, /* everything in one frame: for tools that draw a single picture now and then */ whole(v) { whole = v; }, get size() { return size; },
    setup(n, taps, soft, again, small = 0) { coarse = small; U.uShK.value.set(taps, soft ? 1 : 0, 0, 0); if (n !== size || again) { base?.dispose(); live?.dispose(); base?.depthTexture.dispose(); live?.depthTexture.dispose(); size = n; base = target(n); live = target(n); sun.shadow.mapSize.setScalar(n); sun.shadow.map = live; U.uShMap.value = live.depthTexture; U.uShDep.value = live.texture; } force = stale = true; },
    dispose() { base?.dispose(); live?.dispose(); base?.depthTexture.dispose(); live?.depthTexture.dispose(); sun.shadow.map = null; },
  };
}
