// Party cups: thermoformed plastic with a rolled lip, moulded rings and a stepped base, plus the drink inside.
import * as THREE from 'three';
import * as T from '../textures.js';
import { lit } from './shade.js';
import { lathe, merge, clamp, rng } from './common.js';

export const CUP_H = 0.84;
// Profile, base to lip. The wall between the two sets of rings is left smooth for the print.
const OUT = [[0.001, 0.035], [0.17, 0.035], [0.192, 0.028], [0.197, 0.004], [0.206, 0], [0.213, 0.006], [0.2165, 0.05], [0.2192, 0.096], [0.2218, 0.103], [0.2196, 0.112], [0.2222, 0.146], [0.2248, 0.153], [0.2226, 0.162], [0.257, 0.626], [0.2656, 0.636], [0.2674, 0.648], [0.2712, 0.7], [0.2738, 0.706], [0.2718, 0.715], [0.2765, 0.75], [0.2805, 0.768], [0.2855, 0.776], [0.2985, 0.776], [0.3085, 0.784], [0.3125, 0.8], [0.3105, 0.818], [0.3015, 0.83], [0.2905, 0.832]];
const INN = [[0.2905, 0.832], [0.2815, 0.822], [0.2775, 0.8], [0.2705, 0.742], [0.2505, 0.6], [0.2305, 0.33], [0.2065, 0.05], [0.001, 0.045]];
// Spare and distant cups: same outline, no rings, nothing below the inner lip that could be seen.
const OUT_LO = [[0.206, 0], [0.2165, 0.05], [0.257, 0.626], [0.267, 0.645], [0.2765, 0.75], [0.2855, 0.776], [0.3085, 0.784], [0.3105, 0.818], [0.2905, 0.832]], INN_LO = [[0.2905, 0.832], [0.2775, 0.8], [0.2505, 0.6], [0.2305, 0.33], [0.2065, 0.05], [0.001, 0.045]];
const geos = new Map();
function build(out, inn, seg) {
  const o = lathe(out, seg), i = lathe(inn, seg), u = o.attributes.uv, p = o.attributes.position; for (let k = 0; k < p.count; k++) u.setY(k, clamp(p.getY(k) / CUP_H, 0.002, 0.998));
  const c = (g, f) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let k = 0; k < n; k++) a.fill(f(g.attributes.position.getY(k)), k * 3, k * 3 + 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); };
  // darker down inside, and a thin shade under the lip outside
  c(o, (y) => (y > 0.7 && y < 0.777 ? 0.78 : 1)); c(i, (y) => 0.3 + 0.7 * clamp(y / 0.8) ** 1.4); const m = merge([o, i]), n = o.index.count, tag = new Float32Array(m.attributes.position.count); tag.fill(1, n); m.setAttribute('inn', new THREE.BufferAttribute(tag, 1)); return { seg, all: m };
}
export function cupGeo(seg = 44, simple = false) { const k = `${seg}${simple}`; if (!geos.has(k)) geos.set(k, simple ? build(OUT_LO, INN_LO, seg) : build(OUT, INN, seg)); return geos.get(k); }

// Shared by every cup. Roughness: handling scuffs. Bumps: stretch lines from forming, fill rings, a few dents.
let scuff, bumps;
const scuffs = () => (scuff ||= (() => { const R = rng(91), [c, g] = T.make(512, 256); g.fillStyle = 'rgb(255,78,0)'; g.fillRect(0, 0, 512, 256); for (let i = 0; i < 40; i++) { const x = R() * 512, y = R() * 256, r = 10 + R() * 40, k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, `rgba(255,150,0,${0.12 + R() * 0.25})`); k.addColorStop(1, 'rgba(255,150,0,0)'); g.fillStyle = k; g.fillRect(x - r, y - r, r * 2, r * 2); } for (let i = 0; i < 150; i++) { g.strokeStyle = `rgba(255,${150 + R() * 90},0,${0.15 + R() * 0.4})`; g.lineWidth = 0.5 + R() * 1.2; const x = R() * 512, y = R() * 256, a = R() * 0.8 - 0.4 + (R() > 0.7 ? 1.4 : 0), l = 6 + R() * 46; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } return T.tex(c, { srgb: false, aniso: 4 }); })());
const bump = () => (bumps ||= (() => { const R = rng(17), W = 512, H = 256, [c, g] = T.make(W, H, true); g.fillStyle = '#808080'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 130; i++) { g.strokeStyle = `rgba(${R() > 0.5 ? '255,255,255' : '0,0,0'},${0.03 + R() * 0.07})`; g.lineWidth = 1 + R() * 5; const x = R() * W, y = R() * H * 0.7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 5, y + 40 + R() * 130); g.stroke(); }
  for (const y of [226, 232, 238]) { g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(0, y, W, 2); } for (let i = 0; i < 9; i++) { const x = 40 + R() * 430, y = 70 + R() * 120, r = 14 + R() * 22, k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, 'rgba(0,0,0,.16)'); k.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = k; g.fillRect(x - r, y - r, r * 2, r * 2); }
  return T.normalMap(c, 2.4, { soft: [1, 2], aniso: 4 }); })());
