// Shared parts for the rooftop, beach and cabin settings: local lamp light, scanned props, contact
// shadows, string lights, flames, smoke and weather. Everything that moves runs in the shaders.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { lit, forget, U } from '../shade.js';
import { base, tex, turn } from '../assets.js';
import { V, at, merge, softBox } from '../common.js';

// The last line is what Low drops: the finest octave costs a third of the noise and is lost at its resolution.
const noise = (lite) => /* glsl */ `
float h1(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h1(i), h1(i + vec2(1., 0.)), f.x), mix(h1(i + vec2(0., 1.)), h1(i + vec2(1., 1.)), f.x), f.y); }
float fbm(vec2 p){ return n2(p) * ${lite ? '.64 + n2(p * 2.03 + 7.1) * .36' : '.55 + n2(p * 2.03 + 7.1) * .28 + n2(p * 4.1 + 3.7) * .17'}; }`;

// Everything a setting needs in one place. `lamps` is a list of [x, y, z, colour, strength, falloff]:
// real local light for every surface of the setting, without a single extra three.js light.
export function kit(scene, name, lamps, { reach = [16, 46], far = 0.16, shade = 0.3, lite = false } = {}) {
  const NOISE = noise(lite);
  const group = new THREE.Group(), n = lamps.length, mats = [], maps = new Set(); scene.add(group);
  const calm = { value: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0 }, clock = { value: 0 };
  const u = { uLamp: { value: lamps.map(([x, y, z, , , k]) => new THREE.Vector4(x, y, z, k)) }, uLampC: { value: lamps.map(() => new THREE.Color()) }, uWind: clock, uGlow: { value: 1 }, uKey: { value: V(0, 1, 0) } };
  const own = lamps.map(([, , , c, k]) => [new THREE.Color(c), k]);
  const pars = `uniform vec4 uLamp[${n}]; uniform vec3 uLampC[${n}]; uniform float uWind, uGlow; uniform vec3 uKey; float gK = 1., gWet = 0., gF = 1.; ${NOISE}`;
  // The board's own key light fades with distance, corners and the space under the table fall into shade, lamps add warm pools.
  const light = (ground, wet) => /* glsl */ `
{ vec3 ln = inverseTransformDirection(normal, viewMatrix), acc = vec3(0.), spc = vec3(0.); vec3 rd = reflect(normalize(vWP - cameraPosition), ln);
  ${ground ? `if (vWP.y < -3.4) { vec2 td = max(abs(vWP.xz - vec2(0., -3.1)) - vec2(4.5, 11.5), 0.); gK *= mix(${shade.toFixed(2)}, 1., smoothstep(0., 6.5, length(td))); }` : ''}
  float rc = length((vWP.xz - vec2(0., -4.)) * vec2(1., .8)), fall = mix(1., ${far.toFixed(3)}, smoothstep(${reach[0].toFixed(1)}, ${reach[1].toFixed(1)}, rc));
  reflectedLight.directDiffuse *= fall * gF * mix(1., gK, .75); reflectedLight.directSpecular *= fall * gF; reflectedLight.indirectDiffuse *= mix(vec3(gK * gK, gK, gK), vec3(gK), .4); reflectedLight.indirectSpecular *= gK;
  for (int i = 0; i < ${n}; i++) { vec3 D = uLamp[i].xyz - vWP; float q = dot(D, D), iv = inversesqrt(q + .001), c = max(0., dot(ln, D) * iv * .82 + .18), e = 1. / (1. + q * uLamp[i].w); acc += uLampC[i] * c * e;${wet ? ' vec3 L = D * iv; vec2 b = vec2(dot(L.xz, rd.xz), dot(vec2(-L.z, L.x), rd.xz)); spc += uLampC[i] * step(0., b.x) * exp(-b.y * b.y * 160.) * smoothstep(.42, .0, abs(L.y - rd.y)) * e * 1.3;' : ''} }
  reflectedLight.indirectDiffuse += material.diffuseColor * acc * mix(1., gK, .6); reflectedLight.indirectSpecular += acc * .05 * (1. - material.roughness)${wet ? ' + spc * gWet' : ''}; }`;
  // A solid material lit by this setting. `color` and `end` are GLSL; `rough` and `norm` patch those two stages.
  function mat(o, { key = '', color = '', end = '', more = '', uniforms = {}, vert = '', vpars = '', ground = false, wet = false, rough = '', norm = '', translucent } = {}) {
    const m = lit(new THREE.MeshStandardMaterial(o), { key: `${name}-${key}`, extraPars: pars + more, uniforms: { ...u, ...uniforms }, extraColor: color, extraEnd: end, extraLight: light(ground, wet), extraVert: vert, vertPars: vpars, translucent });
    if (rough || norm) { const f = m.onBeforeCompile; m.onBeforeCompile = (s, r) => { f(s, r); if (rough) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rough}`); if (norm) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${norm}`); }; }
    mats.push(m); return m;
  }
  const surf = (s, normal = 1) => { const o = {}; for (const [k, e] of [['map', ''], ['normalMap', '_n'], ['roughnessMap', '_r']]) o[k] = tex(s + e); o.normalScale = new THREE.Vector2(normal, normal); o.roughness = 1; return o; };
    const add = (g, m, { cast = false, recv = true, order } = {}) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = recv; if (order !== undefined) o.renderOrder = order; group.add(o); return o; };

  /* ----- scanned props: [model, x, y, z, turn, scale, { rx, rz, blob, cast }] ----- */
  function props(list, over = {}) {
    const by = new Map(), E = new THREE.Euler(), Q = new THREE.Quaternion(), M = new THREE.Matrix4(); for (const p of list) by.set(p[0], [...(by.get(p[0]) || []), p]);
    return Promise.all([...by].map(([id, spots]) => turn(`${base()}mdl/${id}.glb`).then(() => new Promise((done) => new GLTFLoader().load(`${base()}mdl/${id}.glb`, (g) => {
      if (gone) return done(); g.scene.updateMatrixWorld(true); g.scene.traverse((o) => {
        if (!o.isMesh) return; const s = o.material, pane = /glass/i.test(s.name), x = (pane && over[id]?.glass) || over[id] || {}, cut = !(pane && over[id]?.glass) && (s.transparent || s.alphaTest > 0); for (const k of ['map', 'normalMap']) if (s[k]) { maps.add(s[k]); s[k].anisotropy = 4; }
        const m = mat({ map: s.map, normalMap: s.normalMap, color: x.tint || s.color, roughness: x.rough ?? 0.72, metalness: x.metal || 0, side: s.side, alphaTest: cut ? 0.4 : 0 }, { key: `prop-${id}${cut ? 'a' : ''}${pane ? 'g' : ''}`, color: x.color || '', end: x.end || '', vpars: x.vpars, vert: x.vert, more: x.more });
        const geo = o.geometry.clone(); geo.applyMatrix4(o.matrixWorld); const i = new THREE.InstancedMesh(geo, m, spots.length); spots.forEach(([, X, Y, Z, turn, k, q = {}], j) => i.setMatrixAt(j, M.compose(V(X, Y, Z), Q.setFromEuler(E.set(q.rx || 0, turn, q.rz || 0, 'YXZ')), V(k, k, k))));
        i.castShadow = x.cast !== false; i.receiveShadow = true; i.frustumCulled = false; i.name = id; group.add(i); o.geometry.dispose(); s.dispose();
      }); done();
    }, undefined, () => { console.warn(`Model ${id} did not load`); done(); })))));
  }
  /* ----- soft contact shadows: [x, y, z, width, depth, turn, strength] ----- */
  function blobs(list, colour = '#0b0a1c') {
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 2, 32, 32, 31); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(255,255,255,.62)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); const map = new THREE.CanvasTexture(c); maps.add(map);
    const geo = merge(list.map(([x, y, z, w, d, ry = 0]) => at(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), x, y + 0.025, z, 0, ry)));
    const m = new THREE.MeshBasicMaterial({ map, color: colour, transparent: true, opacity: 0.62, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); return add(geo, m, { recv: false, order: 1 });
  }
  /* ----- string lights: [from, to, sag, count] ----- */
  function strings(list) {
    const bulbs = [], wires = []; for (const [a, b, sag, k] of list) { const pts = []; for (let i = 0; i <= 24; i++) { const q = i / 24, p = a.clone().lerp(b, q); p.y -= Math.sin(q * Math.PI) * sag; pts.push(p); } const c = new THREE.CatmullRomCurve3(pts); wires.push(new THREE.TubeGeometry(c, 40, 0.035, 4)); for (let i = 1; i <= k; i++) bulbs.push(c.getPointAt(i / (k + 1)).add(V(0, -0.36, 0))); } return { bulbs, wires };
  }
  /* ----- camera-facing sprites driven entirely by their shader ----- */
  // `a` and `b` are vec4 seeds. `vert` sets vec3 P (centre), vec2 S (size) and vA (strength); `frag` sets c from uv `q`.
  function sprites(count, seed, vert, frag, { add: glow = false, uniforms = {}, order = 3, upright = false, depth = true } = {}) {
    const g = new THREE.InstancedBufferGeometry(), p = new THREE.PlaneGeometry(1, 1), A = new Float32Array(count * 4), B = new Float32Array(count * 4); g.index = p.index; g.setAttribute('position', p.attributes.position); g.setAttribute('uv', p.attributes.uv); for (let i = 0; i < count; i++) { const [a, b] = seed(i); A.set(a, i * 4); B.set(b, i * 4); } g.setAttribute('a', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('b', new THREE.InstancedBufferAttribute(B, 4)); g.instanceCount = count;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: depth, blending: glow ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { time: clock, glow: u.uGlow, haze: U.uHaze, ...uniforms },
      vertexShader: `attribute vec4 a, b; varying vec2 q; varying vec4 vA; uniform float time, glow; ${NOISE} void main(){ q = uv; vA = vec4(1.); vec3 P = a.xyz; vec2 S = vec2(1.); float R = 0.; ${vert} vec2 cn = position.xy * S; cn = mat2(cos(R), sin(R), -sin(R), cos(R)) * cn; ${upright ? 'vec3 rt = vec3(viewMatrix[0][0], 0., viewMatrix[2][0]); rt = normalize(rt); gl_Position = projectionMatrix * viewMatrix * vec4(P + rt * cn.x + vec3(0., cn.y, 0.), 1.);' : 'vec4 e = viewMatrix * vec4(P, 1.); e.xy += cn; gl_Position = projectionMatrix * e;'} }`,
      fragmentShader: `varying vec2 q; varying vec4 vA; uniform float time, glow; uniform vec3 haze; ${NOISE} void main(){ vec4 c = vec4(1.); ${frag} gl_FragColor = c;\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; group.add(o); return o;
  }
  // Tongues of fire. spots: [x, y, z, width, height, seed]. `solid` ones cover what is behind them, for fire seen
  // against a bright sky, where added light would only turn white.
  const flames = (spots, solid) => sprites(spots.length, (i) => [spots[i].slice(0, 4), [spots[i][4], spots[i][5], 0, 0]], 'S = vec2(a.w, b.x); P.y += b.x * .5; vA = vec4(b.y, b.x / a.w, 0., 0.);', /* glsl */ `
    float t = time * 1.55 + vA.x * 17., y = q.y; vec2 p = vec2((q.x - .5) * 2., y); p.x += (n2(vec2(y * 2.6 - t * 1.4, vA.x * 9.)) - .5) * 1.1 * y; float w = pow(1. - y, .72) * smoothstep(-.02, .16, y) * .86; float n = fbm(vec2(p.x * 2.4 + vA.x * 31., y * vA.y * 1.5 - t * 1.9)); float d = w - abs(p.x) - (n - .34) * (.55 + y * ${solid ? '.62' : '1.1'}); float f = smoothstep(0., .5, d);
    vec3 k = ${solid ? 'mix(vec3(2.7, .5, .03), vec3(3.6, .95, .07), smoothstep(.1, .5, f)); k = mix(k, vec3(5., 2.2, .3), smoothstep(.36, .8, f + (.4 - y) * .4)); k = mix(k, vec3(7.5, 5.6, 2.9), smoothstep(.62, 1., f) * smoothstep(.55, .04, y))' : 'mix(vec3(1.2, .16, .02), vec3(2.6, .92, .16), smoothstep(.05, .5, f)); k = mix(k, vec3(3.6, 2.5, 1.1), smoothstep(.55, 1., f) * (1. - y))'}; c = ${solid ? 'vec4(k * glow, smoothstep(.0, .75, f) * smoothstep(.0, .3, f) * smoothstep(1., .66, y) * .92)' /* gone before its own edge, so the sheets melt into one body */ : 'vec4(k * f * (1.1 - y * .5) * glow, 1.)'};`, { add: !solid, order: 4, upright: true });
  // Sparks that rise and wander. spots: origin [x, y, z], reach, lean
  const embers = (count, [x, y, z], reach, lean = 2, spread = 0.9) => sprites(count, () => [[x + (Math.random() - 0.5) * spread, y, z + (Math.random() - 0.5) * spread, Math.random()], [0.12 + Math.random() * 0.12, Math.random() * 6.3, 0.6 + Math.random() * 0.8, Math.random()]], `float k = fract(time * b.x + a.w); P.y += k * ${reach.toFixed(1)} * b.z; float s = k * k; P.x += sin(k * 9. + b.y) * .5 * k + ${lean.toFixed(1)} * s * b.z; P.z += cos(k * 7. + b.y * 2.) * .5 * k - s * 1.6; S = vec2(mix(.13, .05, k)); vA = vec4(smoothstep(0., .06, k) * (1. - k) * (.6 + .4 * sin(time * 9. + b.y * 5.)));`, 'float d = 1. - smoothstep(.0, .5, length(q - .5)); c = vec4(vec3(3.2, 1.15, .24) * d * d * vA.x * glow, 1.);', { add: true, order: 4 });
  // Smoke or steam: soft puffs that grow, drift and thin out. from: [x, y, z]
  const smoke = (count, from, { rise = 9, drift = [2, 0, -1], size = [0.8, 4.5], color = '#8d8aa0', alpha = 0.22, speed = 0.09 } = {}) => sprites(count, (i) => [[...from[i % from.length], i / count + (i % from.length) * 0.37], [Math.random() * 6.3, Math.random(), 0.8 + Math.random() * 0.4, 0]], `float k = fract(time * ${speed.toFixed(3)} * b.z + a.w); P += vec3(${drift.map((v) => v.toFixed(2)).join(',')}) * k * k + vec3(sin(k * 5. + b.x) * .5 * k, k * ${rise.toFixed(1)}, 0.); S = vec2(mix(${size[0].toFixed(2)}, ${size[1].toFixed(2)}, k)); R = b.x + k * (b.y - .5) * 2.; vA = vec4(smoothstep(0., .12, k) * (1. - k) * (1. - k), b.y, 0., 0.);`, 'float d = 1. - smoothstep(.05, .5, length(q - .5)); float n = fbm(q * 3.2 + vA.y * 9.); c = vec4(col, d * d * smoothstep(.2, .75, n) * 1.6 * vA.x * al);', { order: 3, uniforms: { col: { value: new THREE.Color(color) }, al: { value: alpha } } });
  // Uniforms for smoke have to be declared for its fragment code.
  const fixSmoke = (o) => { o.material.fragmentShader = `uniform vec3 col; uniform float al;\n${o.material.fragmentShader}`; return o; };
  // Snow or rain inside boxes [x0, x1, y0, y1, z0, z1]; nothing is ever placed above the board.
  function fall(count, boxes, { size = 0.12, speed = 1, sway = 0.5, streak = 0, color = [1, 1, 1], alpha = 0.9, slant = 0 } = {}) {
    const vol = boxes.map((b) => (b[1] - b[0]) * (b[5] - b[4])), sum = vol.reduce((a, b) => a + b, 0);
    return sprites(count, () => { let r = Math.random() * sum, i = 0; while (r > vol[i] && i < vol.length - 1) r -= vol[i++]; const b = boxes[i]; return [[b[0] + Math.random() * (b[1] - b[0]), b[2], b[4] + Math.random() * (b[5] - b[4]), b[3] - b[2]], [Math.random(), Math.random() * 6.3, 0.6 + Math.random() * 0.9, Math.random()]]; },
      `float k = fract(b.x - time * ${speed.toFixed(3)} * b.z / a.w); P.y += k * a.w; ${sway ? `P.x += (sin(time * .5 * b.z + b.y) + sin(time * .23 + b.y * 3.) * .7) * ${sway.toFixed(2)}; P.z += cos(time * .4 * b.z + b.y) * ${(sway * 0.7).toFixed(2)};` : ''} ${slant ? `P.x += (k - .5) * ${slant.toFixed(2)};` : ''} S = vec2(${size.toFixed(3)}) * (.55 + b.w * .9)${streak ? ` * vec2(1., ${streak.toFixed(1)})` : ''}; ${slant ? `R = ${(Math.atan(slant / 26)).toFixed(3)};` : ''} vA = vec4(smoothstep(0., .06, k) * smoothstep(1., .94, k), b.w, 0., 0.);`,
      streak ? `float d = (1. - abs(q.x - .5) * 2.) * smoothstep(0., .5, q.y) * smoothstep(1., .7, q.y); c = vec4(vec3(${color}), d * vA.x * ${alpha.toFixed(2)});` : `float d = 1. - smoothstep(.12, .5, length(q - .5)); c = vec4(vec3(${color}) * (.75 + .5 * vA.y), d * vA.x * ${alpha.toFixed(2)});`, { order: 3 });
  }
  let gone = false, glow = 1;
  return {
    NOISE, group, u, mat, surf, add, props, blobs, strings, sprites, flames, embers, smoke: (...a) => fixSmoke(smoke(...a)), fall, clock, own,
    // `k` scales the lamps with the time of day; `flick` lists lamps that waver like fire.
    step(dt, time, k, sky, flick = []) { u.uKey.value.copy(sky.dir); clock.value += dt * (calm.value ? 0.35 : 1); const t = clock.value, amp = calm.value ? 0.015 : 0.06; glow = 1 + (Math.sin(t * 7.3) * 0.5 + Math.sin(t * 11.9 + 1.7) * 0.3 + Math.sin(t * 3.1) * 0.6) * amp; u.uGlow.value = glow; for (let i = 0; i < n; i++) u.uLampC.value[i].copy(own[i][0]).multiplyScalar(own[i][1] * k * (flick.includes(i) ? glow : 1)); },
    calm(v) { calm.value = v ? 1 : 0; },
    dispose() { gone = true; for (const m of mats) forget(m); for (const x of maps) x.dispose(); },
  };
}
// A lit lantern pane: hottest behind the candle, dim at the frame.
export const PANE = { rough: 0.2, cast: false, color: 'diffuseColor.rgb = vec3(.02, .008, .003);', end: 'gl_FragColor.rgb += vec3(1.5, .5, .06) * uGlow * (.45 + .9 * n2(vWP.xy * 2.6 + vWP.z));' };
// Timber, posts and rails with scan-friendly UVs.
export const beam = (w, h, d, x, y, z, rx = 0, ry = 0, rz = 0, uv = 4) => at(softBox(w, h, d, Math.min(w, h, d) * 0.18, uv, 1), x, y, z, rx, ry, rz);
export const post = (r, h, x, y, z, seg = 9) => at(new THREE.CylinderGeometry(r * 0.94, r, h, seg), x, y + h / 2, z);
// Plane on the ground with UVs in world units, optionally shaped by height(x, z). `run` moves its front edge out to there, level, without another row.
export function ground(x0, x1, z0, z1, y, uv, nx = 1, nz = 1, height, run) {
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, nx, nz); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, y, (z0 + z1) / 2); const p = g.attributes.position, q = g.attributes.uv; for (let i = 0; i < p.count; i++) { if (height) p.setY(i, y + height(p.getX(i), p.getZ(i))); if (run && p.getZ(i) > z1 - 0.01) p.setZ(i, run); q.setXY(i, p.getX(i) / uv, p.getZ(i) / uv); } if (height) g.computeVertexNormals(); return g;
}
// A heap or slab of snow: a box with fat rounded edges and a lazy surface.
export function pillow(w, t, d, r, x, y, z, rx = 0, amp = 0.05, step = 0.9) {
  const nx = Math.max(3, Math.round(w / step)), nz = Math.max(3, Math.round(d / step)), g = new THREE.BoxGeometry(w, t, d, nx, 4, nz), p = g.attributes.position, a = V(), b = V(), R = Math.min(r, t / 2 - 0.001, d / 2 - 0.001);
  for (let i = 0; i < p.count; i++) { a.set(p.getX(i), p.getY(i), p.getZ(i)); b.set(Math.max(-w / 2 + R, Math.min(w / 2 - R, a.x)), Math.max(-t / 2 + R, Math.min(t / 2 - R, a.y)), Math.max(-d / 2 + R, Math.min(d / 2 - R, a.z))); a.sub(b); if (a.lengthSq() > 1e-8) a.setLength(R); a.add(b); const n = Math.sin(a.x * 0.8 + a.z * 0.5) * 0.6 + Math.sin(a.x * 1.9 - a.z * 1.3 + 1) * 0.4; p.setXYZ(i, a.x + Math.sin(a.z * 1.1) * amp * 0.6, a.y + n * amp * (a.y > 0 ? 1.4 : 0.8), a.z + Math.sin(a.x * 0.9 + a.y) * amp * 1.2); }
  g.computeVertexNormals(); return at(g, x, y, z, rx);
}
