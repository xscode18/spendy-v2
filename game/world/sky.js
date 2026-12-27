// Sun, sky, fill light, reflections and the slow drift from golden hour to night.
import * as THREE from 'three';
import { U, gradeU } from './shade.js';
import { tex } from './assets.js';
import { clamp, lerp, V } from './common.js';

const C = (h) => new THREE.Color(h);
// Each theme can replace any of these. Four beats: golden, low sun, dusk, night.
export const POOL_LIGHT = {
  sun: [['#ffd29a', 6.6], ['#ffb677', 5.8], ['#ff9d84', 3.2], ['#9db2ff', 1.7]], sky: [['#86a6ff', 0.52], ['#7c98f6', 0.54], ['#6c80ea', 0.68], ['#5a70dc', 0.72]], ground: ['#7f9296', '#75828e', '#50588a', '#343c78'],
  env: [0.42, 0.4, 0.38, 0.36], bulb: [0.3, 0.55, 1.0, 1.4], expose: [1.06, 1.1, 1.2, 1.3], rim: [['#ff9a70', 1.0], ['#ff8570', 1.0], ['#c77dc8', 0.8], ['#7d8cff', 0.8]],
  dir: [[-0.8, 0.6, 0.16], [-0.86, 0.5, 0.08], [-0.88, 0.46, 0.04], [-0.6, 0.76, 0.3]], haze: ['#f6b79a', '#e0958e', '#6a5a96', '#1f2658'], skyK: [1.0, 0.86, 0.42, 0.13], zenith: ['#5d86d6', '#4a62b8', '#28347e', '#0b1238'], tex: 'sky', yaw: 0.27,
};
export function createSky(scene, renderer) {
  const sun = new THREE.DirectionalLight('#fff', 3), hemi = new THREE.HemisphereLight('#fff', '#fff', 1), rim = new THREE.DirectionalLight('#fff', 1); scene.add(sun, sun.target, hemi, rim, rim.target);
  sun.target.position.set(0, 0, -2.5); sun.castShadow = true; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.035; sun.shadow.radius = 2.2; Object.assign(sun.shadow.camera, { left: -11.5, right: 11.5, top: 10.5, bottom: -9.5, near: 4, far: 44 });
  rim.position.set(9, 6, -14); rim.target.position.set(0, 1, -2);
  const u = { map: { value: null }, zen: { value: C('#5d86d6') }, haze: { value: C('#f2a58c') }, k: { value: 1 }, yaw: { value: 0.27 }, night: { value: 0 }, time: U.uTime };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(110, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: u, vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 d; uniform sampler2D map; uniform vec3 zen, haze; uniform float k, yaw, night, time; float h(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main(){ vec3 n = normalize(d); float el = asin(clamp(n.y, -1., 1.)) / 1.5707963; vec2 q = vec2(fract(atan(n.x, -n.z) / 6.2831853 + .5 + yaw), clamp(1. - (1. - el) / 1.039, 0.02, .998));
        vec3 c = textureGrad(map, q, vec2(dFdx(n.x) * .16, 0.), vec2(0., dFdy(el))).rgb; float l = dot(c, vec3(.2126, .7152, .0722)); c = mix(vec3(l), c, 1.55) * 1.25; c = max(c, 0.);
        c = mix(c, c * .35 + zen * .8, smoothstep(.12, .85, el) * .75); c = mix(c, haze * .85, smoothstep(.10, -.02, el) * .8); c = mix(c * k, zen * (.35 + .5 * l) + haze * .55 * smoothstep(.4, 0., el), night);
        vec3 g = floor(n * 190.); float s = h(g); vec3 f = fract(n * 190.) - .5; c += vec3(.9, .95, 1.1) * step(.9972, s) * smoothstep(.32, .0, length(f)) * night * smoothstep(.05, .35, el) * (.7 + .5 * sin(time * 2. + s * 900.)) * 1.6;
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); dome.renderOrder = -10; dome.frustumCulled = false; scene.add(dome);
  let env = null, L = POOL_LIGHT, tod = 0, wanted = 0, ambient = 1; const A = C('#fff'), B = C('#fff'), pick = (list, i, k, out) => { A.set(list[i]); B.set(list[i + 1]); return out.copy(A).lerp(B, k); };
  function bakeEnv(extra) {
    const e = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer), box = (x, y, z, w, h, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: C(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); e.add(m); };
    const old = dome.parent, n = u.night.value, kk = u.k.value; u.night.value = 0; u.k.value = 1; const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; e.add(dome);
    const g = new THREE.Mesh(new THREE.SphereGeometry(60, 24, 12, 0, Math.PI * 2, Math.PI * 0.53, Math.PI * 0.47), new THREE.MeshBasicMaterial({ color: C(extra?.floor || '#5f8f96').multiplyScalar(0.55), side: THREE.BackSide })); e.add(g);
    // Shapes worth reflecting: a low sun, a big soft overhead and two runs of string lights.
    box(-34, 15, 5, 7, 7, '#ffc98a', 26); box(-6, 34, 12, 20, 12, '#fff2e2', 3.4); box(22, 13, 20, 4, 16, '#cfe0ff', 2.6); for (let i = 0; i < 13; i++) { box(-24 + i * 4, 17 - Math.sin((i / 12) * Math.PI) * 5, -22, 0.9, 0.9, '#ffcf8a', 34); box(-24 + i * 4, 15 - Math.sin((i / 12) * Math.PI) * 4, 24, 0.9, 0.9, '#ffcf8a', 34); }
    const rt = pm.fromScene(e, 0.012, 0.1, 200); env?.dispose(); env = rt; scene.environment = rt.texture; old.add(dome); u.night.value = n; u.k.value = kk; renderer.toneMapping = tm; pm.dispose(); e.traverse((o) => { if (o !== dome && o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
  }
  function apply() {
    const x = clamp(tod, 0, 2.999), i = Math.floor(x), k = x - i, s = (a) => lerp(a[i], a[i + 1], k), two = (a, o) => { pick([a[0][0], a[1][0], a[2][0], a[3][0]], i, k, o.color); o.intensity = lerp(a[i][1], a[i + 1][1], k); };
    two(L.sun, sun); two(L.sky, hemi); two(L.rim, rim); pick(L.ground, i, k, hemi.groundColor); sun.intensity *= ambient; hemi.intensity *= 0.25 + 0.75 * ambient; const d = V(s(L.dir.map((q) => q[0])), s(L.dir.map((q) => q[1])), s(L.dir.map((q) => q[2]))).normalize(); sun.position.copy(sun.target.position).addScaledVector(d, 24);
    scene.environmentIntensity = s(L.env) * (0.3 + 0.7 * ambient); pick(L.haze, i, k, U.uHaze.value); u.haze.value.copy(U.uHaze.value); pick(L.zenith, i, k, u.zen.value); u.k.value = s(L.skyK); u.night.value = clamp((x - 1.4) / 1.4); gradeU.uExpose.value = s(L.expose); api.bulbK = s(L.bulb); api.dir.copy(d); api.night = clamp((x - 1) / 1.8);
  }
  const api = { sun, hemi, rim, dome, dir: V(0, 1, 0), bulbK: 1, night: 0, bakeEnv, get tod() { return tod; },
    theme(l) { L = { ...POOL_LIGHT, ...l }; u.map.value = tex(L.tex, { clamp: false }); u.yaw.value = L.yaw; apply(); }, time(v, now) { wanted = v; if (now) { tod = v; apply(); } }, dim(v) { ambient = v; apply(); },
    step(dt) { if (Math.abs(wanted - tod) > 0.002) { tod += clamp(wanted - tod, -dt * 0.22, dt * 0.22); apply(); } }, dispose() { env?.dispose(); } };
  return api;
}
