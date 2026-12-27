// Solo cups: moulded plastic with a rolled lip, ridges and a stepped base, plus the drink inside.
import * as THREE from 'three';
import * as T from '../textures.js';
import { std, phys, lit, forget } from './shade.js';
import { lathe, merge, V, clamp, rng } from './common.js';

export const CUP_H = 0.84;
const OUT = [[0.001, 0.035], [0.17, 0.035], [0.192, 0.028], [0.197, 0.004], [0.206, 0], [0.213, 0.006], [0.2165, 0.06], [0.2215, 0.15], [0.2225, 0.158], [0.2205, 0.168], [0.2265, 0.2], [0.2315, 0.262], [0.2325, 0.27], [0.2305, 0.28], [0.2375, 0.33], [0.2555, 0.6], [0.2575, 0.612], [0.2665, 0.62], [0.2685, 0.632], [0.2765, 0.742], [0.2805, 0.766], [0.2855, 0.776], [0.2985, 0.776], [0.3085, 0.784], [0.3125, 0.8], [0.3105, 0.818], [0.3015, 0.83], [0.2905, 0.832]];
const INN = [[0.2905, 0.832], [0.2815, 0.822], [0.2775, 0.8], [0.2705, 0.742], [0.2505, 0.6], [0.2305, 0.33], [0.2065, 0.05], [0.001, 0.045]];
const geos = new Map();
export function cupGeo(seg = 44) {
  if (geos.has(seg)) return geos.get(seg); const o = lathe(OUT, seg), i = lathe(INN, seg), u = o.attributes.uv, p = o.attributes.position; for (let k = 0; k < p.count; k++) u.setY(k, clamp(p.getY(k) / CUP_H, 0.002, 0.998));
  const c = (g, f) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let k = 0; k < n; k++) { const v = f(g.attributes.position.getY(k)); a[k * 3] = v; a[k * 3 + 1] = v; a[k * 3 + 2] = v; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); };
  c(o, () => 1); c(i, (y) => 0.3 + 0.7 * clamp(y / 0.8) ** 1.4); const m = merge([o, i]), n = o.index.count, tag = new Float32Array(m.attributes.position.count); tag.fill(1, n); m.setAttribute('inn', new THREE.BufferAttribute(tag, 1)); const geo = { seg, all: m }; geos.set(seg, geo); return geo;
}
let scuff;
const scuffs = () => (scuff ||= (() => { const R = rng(91), [c, g] = T.make(512, 256); g.fillStyle = 'rgb(255,82,0)'; g.fillRect(0, 0, 512, 256); for (let i = 0; i < 40; i++) { const x = R() * 512, y = R() * 256, r = 10 + R() * 40, k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, `rgba(255,150,0,${0.12 + R() * 0.25})`); k.addColorStop(1, 'rgba(255,150,0,0)'); g.fillStyle = k; g.fillRect(x - r, y - r, r * 2, r * 2); } for (let i = 0; i < 150; i++) { g.strokeStyle = `rgba(255,${150 + R() * 90},0,${0.15 + R() * 0.4})`; g.lineWidth = 0.5 + R() * 1.2; const x = R() * 512, y = R() * 256, a = R() * 0.8 - 0.4 + (R() > 0.7 ? 1.4 : 0), l = 6 + R() * 46; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } return T.tex(c, { srgb: false, aniso: 4 }); })());
export function cupMaterial(map, o = {}) {
  return lit(new THREE.MeshPhysicalMaterial({ map, roughnessMap: scuffs(), roughness: 1, metalness: 0, vertexColors: true, clearcoat: 0.55, clearcoatRoughness: 0.24, envMapIntensity: 1.1, side: THREE.DoubleSide, ...o }), { key: 'cup', translucent: 0.16, vertPars: 'attribute float inn; varying float vInn;', extraVert: 'vInn = inn;', extraPars: 'varying float vInn;', extraColor: 'if (vInn > .5) diffuseColor.rgb = vec3(.93, .91, .87) * vColor;' });
}
// The liquid: a domed disc with a meniscus. It tilts, ripples and foams in the shader.
const liqG = (() => { const p = []; for (let i = 0; i <= 14; i++) { const r = i / 14; p.push([Math.max(0.001, r), 0.11 * Math.max(0, (r - 0.72) / 0.28) ** 2]); } const g = lathe(p.reverse(), 40); return g; })();
export function createLiquid() {
  const u = { cA: { value: new THREE.Color() }, cB: { value: new THREE.Color() }, foam: { value: 1 } };
  const m = lit(new THREE.MeshPhysicalMaterial({ roughness: 0.12, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, side: THREE.DoubleSide }), { key: 'liq', uniforms: u,
    vertPars: 'varying vec2 lq; varying float lr;', extraVert: 'lq = position.xz; lr = length(position.xz);',
    extraPars: `varying vec2 lq; varying float lr; uniform vec3 cA, cB; uniform float foam; float lF;
      vec2 h2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
      float cells(vec2 p){ vec2 i = floor(p), f = fract(p); float d = 1.; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), o = h2(i + g); o = .5 + .38 * sin(uTime * .35 + 6.283 * o); d = min(d, length(g + o - f)); } return d; }`,
    extraColor: `{ float ed = smoothstep(.98, .35, lr); vec3 c = mix(cB, cA, ed); float a = cells(lq * 7.), b = cells(lq * 15. + 4.), n = cells(lq * 2.2 + 9.); float ring = smoothstep(.70, .97, lr + (n - .5) * .34) + smoothstep(.34, .16, n) * .7 * foam; lF = clamp(ring, 0., 1.) * foam; float bub = smoothstep(.12, .42, a) * .5 + smoothstep(.1, .4, b) * .5; vec3 fc = mix(cA * .55 + .35, vec3(1., .97, .9), .35 + .65 * bub); float dots = smoothstep(.17, .07, b) * .55 * (1. - lF); diffuseColor.rgb = mix(c, fc, lF * (.72 + .28 * bub)) + dots; }`, extraEnd: '' });
  const old = m.onBeforeCompile; m.onBeforeCompile = (s) => { old(s); s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .62, lF);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * mix(.2, .06, lF);'); };
  return { mat: m, geo: liqG, dry(d) { u.cA.value.set(d ? '#ff3d6e' : '#ffa51f'); u.cB.value.set(d ? '#a30a3a' : '#a34a04'); u.foam.value = d ? 0.45 : 1; } };
}
export const liqY = (level) => 0.1 + level * 0.6, liqR = (y) => 0.2045 + (y - 0.05) * 0.089;
