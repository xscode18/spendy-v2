// Particles, ribbons, bulbs and the moving can. Nothing here is a glowing blob unless it is a light:
// dust and smoke are lit by the sun, drops are little lenses with a highlight, beer flies as a round rope
// that thins and breaks into beads, and sparks are thin hot streaks. Everything is pooled, so nothing is
// allocated per frame.
import * as THREE from 'three';
import * as T from '../textures.js';
import { canColor } from '../features/catalog.js';
import { std, lit, U } from './shade.js';
import { castBy } from './shadow.js';
import { liqY, liqR } from './cups.js';
import { V, rand, clamp, lerp, smooth, ease, rng, lathe, merge, at, groundAt, PX, PZ, RISE, TH, SHELF_Y, SHELF_Z, TRAY } from './common.js';
import { sfx } from '../audio.js';

export const PARTY = ['#ff2440', '#fff1dc', '#2f6bff'].map((c) => new THREE.Color(c)), WARM = ['#ffb25e', '#ffc277', '#ffa850'].map((c) => new THREE.Color(c));
export function stepBulbs() { const b = []; for (let r = 0; r < 8; r++) for (let k = 0; k < 13; k++) b.push(r < 7 ? V(-3.06 + k * 0.51, (r + 1) * RISE - 0.135, -r * PZ + PZ / 2 + 0.045) : V(-3.06 + k * 0.51, SHELF_Y - 0.135, SHELF_Z + 0.815)); return b; }

// The height of whatever is really under (x, z), tiles and felt included.
export function topAt(x, z) {
  const g = groundAt(x, z);
  if (x > -2.95 && x < 2.95 && z < 0.54 && z > -8.05) { const r = Math.round(-z / PZ), c = Math.round(x / PX); if (Math.abs(x - c * PX) < 0.53 && Math.abs(z + r * PZ) < 0.53) return g + TH; }
  return z > TRAY.z0 && z < TRAY.z1 && x > TRAY.x0 && x < TRAY.x1 ? TRAY.y : g;
}

/* ----- one light model for everything soft or wet ----- */
const L = { uSun: { value: V(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uGnd: { value: new THREE.Color() }, uFlash: U.uFlash, uTime: U.uTime };
const PARS = 'uniform vec3 uSun, uSunC, uSky, uGnd, uFlash; uniform float uTime;';
// Low has no HDR target: light is added after the tone curve there, where the same number looks far brighter.
const DIRECT = (k) => `\nif (toneMappingExposure > 0.) gl_FragColor.rgb *= ${k};\n`;
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
// A see-through bead lit from outside: dark rim, light gathered on the far side, sky on top, sharp glint.
const WET = /* glsl */ `
vec3 wet(vec3 n, vec3 base, float foam){
  vec3 s = normalize((viewMatrix * vec4(uSun, 0.)).xyz), up = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);
  float nl = dot(n, s), sk = dot(n, up) * .5 + .5, fr = pow(1. - clamp(n.z, 0., 1.), 3.);
  // Beer stays amber under a pink sky: the light keeps its strength but only a third of its tint.
  vec3 sunC = mix(vec3(dot(uSunC, vec3(.3333))), uSunC, .35), skyC = mix(vec3(dot(uSky, vec3(.3333))), uSky, .35), amb = mix(mix(vec3(dot(uGnd, vec3(.3333))), uGnd, .35), skyC, sk) + uFlash * .4 + .16;
  vec3 thru = pow(base, vec3(1.35)) * (amb * 1.6 + sunC * (.2 + .9 * pow(clamp(.5 - nl * .5, 0., 1.), 2.)));
  vec3 solid = base * (amb * .8 + sunC * pow(clamp(nl * .5 + .5, 0., 1.), 2.) * .55);
  float g = pow(max(0., dot(reflect(vec3(0., 0., -1.), n), s)), 48.);
  return mix(thru * mix(1., .45, fr) + skyC * fr * mix(1., .35, step(base.b, .3)), solid, foam) + (sunC * 2.6 + skyC) * g * mix(1., .12, foam);
}`;
const QUAD = new THREE.PlaneGeometry(2, 2);
function sprites(scene, n, attrs, vertexShader, fragmentShader, order, extra = {}) {
  const g = new THREE.InstancedBufferGeometry(), a = {}; g.index = QUAD.index; g.setAttribute('position', QUAD.attributes.position);
  for (const [k, w] of Object.entries(attrs)) { const b = new THREE.InstancedBufferAttribute(new Float32Array(n * w), w); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, b); a[k] = b.array; }
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, ...extra, uniforms: { ...L, ...(extra.uniforms || {}) }, vertexShader, fragmentShader: `${PARS}\n${fragmentShader}` }), o = new THREE.Mesh(g, m);
  o.frustumCulled = false; o.renderOrder = order; o.visible = false; g.instanceCount = 0; scene.add(o);
  return { o, m, g, a, n, keys: Object.keys(attrs), flush(c) { o.visible = c > 0; g.instanceCount = c; if (c) for (const k of this.keys) { const b = g.attributes[k]; b.span ||= { start: 0, count: 0 }; b.span.count = c * b.itemSize; b.updateRanges.length = 0; b.updateRanges.push(b.span); b.needsUpdate = true; } } };
}
// Four different billows in one texture, built from overlapping soft discs.
function billows() {
  const S = 128, [c, g] = T.make(S * 2, S * 2), R = rng(31); g.fillStyle = '#000'; g.fillRect(0, 0, S * 2, S * 2);
  for (let q = 0; q < 4; q++) { const ox = (q % 2) * S + S / 2, oy = (q >> 1) * S + S / 2; g.save(); g.beginPath(); g.rect(ox - S / 2, oy - S / 2, S, S); g.clip(); for (let i = 0; i < 74; i++) { const a = R() * 6.283, d = R() ** 0.7 * S * 0.33, x = ox + Math.cos(a) * d, y = oy + Math.sin(a) * d, r = Math.min(S * 0.47 - d, S * (0.06 + R() * 0.13)), k = g.createRadialGradient(x, y, 0, x, y, r); const v = R() > 0.36 ? 255 : 0; k.addColorStop(0, `rgba(${v},${v},${v},${v ? 0.34 : 0.26})`); k.addColorStop(1, `rgba(${v},${v},${v},0)`); g.fillStyle = k; g.fillRect(x - r, y - r, r * 2, r * 2); } g.restore(); }
  return T.tex(c, { srgb: false, aniso: 1 });
}

