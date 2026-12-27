// Scanned CC0 models. They are placed from a list and share the game's own lighting.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { std } from './shade.js';
import { base, turn } from './assets.js';
import { V } from './common.js';
const cache = new Map(), loader = new GLTFLoader();
function model(name) { if (!cache.has(name)) cache.set(name, turn(`${base()}mdl/${name}.glb`).then(() => new Promise((r) => loader.load(`${base()}mdl/${name}.glb`, (g) => { const parts = []; g.scene.updateMatrixWorld(true); g.scene.traverse((o) => { if (o.isMesh) { const m = o.material, q = std({ map: m.map, normalMap: m.normalMap, roughness: Math.max(0.3, m.roughnessMap ? 0.55 : m.roughness), metalness: 0, side: m.side, transparent: false, alphaTest: m.transparent || m.alphaTest ? 0.5 : 0, color: m.color }, { key: `prop${m.alphaTest || m.transparent ? 'a' : ''}` }); const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld); parts.push([geo, q]); } }); r(parts); }, undefined, () => { console.warn(`Model ${name} did not load`); r([]); })))); return cache.get(name); }
// list: [name, x, y, z, turn, scale, { rx, rz, ry, cast }]
export function addProps(group, theme, list) {
  const by = new Map(); for (const p of list) by.set(p[0], [...(by.get(p[0]) || []), p]); const E = new THREE.Euler(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), nodes = {};
  const ready = Promise.all([...by].map(async ([name, spots]) => { for (const [geo, mat] of await model(name)) { const m = new THREE.InstancedMesh(geo, mat, spots.length); spots.forEach(([, x, y, z, turn, s, o = {}], i) => m.setMatrixAt(i, M.compose(V(x, y, z), Q.setFromEuler(E.set(o.rx || 0, o.ry ?? turn, o.rz || 0, 'YXZ')), V(s, s, s)))); m.castShadow = spots.some((q) => q[6]?.cast !== false); m.receiveShadow = true; m.frustumCulled = false; m.name = name; (nodes[name] ||= []).push(m); group.add(m); } }));
  return { ready, nodes };
}
