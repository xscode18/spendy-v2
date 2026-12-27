// Sun, sky, fill light, reflections and the slow drift from golden hour to night.
import * as THREE from 'three';
import { U, gradeU } from './shade.js';
import { tex } from './assets.js';
import { clamp, lerp, V } from './common.js';

const C = (h) => new THREE.Color(h);
// Each theme can replace any of these. Four beats: golden, low sun, dusk, night.
// `front` is an optional sharper picture of the part of the sky the camera looks at.
export const POOL_LIGHT = {
  sun: [['#ffd9a6', 6.3], ['#ffbd80', 5.7], ['#ff90a4', 3.0], ['#a6b8ff', 1.45]],
  sky: [['#adbeff', 1.5], ['#a2aefc', 1.42], ['#a085f2', 1.34], ['#6f84ea', 0.96]],
  ground: ['#a08f8c', '#94828c', '#6d5c94', '#3d4488'],
  env: [0.56, 0.52, 0.46, 0.4], bulb: [0.32, 0.58, 1.0, 1.4], expose: [1.15, 1.18, 1.26, 1.32],
  rim: [['#ffa078', 1.1], ['#ff8c78', 1.1], ['#d684d6', 1.0], ['#7d8cff', 0.9]],
  dir: [[-0.8, 0.6, 0.16], [-0.86, 0.5, 0.08], [-0.88, 0.46, 0.04], [-0.6, 0.76, 0.3]],
  haze: ['#f6b48e', '#ec9688', '#8a5f9c', '#27306e'], skyK: [1.0, 0.92, 0.6, 0.13], zenith: ['#5d86d6', '#5a62bc', '#3f3790', '#0e1540'],
  tex: 'sky', front: 'sky_pool_front', yaw: 0.198,
};
const SKY = /* glsl */ `
varying vec3 d; uniform sampler2D map, front; uniform vec3 zen, haze; uniform float k, yaw, night, time, hasFront;
float h(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main(){
  vec3 n = normalize(d); float el = asin(clamp(n.y, -1., 1.)) / 1.5707963, az = atan(n.x, -n.z) / 6.2831853;
  vec2 q = vec2(fract(az + .5 + yaw), clamp(1. - (1. - el) / 1.039, .02, .998));
  vec3 c = textureGrad(map, q, vec2(dFdx(n.x) * .16, 0.), vec2(0., dFdy(el))).rgb;
  if (hasFront > .5) {
    // The crop starts at .4983 of the panorama and spans a third of it, 2 degrees below the horizon to 50 above.
    // It is shown at half its real angle, so the whole blaze of cloud fits a portrait screen.
    vec2 f = vec2((az * 2. + .5 + yaw - .4983) / .33325, (el * 90. * 2. + 2.) / 52.);
    float in1 = smoothstep(0., .16, f.x) * smoothstep(1., .84, f.x) * smoothstep(1., .55, f.y);
    c = mix(c, texture2D(front, vec2(f.x, max(f.y, .045))).rgb, in1);
  }
  float l = dot(c, vec3(.2126, .7152, .0722)); c = max(mix(vec3(l), c, 1.5) * 1.22, 0.);
  c = mix(c, c * .35 + zen * .8, smoothstep(.10, .8, el) * .75);
  c = mix(c, haze * .9, smoothstep(.012, -.012, el) * .7);
  c = mix(c * k, zen * (.22 + .85 * l) + haze * .7 * pow(smoothstep(.30, 0., el), 1.6), night);
  vec3 g = floor(n * 190.); float s = h(g); vec3 e = fract(n * 190.) - .5;
  c += vec3(.9, .95, 1.1) * step(.9972, s) * smoothstep(.32, 0., length(e)) * night * smoothstep(.05, .3, el) * (.7 + .5 * sin(time * 2. + s * 900.)) * 1.6;
  gl_FragColor = vec4(c, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  // A grain finer than one step of the display hides banding, also when there is no post chain.
  gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 200.;
}`;

