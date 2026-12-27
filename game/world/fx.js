// Particles, ribbons, bulbs and the moving can. Nothing here is a glowing blob unless it is a light:
// dust and smoke are lit by the sun, drops are little lenses with a highlight, beer flies as a ribbon
// that thins and breaks up, and sparks are thin hot streaks. Everything is pooled, so nothing is
// allocated per frame.
import * as THREE from 'three';
import * as T from '../textures.js';
import { std, lit, U } from './shade.js';
import { V, rand, clamp, lerp, ease, rng, lathe, merge, at, groundAt, PX, PZ, RISE, TH, SHELF_Y, SHELF_Z, TRAY } from './common.js';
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
const DIRECT = (k) => `\n#ifdef TONE_MAPPING\n gl_FragColor.rgb *= ${k};\n#endif\n`;
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
// A see-through bead lit from outside: dark rim, light gathered on the far side, sky on top, sharp glint.
const WET = /* glsl */ `
vec3 wet(vec3 n, vec3 base, float foam){
  vec3 s = normalize((viewMatrix * vec4(uSun, 0.)).xyz), up = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz);
  float nl = dot(n, s), sk = dot(n, up) * .5 + .5, fr = pow(1. - clamp(n.z, 0., 1.), 3.);
  vec3 amb = mix(uGnd, uSky, sk) + uFlash * .4;
  vec3 thru = pow(base, vec3(1.35)) * (amb * 1.6 + uSunC * (.2 + .9 * pow(clamp(.5 - nl * .5, 0., 1.), 2.)));
  vec3 solid = base * (amb * .8 + uSunC * pow(clamp(nl * .5 + .5, 0., 1.), 2.) * .55);
  float g = pow(max(0., dot(reflect(vec3(0., 0., -1.), n), s)), 48.);
  return mix(thru * mix(1., .45, fr) + uSky * fr * 1.4, solid, foam) + (uSunC * 2.6 + uSky) * g * mix(1., .12, foam);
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
  const steps = stepBulbs(), NB = 190, bg = new THREE.SphereGeometry(0.058, 10, 6), sg = new THREE.CylinderGeometry(0.026, 0.034, 0.07, 8), bm = new THREE.InstancedMesh(bg, new THREE.MeshBasicMaterial({ color: '#fff' }), NB), sm = new THREE.InstancedMesh(sg, std({ color: '#3a3430', metalness: 0.6, roughness: 0.4 }), NB); bm.frustumCulled = sm.frustumCulled = false; scene.add(bm, sm); const halo = points(NB, 2); let bulbs = [];
  function setBulbs(extra) { bulbs = [...steps, ...extra].slice(0, NB); bulbs.forEach((p, i) => { const s = i < steps.length ? 1 : 3.1; O.rotation.set(0, 0, 0); O.position.copy(p); O.scale.setScalar(s); O.updateMatrix(); bm.setMatrixAt(i, O.matrix); if (i < steps.length) { O.position.z -= 0.03; O.position.y += 0.035; } else O.position.y += 0.075 * s; O.updateMatrix(); sm.setMatrixAt(i, O.matrix); p.toArray(halo.a.position, i * 3); bm.setColorAt(i, WARM[i % 3]); }); bm.count = sm.count = bulbs.length; halo.g.setDrawRange(0, bulbs.length); bm.instanceMatrix.needsUpdate = sm.instanceMatrix.needsUpdate = true; halo.g.attributes.position.needsUpdate = true; }
  let party = 0, partyK = 0, dark = 1, tense = 0; const group = [0, 0, 0];
  function stepBulb(dt, time, bulbK) {
    party = Math.max(0, party - dt); partyK += ((party > 0 ? 1 : 0) - partyK) * (1 - Math.exp(-dt * 6)); const chase = Math.floor(time * 6), slow = Math.floor(time * 3.2);
    for (let g = 0; g < 3; g++) { const on = calm ? 0.92 : party > 0 ? 0.35 + 1.0 * ((chase + g) % 3 === 0) : lerp(0.92 + Math.sin(time * 1.3 + g * 2.1) * 0.05, (slow - g + 300) % 3 === 0 ? 1.25 : 0.62, tense); group[g] += (on - group[g]) * (1 - Math.exp(-dt * 14)); U.uBulb.value[g].copy(WARM[g]).lerp(PARTY[g], partyK).multiplyScalar(group[g] * bulbK * dark * 1.9); }
    for (let i = 0; i < bulbs.length; i++) { const g = i % 3, own = 1 + Math.sin(time * 2.1 + i * 2.7) * 0.05, c = tmp.copy(WARM[g]).lerp(PARTY[g], partyK), k = group[g] * own * dark, far = i >= steps.length; const e = (1.5 + bulbK * 2.6) * k; bm.instanceColor.array[i * 3] = c.r * e; bm.instanceColor.array[i * 3 + 1] = c.g * e; bm.instanceColor.array[i * 3 + 2] = c.b * e; const h = k * bulbK * (far ? 0.16 : 0.1); c.toArray(halo.a.color, i * 3); halo.a.color[i * 3] *= h; halo.a.color[i * 3 + 1] *= h; halo.a.color[i * 3 + 2] *= h; halo.a.size[i] = far ? 3.4 : 0.62; }
    bm.instanceColor.needsUpdate = true; halo.g.attributes.color.needsUpdate = halo.g.attributes.size.needsUpdate = true;
  }

  /* ----- sparks: thin streaks that stretch with speed and cool as they die ----- */
  const spark = sprites(scene, Q.sparks, { a0: 4, a1: 4, a2: 3 }, /* glsl */ `attribute vec4 a0, a1; attribute vec3 a2; varying vec2 q; varying vec4 c; varying float cap, round;
    void main(){ vec4 p = viewMatrix * vec4(a0.xyz, 1.); vec2 v = (viewMatrix * vec4(a2, 0.)).xy; float s = length(v); vec2 d = s > .001 ? v / s : vec2(0., 1.), n = vec2(-d.y, d.x); round = a1.a; float w = a0.w, l = mix(w + s, w, round); q = position.xy; cap = w / l; p.xy += d * (position.y * l - s * .8 * (1. - round)) + n * position.x * w; c = vec4(a1.rgb, 1.); gl_Position = projectionMatrix * p; }`,
  `varying vec2 q; varying vec4 c; varying float cap, round; void main(){ float a; if (round > .5) { float r = length(q); a = exp(-r * r * 5.) * (1. - smoothstep(.7, 1., r)); } else { float e = max(0., abs(q.y) - (1. - cap)) / cap, w = q.x * q.x + e * e; a = exp(-w * 4.5) * (1. - smoothstep(.75, 1., w)) * mix(.12, 1., smoothstep(-1., 1., q.y)); } gl_FragColor = vec4(c.rgb * a, 1.);${DIRECT('.7')}${OUT}}`, 5, { blending: THREE.AdditiveBlending });
  const sp = Array.from({ length: spark.n }, () => ({ life: 0, max: 1, p: V(), v: V(), c: new THREE.Color(), size: 1, g: 0, d: 0, len: 0.03, tw: 0 })); let spi = 0, spLive = false;
  // Anything of size 3 or more is a flash of light; the rest are sparks.
  function emit(p, v, c, size, life, grav = 4, drag = 1.5, bright = 1) { const s = sp[spi]; s.p.copy(p); s.v.copy(v); s.c.copy(c).multiplyScalar(bright); s.size = size; s.life = s.max = life; s.g = grav; s.d = drag; s.len = 0.034; s.tw = 0; spi = (spi + 1) % spark.n; spLive = true; return s; }
  const ball = (r) => v0.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(r);
  function stepSparks(dt, time) {
    if (!spLive) { spark.o.visible = false; return; } spLive = false; let n = 0; const { a0, a1, a2 } = spark.a;
    for (const s of sp) { if (s.life <= 0) continue; spLive = true; s.life -= dt; s.v.y -= s.g * dt; s.v.multiplyScalar(Math.exp(-s.d * dt)); s.p.addScaledVector(s.v, dt); if (s.hit && s.v.y < 0 && s.p.y < topAt(s.p.x, s.p.z) + 0.02) { s.v.y *= -0.4; s.v.x *= 0.6; s.v.z *= 0.6; }
      const k = clamp(s.life / s.max), flash = s.size >= 3, f = flash ? k * k : Math.min(1, k * 2.2) * (s.tw ? (Math.sin(time * 34 + s.tw * 60) > lerp(0.75, -1, k) ? 1 : 0.12) : 1), cool = flash ? 1 : 0.35 + 0.65 * k; let i = n * 4; a0[i] = s.p.x; a0[i + 1] = s.p.y; a0[i + 2] = s.p.z; a0[i + 3] = flash ? s.size * (1.15 - k * 0.3) * 0.5 : s.size * 0.085 * (0.55 + k * 0.45);
      a1[i] = s.c.r * f; a1[i + 1] = s.c.g * f * cool; a1[i + 2] = s.c.b * f * cool; a1[i + 3] = flash ? 1 : 0; i = n * 3; const l = s.len; a2[i] = s.v.x * l; a2[i + 1] = s.v.y * l; a2[i + 2] = s.v.z * l; n++; }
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
  const beads = sprites(scene, Q.fx > 0.5 ? 220 : 110, { a0: 4, a1: 4, a2: 3 }, /* glsl */ `attribute vec4 a0, a1; attribute vec3 a2; varying vec2 q; varying vec4 c; void main(){ vec4 p = viewMatrix * vec4(a0.xyz, 1.); vec2 v = (viewMatrix * vec4(a2, 0.)).xy; float s = length(v), l = 1. + min(s * .085, 1.3); vec2 d = s > .01 ? v / s : vec2(0., 1.), n = vec2(-d.y, d.x); q = vec2(n.x * position.x / sqrt(l) + d.x * position.y, n.y * position.x / sqrt(l) + d.y * position.y); vec2 o = d * position.y * l + n * position.x / sqrt(l); q = position.x * n + position.y * d; p.xy += o * a0.w; c = a1; gl_Position = projectionMatrix * p; }`,
  `varying vec2 q; varying vec4 c; ${WET} void main(){ float r = dot(q, q); if (r > 1.) discard; vec3 n = vec3(q, sqrt(1. - r)); float e = 1. - smoothstep(.72, 1., r);
      if (c.a > 1.5) { float rim = pow(r, 2.2); vec3 s = normalize((viewMatrix * vec4(uSun, 0.)).xyz); float g = pow(max(0., dot(n, normalize(s + vec3(0., 0., 1.)))), 90.) + .5 * pow(max(0., dot(vec3(-q, n.z), normalize(s + vec3(0., 0., 1.)))), 40.); vec3 film = .6 + .4 * cos(6.283 * (r * 1.4 + q.y * .4 + vec3(0., .33, .67))); gl_FragColor = vec4((uSky * 1.6 + uSunC * .35) * mix(vec3(1.), film, .6) * c.rgb + uSunC * g * 2.5, clamp(rim * .95 + g + .08, 0., 1.) * e); }
      else gl_FragColor = vec4(wet(n, c.rgb, c.a), e);${OUT}}`, 4);
  const be = Array.from({ length: beads.n }, () => ({ life: 0, p: V(), v: V(), c: new THREE.Color(), foam: 0, s: 1, g: 14, mark: false })); let bei = 0, beLive = false;
  const drinkC = new THREE.Color('#ff9d1a'), WATER = new THREE.Color('#bfe6f2');
  function bead(p, v, s, c, foam = 0, g = 14, life = 2.4) { const b = be[bei]; bei = (bei + 1) % be.length; b.p.copy(p); b.v.copy(v); b.s = s; b.c.copy(c); b.foam = foam; b.g = g; b.life = b.max = life; b.mark = s > (foam > 0.5 ? 0.024 : 0.034) && foam < 1.5; b.bub = foam > 1.5; b.w = rand(0, 6.28); beLive = true; return b; }
  function splash(p, n = 22, k = 1, white = 0.2, water = false) {
    for (let i = 0, m = some(n); i < m; i++) { const a = (i / m) * PI2 + rand(-0.5, 0.5), r = rand(0.5, 1.5) * k, f = Math.random() < white; bead(dp.copy(p).add(dv.set(Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12)), dv.set(Math.cos(a) * r, rand(2.2, 5) * k, Math.sin(a) * r), (f ? rand(0.012, 0.034) : rand(0.02, 0.055)), water ? WATER : f ? FOAMC : drinkC, f ? 0.9 : 0); }
    if (white > 0.4 && !water) for (let i = 0; i < some(n * 0.12); i++) smoke(p, dv.set(rand(-1, 1) * k, rand(0.6, 1.8) * k, rand(-1, 1) * k), FOAMC, rand(0.12, 0.2) * k, rand(0.35, 0.6), { alpha: 0.3, rise: -1.2 });
  }
  function stepBeads(dt, time) {
    if (!beLive) { beads.o.visible = false; return; } beLive = false; let n = 0; const { a0, a1, a2 } = beads.a;
    for (const b of be) { if (b.life <= 0) continue; beLive = true; b.life -= dt; b.v.y -= b.g * dt; if (b.bub) { b.v.multiplyScalar(Math.exp(-dt * 2.4)); b.p.x += Math.sin(time * 3 + b.w) * dt * 0.25; if (b.life <= 0) { for (let i = 0; i < 3; i++) bead(b.p, ball(0.9), b.s * 0.16, WATER, 0, 9, 0.35).mark = false; continue; } } b.p.addScaledVector(b.v, dt);
      if (b.v.y < 0 && !b.bub) { const g = topAt(b.p.x, b.p.z); if (b.p.y < g + b.s * 0.5) { if (b.mark && b.p.y > g - 0.35) splat(b.p.x, g, b.p.z, b.s * rand(1.5, 2.5), b.c, b.foam); b.life = 0; continue; } }
      const i = n * 4, j = n * 3; a0[i] = b.p.x; a0[i + 1] = b.p.y; a0[i + 2] = b.p.z; a0[i + 3] = b.s * (b.bub ? Math.min(1, (b.max - b.life) * 7) * (1 + Math.sin(time * 9 + b.w) * 0.04) : Math.min(1, b.life * 6)); a1[i] = b.c.r; a1[i + 1] = b.c.g; a1[i + 2] = b.c.b; a1[i + 3] = b.foam; a2[j] = b.v.x; a2[j + 1] = b.v.y; a2[j + 2] = b.v.z; n++; }
    beads.flush(n);
  }
  // Wet marks where drops land. They dry out after a few seconds.
  const wetG = sprites(scene, 70, { a0: 4, a1: 4, a2: 2 }, /* glsl */ `attribute vec4 a0, a1; attribute vec2 a2; varying vec2 q; varying vec4 c; varying float sd, foam; varying vec3 e; void main(){ q = position.xy; c = a1; sd = a2.x; foam = a2.y; vec3 w = a0.xyz + vec3(q.x, 0., q.y) * a0.w; e = cameraPosition - w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`,
  `varying vec2 q; varying vec4 c; varying float sd, foam; varying vec3 e; void main(){ float a = atan(q.y, q.x), r = length(q) * (1.18 + .13 * sin(a * 3. + sd) + .09 * sin(a * 5. + sd * 2.3) + .05 * sin(a * 9. + sd)); if (r > 1.) discard; float edge = 1. - smoothstep(.8, 1., r), lip = smoothstep(.45, .92, r); vec3 n = normalize(vec3(q.x * lip * .8, 1., q.y * lip * .8)), h = normalize(normalize(e) + uSun); float g = pow(max(0., dot(n, h)), 120.), fr = pow(1. - max(0., dot(n, normalize(e))), 4.); vec3 lt = uSky + uSunC * .8; vec3 wetc = c.rgb * lt * .3 + uSky * (fr + .08) * .6 + uSunC * g * 1.8; gl_FragColor = vec4(mix(wetc, vec3(.95, .9, .8) * lt * .8, foam * (.6 + .4 * lip)), edge * c.a * mix(.55 + .4 * g + .3 * lip, .8, foam));${OUT}}`, 1, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const we = Array.from({ length: wetG.n }, () => ({ life: 0, max: 1, x: 0, y: 0, z: 0, s: 1, c: new THREE.Color(), seed: 0, foam: 0 })); let wei = 0, weLive = false;
  function splat(x, y, z, s, c, foam = 0) { if (y < -1) return; const w = we[wei]; wei = (wei + 1) % we.length; w.x = x; w.y = y + 0.006 + (wei % 9) * 0.0004; w.z = z; w.s = s; w.c.copy(c); w.foam = foam; w.seed = rand(0, 9); w.life = w.max = rand(3.5, 6); weLive = true; }
  function stepWet(dt) { if (!weLive) { wetG.o.visible = false; return; } weLive = false; let n = 0; const { a0, a1, a2 } = wetG.a; for (const w of we) { if (w.life <= 0) continue; weLive = true; w.life -= dt; const k = w.life / w.max, i = n * 4; a0[i] = w.x; a0[i + 1] = w.y; a0[i + 2] = w.z; a0[i + 3] = w.s * Math.min(1, 0.5 + (1 - k) * 12) * (0.75 + 0.25 * k); a1[i] = w.c.r; a1[i + 1] = w.c.g; a1[i + 2] = w.c.b; a1[i + 3] = Math.min(1, k * 2.5); a2[n * 2] = w.seed; a2[n * 2 + 1] = w.foam * Math.max(0, k * 1.6 - 0.6); n++; } wetG.flush(n); }

  /* ----- ribbons: a rope of liquid that sags, thins and breaks into drops ----- */
  const RN = 8, RP = 30, rg = new THREE.BufferGeometry(), ra = {}; for (const [k, w] of [['position', 3], ['tan', 3], ['dat', 4], ['col', 4]]) { const b = new THREE.BufferAttribute(new Float32Array(RN * RP * 2 * w), w); b.setUsage(THREE.DynamicDrawUsage); rg.setAttribute(k, b); ra[k] = b.array; } { const ix = []; for (let r = 0; r < RN; r++) for (let i = 0; i < RP - 1; i++) { const o = (r * RP + i) * 2; ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } rg.setIndex(ix); }
  const rm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...L }, vertexShader: 'attribute vec3 tan; attribute vec4 dat, col; varying vec2 uvr; varying vec3 nx; varying vec4 c; varying float along; void main(){ vec4 p = viewMatrix * vec4(position, 1.); vec3 t = (viewMatrix * vec4(tan, 0.)).xyz; vec2 d = length(t.xy) > .0001 ? normalize(t.xy) : vec2(0., 1.), n = vec2(-d.y, d.x); p.xy += n * dat.x * dat.y; nx = vec3(n, 0.); uvr = vec2(dat.x, dat.z); along = dat.w; c = col; gl_Position = projectionMatrix * p; }',
    // Clear liquid is a smooth bent lens; foam is lumpy, full of bubbles and torn at the edges.
    fragmentShader: `${PARS} varying vec2 uvr; varying vec3 nx; varying vec4 c; varying float along; ${WET}
      float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), f.x), f.y); }
      void main(){ float x = uvr.x, fo = smoothstep(.5, .9, c.a); vec2 q = vec2(along * 11., x * 2.2); float lump = vn(q) * .6 + vn(q * 2.7 + 5.) * .4, fine = vn(q * 7.); vec2 bump = fo * vec2(vn(q + vec2(.25, 0.)) - vn(q - vec2(.25, 0.)), vn(q + vec2(0., .25)) - vn(q - vec2(0., .25)));
        float w = (1. - fo) * (sin(along * 9. + x * 2.5) * .22 + sin(along * 23. - uTime * 6.) * .1); vec3 n = normalize(nx * clamp(x + w - bump.y * 1.6, -.98, .98) + vec3(-nx.y, nx.x, 0.) * -bump.x * 1.2 + vec3(0., 0., sqrt(max(.03, 1. - x * x))));
        float st = smoothstep(.55, 1., sin(along * 5. + x * 7.) * .5 + .5) * .35, wetf = step(.01, c.a), foam = clamp(c.a + (st + smoothstep(.55, 0., uvr.y) * .35) * wetf, 0., 1.); vec3 k = mix(c.rgb, vec3(1., .95, .86) * mix(1., .72 + .4 * fine, fo), foam * .75);
        float edge = 1. - smoothstep(.8, 1., abs(x)), torn = smoothstep(0., .22, (1. - abs(x)) * 1.1 + (lump - .62) * 1.5 - (1. - uvr.y) * .45); gl_FragColor = vec4(wet(n, k, foam), mix(edge, torn, fo) * smoothstep(0., .14, uvr.y) * mix(.9, 1., foam));${OUT}}` });  const rope = new THREE.Mesh(rg, rm); rope.frustumCulled = false; rope.renderOrder = 4; rope.visible = false; scene.add(rope);
  const ropes = Array.from({ length: RN }, (_, id) => ({ id, on: false, live: false, n: 0, head: 0, c: new THREE.Color(), w: 0.1, life: 0.5, foam: 0, g: 5, phase: 0, run: 0, drip: 0, pts: Array.from({ length: RP }, () => ({ p: V(), v: V(), age: 9, d: 0, k: 1 })) })); let ri = 0;
  function ribbon(color, { w = 0.1, life = 0.5, foam = 0, g = 5 } = {}) { const r = ropes[ri]; ri = (ri + 1) % RN; r.c.set(color); r.w = w; r.life = life; r.foam = foam; r.g = g; r.n = 0; r.head = 0; r.on = r.live = true; r.idle = 0; r.phase = rand(0, 9); r.run = 0; rope.visible = true; return r; }
  // Feed the ribbon its newest point. Long steps are filled in so the curve stays smooth.
  function feed(r, p, v, k = 1) {
    if (!r) return; r.idle = 0; const last = r.pts[r.head], from = r.n ? last.p : p, d = r.n ? p.distanceTo(from) : 0; if (r.n && d < 0.05) return; const m = r.n ? Math.min(3, Math.max(1, Math.ceil(d / 0.17))) : 1; v1.copy(from); const k0 = r.n ? last.k : k;
    for (let i = 1; i <= m; i++) { r.head = (r.head + 1) % RP; r.n = Math.min(RP, r.n + 1); const q = r.pts[r.head]; r.run += d / m; q.p.lerpVectors(v1, p, i / m); if (v) q.v.copy(v); else q.v.set(0, 0, 0); q.age = 0; q.d = r.run; q.k = lerp(k0, k, i / m); }
  }
  function stepRopes(dt) {
    let live = false; for (const r of ropes) { const base = r.id * RP; if (!r.live) continue; r.idle += dt; if (r.idle > 0.09) r.on = false; let seen = 0;
      for (let i = 0; i < RP; i++) { const q = r.pts[(r.head - i + RP * 2) % RP], ok = i < r.n && q.age < r.life; if (ok) { q.age += dt; q.v.y -= r.g * dt; q.p.addScaledVector(q.v, dt); seen++; } const k = ok ? clamp(1 - q.age / r.life) : 0, neck = 1 + Math.sin(q.d * 13 + r.phase) * 0.5 * (1 - k), w = ok ? r.w * q.k * Math.min(1, k * 1.7) * neck * (i === 0 ? 0.22 : i === 1 ? 0.8 : 1) : 0;
        if (ok && k < 0.42 && k + dt / r.life >= 0.42 && ((q.d * 7.3 + r.phase) % 1) < 0.45 * Q.fx + 0.1) bead(q.p, dv.copy(q.v).multiplyScalar(0.5), r.w * q.k * rand(0.3, 0.6), r.foam > 0.6 ? FOAMC : r.c, r.foam, 11, 1.5);
        const s = i < r.n ? q : r.pts[(r.head - Math.max(0, r.n - 1) + RP * 2) % RP], a = r.pts[(r.head - Math.max(0, i - 1) + RP * 2) % RP], b = i + 1 < r.n ? r.pts[(r.head - i - 1 + RP * 2) % RP] : s; v1.copy(a.p).sub(b.p);
        for (let e = 0; e < 2; e++) { const j = (base + i) * 2 + e; s.p.toArray(ra.position, j * 3); v1.toArray(ra.tan, j * 3); ra.dat[j * 4] = e * 2 - 1; ra.dat[j * 4 + 1] = w; ra.dat[j * 4 + 2] = k; ra.dat[j * 4 + 3] = s.d; ra.col[j * 4] = r.c.r; ra.col[j * 4 + 1] = r.c.g; ra.col[j * 4 + 2] = r.c.b; ra.col[j * 4 + 3] = r.foam; } }
      r.live = r.on || seen > 0; live ||= r.live; }
    rope.visible = live; if (live) for (const k in rg.attributes) rg.attributes[k].needsUpdate = true;
  }

  /* ----- paper and ping-pong balls ----- */
  function pool(geo, mat, n, cast) { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = true; O.position.set(0, -99, 0); O.scale.setScalar(0.0001); O.updateMatrix(); for (let i = 0; i < n; i++) { m.setMatrixAt(i, O.matrix); m.setColorAt(i, PARTY[i % 3]); } scene.add(m); return { m, items: Array.from({ length: n }, () => ({ on: false, p: V(), v: V() })), i: 0, live: false }; }
  // Each piece is slightly curled, so it catches the light as it turns.
  const paper = new THREE.PlaneGeometry(0.17, 0.095, 3, 1); { const p = paper.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, (p.getX(i) / 0.085) ** 2 * 0.022); paper.computeVertexNormals(); }
  const conf = pool(paper, std({ side: THREE.DoubleSide, roughness: 0.38, metalness: 0.1 }), Q.confetti, false), pong = pool(new THREE.SphereGeometry(0.16, 16, 11), std({ color: '#fff', roughness: 0.42 }), 60, true); pong.items.forEach((_, i) => pong.m.setColorAt(i, tmp.set(i % 4 ? '#fbf7ee' : '#ff9a4a')));
  const spawn = (P, p, v, o) => { const i = P.i, it = P.items[i]; it.on = true; it.rest = false; it.p.copy(p); it.v.copy(v); if (o) Object.assign(it, o); P.i = (i + 1) % P.items.length; P.live = true; return i; };
  function conf1(p, v, c) { const i = spawn(conf, p, v), it = conf.items[i]; it.r = rand(0, 6); it.s = rand(5, 12) * (Math.random() < 0.5 ? -1 : 1); it.t = rand(4, 7); it.a = rand(0, 6.28); it.k = rand(0.75, 1.25); conf.m.setColorAt(i, c || (i % 7 ? PARTY[(Math.random() * 3) | 0] : tmp.set('#f3b52e'))); conf.m.instanceColor.needsUpdate = true; return it; }
  function rest(list) { list.forEach(([x, z], i) => { const j = spawn(pong, V(x, 0.16, z), V(), {}); pong.items[j].rest = true; pong.items[j].keep = true; }); }
  function stepConf(dt, time) {
    if (conf.live) { conf.live = false; for (let i = 0; i < conf.items.length; i++) { const c = conf.items[i]; if (!c.on) O.scale.setScalar(0.0001); else { conf.live = true; O.scale.setScalar(c.k); const gy = topAt(c.p.x, c.p.z) + 0.014; if (c.p.y > gy) { const flat = Math.abs(Math.cos(c.r)); c.v.y -= 9 * dt; const d = Math.exp(-dt * (1.3 + flat * 2.6)); c.v.multiplyScalar(d); c.v.x += Math.sin(c.r) * Math.cos(c.a) * dt * 5; c.v.z += Math.sin(c.r) * Math.sin(c.a) * dt * 5; c.p.addScaledVector(c.v, dt); c.r += c.s * dt; O.rotation.set(c.r, c.a + c.r * 0.35, c.r * 0.2); if (c.p.y <= gy) { c.p.y = gy - 0.001; c.v.set(0, 0, 0); } } else O.rotation.set(-Math.PI / 2, 0, c.a); c.t -= dt; if (c.t < 0.4) O.scale.setScalar(Math.max(0.0001, (c.k * c.t) / 0.4)); if (c.t < 0) c.on = false; O.position.copy(c.p); } O.updateMatrix(); conf.m.setMatrixAt(i, O.matrix); } conf.m.instanceMatrix.needsUpdate = true; } conf.m.visible = conf.live;
  }
  function stepPong(dt) {
    if (!pong.live) return; pong.live = false; let snd = 0;
    for (let i = 0; i < pong.items.length; i++) { const b = pong.items[i]; if (!b.on) O.scale.setScalar(0.0001); else { if (!b.rest) { pong.live = true; b.v.y -= 13 * dt; const oz = b.p.z, g0 = groundAt(b.p.x, oz); b.p.addScaledVector(b.v, dt); let g = groundAt(b.p.x, b.p.z); if (g > g0 + 0.2 && b.p.y - 0.16 < g - 0.05) { b.p.z = oz; b.v.z = Math.abs(b.v.z) * 0.6; g = g0; } if (b.p.y - 0.16 < g) { b.p.y = g + 0.16; if (b.v.y < -1.2) { b.v.y *= -0.72; if (snd++ < 1 && Math.random() < 0.25) sfx.bounce(); } else { b.v.y = 0; b.v.multiplyScalar(Math.exp(-dt * 0.8)); if (b.v.lengthSq() < 0.01) b.rest = true; } } } O.position.copy(b.p); O.scale.setScalar(1); O.rotation.set(0, 0, 0); } O.updateMatrix(); pong.m.setMatrixAt(i, O.matrix); } pong.m.instanceMatrix.needsUpdate = true;
  }

  /* ----- fireworks: a shell climbs, breaks, and its light falls on the party ----- */
  const shells = Array.from({ length: 5 }, () => ({ on: false, p: V(), v: V(), t: 0, tick: 0 })), GOLDC = new THREE.Color('#ffc46a'), pulse = new THREE.Color(0, 0, 0);
  function firework(p) {
    const s = shells.find((x) => !x.on); if (!s) return; s.on = true; s.t = rand(0.55, 0.75); s.tick = 0; s.v.set(rand(-1.5, 1.5), 17, 0); s.p.copy(p).addScaledVector(s.v, -s.t); s.p.y += 7 * s.t * s.t * 0.5;
  }
  function burst(p) {
    const c = PARTY[(Math.random() * 3) | 0], c2 = Math.random() < 0.5 ? PARTY[1] : c, kind = Math.random(), R = rand(11, 15), n = Math.round(120 * Q.fx) + 20; emit(p, v0.set(0, 0, 0), c, 8, 0.2, 0, 1, 1.3);
    for (let i = 0; i < n; i++) { const ring = kind > 0.7, a = (i / n) * PI2, inner = i % 3 === 0, v = ring && !inner ? v0.set(Math.cos(a), Math.sin(a), rand(-0.1, 0.1)).multiplyScalar(R) : ball(R * (inner ? 0.5 : rand(0.9, 1))), s = emit(p, v, kind < 0.3 ? GOLDC : inner ? c2 : c, rand(1.2, 1.8), kind < 0.3 ? rand(1.6, 2.4) : rand(1.0, 1.7), kind < 0.3 ? 3.4 : 2.2, 1.7, c === PARTY[1] ? 1.5 : 2.3); s.len = kind < 0.3 ? 0.26 : 0.17; s.tw = i % 4 === 0 ? Math.random() : 0; s.hit = false; }
    smoke(p, dv.set(0.4, 0.2, 0), tmp.set('#8f93b8'), 2.6, 1.6, { alpha: 0.12, grow: 1.4, drag: 1 }); pulse.copy(kind < 0.3 ? GOLDC : c).multiplyScalar(0.75);
  }
  function stepShells(dt) { for (const s of shells) if (s.on) { s.t -= dt; s.v.y -= 14 * dt; s.p.addScaledVector(s.v, dt); s.tick += dt; if (s.tick > 0.02) { s.tick = 0; const e = emit(s.p, v0.set(rand(-0.5, 0.5), rand(-2, 0), 0), GOLDC, 0.9, rand(0.2, 0.45), 2, 1, 2); e.len = 0.06; e.hit = false; } if (s.t <= 0) { s.on = false; burst(s.p); } } }

  /* ----- a spotlight: a pool of light on the board and the dusty beam above it ----- */
  const cone = new THREE.CylinderGeometry(0.16, 1.15, 9, 28, 1, true); cone.translate(0, 4.5, 0);
  const beam = new THREE.Mesh(cone, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, uTime: U.uTime }, vertexShader: 'varying vec3 n, e; varying vec2 v; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; e = -p.xyz; v = vec2(uv.x, position.y / 9.); gl_Position = projectionMatrix * p; }', fragmentShader: `varying vec3 n, e; varying vec2 v; uniform float k, uTime; void main(){ float f = pow(abs(dot(normalize(n), normalize(e))), 2.2), d = .75 + .25 * sin(v.y * 26. + uTime * .7 + sin(v.x * 12.) * 2.); gl_FragColor = vec4(vec3(1., .9, .7) * f * d * k * .17 * smoothstep(0., .25, v.y) * (.45 + .55 * v.y), 1.);${DIRECT('.05')}${OUT}}` })); beam.visible = false; beam.frustumCulled = false; beam.renderOrder = 3; scene.add(beam);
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
  const MO = Q.motes, mote = points(MO, 3), ms = Array.from({ length: MO }, (_, i) => ({ p: V(rand(-8, 8), rand(-3, 9), rand(-14, 9)), a: rand(0, 6.28), b: rand(0.4, 1.3), fly: i % 5 === 0 })); const gold = new THREE.Color('#ffdca0'), green = new THREE.Color('#d8ff6a');
  function stepMotes(dt, night) { if (!MO) return; mote.o.visible = kind !== 'none'; if (kind === 'none') return; const { position: P, color: C, size: S } = mote.a; for (let i = 0; i < MO; i++) { const m = ms[i]; m.a += dt * m.b; m.p.x += Math.sin(m.a) * dt * 0.22 + dt * 0.06; m.p.y += Math.cos(m.a * 0.7) * dt * 0.16; m.p.z += Math.cos(m.a * 0.9) * dt * 0.16; if (m.p.x > 9) m.p.x = -9; m.p.toArray(P, i * 3); const fly = m.fly && kind === 'pollen', f = fly ? night * Math.max(0, Math.sin(m.a * 1.6)) ** 3 * 2.4 : (1 - night) * (0.16 + 0.12 * Math.sin(m.a * 2)), c = fly ? green : gold; C[i * 3] = c.r * f; C[i * 3 + 1] = c.g * f; C[i * 3 + 2] = c.b * f; S[i] = fly ? 0.34 : 0.085; } for (const n in mote.g.attributes) mote.g.attributes[n].needsUpdate = true; }

  let show = 0, kind = 'pollen', next = 0;
  const all = [spark.o, billow.o, beads.o, wetG.o, rope, beam, conf.m];
  const api = {
    emit, ball, puff, smoke, dustRing, splash, splat, bead, conf1, ribbon, feed, firework, trail, spot, flicker, rest, setBulbs, steps, pong, spawn, get bulbs() { return bulbs; }, points: [halo, mote], calm(v) { calm = v; },
    party(s) { party = Math.max(party, s); }, partyOff() { party = 0; }, dim(k) { dark = k; }, tense(k) { tense = calm ? 0 : k; }, show(v) { show = v; next = 0; }, drinkColor(c) { drinkC.set(c); }, get drink() { return drinkC; }, water: WATER,
    scale(k) { for (const p of [halo, mote]) p.m.uniforms.k.value = k; }, clearPong() { pong.items.forEach((b) => { if (!b.keep) b.on = false; }); pong.live = true; }, motes(k) { kind = k; },
    // Shows everything once so its shaders are compiled before the game starts.
    warm() { all.forEach((o) => { o.visible = true; }); },
    step(dt, time, sky) {
      if (sky.sun) { L.uSun.value.copy(sky.dir); L.uSunC.value.copy(sky.sun.color).multiplyScalar(sky.sun.intensity / Math.PI); L.uSky.value.copy(sky.hemi.color).multiplyScalar(sky.hemi.intensity * 0.32 + 0.24); L.uGnd.value.copy(sky.hemi.groundColor).multiplyScalar(sky.hemi.intensity * 0.32 + 0.1); for (let i = 0; i < 3; i++) tmp.copy(U.uBulb.value[i]).multiplyScalar(0.035), L.uSky.value.add(tmp), L.uGnd.value.add(tmp); }
      stepBulb(dt, time, sky.bulbK); U.uFlash.value.add(pulse).multiplyScalar(Math.exp(-dt * 3.4)); pulse.setRGB(0, 0, 0);
      if (show > 0) { next -= dt; if (next < 0 && !calm) { next = rand(0.35, 0.8); firework(dp.set(rand(-13, 13), rand(15, 24), rand(-52, -42))); } if (Math.random() < dt * (calm ? 9 : 26) * Q.fx) conf1(dp.set(rand(-5, 5), 12, rand(-13, -5)), dv.set(rand(-1, 1), -1, rand(-0.5, 1.5))); }
      stepShells(dt); stepLamp(dt, time); stepSparks(dt, time); stepSmoke(dt); stepBeads(dt, time); stepWet(dt); stepRopes(dt); stepMotes(dt, sky.night); stepConf(dt, time); stepPong(dt);
    },
    contacts(k) { for (const b of pong.items) if (b.on) { const g = groundAt(b.p.x, b.p.z); k.add(b.p.x, g, b.p.z, 0.13, b.p.y - 0.16 - g, 0.9); } },
  };
  return api;
}

/* ----- the shotgun can: drops in, shakes, bursts, empties into the cup, crumples and is thrown away ----- */
const CAN = [[0.001, 0.03], [0.17, 0.03], [0.2, 0], [0.235, 0.005], [0.29, 0.07], [0.3, 0.1], ...Array.from({ length: 13 }, (_, i) => [0.3, 0.16 + i * 0.0633]), [0.3, 0.98], [0.292, 1.02], [0.252, 1.095], [0.25, 1.11], [0.262, 1.12], [0.264, 1.135], [0.252, 1.14], [0.242, 1.12], [0.236, 1.085], [0.001, 1.085]], CS = 0.86, HOLE = 0.27;
export function createCan(scene, fx) {
  let made = null; const c = { phase: '', t: 0, cup: null, side: 1, yaw: 0, roll: 0, p: V(), v: V(), from: V(), hiss: 0, crush: 0, spin: V(), jolt: 0 }, hole = V(), dir = V(), tmp = V(), v = V(); let pop = null, stream = null, gush = null;
  function build() {
    const g = lathe(CAN, 34), p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setY(i, clamp((p.getY(i) - 0.05) / 1.0, 0.002, 0.998));
    // The crushed shape: pinched in the middle, creased, bent over and half as tall.
    const k = g.clone(), q = k.attributes.position; for (let i = 0; i < q.count; i++) { const x = q.getX(i), y = q.getY(i), z = q.getZ(i), n = y / 1.14, th = Math.atan2(z, x), m = Math.sin(Math.PI * clamp(n)), r = 1 - m * (0.36 + 0.16 * Math.cos(2 * th + 1)) + m * 0.11 * Math.sin(5 * th + y * 15) + m * 0.06 * Math.sin(9 * th - y * 22); q.setXYZ(i, x * r + m * 0.13, y * 0.56 + m * x * 0.24, z * r); } k.computeVertexNormals();
    g.morphAttributes.position = [q]; g.morphAttributes.normal = [k.attributes.normal];
    const w = T.canPrint('#d5142e'), skin = lit(new THREE.MeshPhysicalMaterial({ map: w.map, metalnessMap: w.orm, roughnessMap: w.orm, metalness: 1, roughness: 1, normalMap: w.normalMap, normalScale: new THREE.Vector2(0.5, 0.5), clearcoat: 0.5, clearcoatRoughness: 0.12, side: THREE.DoubleSide }), { key: 'canmove' }), body = new THREE.Mesh(g, skin); body.castShadow = body.receiveShadow = true; body.frustumCulled = false;
    const tab = new THREE.Mesh(merge([at(new THREE.TorusGeometry(0.06, 0.02, 6, 16), 0, 1.105, 0.06, Math.PI / 2, 0, 0, [1, 1.45, 1]), at(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 10), 0, 1.1, -0.03)]), std({ color: '#dfe3ea', metalness: 1, roughness: 0.22 })); body.add(tab);
    // a torn hole: black inside, bright bent metal round the edge
    const torn = new THREE.TorusGeometry(0.052, 0.013, 5, 11); { const a = torn.attributes.position; for (let i = 0; i < a.count; i++) { const s = 1 + 0.32 * Math.sin(Math.atan2(a.getY(i), a.getX(i)) * 5); a.setXYZ(i, a.getX(i) * s, a.getY(i) * s, a.getZ(i) * (1 + s)); } torn.computeVertexNormals(); }
    const gap = new THREE.Group(), dark = new THREE.Mesh(new THREE.CircleGeometry(0.052, 11), new THREE.MeshBasicMaterial({ color: '#0a0604' })), ring = new THREE.Mesh(torn, std({ color: '#e4e7ec', metalness: 1, roughness: 0.28 })); gap.add(dark, ring); gap.position.set(0.303, HOLE, 0); gap.rotation.y = Math.PI / 2; body.add(gap);
    const o = new THREE.Group(); o.add(body); body.position.y = -0.57; o.visible = false; o.scale.setScalar(CS); scene.add(o); made = { o, body, tab, gap };
  }
  build();
  const place = (x, y, z) => c.p.set(c.cup.root.position.x + x, c.cup.root.position.y + y, c.cup.root.position.z + z);
  const mouth = () => { made.o.updateMatrixWorld(); made.gap.getWorldPosition(hole); dir.set(1, 0, 0).transformDirection(made.o.matrixWorld); };
  function jet(k, time) {
    mouth(); v.copy(dir).multiplyScalar(5.6 * k); v.y += 1.7 * k; v.x += Math.sin(time * 40) * 0.5; v.z += Math.sin(time * 53) * 0.5; if (k > 0.25) { gush ||= fx.ribbon(FOAMY, { w: 0.13, life: 0.34, foam: 1, g: 11 }); fx.feed(gush, hole, v, k * (0.75 + 0.35 * Math.sin(time * 71))); } const n = Math.ceil(k * 6);
    for (let i = 0; i < n; i++) { tmp.copy(v).multiplyScalar(0.65 + Math.random() * 0.6); tmp.x += rand(-1, 1) * k; tmp.y += rand(-0.8, 1.2) * k; tmp.z += rand(-1, 1) * k; const f = i % 3; fx.bead(hole, tmp, f ? rand(0.009, 0.026) : rand(0.016, 0.04), f ? FOAMY : fx.drink, f ? 0.92 : 0, 12); } if (Math.random() < k * 0.8) fx.smoke(hole, tmp.copy(v).multiplyScalar(0.55), FOAMY, 0.13, 0.5, { alpha: 0.4, grow: 2.1, rise: -1.6, drag: 2.4 });
  }
  const FOAMY = new THREE.Color('#fff3df');
  return {
    get on() { return !!c.phase; }, get phase() { return c.phase; }, get cup() { return c.cup; }, get crush() { return c.crush; }, set crush(k) { c.crush = k; }, warm() { made.o.visible = true; },
    start(cup, onPop) { c.cup = cup; c.side = cup.root.position.x > 0.3 ? -1 : 1; c.phase = 'in'; c.t = 0; c.crush = 0; c.hiss = 0; c.jolt = 0; pop = onPop; stream = gush = null; made.gap.visible = false; made.o.visible = true; },
    // Tip the can over the cup and let it run. `k` goes 0 to 1 while it moves into place.
    pour() { if (!c.phase || c.phase === 'toss') return false; if (c.t >= 0 && !made.gap.visible) { made.gap.visible = true; } c.phase = 'pour'; c.t = 0; c.from.copy(made.o.position); c.y0 = c.yaw; c.r0 = c.roll; stream = null; return true; },
    toss() { if (!c.phase || c.phase === 'toss') return; c.phase = 'toss'; c.t = 0; const s = c.p.x + c.side * 0.3 > 0 ? 1 : -1; c.v.set(s * 6.4, 5.6, 1.2); c.spin.set(rand(5, 8), rand(-3, 3), -s * 11); c.p.copy(made.o.position); c.hits = 0; stream = null; },
    clear() { c.phase = ''; made.o.visible = false; },
    step(dt, time, calm) {
      if (!c.phase || dt <= 0) return; c.t += dt; const o = made.o, m = c.side; let shake = 0;
      if (c.phase === 'in') { const k = clamp(c.t / 0.12), hx = m * 0.66; place(hx, 0.62 + (1 - ease.out(k)) * 2.6, 0.34); c.yaw = (m > 0 ? -2.0 : -1.14) + (1 - k) * 3 * m; c.roll = 0; o.scale.set(CS, CS * (1 + (1 - k) * 0.2), CS); if (c.t > 0.12) { shake = calm ? 0 : 1; o.scale.setScalar(CS * (1 + 0.05 * clamp((c.t - 0.12) / 0.14))); } if (c.t >= 0.27) { c.phase = 'spray'; c.t = 0; c.hiss = 1; c.jolt = 1; made.gap.visible = true; o.scale.setScalar(CS); pop?.(); } }
      else if (c.phase === 'spray') { c.hiss = c.t < 0.45 ? 1 : Math.max(0, c.hiss - dt * 1.5); c.jolt *= Math.exp(-dt * 6); place(m * (0.66 + c.jolt * 0.2), 0.62 + c.jolt * 0.14 + Math.sin(time * 2.2) * 0.02, 0.34 - c.jolt * 0.22); c.yaw = m > 0 ? -2.0 : -1.14; c.roll = -m * (0.12 + c.jolt * 0.35); shake = c.hiss * 0.28; if (c.hiss > 0.02) jet(c.hiss, time); if (c.t > 600) c.phase = ''; }
      else if (c.phase === 'pour') { const k = ease.io(clamp(c.t / 0.2)); place(m * 0.2, 1.42, 0); o.position.lerpVectors(c.from, c.p, k); c.yaw = lerp(c.y0, m > 0 ? 0 : -Math.PI, k); c.roll = lerp(c.r0, -m * 1.72, k); if (k > 0.75 && c.crush < 0.95) { mouth(); stream ||= fx.ribbon(fx.drink, { w: 0.062, life: 0.2, foam: 0.22, g: 12 }); v.set(0, -2.6, 0); fx.feed(stream, hole, v, 0.9 + Math.sin(time * 31) * 0.15); if (Math.random() < dt * 26) { tmp.set(c.cup.root.position.x, hole.y - 0.42, c.cup.root.position.z); fx.splash(tmp, 2, 0.4, 0.6); } } }
      else if (c.phase === 'toss') { c.v.y -= 17 * dt; c.p.addScaledVector(c.v, dt); c.yaw += c.spin.y * dt; c.roll += c.spin.z * dt; o.rotation.x += c.spin.x * dt; const g = topAt(c.p.x, c.p.z) + 0.2; if (c.v.y < 0 && c.p.y < g && c.p.y > g - 0.5 && g > -1) { c.p.y = g; c.v.y *= -0.38; c.v.x *= 0.7; c.spin.multiplyScalar(0.5); if (c.hits++ < 2) { sfx.clonk?.(); fx.splash(c.p, 3, 0.4, 0.3); } } const s = clamp((2.1 - c.t) / 0.25); o.scale.setScalar(Math.max(0.001, CS * s)); if (s <= 0 || c.p.y < -6) { c.phase = ''; o.visible = false; return; } o.position.copy(c.p); }
      if (c.phase !== 'pour') o.position.copy(c.p); if (shake) { o.position.x += Math.sin(time * 151) * 0.05 * shake; o.position.y += Math.sin(time * 127) * 0.05 * shake; }
      o.rotation.set(c.phase === 'toss' ? o.rotation.x : 0, c.yaw, c.roll + Math.sin(time * 163) * 0.13 * shake, 'ZYX'); made.body.morphTargetInfluences[0] = c.crush; made.tab.position.y = -c.crush * 0.5; made.gap.scale.setScalar(1 - c.crush * 0.3); made.gap.position.set(0.303 * (1 - c.crush * 0.28), HOLE * (1 - c.crush * 0.44), 0);
    },
    contacts(k) { if (!c.phase) return; const p = made.o.position, g = topAt(p.x, p.z); k.add(p.x, g, p.z, 0.24, Math.max(0, p.y - 0.5 - g), 0.9); },
  };
}
