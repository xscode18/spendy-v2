// Draws what the cups have in common (drink, lids, straws, hats, stickers) as instances: one call per kind of
// thing instead of one per cup. Each thing comes in two versions, full and light, picked by its size on
// screen, and throws its shadow through the light one. A cup only says where its parts are.
import * as THREE from 'three';

const MAX = 40;
export function createBatch(scene) {
  const slots = new Map(), all = [];
  function mesh(geo, mat, like, shade) {
    const o = new THREE.InstancedMesh(geo, mat, MAX); o.instanceMatrix.setUsage(THREE.DynamicDrawUsage); o.count = 0; o.visible = o.frustumCulled = false; o.castShadow = !!shade; o.receiveShadow = !shade && like.receiveShadow; o.renderOrder = like.renderOrder || 0;
    o.userData.paced = true; if (shade) o.layers.disableAll(); scene.add(o); const s = { o, n: 0, was: 0, dirty: false, cells: geo.attributes.cell || null }; all.push(s); return s; // on no layer: only the shadow map sees it (shadow.js)
  }
  // Each kind of sticker sits in its own square of one picture; `cell` says which.
  function celled(g) { const q = new THREE.BufferGeometry(); for (const k in g.attributes) q.setAttribute(k, g.attributes[k]); q.setIndex(g.index); const c = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1); c.setUsage(THREE.DynamicDrawUsage); q.setAttribute('cell', c); return q; }
  // `like`: { geometry, material, receiveShadow, renderOrder, castShadow }, with the light shape in `lo`.
  function slot(like, lo = like.geometry, cell = false) {
    let s = slots.get(like.geometry); if (s) return s; const g = cell ? celled : (x) => x; s = { a: mesh(g(like.geometry), like.material, like), b: null, s: like.castShadow ? mesh(lo, like.material, like, true) : null }; s.b = lo === like.geometry ? s.a : mesh(g(lo), like.material, like); slots.set(like.geometry, s); return s;
  }
  function write(s, m, cell) { if (!s || s.n >= MAX) return; const a = s.o.instanceMatrix.array, e = m.elements; for (let i = 0, k = s.n * 16; i < 16; i++, k++) { const q = a[k]; a[k] = e[i]; if (a[k] !== q) s.dirty = true; } if (s.cells && s.cells.array[s.n] !== cell) { s.cells.array[s.n] = cell; s.cells.needsUpdate = true; } s.n++; }
  return {
    slot, all,
    // Takes the meshes a style hung on a cup and keeps only where they are.
    adopt(root) { const out = []; root.traverse((o) => { if (o.isMesh && o.userData.lo) out.push(o); }); return out.map((o) => { const node = o.parent, { lo, cell } = o.userData; node.remove(o); return { node, cell, slot: slot(o, lo, !!cell) }; }); },
    begin() { for (const s of all) s.n = 0; },
    put(s, m, near, seen, cell = 0) { if (seen) write(near ? s.a : s.b, m, cell); if (s.s) write(s.s, m, 0); },
    end() { for (const s of all) { if (s.n) { if (s.dirty || s.n !== s.was) { const b = s.o.instanceMatrix; b.clearUpdateRanges(); b.addUpdateRange(0, s.n * 16); b.needsUpdate = true; } } s.dirty = false; s.was = s.o.count = s.n; s.o.visible = s.n > 0; } },
  };
}