export function createSky(scene, renderer) {
  const sun = new THREE.DirectionalLight('#fff', 3), hemi = new THREE.HemisphereLight('#fff', '#fff', 1), rim = new THREE.DirectionalLight('#fff', 1); scene.add(sun, sun.target, hemi, rim, rim.target);
  sun.target.position.set(0, 0, -2.5); sun.castShadow = true; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.035; sun.shadow.radius = 2.2; Object.assign(sun.shadow.camera, { left: -11.5, right: 11.5, top: 10.5, bottom: -9.5, near: 4, far: 44 });
  rim.position.set(9, 6, -14); rim.target.position.set(0, 1, -2);
  const u = { map: { value: null }, front: { value: null }, hasFront: { value: 0 }, zen: { value: C('#5d86d6') }, haze: { value: C('#f2a58c') }, k: { value: 1 }, yaw: { value: 0.27 }, night: { value: 0 }, time: U.uTime };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(110, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u, vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: SKY }));
  dome.renderOrder = -10; dome.frustumCulled = false; scene.add(dome);
  let env = null, L = POOL_LIGHT, tod = 0, wanted = 0, ambient = 1; const A = C('#fff'), B = C('#fff'), dir = V();

  // What shiny things reflect: the sky itself, a low sun, one big soft overhead and two runs of string lights.
  function bakeEnv(extra) {
    const e = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer), box = (x, y, z, w, h, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: C(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); e.add(m); };
    const old = dome.parent, n = u.night.value, kk = u.k.value; u.night.value = 0; u.k.value = 1; const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; e.add(dome);
    const g = new THREE.Mesh(new THREE.SphereGeometry(60, 24, 12, 0, Math.PI * 2, Math.PI * 0.53, Math.PI * 0.47), new THREE.MeshBasicMaterial({ color: C(extra?.floor || '#5f8f96').multiplyScalar(0.55), side: THREE.BackSide })); e.add(g);
    box(-34, 15, 5, 7, 7, '#ffc98a', 26); box(-6, 34, 12, 20, 12, '#fff2e2', 3.4); box(22, 13, 20, 4, 16, '#cfe0ff', 2.6); for (let i = 0; i < 13; i++) { box(-24 + i * 4, 17 - Math.sin((i / 12) * Math.PI) * 5, -22, 0.9, 0.9, '#ffcf8a', 34); box(-24 + i * 4, 15 - Math.sin((i / 12) * Math.PI) * 4, 24, 0.9, 0.9, '#ffcf8a', 34); }
    const rt = pm.fromScene(e, 0.012, 0.1, 200); env?.dispose(); env = rt; scene.environment = rt.texture; old.add(dome); u.night.value = n; u.k.value = kk; renderer.toneMapping = tm; pm.dispose(); e.traverse((o) => { if (o !== dome && o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  }
  function apply() {
    const x = clamp(tod, 0, 2.999), i = Math.floor(x), k = x - i, s = (a) => lerp(a[i], a[i + 1], k), mix = (a, b, out) => { A.set(a); B.set(b); return out.copy(A).lerp(B, k); }, light = (a, o) => { mix(a[i][0], a[i + 1][0], o.color); o.intensity = lerp(a[i][1], a[i + 1][1], k); };
    light(L.sun, sun); light(L.sky, hemi); light(L.rim, rim); mix(L.ground[i], L.ground[i + 1], hemi.groundColor); sun.intensity *= ambient; hemi.intensity *= 0.25 + 0.75 * ambient;
    dir.set(lerp(L.dir[i][0], L.dir[i + 1][0], k), lerp(L.dir[i][1], L.dir[i + 1][1], k), lerp(L.dir[i][2], L.dir[i + 1][2], k)).normalize(); sun.position.copy(sun.target.position).addScaledVector(dir, 24);
    scene.environmentIntensity = s(L.env) * (0.3 + 0.7 * ambient); mix(L.haze[i], L.haze[i + 1], U.uHaze.value); u.haze.value.copy(U.uHaze.value); mix(L.zenith[i], L.zenith[i + 1], u.zen.value); u.k.value = s(L.skyK); u.night.value = clamp((x - 1.4) / 1.4); gradeU.uExpose.value = s(L.expose); api.bulbK = s(L.bulb); api.dir.copy(dir); api.night = clamp((x - 1) / 1.8);
  }
  const frontOf = (l) => l?.front ?? (!l || ((l.tex ?? POOL_LIGHT.tex) === POOL_LIGHT.tex && (l.yaw ?? POOL_LIGHT.yaw) === POOL_LIGHT.yaw) ? POOL_LIGHT.front : null);
  const api = { sun, hemi, rim, dome, dir: V(0, 1, 0), bulbK: 1, night: 0, bakeEnv, get tod() { return tod; },
    // A theme with its own panorama gets no front picture unless it names one.
    theme(l = {}) { L = { ...POOL_LIGHT, ...l }; const f = frontOf(l); u.map.value = tex(L.tex, { clamp: false }); u.hasFront.value = f ? 1 : 0; u.front.value = f ? tex(f, { clamp: true }) : u.map.value; u.yaw.value = L.yaw; apply(); }, time(v, now) { wanted = v; if (now) { tod = v; apply(); } }, dim(v) { ambient = v; apply(); },
    step(dt) { if (Math.abs(wanted - tod) > 0.002) { tod += clamp(wanted - tod, -dt * 0.22, dt * 0.22); apply(); } }, dispose() { env?.dispose(); } };
  return api;
}