export function createFx(scene, { quality }) {
  const O = new THREE.Object3D(), glowT = T.glow(), tmp = new THREE.Color(), pc = new THREE.Color(), v0 = V(), v1 = V(), dp = V(), dv = V(), Q = quality; let calm = false;
  const some = (n) => Math.ceil(n * Q.fx), PI2 = Math.PI * 2;

  /* ----- bulbs: glass, brass socket, and a halo ----- */
  function points(n, order) {
    const g = new THREE.BufferGeometry(), a = { position: new Float32Array(n * 3), color: new Float32Array(n * 3), size: new Float32Array(n) }; g.setAttribute('position', new THREE.BufferAttribute(a.position, 3)); g.setAttribute('color', new THREE.BufferAttribute(a.color, 3)); g.setAttribute('size', new THREE.BufferAttribute(a.size, 1)); for (const k in g.attributes) g.attributes[k].setUsage(THREE.DynamicDrawUsage);
    const m = new THREE.ShaderMaterial({ uniforms: { map: { value: glowT }, k: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute float size; attribute vec3 color; varying vec3 c; uniform float k; void main(){ c = color; vec4 p = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * p; gl_PointSize = min(size * k / -p.z, 260.); }', fragmentShader: `uniform sampler2D map; varying vec3 c; void main(){ gl_FragColor = vec4(c * texture2D(map, gl_PointCoord).a, 1.);${OUT}}` });
    const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = order || 3; scene.add(o); return { o, a, g, m, n };
  }
  const steps = stepBulbs(), NB = 190, // The glass is most of a ball, open at the back where it sits in its socket. Dim, it is amber with a filament showing; bright, it is all light.
    bg = new THREE.SphereGeometry(0.058, quality.lite ? 9 : 14, quality.lite ? 3 : 5, 0, PI2, 0, Math.PI * 0.64).rotateX(Math.PI / 2), sg = lathe(quality.lite ? [[0.086, -0.04], [0.081, -0.008], [0.056, -0.004]] : [[0.02, -0.045], [0.086, -0.04], [0.081, -0.008], [0.056, -0.004]], quality.lite ? 6 : 11, true),
    glassM = new THREE.ShaderMaterial({ uniforms: { ...L }, vertexShader: 'varying vec3 n, c, p; void main(){ c = instanceColor; vec4 q = modelViewMatrix * instanceMatrix * vec4(position, 1.); n = normalMatrix * mat3(instanceMatrix) * normal; p = q.xyz; gl_Position = projectionMatrix * q; }',
      fragmentShader: `${PARS} varying vec3 n, c, p; void main(){ vec3 N = normalize(n), v = normalize(-p); float l = max(c.r, max(c.g, c.b)), f = clamp(dot(N, v), 0., 1.), on = smoothstep(.7, 2.6, l), x = dot(N, normalize(cross(vec3(0., 1., 0.), v))); vec3 hue = c / max(l, .001), day = uSunC * .5 + uSky;
        vec3 g = hue * hue * vec3(.62, .52, .42) * day * (.2 + .8 * f * f); float wire = smoothstep(.13, .05, abs(abs(x) - .2)) * smoothstep(.93, .97, f + abs(x) * .12) + .8 * smoothstep(.12, .0, length(vec2(x, 1. - f) * vec2(1., 3.)));
        g += c * (mix(.14, .62, on) + mix(.2, .75, on) * f * f * f) + c * wire * (1. - on) * 1.1; g += (uSunC + uSky) * pow(max(0., dot(N, normalize(v + (viewMatrix * vec4(uSun, 0.)).xyz))), 90.) * 1.6;
        gl_FragColor = vec4(g, 1. + on);${OUT}}` }), bm = new THREE.InstancedMesh(bg, glassM, NB), sm = new THREE.InstancedMesh(sg, std({ color: '#8a6630', metalness: 0.75, roughness: 0.42 }), NB); bm.frustumCulled = sm.frustumCulled = false; scene.add(bm, sm); const halo = points(NB, 2); let bulbs = [];
  function setBulbs(extra) { bulbs = [...steps, ...extra].slice(0, NB); bulbs.forEach((p, i) => { const s = i < steps.length ? 1 : 3.1; O.rotation.set(0, 0, 0); O.position.copy(p); O.scale.setScalar(s); O.updateMatrix(); bm.setMatrixAt(i, O.matrix); if (i < steps.length) O.rotation.x = Math.PI / 2; else { O.position.y += 0.03 * s; O.rotation.x = Math.PI; O.scale.setScalar(s * 0.72); } O.updateMatrix(); sm.setMatrixAt(i, O.matrix); p.toArray(halo.a.position, i * 3); bm.setColorAt(i, WARM[i % 3]); }); bm.count = sm.count = bulbs.length; halo.g.setDrawRange(0, bulbs.length); bm.instanceMatrix.needsUpdate = sm.instanceMatrix.needsUpdate = true; halo.g.attributes.position.needsUpdate = true; }
  let dusk = 1, party = 0, partyK = 0, dark = 1, tense = 0; const group = [0, 0, 0];
  function stepBulb(dt, time, bulbK) {
    party = Math.max(0, party - dt); partyK += ((party > 0 ? 1 : 0) - partyK) * (1 - Math.exp(-dt * 6)); const chase = Math.floor(time * 6), slow = Math.floor(time * 3.2);
    for (let g = 0; g < 3; g++) { const on = calm ? 0.92 : party > 0 ? 0.35 + 1.0 * ((chase + g) % 3 === 0) : lerp(0.92 + Math.sin(time * 1.3 + g * 2.1) * 0.05, (slow - g + 300) % 3 === 0 ? 1.25 : 0.62, tense); group[g] += (on - group[g]) * (1 - Math.exp(-dt * 14)); U.uBulb.value[g].copy(WARM[g]).lerp(PARTY[g], partyK).multiplyScalar(group[g] * bulbK * dark * 1.9); }
    for (let i = 0; i < bulbs.length; i++) { const g = i % 3, own = 1 + Math.sin(time * 2.1 + i * 2.7) * 0.05, c = tmp.copy(WARM[g]).lerp(PARTY[g], partyK), k = group[g] * own * dark, far = i >= steps.length; const e = (0.5 + bulbK * 3.5) * k; bm.instanceColor.array[i * 3] = c.r * e; bm.instanceColor.array[i * 3 + 1] = c.g * e; bm.instanceColor.array[i * 3 + 2] = c.b * e; const h = k * bulbK * (far ? 0.16 : 0.1); c.toArray(halo.a.color, i * 3); halo.a.color[i * 3] *= h; halo.a.color[i * 3 + 1] *= h; halo.a.color[i * 3 + 2] *= h; halo.a.size[i] = far ? 3.4 : 0.62; }
    bm.instanceColor.needsUpdate = true; halo.g.attributes.color.needsUpdate = halo.g.attributes.size.needsUpdate = true;
  }

  /* ----- sparks: thin streaks that stretch with speed and cool as they die ----- */
  const spark = sprites(scene, Q.sparks, { a0: 4, a1: 4, a2: 4 }, /* glsl */ `attribute vec4 a0, a1, a2; varying vec2 q; varying vec4 c; varying float cap, round, fire, curve;
    void main(){ vec4 p = viewMatrix * vec4(a0.xyz, 1.); vec2 v = (viewMatrix * vec4(a2.xyz, 0.)).xy; float s = length(v); vec2 d = s > .001 ? v / s : vec2(0., 1.), n = vec2(-d.y, d.x); round = a1.a; float w = a0.w, l = mix(w + s, w, round); // a firework's tail hangs: the quad is wide enough for the bend, which is drawn below
      fire = step(.0001, a2.w); curve = dot((viewMatrix * vec4(0., -1., 0., 0.)).xy, n) * a2.w * s / w; float wide = 1. + abs(curve); q = vec2(position.x * wide, position.y); cap = w / l; p.xy += d * (position.y * l - s * .8 * (1. - round)) + n * position.x * w * wide; c = vec4(a1.rgb, 1.); gl_Position = projectionMatrix * p; }`,
  `varying vec2 q; varying vec4 c; varying float cap, round, fire, curve; void main(){ float a; vec3 k = c.rgb; if (fire > .5) { float t = q.y * .5 + .5, u = 1. - t, x = (q.x - curve * u * u) / mix(.10, 1., pow(t, .7)), e = max(0., q.y - 1. + cap) / cap, w = x * x + e * e; a = exp(-w * 4.) * (1. - smoothstep(.7, 1., w)) * pow(t, 2.2) * 1.5; k = mix(k, vec3(max(k.r, max(k.g, k.b))), .55 * smoothstep(.8, 1., t)); }
    else if (round > .5) { float r = length(q); a = exp(-r * r * 5.) * (1. - smoothstep(.7, 1., r)); } else { float e = max(0., abs(q.y) - (1. - cap)) / cap, w = q.x * q.x + e * e; a = exp(-w * 4.5) * (1. - smoothstep(.75, 1., w)) * mix(.12, 1., smoothstep(-1., 1., q.y)); } gl_FragColor = vec4(k * a, 1.);${DIRECT('.7')}${OUT}}`, 5, { blending: THREE.AdditiveBlending });
  const sp = Array.from({ length: spark.n }, () => ({ life: 0, max: 1, p: V(), v: V(), c: new THREE.Color(), size: 1, g: 0, d: 0, len: 0.03, tw: 0, hang: 0, air: false })); let spi = 0, spLive = false;
  // Light in the sky is gone before it reaches what stands along the horizon (`skyline`: the height and depth of its top edge),
  // measured along the line of sight. Otherwise leaves chop the falling streaks into crumbs and the burst seems to sit in the hedge.
  let eye = null, line = [6, -30]; const above = (p) => (eye ? clamp((p.y - eye.y - ((line[0] - eye.y) * (eye.z - p.z)) / (eye.z - line[1])) / (0.045 * (eye.z - p.z))) : 1);
  // Anything of size 3 or more is a flash of light; the rest are sparks.
  function emit(p, v, c, size, life, grav = 4, drag = 1.5, bright = 1) { const s = sp[spi]; s.p.copy(p); s.v.copy(v); s.c.copy(c).multiplyScalar(bright); s.size = size; s.life = s.max = life; s.g = grav; s.d = drag; s.len = 0.034; s.tw = 0; s.soft = 0; s.hang = 0; s.air = false; spi = (spi + 1) % spark.n; spLive = true; return s; }
  const ball = (r) => v0.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(r);
  function stepSparks(dt, time) {
    if (!spLive) { spark.o.visible = false; return; } spLive = false; let n = 0; const { a0, a1, a2 } = spark.a;
    for (const s of sp) { if (s.life <= 0) continue; spLive = true; s.life -= dt; s.v.y -= s.g * dt; s.v.multiplyScalar(Math.exp(-s.d * dt)); s.p.addScaledVector(s.v, dt); if (s.hit && s.v.y < 0 && s.p.y < topAt(s.p.x, s.p.z) + 0.02) { s.v.y *= -0.4; s.v.x *= 0.6; s.v.z *= 0.6; }
      const k = clamp(s.life / s.max), flash = s.size >= 3, f = flash ? k * k : Math.min(1, k * 2.2) * (s.tw ? (Math.sin(time * 34 + s.tw * 60) > lerp(0.75, -1, k) ? 1 : 0.12) : 1) * (s.soft ? 0.12 + 0.88 * clamp((s.max - s.life) / s.soft) ** 1.5 : 1) * (s.air ? ease.io(above(s.p)) : 1), cool = flash ? 1 : 0.35 + 0.65 * k; let i = n * 4; a0[i] = s.p.x; a0[i + 1] = s.p.y; a0[i + 2] = s.p.z; a0[i + 3] = flash ? s.size * (1.15 - k * 0.3) * 0.5 : s.size * 0.085 * (0.55 + k * 0.45);
      a1[i] = s.c.r * f; a1[i + 1] = s.c.g * f * cool; a1[i + 2] = s.c.b * f * cool; a1[i + 3] = flash ? 1 : 0; const l = s.len; a2[i] = s.v.x * l; a2[i + 1] = s.v.y * l; a2[i + 2] = s.v.z * l; a2[i + 3] = s.hang; n++; }
    spark.flush(n);
  }

  /* ----- dust, smoke and mist: soft billows with a lit side and a shaded side ----- */
  const billow = sprites(scene, Q.fx > 0.5 ? 130 : 60, { a0: 4, a1: 4, a2: 4 }, /* glsl */ `attribute vec4 a0, a1, a2; varying vec2 q, r; varying vec4 c; varying float near, age, cell;
    void main(){ vec4 p = viewMatrix * vec4(a0.xyz, 1.); q = position.xy; r = vec2(cos(a2.x), sin(a2.x)); c = a1; age = a2.z; cell = a2.w; vec3 X = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), Y = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]); float wy = a0.y + (X.y * q.x + Y.y * q.y) * a0.w - a2.y; near = wy / max(.08, a0.w * .55); p.xy += q * a0.w; p.z += a0.w * .3; gl_Position = projectionMatrix * p; }`,
  `uniform sampler2D map; varying vec2 q, r; varying vec4 c; varying float near, age, cell;
    float d(vec2 u){ vec2 t = clamp(mat2(r.x, r.y, -r.y, r.x) * u * .5 + .5, .01, .99); return texture2D(map, (t + vec2(mod(cell, 2.), floor(cell * .5))) * .5).r; }
    void main(){ float l2 = dot(q, q); if (l2 > 1.) discard; vec3 s = normalize((viewMatrix * vec4(uSun, 0.)).xyz); float m = d(q), t = d(q + s.xy * .16); float a = smoothstep(age * .55, age * .55 + .5, m) * (1. - smoothstep(.35, 1., l2)) * smoothstep(0., 1., near) * c.a; if (a < .004) discard;
      vec3 n = normalize(vec3(q, sqrt(1. - l2) + .35)); float li = clamp(dot(n, s) * .55 + .5 - (t - m * .55) * .9, 0.06, 1.2); vec3 up = (viewMatrix * vec4(0., 1., 0., 0.)).xyz; gl_FragColor = vec4(c.rgb * (uSunC * li * .8 + mix(uGnd, uSky, dot(n, up) * .5 + .5) * 1.15 + uFlash * .5), a);${OUT}}`, 4, { uniforms: { map: { value: billows() } } });
  const bi = Array.from({ length: billow.n }, () => ({ life: 0, max: 1, p: V(), v: V(), c: new THREE.Color(), s: 1, grow: 1, a: 1, rise: 0, drag: 3, rot: 0, spin: 0, cell: 0, gy: -99 })); let bii = 0, biLive = false;
  function smoke(p, v, c, s, life, { alpha = 0.5, grow = 1.8, rise = 0.3, drag = 3.2 } = {}) { const b = bi[bii]; bii = (bii + 1) % bi.length; b.p.copy(p); b.v.copy(v); b.c.copy(c); b.s = s; b.life = b.max = life; b.a = alpha; b.grow = grow; b.rise = rise; b.drag = drag; b.rot = rand(0, 6.28); b.spin = rand(-0.9, 0.9); b.cell = (Math.random() * 4) | 0; b.gy = topAt(p.x, p.z); if (b.gy > p.y + 0.3) b.gy = -99; biLive = true; return b; }
  function stepSmoke(dt) {
    if (!biLive) { billow.o.visible = false; return; } biLive = false; let n = 0; const { a0, a1, a2 } = billow.a;
    for (const b of bi) { if (b.life <= 0) continue; biLive = true; b.life -= dt; b.v.multiplyScalar(Math.exp(-dt * b.drag)); b.v.y += b.rise * dt; b.p.addScaledVector(b.v, dt); b.rot += b.spin * dt; const k = 1 - clamp(b.life / b.max), i = n * 4; a0[i] = b.p.x; a0[i + 1] = b.p.y; a0[i + 2] = b.p.z; a0[i + 3] = b.s * (0.55 + (1 - (1 - k) ** 2.4) * b.grow); a1[i] = b.c.r; a1[i + 1] = b.c.g; a1[i + 2] = b.c.b; a1[i + 3] = b.a * Math.min(1, k * 9) * (1 - k) ** 1.35; a2[i] = b.rot; a2[i + 1] = b.gy; a2[i + 2] = k; a2[i + 3] = b.cell; n++; }
    billow.flush(n);
  }
  const DUST = new THREE.Color('#ead3b8'), FOAMC = new THREE.Color('#fff3df');
  function dustRing(p, n = 7, r = 1, k = 1, color = DUST) { for (let i = 0, m = some(n); i < m; i++) { const a = (i / m) * PI2 + rand(-0.4, 0.4); dp.copy(p); dp.x += Math.cos(a) * 0.2; dp.z += Math.sin(a) * 0.2; dp.y += 0.09; smoke(dp, dv.set(Math.cos(a) * r * 1.9, rand(0.15, 0.55), Math.sin(a) * r * 1.9), color, rand(0.15, 0.27) * k, rand(0.45, 0.8), { alpha: color === DUST ? 0.44 : 0.3, grow: 1.7, rise: 0.25, drag: 5 }); } }
  // A burst: a breath of tinted mist, and a few hot flecks thrown out of it.
  function puff(p, n = 10, c = '#ffd9a8', r = 2, size = 0.3, bright = 0.7) {
    pc.set(c); const m = some(n); for (let i = 0; i < m * 0.55; i++) { const v = ball(rand(0.6, 1) * r * 1.5); v.y = Math.abs(v.y) * 0.8 + r * 0.25; const s = emit(p, v, pc, rand(0.5, 1) * size * 1.3, rand(0.3, 0.65), 7, 2.2, bright * 1.6); s.hit = true; }
    tmp.copy(pc).lerp(FOAMC, 0.55); for (let i = 0; i < Math.min(7, m * 0.22); i++) { const v = ball(r * 0.55); v.y = Math.abs(v.y) * 0.5; smoke(p, v, tmp, size * rand(0.5, 0.9), rand(0.4, 0.7), { alpha: 0.26, grow: 1.6 }); }
  }

  /* ----- drops: beer, foam, water and bubbles ----- */
  const beads = sprites(scene, Q.fx > 0.5 ? 220 : 110, { a0: 4, a1: 4, a2: 3 }, /* glsl */ `attribute vec4 a0, a1; attribute vec3 a2; varying vec2 q; varying vec4 c; varying vec4 ax; void main(){ vec4 p = viewMatrix * vec4(a0.xyz, 1.); vec2 v = (viewMatrix * vec4(a2, 0.)).xy; float s = length(v), l = a1.a > 1.5 ? 1. : 1. + clamp(s * .34 - .5, 0., 2.2) * mix(1.1, .5, smoothstep(.02, .06, a0.w)); vec2 d = s > .01 ? v / s : vec2(0., 1.), n = vec2(-d.y, d.x); p.xy += (d * position.y * l + n * position.x / sqrt(l)) * a0.w; q = position.xy; ax = vec4(d, l, s); c = a1; gl_Position = projectionMatrix * p; }`,
  // In flight a drop is round in front and drawn out behind, clear in the middle and dark only at its rim.
  `varying vec2 q; varying vec4 c, ax; ${WET} void main(){ vec2 t = vec2(q.x / mix(1., mix(.28, 1., smoothstep(-1., .35, q.y)), clamp(ax.z - 1., 0., 1.)), q.y); float r = dot(t, t); if (r > 1.) discard; vec2 w = t.x * vec2(-ax.y, ax.x) + t.y * ax.xy; vec3 n = vec3(w, sqrt(1. - r)); float e = 1. - smoothstep(.72, 1., r);
      if (c.a > 1.5) { float rim = pow(r, 2.2); vec3 s = normalize((viewMatrix * vec4(uSun, 0.)).xyz); float g = pow(max(0., dot(n, normalize(s + vec3(0., 0., 1.)))), 90.) + .5 * pow(max(0., dot(vec3(-w, n.z), normalize(s + vec3(0., 0., 1.)))), 40.); vec3 film = .6 + .4 * cos(6.283 * (r * 1.4 + w.y * .4 + vec3(0., .33, .67))); gl_FragColor = vec4((uSky * 1.6 + uSunC * .35) * mix(vec3(1.), film, .6) * c.rgb + uSunC * g * 2.5, clamp(rim * .95 + g + .08, 0., 1.) * e); }
      else { vec3 s = normalize((viewMatrix * vec4(uSun, 0.)).xyz); float g = smoothstep(.93, .985, dot(n, normalize(s + vec3(0., 0., 1.1)))), body = mix(.66 + .3 * r, .97, smoothstep(0., .6, c.a));
        gl_FragColor = vec4(wet(n, mix(c.rgb, sqrt(c.rgb), (1. - r) * .75 * (1. - c.a)), c.a) * mix(1.35, 1., c.a) + (uSunC * .9 + uSky + .12) * g * (1. - c.a * .7), e * max(body, g)); }${OUT}}`, 4);
  const be = Array.from({ length: beads.n }, () => ({ life: 0, p: V(), v: V(), c: new THREE.Color(), foam: 0, s: 1, g: 14, mark: false, cup: null, cup0: V() })); let bei = 0, beLive = false;
  const drinkC = new THREE.Color('#ff9d1a'), WATER = new THREE.Color('#bfe6f2');
  function bead(p, v, s, c, foam = 0, g = 14, life = 2.4) { const b = be[bei]; bei = (bei + 1) % be.length; b.p.copy(p); b.v.copy(v); b.s = s; b.c.copy(c); b.foam = foam; b.g = g; b.life = b.max = life; b.mark = s > 0.013 && foam < 1.5; b.cup = null; b.bub = foam > 1.5; b.w = rand(0, 6.28); beLive = true; return b; }
  function splash(p, n = 22, k = 1, white = 0.2, water = false) {
    // The first instant is one sheet: a few tongues of liquid leave the rim together and tear into drops.
    const wide = Math.sqrt(k), high = k ** 0.75, tongues = n < 6 || (water && n < 8) ? 0 : Math.min(4, Math.round(n / 7) + 1), spin = rand(0, PI2); for (let i = 0; i < tongues; i++) { const a = spin + ((i + rand(-0.25, 0.25)) / tongues) * PI2, r = rand(1.3, 2.1) * wide; lash(v0.copy(p).add(dv.set(Math.cos(a) * 0.22, 0, Math.sin(a) * 0.22)), dv.set(Math.cos(a) * r, rand(3.2, 4.4) * high, Math.sin(a) * r), water ? WATER : drinkC, rand(0.038, 0.062) * Math.min(1.25, 0.6 + k * 0.6)); }
    for (let i = 0, m = some(n); i < m; i++) { const a = (i / m) * PI2 + rand(-0.5, 0.5), r = rand(0.6, 1.6) * wide, f = Math.random() < white, big = 0.3 + 1.2 * Math.random() ** 1.8; const b = bead(dp.copy(p).add(dv.set(Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12)), dv.set(Math.cos(a) * r, rand(2, 4.8) * high, Math.sin(a) * r), (f ? 0.022 : 0.036) * big, water ? WATER : f ? FOAMC : drinkC, f ? 0.9 : 0); b.cup = b.cup0.copy(p); }
    if (white > 0.4 && !water) for (let i = 0; i < some(n * 0.12); i++) smoke(p, dv.set(rand(-1, 1) * k, rand(0.6, 1.8) * k, rand(-1, 1) * k), FOAMC, rand(0.12, 0.2) * k, rand(0.35, 0.6), { alpha: 0.3, rise: -1.2 });
  }
  function stepBeads(dt, time) {
    if (!beLive) { beads.o.visible = false; return; } beLive = false; let n = 0; const { a0, a1, a2 } = beads.a;
    for (const b of be) { if (b.life <= 0) continue; beLive = true; b.life -= dt; b.v.y -= b.g * dt; if (b.bub) { b.v.multiplyScalar(Math.exp(-dt * 2.4)); b.p.x += Math.sin(time * 3 + b.w) * dt * 0.25; if (b.life <= 0) { for (let i = 0; i < 3; i++) bead(b.p, ball(0.9), b.s * 0.16, WATER, 0, 9, 0.35).mark = false; continue; } } b.p.addScaledVector(b.v, dt);
      // What falls back inside the cup it came from is drink again; it must not drop out through the wall.
      if (b.cup && b.v.y < 0 && b.p.y < b.cup.y) { if (Math.hypot(b.p.x - b.cup.x, b.p.z - b.cup.z) < 0.34) { b.life = 0; continue; } b.cup = null; }
      if (b.v.y < 0 && !b.bub) { const g = topAt(b.p.x, b.p.z); if (b.p.y < g + b.s * 0.5) { if (b.mark && b.p.y > g - 0.35) splat(b.p.x, g, b.p.z, b.s * rand(1.7, 2.7), b.c, b.foam, b.s > 0.046 ? rand(1.4, 2.4) : 0.6); b.life = 0; continue; } }
      const i = n * 4, j = n * 3; a0[i] = b.p.x; a0[i + 1] = b.p.y; a0[i + 2] = b.p.z; a0[i + 3] = b.s * (b.bub ? Math.min(1, (b.max - b.life) * 7) * (1 + Math.sin(time * 9 + b.w) * 0.04) : Math.min(1, b.life * 6)); a1[i] = b.c.r; a1[i + 1] = b.c.g; a1[i + 2] = b.c.b; a1[i + 3] = b.foam; a2[j] = b.v.x; a2[j + 1] = b.v.y; a2[j + 2] = b.v.z; n++; }
    beads.flush(n);
  }
  // Wet marks where drops land. They dry out after a few seconds.
  const wetG = sprites(scene, 70, { a0: 4, a1: 4, a2: 2 }, /* glsl */ `attribute vec4 a0, a1; attribute vec2 a2; varying vec2 q; varying vec4 c; varying float sd, foam; varying vec3 e; void main(){ q = position.xy; c = a1; sd = a2.x; foam = a2.y; vec3 w = a0.xyz + vec3(q.x, 0., q.y) * a0.w; e = cameraPosition - w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
  `varying vec2 q; varying vec4 c; varying float sd, foam; varying vec3 e; void main(){ float a = atan(q.y, q.x), r = length(q) * (1.18 + .13 * sin(a * 3. + sd) + .09 * sin(a * 5. + sd * 2.3) + .05 * sin(a * 9. + sd)); if (r > 1.) discard; float edge = 1. - smoothstep(.8, 1., r), lip = smoothstep(.45, .92, r); vec3 n = normalize(vec3(q.x * lip * .8, 1., q.y * lip * .8)), h = normalize(normalize(e) + uSun); float g = pow(max(0., dot(n, h)), 120.), fr = pow(1. - max(0., dot(n, normalize(e))), 4.); vec3 lt = uSky + uSunC * .8; vec3 wetc = c.rgb * lt * .3 + uSky * (fr + .08) * .6 + uSunC * g * 1.8; gl_FragColor = vec4(mix(wetc, vec3(.95, .9, .8) * lt * .8, foam * (.6 + .4 * lip)), edge * c.a * mix(.55 + .4 * g + .3 * lip, .8, foam));${OUT}}`, 1, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const we = Array.from({ length: wetG.n }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, s: 1, c: new THREE.Color(), seed: 0, foam: 0 })); let wei = 0, weLive = false;
  function splat(x, y, z, s, c, foam = 0, secs = rand(3.5, 6)) { if (y < -1) return; const w = we[wei]; wei = (wei + 1) % we.length; w.x = x; w.y = y + 0.006 + (wei % 9) * 0.0004; w.z = z; w.s = s; w.c.copy(c); w.foam = foam; w.seed = rand(0, 9); w.life = w.max = secs; weLive = true; }
  function stepWet(dt) { if (!weLive) { wetG.o.visible = false; return; } weLive = false; let n = 0; const { a0, a1, a2 } = wetG.a; for (const w of we) { if (w.life <= 0) continue; weLive = true; w.life -= dt; const k = w.life / w.max, i = n * 4; a0[i] = w.x; a0[i + 1] = w.y; a0[i + 2] = w.z; a0[i + 3] = w.s * Math.min(1, 0.5 + (1 - k) * 12) * (0.75 + 0.25 * k); a1[i] = w.c.r; a1[i + 1] = w.c.g; a1[i + 2] = w.c.b; a1[i + 3] = Math.min(1, k * 2.5); a2[n * 2] = w.seed; a2[n * 2 + 1] = w.foam * Math.max(0, k * 1.6 - 0.6); n++; } wetG.flush(n); }

  /* ----- ribbons: a rope of liquid that sags, thins and breaks into drops ----- */
  const RN = 8, RP = 30, rg = new THREE.BufferGeometry(), ra = {}; for (const [k, w] of [['position', 3], ['tan', 3], ['dat', 4], ['col', 4]]) { const b = new THREE.BufferAttribute(new Float32Array(RN * RP * 2 * w), w); b.setUsage(THREE.DynamicDrawUsage); rg.setAttribute(k, b); ra[k] = b.array; } { const ix = []; for (let r = 0; r < RN; r++) for (let i = 0; i < RP - 1; i++) { const o = (r * RP + i) * 2; ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } rg.setIndex(ix); }
  const rm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...L, uPx: { value: 1500 } }, vertexShader: 'attribute vec3 tan; attribute vec4 dat, col; uniform float uPx; varying vec2 uvr; varying vec3 nx; varying vec4 c; varying float along, thin, wide; void main(){ vec4 p = viewMatrix * vec4(position, 1.); vec3 t = (viewMatrix * vec4(tan, 0.)).xyz; vec2 d = length(t.xy) > .0001 ? normalize(t.xy) : vec2(0., 1.), n = vec2(-d.y, d.x); p.xy += n * dat.x * dat.y; thin = smoothstep(1., 2.6, 2. * dat.y * uPx / max(.1, -p.z)); nx = vec3(n, 0.); uvr = vec2(dat.x * dat.y, dat.z); wide = dat.y; along = dat.w; c = col; gl_Position = projectionMatrix * p; }',
    // Clear liquid is a round rope of glass: dark at the rim, see-through in the middle, with one hard line of light
    // down its sunny side. Foam is lumpy, full of bubbles and torn at the edges.
    fragmentShader: `${PARS} varying vec2 uvr; varying vec3 nx; varying vec4 c; varying float along, thin, wide; ${WET}
      float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }
      // A jet: e is how deep inside the torn edge a point lies. Thin and clear in the middle, dark along every edge, white with air near the hole.
      vec4 jet(){ float u = 1. - uvr.y, x = uvr.x / max(wide, 1e-5), n1 = vn(vec2(along * 4.5, x * 1.5 + 3.)), n2 = vn(vec2(along * 12. - uTime * 5., x * 3.5 + 9.)), n3 = vn(vec2(along * 27. - uTime * 9., x * 8.)), lump = n1 * .45 + n2 * .35 + n3 * .2;
        float e = 1. - abs(x) * 1.25 + (lump - .5) * (.6 + 1.7 * u) - u * u * .8; if (e <= 0. || abs(x) > 1.) discard; float t = min(e * 1.7, 1.), air = clamp((c.a - 2.) * 1.1 * smoothstep(.3, .6, lump) + .75 * (1. - smoothstep(.0, .45, u)) * smoothstep(.42, .62, n2 * .6 + n3 * .4), 0., 1.);
        vec3 s = normalize((viewMatrix * vec4(uSun, 0.)).xyz), n = normalize(nx * (x * 1.1 + (n2 - .5) * 1.5) + vec3(-nx.y, nx.x, 0.) * (n1 + n3 - 1.) * 1.1 + vec3(0., 0., .3 + t)), k = mix(c.rgb, vec3(1., .95, .86), air * .85); float g = smoothstep(.93, .985, dot(n, normalize(s + vec3(0., 0., 1.1)))) * (1. - air * .7);
        return vec4(wet(n, k, air) * mix(.3 + .95 * t, .8 + .2 * t, air) + (uSunC * .9 + uSky + .12) * g, smoothstep(0., .14, e) * smoothstep(1., .9, abs(x)) * max(max(mix(.97, .3, smoothstep(.12, .75, t)), air * .92), g) * (1. - smoothstep(.62, 1., u)) * thin); }
      void main(){ if (c.a > 1.5) { gl_FragColor = jet();${OUT} return; } float fo = smoothstep(.5, .9, c.a), late = clamp((.62 - uvr.y) / .36, 0., 1.) * (1. - fo), x = uvr.x / max(wide, 1e-5) * (1. + .5 * late) / max(.001, mix(1., 1.5 * sqrt(max(0., sin(along * 14.) * .72 + .28)), late)); if (abs(x) > 1.) discard;
         vec2 q = vec2(along * 11., x * 2.2); float lump = vn(q) * .6 + vn(q * 2.7 + 5.) * .4, fine = vn(q * 7.); vec2 bump = fo * vec2(vn(q + vec2(.25, 0.)) - vn(q - vec2(.25, 0.)), vn(q + vec2(0., .25)) - vn(q - vec2(0., .25)));
        float w = (1. - fo) * (sin(along * 7.) * .07 + sin(along * 19. - uTime * 6.) * .04); vec3 n = normalize(nx * clamp(x + w - bump.y * 1.6, -.98, .98) + vec3(-nx.y, nx.x, 0.) * -bump.x * 1.2 + vec3(0., 0., sqrt(max(.03, 1. - x * x))));
        float foam = clamp(c.a, 0., 1.), clear = 1. - smoothstep(.2, .7, foam); vec3 s = normalize((viewMatrix * vec4(uSun, 0.)).xyz); float sd = dot(nx.xy, s.xy), hot = smoothstep(.17, .03, abs(x + w - clamp(sd * 1.5, -.58, .58))) * smoothstep(.1, .5, vn(vec2(along * 4., 3.))) * clear; vec3 k = mix(c.rgb, vec3(1., .95, .86) * mix(1., .72 + .4 * fine, fo), foam * .75);
        float edge = 1. - smoothstep(.8, 1., abs(x)), torn = smoothstep(0., .22, (1. - abs(x)) * 1.1 + (lump - .62) * 1.5 - (1. - uvr.y) * .45); gl_FragColor = vec4(wet(n, k, foam) * mix(1., .5 + .74 * (1. - x * x), clear) + (uSunC * 1.1 + uSky + .25) * hot, mix(edge, torn, fo) * smoothstep(0., .14, uvr.y) * mix(mix(.66, .97, max(x * x, hot)), 1., 1. - clear) * thin);${OUT}}` });  const rope = new THREE.Mesh(rg, rm); rope.frustumCulled = false; rope.renderOrder = 4; rope.visible = false; scene.add(rope);
  const ropes = Array.from({ length: RN }, (_, id) => ({ id, on: false, live: false, n: 0, head: 0, c: new THREE.Color(), w: 0.1, life: 0.5, foam: 0, g: 5, phase: 0, run: 0, tail: 0, pts: Array.from({ length: RP }, () => ({ p: V(), v: V(), age: 9, d: 0, k: 1 })) })); let ri = 0;
  function ribbon(color, { w = 0.1, life = 0.5, foam = 0, g = 5, jet = false } = {}) { const r = ropes[ri]; ri = (ri + 1) % RN; r.c.set(color); r.w = w; r.life = life; r.foam = foam; r.g = g; r.jet = jet; r.set = false; r.n = 0; r.head = 0; r.on = r.live = true; r.idle = 0; r.phase = rand(0, 9); r.run = rand(0, 6); r.tail = 0; rope.visible = true; return r; }
  // A pour: a column of liquid that joins two points for as long as it is called every frame. It leaves `from`
  // thick, speeds up and thins, and wavers a little. `a` to `b` is the part of the fall that is wet, 0 to 1.
  function stream(r, from, to, w, a, b, time) {
    if (!r) return; r.idle = 0; r.set = r.on = r.live = true; r.n = RP; r.head = RP - 1; const fall = from.y - to.y;
    for (let i = 0; i < RP; i++) { const q = r.pts[i], s = lerp(a, b, i / (RP - 1)), k = s ** 0.62; q.p.set(lerp(from.x, to.x, k) + Math.sin(s * 8 - time * 21) * 0.011 * s, lerp(from.y, to.y, s), lerp(from.z, to.z, k) + Math.cos(s * 7 - time * 17) * 0.009 * s); q.v.set(0, 0, 0); q.age = 0; q.d = s * fall * 2.6 - time * 4 + 900; q.k = (w / r.w) * (1.18 - 0.5 * Math.sqrt(s)) * (1 + 0.09 * Math.sin(s * 11 - time * 34)) * (i ? 1 : 0.92); }
  }
  // Feed the ribbon its newest point. Long steps are filled in so the curve stays smooth.
  function feed(r, p, v, k = 1, gap = 0.05) {
    if (!r) return; r.idle = 0; const last = r.pts[r.head], from = r.n ? last.p : p, d = r.n ? p.distanceTo(from) : 0; if (r.n && d < gap) return; const m = r.n ? Math.min(3, Math.max(1, Math.ceil(d / 0.17))) : 1; v1.copy(from); const k0 = r.n ? last.k : k;
    for (let i = 1; i <= m; i++) { r.head = (r.head + 1) % RP; r.n = Math.min(RP, r.n + 1); const q = r.pts[r.head]; r.run += d / m; q.p.lerpVectors(v1, p, i / m); if (v) q.v.copy(v); else q.v.set(0, 0, 0); q.age = 0; q.d = r.run; q.k = lerp(k0, k, i / m); }
  }
  function stepRopes(dt) {
    let live = false; for (const r of ropes) { const base = r.id * RP; if (!r.live) continue; r.idle += dt; if (r.idle > 0.09) r.on = false; if (r.set && r.idle > dt * 1.5) { r.set = r.on = false; r.n = 0; } let seen = 0, dead = null; r.tail = r.n ? r.pts[(r.head - r.n + 1 + RP) % RP].d : 0; for (let i = r.n - 1; i > 0; i--) { const q = r.pts[(r.head - i + RP * 2) % RP]; if (q.age < r.life) { r.tail = q.d; break; } }
      for (let i = 0; i < RP; i++) { const q = r.pts[(r.head - i + RP * 2) % RP], ok = i < r.n && q.age < r.life; if (ok && r.set) seen++; else if (ok) { q.age += dt; q.v.y -= r.g * dt; q.p.addScaledVector(q.v, dt); seen++; } else if (i < r.n) { if (dead) q.p.copy(dead); } if (ok) dead = q.p; const k = ok ? (r.set ? 0.82 : clamp(1 - q.age / r.life)) : 0, thick = r.foam > 0.6, late = clamp((0.62 - k) / 0.36);
        // Both ends run out to a point. As it ages a thin rope necks, then parts into beads, as falling liquid does: the
        // strip only leaves room for them here, their outline is drawn in the shader.
        const neck = thick ? 1 + Math.sin(q.d * 13 + r.phase) * 0.5 * (1 - k) : 1 + late * 0.5, ends = r.set ? 1 : Math.min(1, i * 0.4 + 0.04) * Math.sqrt(clamp((q.d - r.tail) / Math.min(r.w * 7, (r.pts[r.head].d - r.tail) * 0.45 + 1e-4) + 0.001)), w = !ok ? 0 : r.jet ? r.w * q.k * lerp(0.4, 1.45, smooth(0, 0.32, 1 - k)) * (1 - smooth(0.45, 1, 1 - k) * 0.75) * Math.sqrt(clamp((q.d - r.tail) / 0.9)) * (r.idle > dt * 1.5 ? Math.min(1, i * 0.25 + 0.04) : 1) : r.w * q.k * Math.min(1, k * (thick ? 1.7 : 3.4)) * neck * ends;
        // A jet under pressure is narrow at the hole, widest a little way out, and frays into spray: that is torn in the shader.
        if (ok && k < 0.42 && k + dt / r.life >= 0.42 && ((q.d * 7.3 + r.phase) % 1) < 0.45 * Q.fx + 0.1) bead(q.p, dv.copy(q.v).multiplyScalar(0.5), Math.min(0.05, r.w * q.k * (r.foam > 0.6 ? rand(0.12, 0.45) : rand(0.3, 0.75))), r.foam > 0.6 ? FOAMC : r.c, r.foam, 11, 1.5);
        const s = i < r.n ? q : r.pts[(r.head - Math.max(0, r.n - 1) + RP * 2) % RP], a = r.pts[(r.head - Math.max(0, i - 1) + RP * 2) % RP], b = i + 1 < r.n ? r.pts[(r.head - i - 1 + RP * 2) % RP] : s; v1.copy(a.p).sub(b.p);
        for (let e = 0; e < 2; e++) { const j = (base + i) * 2 + e; s.p.toArray(ra.position, j * 3); v1.toArray(ra.tan, j * 3); ra.dat[j * 4] = e * 2 - 1; ra.dat[j * 4 + 1] = w; ra.dat[j * 4 + 2] = k; ra.dat[j * 4 + 3] = s.d; ra.col[j * 4] = r.c.r; ra.col[j * 4 + 1] = r.c.g; ra.col[j * 4 + 2] = r.c.b; ra.col[j * 4 + 3] = r.foam + (r.jet ? 2 : 0); } }
      r.live = r.on || seen > 0; live ||= r.live; }
    rope.visible = live; if (live) for (const k in rg.attributes) rg.attributes[k].needsUpdate = true;
  }

  // A tongue of liquid thrown from `p`: fed along its own flight for the first moment, then it tears by itself.
  // What leaves last is slowest, so it stays joined to the rim while the front runs ahead.
  // Only idle ribbons are used, so a splash never cuts another move's ribbon short.
  const lashes = Array.from({ length: 5 }, () => ({ t: 9, r: null, p: V(), v: V() })); let lai = 0;
  function lash(p, v, color, w) { if (ropes[ri].live) return; const q = lashes[lai]; lai = (lai + 1) % lashes.length; q.r = ribbon(color, { w, life: 0.26, foam: 0.05, g: 13 }); q.p.copy(p); q.v.copy(v); q.t = 0; }
  function stepLashes(dt) { for (const q of lashes) { if (q.t > 0.15) continue; feed(q.r, q.p, v0.copy(q.v).multiplyScalar(0.22 + q.t * 4), 0.1 + 0.9 * Math.sin(Math.min(1, q.t / 0.15) * Math.PI), 0.022); q.t += dt; q.v.y -= 13 * dt; q.p.addScaledVector(q.v, dt); } }

  /* ----- paper and ping-pong balls ----- */
  function pool(geo, mat, n, cast) { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = true; O.position.set(0, -99, 0); O.scale.setScalar(0.0001); O.updateMatrix(); for (let i = 0; i < n; i++) { m.setMatrixAt(i, O.matrix); m.setColorAt(i, PARTY[i % 3]); } scene.add(m); if (cast) castBy(m, cast); return { m, items: Array.from({ length: n }, () => ({ on: false, p: V(), v: V() })), i: 0, live: false }; }
  // Each piece is slightly curled, so it catches the light as it turns.
  const paper = new THREE.PlaneGeometry(0.17, 0.095, 3, 1); { const p = paper.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, (p.getX(i) / 0.085) ** 2 * 0.022); paper.computeVertexNormals(); }
  const conf = pool(paper, std({ side: THREE.DoubleSide, roughness: 0.38, metalness: 0.1 }), Q.confetti, false), pong = pool(new THREE.SphereGeometry(0.16, 16, 11), std({ color: '#fff', roughness: 0.42 }, { fair: 0.75 }), 60, new THREE.SphereGeometry(0.16, 9, 6)); pong.items.forEach((_, i) => pong.m.setColorAt(i, tmp.set(i % 4 ? '#fbf7ee' : '#ff9a4a')));
  const spawn = (P, p, v, o) => { const i = P.i, it = P.items[i]; it.on = true; it.rest = false; it.p.copy(p); it.v.copy(v); if (o) Object.assign(it, o); P.i = (i + 1) % P.items.length; P.live = true; return i; };
  function conf1(p, v, c) { const i = spawn(conf, p, v), it = conf.items[i]; it.r = rand(0, 6); it.s = rand(5, 12) * (Math.random() < 0.5 ? -1 : 1); it.t = rand(4, 7); it.a = rand(0, 6.28); it.k = rand(0.75, 1.25); conf.m.setColorAt(i, c || (i % 7 ? PARTY[(Math.random() * 3) | 0] : tmp.set('#f3b52e'))); conf.m.instanceColor.needsUpdate = true; return it; }
  function rest(list) { list.forEach(([x, z], i) => { const j = spawn(pong, V(x, 0.16, z), V(), {}); pong.items[j].rest = true; pong.items[j].keep = true; }); }
  function stepConf(dt, time) {
    if (conf.live) { conf.live = false; for (let i = 0; i < conf.items.length; i++) { const c = conf.items[i]; if (!c.on) O.scale.setScalar(0.0001); else { conf.live = true; O.scale.setScalar(c.k); const gy = topAt(c.p.x, c.p.z) + 0.014; if (c.p.y > gy) { const flat = Math.abs(Math.cos(c.r)); c.v.y -= 9 * dt; const d = Math.exp(-dt * (1.3 + flat * 2.6)); c.v.multiplyScalar(d); c.v.x += Math.sin(c.r) * Math.cos(c.a) * dt * 5; c.v.z += Math.sin(c.r) * Math.sin(c.a) * dt * 5; c.p.addScaledVector(c.v, dt); c.r += c.s * dt; O.rotation.set(c.r, c.a + c.r * 0.35, c.r * 0.2); if (c.p.y <= gy) { c.p.y = gy - 0.001; c.v.set(0, 0, 0); } } else O.rotation.set(-Math.PI / 2, 0, c.a); c.t -= dt; if (c.t < 0.4) O.scale.setScalar(Math.max(0.0001, (c.k * c.t) / 0.4)); if (c.t < 0) c.on = false; O.position.copy(c.p); } O.updateMatrix(); conf.m.setMatrixAt(i, O.matrix); } conf.m.instanceMatrix.needsUpdate = true; } conf.m.visible = conf.live;
  }
  function stepPong(dt) {
    if (!pong.live) return; pong.live = false; let snd = 0, last = 0;
    for (let i = 0; i < pong.items.length; i++) { const b = pong.items[i]; if (b.on && api.clear && !b.keep && Math.abs(b.p.x) < 3.7 && b.p.y > SHELF_Y - 0.2 && b.p.z > -10.6) { b.rest = false; b.v.x += (b.p.x < 0 ? -1 : 1) * dt * 34; } if (!b.on) O.scale.setScalar(0.0001); else { if (!b.rest) { pong.live = true; b.v.y -= 13 * dt; const oz = b.p.z, g0 = groundAt(b.p.x, oz); b.p.addScaledVector(b.v, dt); let g = groundAt(b.p.x, b.p.z); if (g > g0 + 0.2 && b.p.y - 0.16 < g - 0.05) { b.p.z = oz; b.v.z = Math.abs(b.v.z) * 0.6; g = g0; } if (b.p.y - 0.16 < g) { b.p.y = g + 0.16; if (b.v.y < -1.2) { b.v.y *= -0.72; if (snd++ < 1 && Math.random() < 0.25) sfx.bounce(); } else { b.v.y = 0; b.v.multiplyScalar(Math.exp(-dt * 0.8)); if (b.v.lengthSq() < 0.01) b.rest = true; } } } last = i + 1; O.position.copy(b.p); O.scale.setScalar(1); O.rotation.set(0, 0, 0); } O.updateMatrix(); pong.m.setMatrixAt(i, O.matrix); } pong.m.count = last; pong.m.instanceMatrix.needsUpdate = true;
  }

  /* ----- fireworks: a shell climbs, breaks, and its light falls on the party ----- */
  const shells = Array.from({ length: 5 }, () => ({ on: false, p: V(), v: V(), t: 0, tick: 0, k: 1 })), GOLDC = new THREE.Color('#ffc46a'), pulse = new THREE.Color(0, 0, 0);
  // `k` is its size: a burst nearer than the usual 65 units is made smaller, so it looks the same from the table.
  function firework(p, k = 1) {
    const s = shells.find((x) => !x.on); if (!s) return; s.on = true; s.k = k; s.t = rand(0.55, 0.75); s.tick = 0; s.v.set(rand(-1.5, 1.5) * k, 17 * k, 0); s.p.copy(p).addScaledVector(s.v, -s.t); s.p.y += 7 * k * s.t * s.t * 0.5;
  }
  function burst(p, k = 1) {
    const c = PARTY[(Math.random() * 3) | 0], c2 = Math.random() < 0.5 ? PARTY[1] : c, kind = Math.random(), R = rand(11, 15) * k, n = Math.round(120 * Q.fx) + 20; emit(p, v0.set(0, 0, 0), c, Math.max(3, 6 * k), 0.16, 0, 1, lerp(0.35, 1.1, dusk));
    for (let i = 0; i < n; i++) { const ring = kind > 0.7, a = (i / n) * PI2, inner = i % 3 === 0, own = Math.random(), v = ring && !inner ? v0.set(Math.cos(a), Math.sin(a), rand(-0.1, 0.1)).multiplyScalar(R * rand(0.88, 1.04)) : ball(R * (inner ? rand(0.3, 0.55) : 0.62 + 0.42 * Math.sqrt(own))), s = emit(p, v, kind < 0.3 ? GOLDC : inner ? c2 : c, lerp(1.1, 2.3, own) * k, kind < 0.3 ? rand(1.4, 2.4) : rand(0.9, 1.7), (kind < 0.3 ? 4.4 : 3) * k, 1.7, (c === PARTY[1] ? 1.3 : 2.1) * lerp(0.62, 1, dusk) * lerp(0.45, 1.25, own));
      // No two alike: a hot head, a thin tail of its own length that sags, and here and there a last twinkle where the spark went out.
      s.p.addScaledVector(s.v, 0.09); s.soft = 0.3; s.len = (kind < 0.3 ? 0.34 : 0.24) * rand(0.45, 1.15); s.hang = rand(0.1, 0.2); s.hit = false; s.air = true; if (i % 3 === 0) { const w = emit(p, v1.copy(v).multiplyScalar(1.02), c === PARTY[1] ? c : GOLDC, rand(0.7, 1.1) * k, s.max + rand(0.2, 0.6), s.g, 1.7, 2.6 * lerp(0.62, 1, dusk)); w.len = 0.004; w.soft = s.max * 0.85; w.tw = Math.random(); w.hit = false; w.air = true; } }
    smoke(p, dv.set(0.4, 0.2, 0), tmp.set('#8f93b8'), 2.6 * k, 1.6, { alpha: 0.12, grow: 1.4, drag: 1 }); pulse.copy(kind < 0.3 ? GOLDC : c).multiplyScalar(0.75);
  }
  function stepShells(dt) { for (const s of shells) if (s.on) { s.t -= dt; s.v.y -= 14 * s.k * dt; s.p.addScaledVector(s.v, dt); s.tick += dt; if (s.tick > 0.02) { s.tick = 0; const e = emit(s.p, v0.set(rand(-0.5, 0.5), s.v.y * 0.5, 0), GOLDC, 0.9 * s.k, rand(0.2, 0.45), 2, 2.5, 2); e.len = 0.12; /* long enough to join up into one thin trail */ e.hit = false; e.air = true; } if (s.t <= 0) { s.on = false; burst(s.p, s.k); } } }

  /* ----- a spotlight: a pool of light on the board and the dusty beam above it ----- */
  const cone = new THREE.CylinderGeometry(0.16, 1.15, 9, 28, 1, true); cone.translate(0, 4.5, 0);
  const beam = new THREE.Mesh(cone, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, uTime: U.uTime }, vertexShader: 'varying vec3 n, e; varying vec2 v; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; e = -p.xyz; v = vec2(uv.x, position.y / 9.); gl_Position = projectionMatrix * p; }', fragmentShader: `varying vec3 n, e; varying vec2 v; uniform float k, uTime; void main(){ float f = pow(abs(dot(normalize(n), normalize(e))), 3.4), d = .75 + .25 * sin(v.y * 26. + uTime * .7 + sin(v.x * 12.) * 2.); 
      vec2 g = vec2(v.x * 90., v.y * 120. - uTime * .9), i = floor(g), o = fract(g) - .5; float r = fract(sin(dot(i, vec2(12.9898, 78.233))) * 43758.5), mote = step(.965, r) * smoothstep(.34, .05, length(o * vec2(1., 1.6) + (r - .98) * 9.)) * (.5 + .5 * sin(uTime * 1.7 + r * 900.));
      gl_FragColor = vec4(vec3(1., .86, .62) * k * smoothstep(.13, .36, v.y) * smoothstep(1., .4, v.y) * (f * d * .15 + mote * f * .5), 1.);${DIRECT('.05')}${OUT}}` })); beam.visible = false; beam.frustumCulled = false; beam.renderOrder = 3; scene.add(beam);
  const lamp = { x: 0, z: 0, w: 0, want: 0, sharp: 1, flick: 0, beam: 0 };
  function spot(p, k = 1, sharp = 0.9) { if (p) { lamp.x = p.x; lamp.z = p.z; lamp.sharp = sharp; lamp.want = k; beam.position.copy(p); beam.rotation.z = p.x * 0.035; } else lamp.want = 0; }
  function flicker(p, secs = 0.9) { lamp.x = p.x; lamp.z = p.z; lamp.sharp = 2.2; lamp.flick = calm ? 0 : secs; lamp.want = 0; beam.position.copy(p); beam.rotation.z = p.x * 0.035; lamp.w = calm ? 0.5 : 1; }
  // Three stutters and out: slow enough to be safe for people who react to flashing light.
  function stepLamp(dt, time) { if (lamp.flick > 0) { lamp.flick -= dt; const f = lamp.flick; lamp.w = f > 0.74 || (f < 0.62 && f > 0.52) ? 1 : f < 0.36 && f > 0.22 ? 0.6 : 0.05; if (lamp.flick <= 0) lamp.w = 0; } else { lamp.w += (lamp.want - lamp.w) * (1 - Math.exp(-dt * 7)); if (lamp.w < 0.004) lamp.w = 0; } U.uTorch.value.set(lamp.x, lamp.sharp, lamp.z, lamp.w * 0.32); beam.visible = lamp.w > 0.01; beam.material.uniforms.k.value = lamp.w; }

  /* ----- player trails: `dist` is how far the cup moved, so a trail is even at any frame rate ----- */
  const trailC = new THREE.Color(), TRAILC = new THREE.Color('#ff8a24');
  function trail(kind, p, v, dist, color, seed = 0) {
    if (!kind || kind === 'none') return; const n = dist * (kind === 'smoke' ? 10 : kind === 'sparks' ? 22 : kind === 'bubbles' ? 13 : 15) * (0.4 + 0.6 * Q.fx), m = Math.floor(n + Math.random());
    for (let i = 0; i < m; i++) { dp.copy(p).addScaledVector(v, -Math.random() * 0.016); dp.x += rand(-0.13, 0.13); dp.y += rand(0, 0.3); dp.z += rand(-0.13, 0.13);
      if (kind === 'sparks') { const s = emit(dp, dv.set(rand(-1, 1), rand(-0.4, 1.6), rand(-1, 1)).addScaledVector(v, 0.22), TRAILC, rand(0.5, 0.85), rand(0.35, 0.8), 8, 1.2, 3.4); s.hit = true; s.len = 0.05; }
      else if (kind === 'bubbles') bead(dp, dv.set(rand(-0.5, 0.5), rand(0.3, 1), rand(-0.5, 0.5)).addScaledVector(v, 0.12), rand(0.05, 0.13), FOAMC, 2, -0.9, rand(0.7, 1.6));
      else if (kind === 'confetti') { const c = conf1(dp, dv.set(rand(-1.2, 1.2), rand(0.4, 2), rand(-1.2, 1.2)).addScaledVector(v, 0.15), Math.random() < 0.5 ? trailC.set(color) : undefined); c.k = rand(0.75, 1.1); c.t = rand(1.4, 2.6); }
      else if (kind === 'smoke') smoke(dp, dv.copy(v).multiplyScalar(0.1), trailC.set(color).lerp(FOAMC, 0.35), rand(0.15, 0.24), rand(0.55, 1), { alpha: 0.72, grow: 1.7, rise: 0.8 }); }
  }

  /* ----- things that drift: pollen by day, fireflies by night ----- */
  const MO = Q.motes, mote = points(MO, 3), ms = Array.from({ length: MO }, (_, i) => ({ p: V(rand(-8, 8), rand(-3, 9), rand(-14, 9)), a: rand(0, 6.28), b: rand(0.4, 1.3), fly: i % 5 === 0 }));
  // Fireflies keep to the margins: over the edge of the table on both sides, or behind the name. None ever crosses a tile.
  ms.forEach((m, i) => { if (m.fly) m.home = i % 3 ? V((i % 2 ? 1 : -1) * rand(4.3, 7.5), rand(0.4, 3), rand(-12, 5)) : V(rand(-6.5, 6.5), rand(5, 7.5), rand(-19, -14)); }); const gold = new THREE.Color('#ffdca0'), ember = new THREE.Color('#ffb638');
  let still = 1; // no fireflies while someone is celebrating: out of focus they look like dirt on the lens
  function stepMotes(dt, night) { still += ((show > 0 ? 0 : 1) - still) * (1 - Math.exp(-dt * 5)); if (!MO) return; mote.o.visible = kind !== 'none'; if (kind === 'none') return; const { position: P, color: C, size: S } = mote.a; for (let i = 0; i < MO; i++) { const m = ms[i]; m.a += dt * m.b; m.p.x += Math.sin(m.a) * dt * 0.22 + dt * 0.06; m.p.y += Math.cos(m.a * 0.7) * dt * 0.16; m.p.z += Math.cos(m.a * 0.9) * dt * 0.16; if (m.p.x > 9) m.p.x = -9; if (m.home) m.p.set(m.home.x + Math.sin(m.a * 0.8) * 0.45, m.home.y + Math.sin(m.a * 1.1 + 1) * 0.4, m.home.z + Math.cos(m.a * 0.6) * 0.5); m.p.toArray(P, i * 3); const fly = m.fly && kind === 'pollen', f = fly ? night * still * Math.max(0, Math.sin(m.a * 1.6)) ** 3 * 9 : (1 - night) * (0.16 + 0.12 * Math.sin(m.a * 2)), c = fly ? ember : gold; C[i * 3] = c.r * f; C[i * 3 + 1] = c.g * f; C[i * 3 + 2] = c.b * f; S[i] = fly ? 0.1 : 0.085; } for (const n in mote.g.attributes) mote.g.attributes[n].needsUpdate = true; }

  let show = 0, kind = 'pollen', next = 0, rush = 0, skyX = 0, deep = -47;
  const all = [spark.o, billow.o, beads.o, wetG.o, rope, beam, conf.m];
  const api = {
    lull(t) { next = Math.max(next, t); }, salute(n) { rush = n; next = 0; }, // no shell for a while; then so many at once, in the middle
    emit, ball, puff, smoke, dustRing, splash, splat, bead, conf1, ribbon, feed, stream, lash, firework, trail, spot, flicker, rest, setBulbs, steps, pong, spawn, get bulbs() { return bulbs; }, points: [halo, mote], calm(v) { calm = v; },
    party(s) { party = Math.max(party, s); }, partyOff() { party = 0; }, dim(k) { dark = k; }, tense(k) { tense = calm ? 0 : k; }, show(v) { show = v; next = 0; }, behind(x) { skyX = x; }, skyline(l = [6, -30], z = -47) { line = l; deep = z; }, drinkColor(c) { drinkC.set(c); }, get drink() { return drinkC; }, water: WATER,
    scale(k) { for (const p of [halo, mote]) p.m.uniforms.k.value = k; rm.uniforms.uPx.value = k; }, clearPong() { pong.items.forEach((b) => { if (!b.keep) b.on = false; }); pong.live = true; }, motes(k) { kind = k; },
    // Shows everything once so its shaders are compiled before the game starts.
    warm() { all.forEach((o) => { o.visible = true; }); },
    clear: false,
    step(dt, time, sky, from) {
      eye = from || eye;
      dusk = sky.night ?? 1;
      if (sky.sun) { L.uSun.value.copy(sky.dir); L.uSunC.value.copy(sky.sun.color).multiplyScalar(sky.sun.intensity / Math.PI); L.uSky.value.copy(sky.hemi.color).multiplyScalar(sky.hemi.intensity * 0.32 + 0.24); L.uGnd.value.copy(sky.hemi.groundColor).multiplyScalar(sky.hemi.intensity * 0.32 + 0.1); for (let i = 0; i < 3; i++) tmp.copy(U.uBulb.value[i]).multiplyScalar(0.035), L.uSky.value.add(tmp), L.uGnd.value.add(tmp); }
      stepBulb(dt, time, sky.bulbK); U.uFlash.value.add(pulse).multiplyScalar(Math.exp(-dt * 3.4)); pulse.setRGB(0, 0, 0);
      if (show > 0) { next -= dt; if (next < 0 && !calm) { const now = rush-- > 0; next = now ? 0.14 : rand(0.35, 0.8); const k = (17 - deep) / 64, z = deep + rand(-5, 5) * k;
        // No shell climbs straight up behind a cup on the name: its trail stood on the rim like a lit candle.
        for (let i = 0; i < 6; i++) { dp.set(skyX - (z + 9) * 0.255 + rand(-9, 9) * k, 4.8 + rand(8, 14) * k, z); const at = (x, zz) => (x - eye.x) / Math.max(1, eye.z - zz); if (!eye || ![-1.2, 1.28, 2.5].some((x) => Math.abs(at(dp.x, dp.z) - at(x, SHELF_Z)) < 0.026)) break; } if (now) { dp.y = 4.8 + rand(3.5, 6) * k; /* low enough to be seen over a tall panel */ dp.x = skyX - (z + 9) * 0.255 + [-3.5, 3, 0][Math.max(0, rush) % 3] * k; burst(dp, k * 1.15); } else firework(dp, k); } if (Math.random() < dt * (calm ? 9 : 26) * Q.fx) conf1(dp.set(rand(-5, 5), 12, rand(-13, -5)), dv.set(rand(-1, 1), -1, rand(-0.5, 1.5))); }
      stepShells(dt); stepLamp(dt, time); stepSparks(dt, time); stepSmoke(dt); stepBeads(dt, time); stepWet(dt); stepLashes(dt); stepRopes(dt); stepMotes(dt, sky.night); stepConf(dt, time); stepPong(dt);
    },
    contacts(k) { for (const b of pong.items) if (b.on) { const g = groundAt(b.p.x, b.p.z); k.add(b.p.x, g, b.p.z, 0.13, b.p.y - 0.16 - g, 0.9); } },
  };
  return api;
}

/* ----- the shotgun can: drops in, shakes, bursts, empties into the cup, crumples and is thrown away ----- */
const CAN = [[0.001, 0.03], [0.17, 0.03], [0.2, 0], [0.235, 0.005], [0.29, 0.07], [0.3, 0.1], ...Array.from({ length: 13 }, (_, i) => [0.3, 0.16 + i * 0.0633]), [0.3, 0.98], [0.292, 1.02], [0.252, 1.095], [0.25, 1.11], [0.262, 1.12], [0.264, 1.135], [0.252, 1.14], [0.242, 1.12], [0.236, 1.085], [0.001, 1.085]], CS = 0.86, HOLE = 0.27;
export function createCan(scene, fx) {
  let made = null; const c = { phase: '', t: 0, cup: null, side: 1, yaw: 0, roll: 0, p: V(), v: V(), from: V(), hiss: 0, crush: 0, spin: V(), jolt: 0 }, hole = V(), dir = V(), tmp = V(), v = V(); let pop = null, stream = null, gush = null, core = null;
  function build() {
    const g = lathe(CAN, 34), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setY(i, clamp((p.getY(i) - 0.05) / 1.0, 0.002, 0.998));
    // The crushed shape: pinched in the middle, creased, bent over and half as tall.
    const k = g.clone(), q = k.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), n = y / 1.14, th = Math.atan2(z, x), m = Math.sin(Math.PI * clamp(n)), r = 1 - m * (0.36 + 0.16 * Math.cos(2 * th + 1)) + m * 0.11 * Math.sin(5 * th + y * 15) + m * 0.06 * Math.sin(9 * th - y * 22); q.setXYZ(i, x * r + m * 0.13, y * 0.56 + m * x * 0.24, z * r); } k.computeVertexNormals();
    g.morphAttributes.position = [q]; g.morphAttributes.normal = [k.attributes.normal];
    const w = T.canPrint('#1b46c9'), skin = lit(new THREE.MeshPhysicalMaterial({ map: w.map, metalnessMap: w.orm, roughnessMap: w.orm, metalness: 1, roughness: 1, normalMap: w.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), clearcoat: 0.5, clearcoatRoughness: 0.12, side: THREE.DoubleSide }), { key: 'canmove' }), body = new THREE.Mesh(g, skin); body.castShadow = body.receiveShadow = true; body.frustumCulled = false;
    const tab = new THREE.Mesh(merge([at(new THREE.TorusGeometry(0.06, 0.02, 6, 16), 0, 1.105, 0.06, Math.PI / 2, 0, 0, [1, 1.45, 1]), at(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 10), 0, 1.1, -0.03)]), std({ color: '#dfe3ea', metalness: 1, roughness: 0.22 })); body.add(tab);
    // a torn hole: black inside, bright bent metal round the edge
    const torn = new THREE.TorusGeometry(0.052, 0.013, 5, 11); { const a = torn.attributes.position; for (let i = 0; i < a.count; i++) { const s = 1 + 0.32 * Math.sin(Math.atan2(a.getY(i), a.getX(i)) * 5); a.setXYZ(i, a.getX(i) * s, a.getY(i) * s, a.getZ(i) * (1 + s)); } torn.computeVertexNormals(); }
    const gap = new THREE.Group(), dark = new THREE.Mesh(new THREE.CircleGeometry(0.052, 11), new THREE.MeshBasicMaterial({ color: '#0a0604' })), ring = new THREE.Mesh(torn, std({ color: '#e4e7ec', metalness: 1, roughness: 0.28 })); gap.add(dark, ring); gap.position.set(0.303, HOLE, 0); gap.rotation.y = Math.PI / 2; body.add(gap);
    const o = new THREE.Group(); o.add(body); body.position.y = -0.57; o.visible = false; o.scale.setScalar(CS); scene.add(o); made = { o, body, tab, gap };
  }
  build();
  // Held at the cup's side and well above it, clear of the stacks on the table. The hole looks at the camera and in over the cup, so
  // the spray crosses the dark risers behind instead of leaving over the edge of the board.
  const OUT_X = 0.84, OUT_Y = 1.3, OUT_Z = 0.12, FACE = (m) => (m > 0 ? -2.12 : -1.02), REST = -0.05, KICK = 0.27; // KICK: about 15 degrees
  // Two ribbons, one inside the other: amber drink with a core of cream. The one drawn last has to be the core.
  const twin = () => { const a = fx.ribbon(fx.drink, { life: 0.42, g: 9, jet: true }), b = fx.ribbon(fx.drink, { life: 0.3, g: 9, jet: true }), late = b.id > a.id; [gush, core] = late ? [a, b] : [b, a]; gush.w = 0.15; gush.foam = 0.06; core.w = 0.062; core.c.set('#ffe0a0'); core.foam = 0.6; };
  // Both colours are printed anyway, for the cans standing about on the table.
  function dress(col) { const w = T.canPrint(col), m = made.body.material; if (m.map === w.map) return; m.map = w.map; m.metalnessMap = m.roughnessMap = w.orm; m.normalMap = w.normalMap; }
  const dent = () => { made.body.morphTargetInfluences[0] = c.crush; made.tab.position.y = -c.crush * 0.5; made.gap.scale.setScalar(1 - c.crush * 0.3); made.gap.position.set(0.303 * (1 - c.crush * 0.28), HOLE * (1 - c.crush * 0.44), 0); };
  const place = (x, y, z) => c.p.set(c.cup.root.position.x + x, c.cup.root.position.y + y, c.cup.root.position.z + z);
  const mouth = () => { made.o.updateMatrixWorld(); made.gap.getWorldPosition(hole); dir.set(1, 0, 0).transformDirection(made.o.matrixWorld); };
  // For the first moment it shoots out twice as far. `n` drops at once: a handful a frame, a whole burst at the bang.
  function jet(k, time, n = Math.ceil(k * 6)) {
    mouth(); const far = 1 + 0.45 * (1 - ease.io(clamp((c.t - 0.13) / 0.3))); v.set(-c.side * 3.1, 4.5, 1.5).multiplyScalar(k * far); v.x += Math.sin(time * 40) * 0.35; v.y += Math.sin(time * 31) * 0.3; v.z += Math.sin(time * 53) * 0.3; if (k > 0.25) { if (!gush) twin(); const w = k * (far > 1.2 ? 1.25 : 0.85 + 0.25 * Math.sin(time * 71)); fx.feed(gush, hole, v, w); fx.feed(core, hole, v, w); }
    // Some drops race ahead of the jet, some barely leave the can.
    for (let i = 0; i < n; i++) { tmp.copy(v).multiplyScalar(0.5 + Math.random() * 0.8); tmp.x += rand(-1, 1) * k; tmp.y += rand(-0.9, 1.3) * k; tmp.z += rand(-0.7, 0.7) * k; const f = i % 4 === 0; fx.bead(hole, tmp, f ? rand(0.016, 0.034) : rand(0.024, 0.062), f ? FOAMY : fx.drink, f ? 0.92 : 0.1, 11); }
  }
  const FOAMY = new THREE.Color('#fff3df');
  return {
    get on() { return !!c.phase; }, get phase() { return c.phase; }, get cup() { return c.cup; }, get side() { return c.side; }, get crush() { return c.crush; }, set crush(k) { c.crush = k; }, warm() { made.o.visible = true; },
    start(cup, onPop) { c.cup = cup; c.side = cup.root.position.x < -0.3 ? -1 : 1; dress(canColor(cup.color)); c.phase = 'in'; c.t = 0; c.crush = 0; c.hiss = 0; c.jolt = 0; pop = onPop; stream = gush = core = null; made.gap.visible = false; made.o.visible = true; },
    // Tip the can over the cup and let it run. `k` goes 0 to 1 while it moves into place.
    pour() { if (!c.phase || c.phase === 'toss') return false; if (c.t >= 0 && !made.gap.visible) { made.gap.visible = true; } c.phase = 'pour'; c.t = 0; c.end = 0; c.foam = 0; c.from.copy(made.o.position); c.y0 = c.yaw; c.r0 = c.roll; stream = null; return true; },
    toss() { if (!c.phase || c.phase === 'toss') return; c.phase = 'toss'; c.t = 0; const s = c.p.x + c.side * 0.3 > 0 ? 1 : -1; c.v.set(s * 4.7, 5.6, 1.2); /* lands beside the table, short of anything that stands further out */ c.spin.set(rand(5, 8), rand(-3, 3), -s * 11); c.p.copy(made.o.position); c.hits = 0; stream = null; },
    clear() { c.phase = ''; made.o.visible = false; },
    step(dt, time, calm) {
      if (!c.phase || dt <= 0) return; c.t += dt; const o = made.o, m = c.side; let shake = 0, bang = false;
      if (c.phase === 'in') { const k = clamp(c.t / 0.12); place(m * OUT_X, OUT_Y + (1 - ease.out(k)) * 2.6, OUT_Z); c.yaw = FACE(m) + (1 - k) * 3 * m; c.roll = m * REST * k; o.scale.set(CS, CS * (1 + (1 - k) * 0.2), CS); if (c.t > 0.12) { shake = calm ? 0 : 1; o.scale.setScalar(CS * (1 + 0.05 * clamp((c.t - 0.12) / 0.14))); } if (c.t >= 0.24) { c.phase = 'spray'; c.t = 0; c.hiss = 1; c.jolt = 1; made.gap.visible = true; o.scale.setScalar(CS); pop?.(); bang = true; } }
      // The bang, all in one frame, which is then held: kicked back, dented, and the first of the drink already out.
      if (c.phase === 'spray') { c.hiss = c.t < 0.45 ? 1 : Math.max(0, c.hiss - dt * 1.5); c.jolt *= Math.exp(-dt * 6); const j = calm ? c.jolt * 0.4 : c.jolt; place(m * (OUT_X + j * 0.13), OUT_Y - j * 0.04 + Math.sin(time * 2.2) * 0.02, OUT_Z - j * 0.16); c.yaw = FACE(m); c.roll = m * (REST - j * KICK); c.crush = 0.24 + 0.34 * j; shake = bang ? 0 : c.hiss * 0.2; if (c.hiss > 0.02) { if (bang) { o.position.copy(c.p); o.rotation.set(0, c.yaw, c.roll, 'ZYX'); dent(); jet(1, time, calm ? 12 : 34); } else jet(c.hiss, time); } if (c.t > 600) c.phase = ''; }
      else if (c.phase === 'pour') { const k = ease.io(clamp(c.t / 0.2)); place(m * 0.29, 1.4, 0); o.position.lerpVectors(c.from, c.p, k); c.yaw = lerp(c.y0, m > 0 ? 0 : -Math.PI, k); c.roll = lerp(c.r0, -m * 1.72, k); c.wet = k >= 1; }
      else if (c.phase === 'toss') { c.v.y -= 17 * dt; c.p.addScaledVector(c.v, dt); c.yaw += c.spin.y * dt; c.roll += c.spin.z * dt; o.rotation.x += c.spin.x * dt; const g = topAt(c.p.x, c.p.z) + 0.2; if (c.v.y < 0 && c.p.y < g && c.p.y > g - (g < -1 ? 1.2 : 0.5)) { c.p.y = g; c.v.y *= -0.38; c.v.x *= 0.7; c.spin.multiplyScalar(0.5); if (c.hits++ < 2) { sfx.clonk?.(); fx.splash(c.p, 3, 0.4, 0.3); } } const s = clamp((2.1 - c.t) / 0.25); o.scale.setScalar(Math.max(0.001, CS * s)); if (s <= 0 || c.p.y < -6) { c.phase = ''; o.visible = false; return; } o.position.copy(c.p); }
      if (c.phase !== 'pour') o.position.copy(c.p); if (shake) { o.position.x += Math.sin(time * 151) * 0.05 * shake; o.position.y += Math.sin(time * 127) * 0.05 * shake; }
      o.rotation.set(c.phase === 'toss' ? o.rotation.x : 0, c.yaw, c.roll + Math.sin(time * 163) * 0.13 * shake, 'ZYX'); dent();
      // Crumpling moves the hole, so the hand follows: it is the hole that stays over the middle of the cup.
      if (c.phase === 'pour') { const k = ease.io(clamp(c.t / 0.2)), q = c.cup.root.position; mouth(); o.position.x += (q.x - hole.x) * k; o.position.z += (q.z - hole.z) * k; }
      // Only once the hole points straight down does it run: from the hole itself, every frame, to the drink below it.
      if (c.phase === 'pour' && c.wet) {
        const cup = c.cup, p = cup.root.position, s = cup.root.scale.x, y = liqY(cup.level), r = liqR(y) * 0.62 * s; mouth(); tmp.set(clamp(hole.x, p.x - r, p.x + r), p.y + y * s, clamp(hole.z, p.z - r, p.z + r)); const front = clamp((c.t - 0.2) / 0.08); if (c.crush > 0.9) c.end = Math.min(1, c.end + dt / 0.07);
        if (c.end < 1) { stream ||= fx.ribbon(fx.drink, { w: 0.07, life: 1, foam: 0.05, g: 0 }); fx.stream(stream, hole, v.copy(tmp).setY(tmp.y - 0.02), 0.066, c.end, front, time); }
        // where it lands: a ring of foam, and drops that jump off it and fall back in
        if (front >= 1 && c.end < 0.9) { c.foam -= dt; if (c.foam <= 0) { c.foam = 0.035; fx.splat(tmp.x + rand(-0.01, 0.01), tmp.y + 0.004, tmp.z + rand(-0.01, 0.01), rand(0.1, 0.13) * s, FOAMY, 1, 0.12); const w = rand(0, 6.28), b = fx.bead(tmp, v.set(Math.cos(w) * 0.5, rand(1.1, 2), Math.sin(w) * 0.5), rand(0.012, 0.024), Math.random() < 0.4 ? FOAMY : fx.drink, 0.3, 13, 0.5); b.mark = false; b.cup = b.cup0.copy(tmp); } }
      }
    },
    contacts(k) { if (!c.phase) return; const p = made.o.position, g = topAt(p.x, p.z); k.add(p.x, g, p.z, 0.24, Math.max(0, p.y - 0.5 - g), 0.9); },
  };
}
