// Scanned CC0 models. They are placed from a list and share the game's own lighting.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { std } from './shade.js';
import { base, turn } from './assets.js';
import { V } from './common.js';
// Models whose own paint is too clean or too loud for this table.
const LOOKS = { WetFloorSign_01: { key: 'propsign', extraPars: 'float sg1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } float sg(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(sg1(i), sg1(i + vec2(1., 0.)), f.x), mix(sg1(i + vec2(0., 1.)), sg1(i + 1.), f.x), f.y); }',
  // sun-bleached plastic: grime rising from the feet and round the handle, scuffs, and edges in their own shade
  extraColor: '{ vec3 c = diffuseColor.rgb, wn = inverseTransformDirection(normalize(vNormal), viewMatrix); c = mix(vec3(dot(c, vec3(.3, .55, .15))), c, .8) * vec3(.80, .74, .78); vec2 q = vec2(vWP.x * .94 + vWP.z * .34, vWP.y); float h = vWP.y + 5., n = sg(q * 2.1) * .5 + sg(q * 5.7) * .3 + sg(q * 15.) * .2, dirt = clamp(smoothstep(2.1, .0, h + (n - .5) * 1.8) * .85 + smoothstep(2.7, 3.5, h + (n - .5) * 1.1) * .5 + smoothstep(.56, .74, n) * .4, 0., 1.); float scr = smoothstep(.80, .9, sg(vec2(q.x * 3. + q.y * 2., q.y * 26. - q.x * 9.))) * .35; c = mix(c, vec3(.20, .155, .10), dirt * .72); c = mix(c, vec3(.72, .60, .32), scr * (1. - dirt)); diffuseColor.rgb = c * mix(1., .42, smoothstep(.45, .8, abs(dot(wn.xz, vec2(.94, .34))))) * mix(.62, 1., smoothstep(.0, .5, h)); }' } };
const cache = new Map(), loader = new GLTFLoader();
function model(name) { if (!cache.has(name)) cache.set(name, turn(`${base()}mdl/${name}.glb`).then(() => new Promise((r) => loader.load(`${base()}mdl/${name}.glb`, (g) => { const parts = []; g.scene.updateMatrixWorld(true); g.scene.traverse((o) => { if (o.isMesh) { const m = o.material, q = std({ map: m.map, normalMap: m.normalMap, roughness: Math.max(0.3, m.roughnessMap ? 0.55 : m.roughness), metalness: 0, side: m.side, transparent: false, alphaTest: m.transparent || m.alphaTest ? 0.5 : 0, color: m.color }, LOOKS[name] || { key: `prop${m.alphaTest || m.transparent ? 'a' : ''}` }); const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld); parts.push([geo, q]); } }); r(parts); }, undefined, () => { console.warn(`Model ${name} did not load`); r([]); })))); return cache.get(name); }
// list: [name, x, y, z, turn, scale, { rx, rz, ry, cast }]
export function addProps(group, theme, list) {
  const by = new Map(); for (const p of list) by.set(p[0], [...(by.get(p[0]) || []), p]); const E = new THREE.Euler(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(), nodes = {};
  const ready = Promise.all([...by].map(async ([name, spots]) => { for (const [geo, mat] of await model(name)) { const m = new THREE.InstancedMesh(geo, mat, spots.length); spots.forEach(([, x, y, z, turn, s, o = {}], i) => m.setMatrixAt(i, M.compose(V(x, y, z), Q.setFromEuler(E.set(o.rx || 0, o.ry ?? turn, o.rz || 0, 'YXZ')), V(s, s, s)))); m.castShadow = spots.some((q) => q[6]?.cast !== false); m.receiveShadow = true; m.frustumCulled = false; m.name = name; (nodes[name] ||= []).push(m); group.add(m); } }));
  return { ready, nodes };
}
