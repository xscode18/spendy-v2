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
// A player's cup seen from the board view, a finger wide on screen. The rings are thinner than a pixel there.
const OUT_FAR = [OUT[0], OUT[2], OUT[4], OUT[6], [0.2205, 0.13], OUT[13], OUT[15], [0.2735, 0.71], OUT[20], OUT[21], OUT[23], OUT[25], OUT[27]], INN_FAR = [INN[0], INN[2], INN[4], INN[6], INN[7]];
// What it throws a shadow with: just the wall, open at the top so the sun still reaches the drink.
const SHADE = [[0.001, 0.035], [0.206, 0], [0.257, 0.626], [0.28, 0.77], [0.31, 0.79], [0.3105, 0.818], [0.29, 0.832]];
export const cupShade = (seg = 20) => { const k = `shade${seg}`; if (!geos.has(k)) geos.set(k, lathe(SHADE, seg, true)); return geos.get(k); };
// The giant one is seen close, so its moulding is modelled: a stack of grip rings under the lip, a shoulder at
// the fill line and a stepped foot.
const OUT_BIG = (() => { const w = (y) => 0.2226 + (y - 0.162) * 0.0741, ring = (y, d = 0.0032, h = 0.0085) => [[w(y - h), y - h], [w(y) + d * 0.8, y - h * 0.45], [w(y) + d, y], [w(y) + d * 0.8, y + h * 0.45], [w(y + h), y + h]]; return [...OUT.slice(0, 13), ...ring(0.2), ...ring(0.232), [w(0.3), 0.3], [w(0.45), 0.45], ...ring(0.598), [w(0.63), 0.63], [w(0.636) + 0.0035, 0.636], [w(0.66) + 0.0035, 0.66], ...[0.695, 0.7135, 0.732].flatMap((y) => ring(y, 0.0066, 0.0088).map(([a, b]) => [a + 0.0068, b])), ...OUT.slice(19)]; })();
const geos = new Map();
function build(out, inn, seg) {
  const o = lathe(out, seg, true), i = lathe(inn, seg, true), u = o.attributes.uv, p = o.attributes.position; for (let k = 0; k < p.count; k++) u.setY(k, clamp(p.getY(k) / CUP_H, 0.002, 0.998));
  const c = (g, f) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let k = 0; k < n; k++) a.fill(f(g.attributes.position.getY(k)), k * 3, k * 3 + 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); };
  // darker down inside, and a thin shade under the lip outside
  c(o, (y) => (y > 0.7 && y < 0.777 ? 0.78 : 1)); c(i, (y) => 0.3 + 0.7 * clamp(y / 0.8) ** 1.4); const m = merge([o, i]), n = p.count, tag = new Float32Array(m.attributes.position.count); tag.fill(1, n); m.setAttribute('inn', new THREE.BufferAttribute(tag, 1)); return { seg, all: m };
}
export function cupGeo(seg = 44, simple = false) { const k = `${seg}${simple}`; if (!geos.has(k)) geos.set(k, simple === 'big' ? build(OUT_BIG, INN, seg) : simple === 'far' ? build(OUT_FAR, INN_FAR, seg) : simple ? build(OUT_LO, INN_LO, seg) : build(OUT, INN, seg)); return geos.get(k); }

// Shared by every cup. Roughness: handling scuffs. Bumps: stretch lines from forming, fill rings, a few dents.
let scuff, bumps;
const scuffs = () => (scuff ||= (() => { const R = rng(91), [c, g] = T.make(512, 256); g.fillStyle = 'rgb(255,78,0)'; g.fillRect(0, 0, 512, 256); for (let i = 0; i < 40; i++) { const x = R() * 512, y = R() * 256, r = 10 + R() * 40, k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, `rgba(255,150,0,${0.12 + R() * 0.25})`); k.addColorStop(1, 'rgba(255,150,0,0)'); g.fillStyle = k; g.fillRect(x - r, y - r, r * 2, r * 2); } for (let i = 0; i < 150; i++) { g.strokeStyle = `rgba(255,${150 + R() * 90},0,${0.15 + R() * 0.4})`; g.lineWidth = 0.5 + R() * 1.2; const x = R() * 512, y = R() * 256, a = R() * 0.8 - 0.4 + (R() > 0.7 ? 1.4 : 0), l = 6 + R() * 46; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); } return T.tex(c, { srgb: false, aniso: 4 }); })());
// The giant's own surface: long flow marks from the gate, a scuffed foot, a knock or two.
const bigBump = () => { const R = rng(23), W = 1024, H = 512, [c, g] = T.make(W, H, true); g.fillStyle = '#808080'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 260; i++) { g.strokeStyle = `rgba(${R() > 0.5 ? '255,255,255' : '0,0,0'},${0.03 + R() * 0.07})`; g.lineWidth = 1 + R() * 6; const x = R() * W, y = R() * H * 0.7; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (R() - 0.5) * 18, y + 60, x + (R() - 0.5) * 12, y + 90 + R() * 260); g.stroke(); }
  for (let i = 0; i < 240; i++) { const x = R() * W, y = H - R() ** 2 * 150, a = (R() - 0.5) * 1.2, l = 8 + R() * 50; g.strokeStyle = `rgba(0,0,0,${0.15 + R() * 0.4})`; g.lineWidth = 0.8 + R() * 1.8; g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  for (let i = 0; i < 14; i++) { const x = 60 + R() * 900, y = 120 + R() * 300, r = 20 + R() * 46, k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, 'rgba(0,0,0,.2)'); k.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = k; g.fillRect(x - r, y - r, r * 2, r * 2); }
  return T.normalMap(c, 2.6, { soft: [1, 2], aniso: 4 }); };