export function cupMaterial(map, o = {}) {
  return lit(new THREE.MeshPhysicalMaterial({ map, roughnessMap: scuffs(), normalMap: bump(), normalScale: new THREE.Vector2(0.7, 0.7), roughness: 1, metalness: 0, vertexColors: true, clearcoat: 0.6, clearcoatRoughness: 0.2, envMapIntensity: 1.15, side: THREE.DoubleSide, ...o }), { key: 'cup', translucent: 0.18, vertPars: 'attribute float inn; varying float vInn;', extraVert: 'vInn = inn;', extraPars: 'varying float vInn;', extraColor: 'if (vInn > .5) diffuseColor.rgb = vec3(.93, .91, .87) * vColor;' });
}

// The drink: a disc with a raised meniscus. Its depth is faked: the view ray is bent into the liquid and
// followed to the cup wall, so the middle is lit amber, the edge goes dark, and bubbles sit at two depths.
const liqG = (() => { const p = []; for (let i = 0; i <= 10; i++) { const r = i / 10; p.push([Math.max(0.001, r), 0.1 * Math.max(0, (r - 0.8) / 0.2) ** 2]); } return lathe(p.reverse(), 36); })();
export function createLiquid() {
  const u = { cA: { value: new THREE.Color() }, cB: { value: new THREE.Color() }, foam: { value: 1 } };
  const m = lit(new THREE.MeshPhysicalMaterial({ roughness: 0.1, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, side: THREE.DoubleSide }), { key: 'liq', uniforms: u,
    vertPars: 'varying vec2 lq; varying float lr;', extraVert: 'lq = position.xz; lr = length(position.xz);',
    extraPars: `varying vec2 lq; varying float lr; uniform vec3 cA, cB; uniform float foam; float lF, lE;
      vec2 h2(vec2 p){ p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
      vec2 cells(vec2 p){ vec2 i = floor(p), f = fract(p), r = vec2(1., 0.); for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), h = h2(i + g), o = .5 + .36 * sin(uTime * .3 + 6.283 * h); float d = length(g + o - f); if (d < r.x) r = vec2(d, h.x); } return r; }
      float bead(vec2 p, float k){ vec2 c = cells(p); float r = .09 + .13 * c.y, on = step(k, c.y); return on * (smoothstep(r, r * .55, c.x) * .45 + smoothstep(r * .45, 0., length(vec2(c.x)) ) * .5); }`,
    extraColor: `{ vec3 vd = normalize(cameraPosition - vWP); vec2 sh = -vd.xz / max(.35, vd.y);
      float wall = smoothstep(.42, 1.12, length(lq + sh * .42)), deep = smoothstep(.0, .95, length(lq + sh * .8));
      vec3 c = mix(cA, cB, wall * .8); c = mix(c, cA * 1.28 + .03, (1. - deep) * .5);
      vec2 w = lq + .05 * sin(lq.yx * 7. + uTime * .25); float n = cells(w * 2.6 + 9.).x, n2 = cells(w * 6.).x;
      lE = smoothstep(.93, .985, lr); float lace = smoothstep(.83, .96, lr + (n - .45) * .2 + (n2 - .4) * .09);
      float isle = smoothstep(.2, .06, n) * smoothstep(.1, .45, n2) * smoothstep(.8, .5, lr) * .5 * foam; lF = clamp(lace * mix(.35, 1., foam) + isle, 0., 1.);
      float fine = cells(lq * 19. + 4.).x; vec3 fc = mix(cA * .6 + .3, vec3(1., .965, .88), .5 + .5 * smoothstep(.08, .4, fine));
      float b = bead(lq * 8. + sh * .9 + vec2(0., uTime * .05), .72) * .5 + bead(lq * 13. + sh * .4 + vec2(3., uTime * .08), .8);
      c += (cA * .5 + .35) * b * (1. - lF) * .75; diffuseColor.rgb = mix(c, fc, lF * .94); }` });
  const old = m.onBeforeCompile; m.onBeforeCompile = (s) => { old(s); s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .6, lF);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * mix(.24, .05, lF) + cA * lE * (1. - lF) * .3;'); };
  return { mat: m, geo: liqG, dry(d) { u.cA.value.set(d ? '#ff3a62' : '#ffb01c'); u.cB.value.set(d ? '#7d0430' : '#a04a04'); u.foam.value = d ? 0 : 1; } };
}
export const liqY = (level) => 0.1 + level * 0.6, liqR = (y) => 0.2045 + (y - 0.05) * 0.089;
