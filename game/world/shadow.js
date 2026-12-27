// The sun's shadow map. Everything that stands still is drawn once into `base`; each time something
// moves, `base` is copied and only the moving things are drawn on top. When nothing moves, nothing is drawn.
// What moves is learned by watching: an object joins the movers the first time its matrix changes and
// rejoins the still ones after a few quiet seconds.
import * as THREE from 'three';
import { U } from './shade.js';

const STILL = 4, MOVING = 5, QUIET = 240, TINY = 0.007, BIG = 0.045;
const target = (n) => {
  const d = new THREE.DepthTexture(n, n, THREE.UnsignedShortType); d.compareFunction = THREE.LessEqualCompare; d.minFilter = d.magFilter = THREE.LinearFilter;
  return new THREE.WebGLRenderTarget(n, n, { format: THREE.RGFormat, type: THREE.UnsignedByteType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false, depthTexture: d });
};
export function createShadows(renderer, sun) {
  const only = { layers: new THREE.Layers() }, dirNow = new THREE.Vector3(), dirWas = new THREE.Vector3(9, 9, 9), stats = { still: 0, moving: 0, skipped: 0 }, noop = () => {};
  let base = null, live = null, size = 0, original = null, stale = true, force = true, since = 0, stillSum = 0, moveSum = 0, stillWas = -1, moveWas = -1, diff = 0, hook = null;
  function look(o) {
    if (!o.visible) return;
    if (o.castShadow && (o.isMesh || o.isInstancedMesh)) {
      let e = o.userData.shadow; const a = o.matrixWorld.elements;
      if (!e) { e = o.userData.shadow = { m: new Float32Array(16), v: -1, n: 0, moving: false, quiet: 0 }; e.m.set(a); e.v = o.isInstancedMesh ? o.instanceMatrix.version : 0; e.n = o.count || 0; o.layers.enable(STILL); }
      let d = 0; for (let i = 0; i < 16; i++) { const q = Math.abs(a[i] - e.m[i]); if (q > d) d = q; }
      if (o.isInstancedMesh && (o.instanceMatrix.version !== e.v || o.count !== e.n)) d = 1;
      if (e.moving) { if (d > TINY) { e.quiet = 0; if (d > diff) diff = d; } else if (++e.quiet > QUIET) { e.moving = false; o.layers.disable(MOVING); o.layers.enable(STILL); stale = true; } }
      else if (d > TINY) { e.moving = true; e.quiet = 0; o.layers.disable(STILL); o.layers.enable(MOVING); if (o.isInstancedMesh) o.frustumCulled = false; stale = true; }
      if (e.moving) moveSum += o.id; else stillSum += o.id;
    }
    const c = o.children; for (let i = 0; i < c.length; i++) look(c[i]);
  }
  function remember(o) { if (!o.visible) return; const e = o.userData.shadow; if (e) { e.m.set(o.matrixWorld.elements); if (o.isInstancedMesh) { e.v = o.instanceMatrix.version; e.n = o.count; } } const c = o.children; for (let i = 0; i < c.length; i++) remember(c[i]); }
  function pass(map, layer, lights, scene, clear) { sun.shadow.map = map; only.layers.set(layer); original.scope.needsUpdate = true; const c = renderer.clear; if (!clear) renderer.clear = noop; original.render.call(original.scope, lights, scene, only); renderer.clear = c; }
  function copy() {
    const gl = renderer.getContext(), P = renderer.properties, s = renderer.state; renderer.initRenderTarget(live); renderer.initRenderTarget(base);
    s.bindFramebuffer(gl.READ_FRAMEBUFFER, P.get(base).__webglFramebuffer); s.bindFramebuffer(gl.DRAW_FRAMEBUFFER, P.get(live).__webglFramebuffer); gl.disable(gl.SCISSOR_TEST); gl.blitFramebuffer(0, 0, size, size, 0, 0, size, size, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST); s.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
  }
  function render(lights, scene) {
    if (!original.scope.enabled || !lights.length || !live) return; since++; stillSum = moveSum = diff = 0; if (original.scope.needsUpdate) force = true; original.scope.needsUpdate = false; look(scene);
    dirNow.copy(sun.position).sub(sun.target.position).normalize(); if (dirNow.distanceToSquared(dirWas) > 1.6e-5 || stillSum !== stillWas) stale = true;
    if (!(stale || force || moveSum !== moveWas || diff > BIG || (diff > TINY && since >= 4))) { stats.skipped++; return; }
    if (stale || force) { pass(base, STILL, lights, scene, true); dirWas.copy(dirNow); stats.still++; }
    const back = renderer.getRenderTarget(); copy(); renderer.setRenderTarget(back); pass(live, MOVING, lights, scene, false); stats.moving++;
    remember(scene); stale = force = false; since = 0; stillWas = stillSum; moveWas = moveSum;
  }
  // three builds a new shadow map object when a lost context comes back, so this runs again then.
  function install() { const scope = renderer.shadowMap; if (scope !== original?.scope) { original = { scope, render: scope.render }; hook = render; scope.render = hook; } scope.autoUpdate = false; force = stale = true; }
  install();
  return {
    stats, install, redraw() { force = true; }, get size() { return size; },
    setup(n, taps, soft, again) { U.uShK.value.set(taps, soft ? 1 : 0, 0, 0); if (n !== size || again) { base?.dispose(); live?.dispose(); base?.depthTexture.dispose(); live?.depthTexture.dispose(); size = n; base = target(n); live = target(n); sun.shadow.mapSize.setScalar(n); sun.shadow.map = live; U.uShMap.value = live.depthTexture; U.uShDep.value = live.texture; } force = stale = true; },
    dispose() { base?.dispose(); live?.dispose(); base?.depthTexture.dispose(); live?.depthTexture.dispose(); sun.shadow.map = null; },
  };
}