export const giantMaterial = (map) => cupMaterial(map, { clearcoat: 0.7, normalMap: bigBump(), normalScale: new THREE.Vector2(0.9, 0.9) });
const bump = () => (bumps ||= (() => { const R = rng(17), W = 512, H = 256, [c, g] = T.make(W, H, true); g.fillStyle = '#808080'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 130; i++) { g.strokeStyle = `rgba(${R() > 0.5 ? '255,255,255' : '0,0,0'},${0.03 + R() * 0.07})`; g.lineWidth = 1 + R() * 5; const x = R() * W, y = R() * H * 0.7; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (R() - 0.5) * 5, y + 40 + R() * 130); g.stroke(); }
  for (const y of [226, 232, 238]) { g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(0, y, W, 2); } for (let i = 0; i < 9; i++) { const x = 40 + R() * 430, y = 70 + R() * 120, r = 14 + R() * 22, k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, 'rgba(0,0,0,.16)'); k.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = k; g.fillRect(x - r, y - r, r * 2, r * 2); }
  return T.normalMap(c, 2.4, { soft: [1, 2], aniso: 4 }); })());
// Moves something back in depth only, not on screen. The inner wall and the drink end in slivers seen edge-on, whose depth is worked out so
// roughly that a few of their pixels won over the wall in front: pale dots along the outline that twinkled as the camera drifted.
// `outer` does the same for the wall outside where it faces away, by a little more than the inner wall in front of it: seen from above, the upper edges
// of the grip rings at the back, and in a stack the lip of the cup below, used to come through the cream as dashed red lines. The far side of the
// inner wall faces the camera and needs no push.
function behind(m, by, outer) { const old = m.onBeforeCompile; m.onBeforeCompile = (s) => { old(s); s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n{ ${outer || ''} vec4 bk = projectionMatrix * vec4(mvPosition.xy, mvPosition.z - ${by}, mvPosition.w); gl_Position.z = bk.z / bk.w * gl_Position.w; }`); }; return m; }
export function cupMaterial(map, o = {}) {
  // One-sided: outside and inside are walls of their own. Two-sided, the thinnest triangles under the lip took the wrong side now and then and flashed as single pale pixels.
  return behind(lit(new THREE.MeshPhysicalMaterial({ map, roughnessMap: scuffs(), normalMap: bump(), normalScale: new THREE.Vector2(0.7, 0.7), roughness: 1, metalness: 0, vertexColors: true, clearcoat: 0.6, clearcoatRoughness: 0.2, envMapIntensity: 1.15, shadowSide: THREE.DoubleSide, ...o }), { key: 'cup', translucent: 0.18, fair: 0.75, uniforms: { uRim: { value: new THREE.Color(0, 0, 0) }, uDim: { value: 1 }, uFoot: { value: 0 }, uMark: { value: 0 } }, vertPars: 'attribute float inn; varying float vInn;', extraVert: 'vInn = inn;', extraPars: 'varying float vInn; uniform vec3 uRim; uniform float uDim, uFoot, uMark; float gHl = 0.;',
    // the foot of the wall sits in its own shade, which is what makes it look planted; on the letters it is only a line, the rest falls on the letter (hero.js)
    extraColor: 'if (vInn > .5) diffuseColor.rgb = vec3(.93, .91, .87) * vColor * (vInn < .85 ? vec3(.30, .035, .04) : vec3(1.)); else diffuseColor.rgb *= mix(mix(.42, 1., smoothstep(.0, .13, vMapUv.y)), mix(.2, 1., smoothstep(.0, .055, vMapUv.y)), uFoot); diffuseColor.rgb *= uDim * (1. + uNite * (.55 - .25 * uFoot));',
    // Red plastic stays the brand's red: what pink or blue light adds to its blue is held back, except along the edge and in highlights.
    extraEnd: '{ float q = saturate((diffuseColor.r - max(diffuseColor.g, diffuseColor.b)) * 3.) * smoothstep(.1, .45, abs(dot(normal, normalize(vViewPosition)))) * (1. - step(.5, vInn)), cap = gl_FragColor.r * .12 + gl_FragColor.g * .75; gl_FragColor.b = mix(gl_FragColor.b, min(gl_FragColor.b, cap), q * .7); if (uFoot > 0.) { /* a red brighter than this turns salmon in the tone curve */ float rr = gl_FragColor.r, r1 = rr > .5 ? .5 + (rr - .5) * .5 : rr, k = uFoot * (1. - gHl) * (1. - step(.5, vInn)) * smoothstep(.42, .2, diffuseColor.g / max(diffuseColor.r, .001)) * smoothstep(.35, .2, diffuseColor.b / max(diffuseColor.r, .001)); vec3 c1 = gl_FragColor.rgb * r1 / max(rr, .001); c1.gb = min(c1.gb, vec2(r1 * .13)); gl_FragColor.rgb = mix(gl_FragColor.rgb, c1, k); } } if (uFoot > 0.) { /* up on the letters the print is as cream as the name */ float pal = smoothstep(.5, .72, min(diffuseColor.g, diffuseColor.b * 1.12) / max(diffuseColor.r, .001)) * smoothstep(.25, .45, diffuseColor.r), l = dot(gl_FragColor.rgb, vec3(.2126, .7152, .0722)); gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(1.13, .975, .78) * l * 1.04, pal * .85 * uFoot); } if (uMark > 0.) { float nv = abs(dot(nonPerturbedNormal, normalize(vViewPosition))); gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(.96, .86, .68), uMark * (1. - smoothstep(.24, .4, nv)) * (1. - step(.5, vInn)) * smoothstep(.02, .08, vMapUv.y) * (1. - smoothstep(.70, .75, vMapUv.y))); }',
    // uMark: a cream line down both sides of whoever is playing, when they share a tile. Only on the plain wall: on the rolled lip, the grip rings and
    // the foot it was thinner than a pixel and broke into dashes that changed with every frame.
    // light from behind for whoever just won
    // the last sliver before the edge would sparkle pixel by pixel, so its shine is let go
    extraLight: `{ float rd = saturate((material.diffuseColor.r - max(material.diffuseColor.g, material.diffuseColor.b)) * 3.) * smoothstep(.12, .5, abs(dot(normal, geometryViewDir))) * .75, wh = smoothstep(.5, .8, min(material.diffuseColor.g, material.diffuseColor.b) / max(material.diffuseColor.r, .01)) * smoothstep(.3, .6, material.diffuseColor.r) * uNite * .8; { float ls = dot(reflectedLight.indirectSpecular, vec3(.3, .4, .3)), lc = dot(clearcoatSpecularIndirect, vec3(.3, .4, .3)); reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, vec3(1.12, .98, .8) * ls, wh); clearcoatSpecularIndirect = mix(clearcoatSpecularIndirect, vec3(1.12, .98, .8) * lc, wh); } reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, vec3(1.05, .74, .62) * dot(reflectedLight.indirectSpecular, vec3(.3, .4, .3)), rd); clearcoatSpecularIndirect = mix(clearcoatSpecularIndirect, vec3(1.05, .78, .66) * dot(clearcoatSpecularIndirect, vec3(.3, .4, .3)), rd); } { float ev = saturate(dot(normal, geometryViewDir)), g = smoothstep(.06, .3, ev), pale = smoothstep(.5, .8, material.diffuseColor.b / max(max(material.diffuseColor.r, material.diffuseColor.g), .01)) * smoothstep(.3, .6, material.diffuseColor.r) * (1. - step(.5, vInn)); reflectedLight.directSpecular *= g; reflectedLight.indirectSpecular *= mix(.12, 1., g); clearcoatSpecularDirect *= g; clearcoatSpecularIndirect *= mix(.04, 1., g); reflectedLight.directDiffuse *= 1. - .6 * pale * (1. - g); reflectedLight.indirectDiffuse *= 1. - .6 * pale * (1. - g); } if (uFoot > 0. && vInn < .5) {
      // On the letters the show lights come from high on the left: the wall turns from a lit side to a shaded one, and the coat carries one
      // tall window of light. Lit evenly from the front the cup was a cut-out next to the letters under it.
      vec3 fn = normalize(nonPerturbedNormal * .75 + normal * .25), fw = inverseTransformDirection(fn, viewMatrix); float side = mix(1.08, .23, smoothstep(-.5, .8, fw.x * .95 - fw.z * .12)) * mix(1., .6, saturate(uTorch.w * 3.2 * exp(-dot(vWP.xz - uTorch.xz, vWP.xz - uTorch.xz) * uTorch.y))), hx = fn.x + .46, wide = .045 + .03 * smoothstep(.2, .7, vMapUv.y);
      reflectedLight.indirectDiffuse += material.diffuseColor * vec3(1., .88, .70) * .22; reflectedLight.indirectDiffuse *= side; reflectedLight.directDiffuse *= side; reflectedLight.indirectSpecular *= side; clearcoatSpecularIndirect *= side;
      gHl = exp(-hx * hx / (wide * wide)) * smoothstep(.16, .34, vMapUv.y) * smoothstep(-.25, .15, fn.y + .3); clearcoatSpecularIndirect += vec3(1., .93, .80) * .8 * gHl; } if (uRim.r > 0.) { float k = pow(1. - saturate(abs(dot(normal, geometryViewDir))), 2.2), up = saturate(.55 + .45 * inverseTransformDirection(normal, viewMatrix).y); reflectedLight.indirectSpecular += uRim * k * (.35 + .65 * up) * smoothstep(.03, .16, vMapUv.y); }` }), '(inn > .5 ? .1 * smoothstep(.15, .4, position.y) * smoothstep(-.4, -.15, fc) : .3 * clamp(-20. * fc, 0., 1.) * (1. - smoothstep(.745, .765, position.y)))', `vec4 rad = vec4(position.x, 0., position.z + 1e-6, 0.);
    #ifdef USE_INSTANCING
      rad = instanceMatrix * rad;
    #endif
    float fc = dot(normalize((modelViewMatrix * rad).xyz), normalize(-mvPosition.xyz));`);
}

// The drink: a disc with a raised meniscus. Its depth is faked: the view ray is bent into the liquid and
// followed to the cup wall, so the middle is lit amber, the edge goes dark, and bubbles sit at two depths.
const disc = (n, seg) => { const p = []; for (let i = 0; i <= n; i++) { const r = i / n; p.push([Math.max(0.001, r), 0.1 * Math.max(0, (r - 0.8) / 0.2) ** 2]); } return lathe(p.reverse(), seg, true); }, liqG = disc(10, 36), liqFar = disc(5, 20);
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
      // The foam is a thin band that hugs the wall. Its inner edge wanders slowly, in a few soft bays, and is never
      // thinner than two and a half pixels on screen, so it does not break into teeth.
      float an = atan(lq.y, lq.x), t = uTime * .12, bay = sin(an * 2. + 1.3 + t) * .5 + sin(an * 3. - 2.1 - t * .7) * .34 + sin(an * 5. + .6) * .16, px = fwidth(lr);
      float band = min(mix(.96, .945, foam) + bay * .014 * foam, 1. - px * 2.5), soft = max(.016, px * 1.2); lF = smoothstep(band - soft, band + soft, lr) * mix(.35, 1., foam);
      vec2 dr = lq - vec2(.2 * sin(t * .8), -.24 + .1 * cos(t)); float raft = (1. - smoothstep(.13 - soft, .13 + soft, length(dr * vec2(1., 1.5)))) * foam; lF = max(lF, raft * .4);
      lE = smoothstep(.95 - px, .985, lr); float fine = cells(lq * 11. + 4.).x, near = smoothstep(.09, .03, px); vec3 fc = mix(cA * .42 + .5, vec3(1., .965, .88), mix(.75, .55 + .45 * smoothstep(.05, .4, fine), near));
      float b = bead(lq * 6. + sh * .7 + vec2(0., uTime * .05), .84) * near;
      c += (cA * .6 + .22) * b * (1. - lF) * .5; diffuseColor.rgb = mix(c, fc, lF * .94); }` });
  const old = m.onBeforeCompile; m.onBeforeCompile = (s) => { old(s); s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, .6, lF);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * mix(.24, .05, lF) + cA * lE * (1. - lF) * .3;'); };
  behind(m, '.05'); return { mat: m, geo: liqG, far: liqFar, dry(d) { u.cA.value.set(d ? '#ff3a62' : '#ffb01c'); u.cB.value.set(d ? '#7d0430' : '#a04a04'); u.foam.value = d ? 0 : 1; } };
}
export const liqY = (level) => 0.1 + level * 0.6, liqR = (y) => 0.2045 + (y - 0.05) * 0.089;
