// The default setting: a drained backyard swimming pool. Mosaic floor that curves up into weathered
// plaster walls, a tiled waterline and coping stones, then a patio, garden and the sunset above the rim.
import * as THREE from 'three';
import * as T from '../../textures.js';
import { U, FOLD, std, lit } from '../shade.js';
import { scan, tex } from '../assets.js';
import { FLOOR_Y, FRONT, V, softBox, at, merge, tint, rng, lathe } from '../common.js';
import { POOL_LIGHT } from '../sky.js';
import { addProps } from '../props.js';
import { hose, skateboard, cooler, grill, poolLamp, smoke, moth, dryLeaves, shadeMap, markMap, signSheet, windowSheet } from './pool-props.js';

// The pool: half width, back and front, rim height, corner radius, and the radius of the curve at the foot of the wall.
const X = 19, ZB = -34, ZF = 30, RIM = 4.5, RC = 3.4, COVE = 2.1, PATIO = RIM + 0.34;
// The pool is open towards the camera: its shade is worked out for a front at ZF, but floor and walls run on to FRONT.
const SHADE = [-19, -34, 38, 44], MARK = [-13, -33, 26, 17.5], LAMPS = [[-8.7, 0.1], [8.7, 0.1]];
const f1 = (v) => v.toFixed(3), rect = (r) => `vec4(${r.map(f1).join(', ')})`;

// Sun over the wall, shade in the corners and under the table, warm pools from the string lights,
// and after dark a turquoise glow from the two lamps in the back wall.
const LIGHT = /* glsl */ `
{ vec3 S = uSunDir, gw = inverseTransformDirection(nonPerturbedNormal, viewMatrix); float t = (vWP.x + ${f1(X)}) / max(-S.x, .05), hy = vWP.y + S.y * t, zz = vWP.z + S.z * t;
  float rim = ${f1(RIM + 0.5)} + (sin(zz * .9) * .5 + .5) * .25 + smoothstep(.62, .9, sin(zz * .23 + 1.1)) * 3.4, sunK = smoothstep(-.55, .75, hy - rim);
  vec2 su = (vWP.xz - uShadeR.xy) / uShadeR.zw; vec3 sh = texture2D(tShade, vec2(su.x, 1. - su.y)).rgb * step(0., su.y) * step(su.y, 1.) * smoothstep(.2, .7, gw.y);
  sunK *= (1. - min(.86, sh.g)) * (1. - sh.r * .55); 
  // The low sun is orange and the tile is blue: straight multiplication gives grey, so the pool keeps some of its own colour.
  reflectedLight.directDiffuse *= sunK * vec3(.94, 1.03, 1.14); reflectedLight.directSpecular *= sunK;
  float c = min(min(${f1(X)} - abs(vWP.x), vWP.z - (${f1(ZB)})), ${f1(ZF)} - vWP.z), y = vWP.y - (${f1(FLOOR_Y)}), k = 1.;
  { float kf = mix(.52, 1., smoothstep(-.2, 5.5, c)); vec2 d = max(abs(vWP.xz - vec2(0., -3.1)) - vec2(4.6, 11.6), 0.); kf *= mix(.26, 1., smoothstep(0., 5.5, length(d))); k = mix(mix(.52, 1., smoothstep(0., 5., y)), kf, smoothstep(.1, .85, gw.y)) * (1. - sh.r * .72); }
  reflectedLight.indirectDiffuse *= mix(vec3(k * k, k, k), vec3(k), .5); reflectedLight.indirectSpecular *= k; reflectedLight.directDiffuse *= mix(1., k, .3); gAO = k;
  vec2 l = vec2(sin(vWP.x * .42) * .5 + .5, exp(-pow((vWP.z + 22.) / 10., 2.)) + exp(-pow((abs(vWP.x) - 14.) / 4.5, 2.)) * .7);
  reflectedLight.indirectDiffuse += material.diffuseColor * uString * (.16 + .5 * l.y) * (.75 + .25 * l.x) * k;
  for (int i = 0; i < 2; i++) { vec3 L = vec3(i == 0 ? ${f1(LAMPS[0][0])} : ${f1(LAMPS[1][0])}, ${f1(LAMPS[0][1])}, ${f1(ZB + 0.3)}), q = vWP - L; float r = length(q); vec3 qn = q / max(r, .01);
    float beam = smoothstep(-.05, .8, qn.z) * max(dot(gw, -qn), 0.) * 30. / (r * r + 9.), halo = (exp(-r * .62) * .62 + exp(-r * 1.25) * 1.3) * step(-1.5, -abs(q.z));
    reflectedLight.indirectDiffuse += material.diffuseColor * uLamp * (beam + halo) * k; } }`;
function leafTex() { const [c, g] = T.make(256), R = rng(8); for (let i = 0; i < 90; i++) { const x = 128 + (R() - 0.5) * 190, y = 128 + (R() - 0.5) * 190; if (Math.hypot(x - 128, y - 128) > 112) continue; g.save(); g.translate(x, y); g.rotate(R() * 7); const v = 90 + R() * 140; g.fillStyle = `rgb(${v * 0.62},${v},${v * 0.5})`; g.beginPath(); g.moveTo(0, -15); g.quadraticCurveTo(9, 0, 0, 15); g.quadraticCurveTo(-9, 0, 0, -15); g.fill(); g.restore(); } return T.tex(c); }
function frondTex() { const [c, g] = T.make(128, 512), R = rng(5); g.lineCap = 'round'; for (let i = 0; i < 74; i++) { const y = 500 - i * 6.5, l = 58 * Math.sin(Math.min(1, (i + 8) / 40) * 1.5) * (i > 50 ? 1 - (i - 50) / 30 : 1); for (const s of [-1, 1]) { const v = 110 + R() * 110; g.strokeStyle = `rgb(${v * 0.6},${v},${v * 0.46})`; g.lineWidth = 3.4; g.beginPath(); g.moveTo(64, y); g.quadraticCurveTo(64 + s * l * 0.55, y - 9, 64 + s * l, y - 22 - R() * 12); g.stroke(); } } g.strokeStyle = '#a8a060'; g.lineWidth = 5; g.beginPath(); g.moveTo(64, 508); g.lineTo(64, 24); g.stroke(); return T.tex(c, { aniso: 1 }); } // no sharpening at a slant: the leaflets would break up into dots

// The outline of the pool seen from above, left front to right front, with the direction pointing out of the pool.
function outline() {
  const o = [[-X, FRONT, -1, 0]], n = 8, arc = (cx, cz, a0) => { for (let i = 0; i <= n; i++) { const a = a0 + (i / n) * (Math.PI / 2); o.push([cx + Math.cos(a) * RC, cz + Math.sin(a) * RC, Math.cos(a), Math.sin(a)]); } };
  arc(-X + RC, ZB + RC, Math.PI); arc(X - RC, ZB + RC, Math.PI * 1.5); o.push([X, FRONT, 1, 0]); return o;
}
// Sweep a profile along that outline. Profile rows are [distance in from the wall, height, inward, up, v].
function sweep(rows, uv) {
  const path = outline(), P = [], N = [], T2 = [], I = []; let s = ZF - FRONT; // the pattern on the wall is counted from ZF
  path.forEach(([x, z, nx, nz], i) => { if (i) s += Math.hypot(x - path[i - 1][0], z - path[i - 1][1]); for (const [d, y, a, b, v] of rows) { P.push(x - nx * d, y, z - nz * d); N.push(-nx * a, b, -nz * a); T2.push(...uv(x, z, nx, nz, s, v, y)); } });
  const m = rows.length; for (let i = 0; i < path.length - 1; i++) for (let j = 0; j < m - 1; j++) { const a = i * m + j, b = a + m; I.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T2, 2)); g.setIndex(I); return g;
}
const worldUV = (g, k) => { const u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, p.getX(i) / k, p.getZ(i) / k); return g; };

export function createPool(scene, { quality }) {
  const poolU = { uSunDir: { value: V(-0.8, 0.6, 0.1) }, uString: { value: new THREE.Color() }, uLamp: { value: new THREE.Color() }, uShadeR: { value: new THREE.Vector4(...SHADE) }, tShade: { value: null } };
  const shared = { extraPars: 'uniform vec3 uSunDir, uString, uLamp; uniform vec4 uShadeR; uniform sampler2D tShade;', uniforms: poolU, extraLight: LIGHT };
  const group = new THREE.Group(), R = rng(3); scene.add(group);
  const add = (g, m, cast = false, recv = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = recv; group.add(o); return o; };
  tex(POOL_LIGHT.tex, { clamp: false }); tex(POOL_LIGHT.front, { clamp: true }); // so the first reflections already hold the sky
  const painted = [], metal = [], take = (o) => { painted.push(...(o.painted || [])); metal.push(...(o.metal || [])); return o; };

  /* what lies on the floor: x, z, radius, depth, turn, height for the cast shadow */
  const crate = [6.5, -26.6], duck = [-6.3, -26], chair = [12.6, -18.4], board = [-7.05, ZB + 1.08]; // the board leans on the back wall: on the open floor it lined up behind a cup in the close shots
  const CHAIRS = [[...chair, -0.75], [-13.6, 1.6, 1.9], [12.8, -5.5, -1.15]], FEET = [[0.3, 0.27], [0.21, -0.28], [-0.3, 0.27], [-0.21, -0.28]]; // each foot gets a dark spot of its own
  poolU.tShade.value = shadeMap(SHADE, [[...crate, 1.95, 1.25, 0.25, 4], [...duck, 0.75, 0.75, 0, 0, 0.5], [...chair, 1.7, 1.7, 0, 4.2], [-11.4, -18, 1.7, 1.7, 0, 0], [...board, 0.95, 0.5, 0, 0, 0.85], [-8.9, -17.6, 1.75, 1.75, 0, 0, 0.7], [-13.6, 1.6, 1.7, 1.7, 0, 0], [12.8, -5.5, 1.7, 1.7, 0, 4.2], [11.5, -29.6, 1.1, 1.1, 0, 2.2], [-11.2, -33.4, 1.4, 0.6], [6.2, -31.9, 0.7, 0.7, 0, 0.5], [9.6, 4.8, 0.8, 0.8],
    ...[[0.12, 0.15], [-0.12, 0.15], [0.12, -0.18], [-0.12, -0.18]].map(([fx, fz]) => [11.5 + (fx * Math.cos(-0.35) + fz * Math.sin(-0.35)) * 5.6, -29.6 + (fz * Math.cos(-0.35) - fx * Math.sin(-0.35)) * 5.6, 0.34, 0.34, 0, 0, 1]), // the wet floor sign's feet
    ...CHAIRS.flatMap(([x, z, a]) => FEET.map(([fx, fz]) => [x + (fx * Math.cos(a) + fz * Math.sin(a)) * 6.4, z + (fz * Math.cos(a) - fx * Math.sin(a)) * 6.4, 0.36, 0.36, 0, 0, 1]))]);

  /* floor */
  const floorU = { ...poolU, tCr: { value: tex('cracks') }, tPl: { value: tex('plaster') }, tMark: { value: markMap(MARK) } };
  const floor = lit(new THREE.MeshStandardMaterial({ ...scan('mosaic'), roughness: 1, normalScale: new THREE.Vector2(1.5, 1.5) }), { key: 'pfloor', ...shared, extraLight: `${LIGHT}\n{ reflectedLight.indirectSpecular *= 1. + pud * 2.6; }`, uniforms: floorU, extraPars: `${shared.extraPars} uniform sampler2D tCr, tPl, tMark; float pud;`,
    extraColor: /* glsl */ `{ vec2 p = vWP.xz; float gl = dot(diffuseColor.rgb, vec3(.21, .72, .07)); diffuseColor.rgb = max(mix(vec3(gl), diffuseColor.rgb, 1.42) * vec3(.80, 1.06, 1.08), .004);
      // two dark lanes ending in a T, as on every pool floor
      float ax = abs(abs(p.x) - 7.9), lane = max(step(ax, .56) * step(-28.6, p.y), step(ax, 1.75) * step(abs(p.y + 29.1), .56)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(.12, .17, .40), lane * .94);
      vec3 cr = texture2D(tCr, p * .052).rgb; diffuseColor.rgb *= mix(1., .34, smoothstep(.62, .38, cr.r)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.46, .43, .38), smoothstep(.87, .97, cr.r) * .8);
      float big = texture2D(tPl, p * .021 + .3).g, big2 = texture2D(tPl, p.yx * .009).r; diffuseColor.rgb *= mix(.70, 1.14, smoothstep(.35, .75, big)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.085, .125, .115), smoothstep(.55, .3, big2 + (big - .5) * .7) * .42);
      // silt gathers where the floor turns up into the wall
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.20, .155, .10), smoothstep(3.2, .4, min(${f1(X)} - abs(p.x), p.y - (${f1(ZB)})) + (big - .5) * 5.) * .38);
      vec2 mu = (p - ${rect(MARK)}.xy) / ${rect(MARK)}.zw; vec3 mk = texture2D(tMark, vec2(mu.x, 1. - mu.y)).rgb * step(0., mu.x) * step(mu.x, 1.) * step(0., mu.y) * step(mu.y, 1.); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.018, .02, .026), min(mk.g * .85, .7)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80, .76, .68), mk.r * (.45 + .4 * gl) * .85);
      vec2 a = p - vec2(-7.1, -24.8), b = p - vec2(9.6, 4.8), c = p - vec2(12.2, -23.6); float n = (texture2D(tPl, p * .05, 3.5).g - .55) * 6.;
      pud = max(max(smoothstep(.25, -.15, length(a * vec2(.86, .62)) - 2.7 + n), smoothstep(.25, -.15, length(b * vec2(.9, .55)) - 3. + n)), smoothstep(.25, -.15, length(c * vec2(.75, .5)) - 1.5 + n)); float damp = max(pud, .55 * smoothstep(1.3, -.1, length(a * vec2(.86, .62)) - 2.7 + n)); diffuseColor.rgb *= mix(1., .46, damp); }` });
  { const o = floor.onBeforeCompile; floor.onBeforeCompile = (s) => { o(s); s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor * .9, .035, pud);').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ float rr = length(vWP.xz - vec2(-6.3, -26.0)); vec2 rp = (vWP.xz - vec2(-6.3, -26.0)) / max(rr, .1) * sin(rr * 7. - uTime * 2.6) * exp(-rr * .7) * .03; normal = normalize(mix(normal, nonPerturbedNormal + (viewMatrix * vec4(sin(vWP.x * 3. + uTime * .6) * .006 + rp.x, 0., cos(vWP.z * 2.6 - uTime * .5) * .006 + rp.y, 0.)).xyz, pud)); }'); }; }
  { const g = new THREE.PlaneGeometry(X * 2 - COVE * 2, FRONT - ZB - COVE); g.rotateX(-Math.PI / 2); g.translate(0, FLOOR_Y, (FRONT + ZB + COVE) / 2); worldUV(g, 6.4);
    const rows = Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * (Math.PI / 2); return [COVE - Math.sin(a) * COVE, FLOOR_Y + (1 - Math.cos(a)) * COVE, Math.sin(a), Math.cos(a), a * COVE]; });
    add(merge([g, sweep(rows, (x, z, nx, nz, s, v) => [(x + nx * (v - COVE)) / 6.4, (z + nz * (v - COVE)) / 6.4])]), floor); }

  /* walls */
  const wall = lit(new THREE.MeshStandardMaterial({ ...scan('plaster'), roughness: 0.95, normalScale: new THREE.Vector2(1.6, 1.6) }), { key: 'pwall', ...shared, uniforms: { ...poolU, tMo: { value: tex('mosaic') }, tCr: { value: tex('cracks') } }, extraPars: `${shared.extraPars} uniform sampler2D tMo, tCr; float band;`,
    extraColor: /* glsl */ `{ float a = vMapUv.x * 9., y = vWP.y; float gl = dot(diffuseColor.rgb, vec3(.21, .72, .07)); diffuseColor.rgb = max(mix(vec3(gl), diffuseColor.rgb, 1.3) * vec3(.86, 1.03, 1.05), .004);
      band = step(2.9, y) * step(y, 4.25);
      // The waterline: glazed tiles of 27 by 27, each its own shade, a stepped diamond of whole cream ones in every tenth row of
      // blue. Joints and pattern come from the same grid, so they always meet, and both are drawn here and stay sharp at any size.
      vec2 tg = vec2(a, y - 2.9) / .27, ti = floor(tg), tf = fract(tg), tw = fwidth(tg) * .75 + .004, te = smoothstep(vec2(.035) - tw * .5, vec2(.035) + tw, min(tf, 1. - tf)); float joint = te.x * te.y, rn = fract(sin(dot(ti, vec2(12.9898, 78.233))) * 43758.5), rm = fract(rn * 91.7);
      float dia = step(abs(mod(ti.x, 10.) - 4.) + abs(ti.y - 2.), 2.1); vec3 mo = mix(mix(vec3(.030, .075, .235), vec3(.055, .15, .36), rn), mix(vec3(.50, .46, .37), vec3(.66, .60, .47), rn), dia); mo = mix(mo, mo * vec3(.62, .78, .74), step(.86, rm)); mo *= .86 + .3 * smoothstep(.1, .9, tf.y + (tf.x - .5) * .3); mo = mix(vec3(.20, .21, .19), mo, mix(.72, 1., smoothstep(.5, .1, max(tw.x, tw.y))) * joint);
      float cr = texture2D(tCr, vec2(a, y) * .06).r; diffuseColor.rgb *= mix(1., .4, smoothstep(.6, .4, cr)); float st = texture2D(map, vec2(a * .11, y * .012)).r;
      diffuseColor.rgb *= mix(.68, 1.08, smoothstep(.25, .6, st + (y + 5.) * .02)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.13, .17, .14), smoothstep(2.6, .2, y + 3.2) * .5 * (1. - st));
      // chalky tidemark where the water used to stand, and rust below the lamps
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.62, .66, .60), smoothstep(.35, 0., abs(y - 2.5 + (st - .5) * .5)) * .35);
      float rx = min(abs(vWP.x - (${f1(LAMPS[0][0])})), abs(vWP.x - ${f1(LAMPS[1][0])})); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.24, .11, .05), smoothstep(.42, .05, rx + (cr - .7) * .4) * smoothstep(-3.2, -.6, y) * step(y, -.5) * step(vWP.z, ${f1(ZB + 0.5)}) * .55);
      diffuseColor.rgb = mix(diffuseColor.rgb, mo * mix(.8, 1.1, st), band); }` });
  add(sweep([[0, FLOOR_Y + COVE, 1, 0, 0], [0, RIM + 0.02, 1, 0, 0]], (x, z, nx, nz, s, v, y) => [s / 9, y / 9]), wall);
  { const cell = (cx, cy, w = 3.4) => { const g = new THREE.PlaneGeometry(w, w / 2), u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, (cx + u.getX(i)) / 2, 1 - (cy + 1 - u.getY(i)) / 2); return g; };
    add(merge([at(cell(0, 0), -6.9, 1.75, ZB + 0.03), at(cell(1, 0), 6.9, 1.75, ZB + 0.03), at(cell(0, 0), -X + 0.03, 1.75, -12, 0, Math.PI / 2), at(cell(0, 1, 3.8), X - 0.03, 1.75, -14, 0, -Math.PI / 2), at(cell(1, 1, 3), 5.9, -0.95, ZB + 0.04, 0, 0, 0.03)]), std({ map: signSheet(), transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2 }, { key: 'psign', ...shared })); }

  /* coping, patio, ladder, lamps in the wall */
  { const cop = [], stone = (x, z, w, d, i) => { const g = softBox(w - 0.05, 0.5, d - 0.05, 0.1, 5), u = g.attributes.uv; for (let j = 0; j < u.count; j++) u.setXY(j, u.getX(j) * 0.9 + i * 0.31, u.getY(j) * 0.9 + i * 0.17); tint(g, new THREE.Color().setScalar(0.86 + R() * 0.24)); return at(g, x, RIM + 0.22 + R() * 0.03, z, 0, (R() - 0.5) * 0.012); }; let i = 0;
    for (let x = -X; x < X; x += 2.375) cop.push(stone(x + 1.19, ZB - 0.75, 2.375, 1.9, i++)); for (let z = ZB; z < 10; z += 2.4) for (const s of [-1, 1]) cop.push(stone(s * (X + 0.75), z + 1.2, 1.9, 2.4, i++));
    // the pool has round corners and the paving is square, so a wedge of stone fills each one
    for (const q of [-1, 1]) { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(RC, 0); for (let k = 0; k <= 10; k++) { const a = (k / 10) * (Math.PI / 2); s.lineTo(RC - Math.sin(a) * (RC - 0.16), RC - Math.cos(a) * (RC - 0.16)); } s.lineTo(0, 0); const g = new THREE.ExtrudeGeometry(s, { depth: 0.42, bevelEnabled: false }); g.rotateX(Math.PI / 2); if (q > 0) { g.applyMatrix4(new THREE.Matrix4().makeRotationY(-Math.PI / 2)); } at(g, q * X, RIM + 0.44, ZB); worldUV(g, 5.5); cop.push(tint(g, '#e9e2d6')); }
    add(merge(cop), std({ ...scan('coping'), roughness: 0.9, vertexColors: true, color: '#fff0dc', side: THREE.DoubleSide }), false); }
  add(merge([[90, 18, 0, ZB - 10.6], [26, 60, -X - 14.6, -4], [26, 60, X + 14.6, -4]].map(([w, d, x, z]) => worldUV(at(new THREE.PlaneGeometry(w, d), x, PATIO, z, -Math.PI / 2), 7))), std({ ...scan('patio'), roughness: 0.95 }));
  { const lad = []; for (const x of [-1.1, 1.1]) lad.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(x, FLOOR_Y + 2, 0.5), V(x, RIM + 1.6, 0.5), V(x, RIM + 3.1, 0.2), V(x, RIM + 3.5, -0.9), V(x, RIM + 2.7, -1.9), V(x, RIM + 0.4, -2.1)], false, 'catmullrom', 0.35), 30, 0.13, 8)); for (let y = FLOOR_Y + 2.6; y < RIM - 0.5; y += 1.7) lad.push(at(softBox(2.2, 0.12, 0.42, 0.05), 0, y, 0.5)); metal.push(tint(at(merge(lad), -12.2, 0, ZB + 0.1), '#d9dde2')); }
  const lensU = { uLens: { value: 0 } }, lampM = std({ color: '#b9d8d6', roughness: 0.12, metalness: 0.1 }, { key: 'plens', uniforms: lensU, extraPars: 'uniform float uLens;',
    // moulded glass: fine upright flutes, a bright core a little off centre, falling off to deep teal at the rim
    extraColor: `vec2 ql = vec2(abs(vWP.x) - ${f1(LAMPS[1][0])}, vWP.y - ${f1(LAMPS[1][1])}) / .63; float rl = length(ql), flute = .5 + .5 * sin(ql.x * 40.), rib = .5 + .5 * sin(rl * 26.), near = smoothstep(.12, .03, fwidth(ql.x)); diffuseColor.rgb *= mix(.8, .62 + .5 * flute, near) * mix(1., .5, smoothstep(.55, 1., rl));`,
    extraLight: `{ vec2 o = ql - vec2(-.14, .18); float core = exp(-dot(o, o) * 9.), body = smoothstep(1.05, .1, rl); reflectedLight.indirectDiffuse += uLens * (mix(vec3(.004, .045, .06), vec3(.05, .42, .47), body * body) * mix(1., .72 + .4 * flute + .16 * rib, near) + vec3(1.25, 1.5, 1.35) * core * mix(1., .8 + .4 * flute, near)); }` }), glass = []; for (const [x, y] of LAMPS) glass.push(take(poolLamp(x, y, ZB + 0.02)).glass); add(merge(glass), lampM, false, false);

  /* things on the floor */
  { const h = hose(-8.9, FLOOR_Y, -17.6, [[-10.4, -20.2], [-11, -22.3], [-10.1, -24], [-8.7, -23.6], [-8, -23.9]]); painted.push(h.rubber); metal.push(h.brass); take(skateboard(board[0], FLOOR_Y + 0.22, board[1])); take(cooler(crate[0], FLOOR_Y, crate[1], 0.25));
    metal.push(tint(at(lathe([[0, 0.05], [0.5, 0.05], [0.56, 0.09], [0.86, 0.09], [0.94, 0.02]], 26), -2.6, FLOOR_Y, -27.6), '#9aa3a6')); }
  const bbq = take(grill(6.9, PATIO, ZB - 13.4, 0.92));
  add(merge(painted), std({ vertexColors: true, roughness: 0.42 }, { key: 'ppaint' }));
  add(merge(metal), std({ vertexColors: true, metalness: 1, roughness: 0.2 }, { key: 'pmetal' }));
  group.add(dryLeaves(Math.round(quality.leaves * 0.2), FLOOR_Y, [[-5.4, -26.4, 2.6], [10.6, -31, 2.4, 1.6], [-13.5, -30, 2.6], [6.4, -17.8, 1.7], [-8.2, -20.4, 2.8], [6, -30.6, 1.8], [12, -14, 3], [0, -31.4, 1.2, 4], [-7.2, -2, 3, 0.7], [7.6, 3, 3, 0.6]]));

  /* garden: fence and tall hedge at the sides only, a low hedge in the middle, so the sunset stays open */
  { const p = []; for (let k = 0; k < 58; k++) { const x = -39 + k * 1.37; if (Math.abs(x) < 14.6) continue; const h = 6.4 + R() * 0.25; p.push(tint(at(softBox(1.32, h, 0.16, 0.03, 4.9), x, RIM + h / 2, ZB - 18.6 + R() * 0.08, 0, 0, (R() - 0.5) * 0.012), new THREE.Color().setHSL(0.06, 0.25, 0.42 + R() * 0.14))); } for (const s of [-1, 1]) for (const y of [1.6, 5]) p.push(tint(at(softBox(25.5, 0.4, 0.2, 0.04, 4.9), s * 27.1, RIM + y, ZB - 18.4), '#6b5146')); for (const s of [-1, 1]) p.push(tint(at(softBox(0.5, 7.2, 0.5, 0.06, 4.9), s * 14.4, RIM + 3.6, ZB - 18.5), '#7a5d4c')); add(merge(p), std({ ...scan('table'), roughness: 1, vertexColors: true })); }
  const vp = 'uniform float uTime;';
  { const n = quality.leaves, m = lit(new THREE.MeshStandardMaterial({ map: leafTex(), alphaTest: 0.42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.8, color: '#7d9c66' }), { key: 'leaf', translucent: 0.25, vertPars: vp, extraVert: 'transformed.xz += vec2(sin(uTime * 1.1 + instanceMatrix[3].x * .7), cos(uTime * .9 + instanceMatrix[3].x)) * .05 * uv.y;' }), b = new THREE.InstancedMesh(new THREE.PlaneGeometry(2.6, 2.6), m, n), O = new THREE.Object3D(), c = new THREE.Color();
    for (let k = 0; k < n; k++) { const low = k % 5 < 2, x = low ? (R() - 0.5) * 30 : (R() < 0.5 ? -1 : 1) * (13.5 + R() * 25), t = R(), top = low ? 0.75 + 0.35 * Math.sin(x * 0.9) : 2.6 + 1.9 * Math.sin(x * 0.31) + 1.2 * Math.sin(x * 0.83 + 1); O.position.set(x, RIM + (low ? 0.5 : 0.8) + t * (low ? top : 2 + top), ZB - 16.8 + R() * 2.4 * (1 - t * 0.6)); O.rotation.set((R() - 0.5) * 1.2, R() * 6.3, R() * 6.3); O.scale.setScalar((0.7 + R() * 0.8) * (low ? 0.62 : 1)); O.updateMatrix(); b.setMatrixAt(k, O.matrix); b.setColorAt(k, c.setHSL(0.24 + R() * 0.1, 0.36, 0.3 + t * 0.42)); } b.frustumCulled = false; group.add(b); }

  /* palms: two tall ones near the pool, the rest far off as silhouettes against the glow, and one fallen frond */
  { const fm = lit(new THREE.MeshStandardMaterial({ map: frondTex(), alphaTest: 0.4, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.7, color: '#7c9a62' }), { key: 'frond', translucent: 0.3, vertPars: vp, // seen too small or too flat to tell the leaflets apart, a frond is one soft shape
      extraColor: 'diffuseColor.a = mix(diffuseColor.a, texture2D(map, vMapUv, 2.6).a, smoothstep(.07, .2, fwidth(vMapUv.y) * 74.));', extraVert: 'transformed.y += sin(uTime * 1.3 + instanceMatrix[3].x + position.z) * .12 * uv.y * uv.y; transformed.x += sin(uTime * .8 + instanceMatrix[3].z) * .16 * uv.y;' }), g = new THREE.PlaneGeometry(2.7, 9, 2, 9); g.translate(0, 4.5, 0); g.rotateX(Math.PI / 2); { const p = g.attributes.position; for (let j = 0; j < p.count; j++) { const z = p.getZ(j) / 9; p.setY(j, 1.9 * Math.sin(z * 2.1) - 4.6 * z * z - Math.abs(p.getX(j)) * 0.35); } g.computeVertexNormals(); }
    const spots = [[-15.5, ZB - 9, 15, 1.1, RIM], [18.8, ZB - 12, 17, 1.15, RIM], [25, ZB - 7, 14, 1, RIM], [-24, ZB - 14, 18, 1.2, RIM], [-31, -14, 16, 1.2, RIM], [31, -20, 18, 1.2, RIM], [-7.4, -68, 8.9, 0.42, 0, 1], [-11.6, -74, 10.2, 0.5, 0, 1], [13.2, -74, 10, 0.46, 0, 1], [19, -70, 10.6, 0.5, 0, 1], [-21, -80, 10.4, 0.55, 0, 1]], n = 15, b = new THREE.InstancedMesh(g, fm, spots.length * n + 1), O = new THREE.Object3D(), tr = []; O.rotation.order = 'YXZ'; let k = 0;
    for (const [x, z, h, s, y0, far] of spots) { const lean = (R() - 0.5) * 3 * s, a = V(x, y0, z), m = V(x + lean * 0.3, y0 + h * 0.5, z), e = V(x + lean, y0 + h, z), tg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, m, e]), 14, 0.4 * s, 7); tr.push(tint(tg, far ? '#3c2f38' : '#7a6250')); for (let q = 0; q < n; q++) { O.position.copy(e); O.rotation.set((q % 3 - 0.7) * -0.42, (q / n) * 6.283 + R() * 0.4, 0); O.scale.setScalar(s * (0.85 + R() * 0.3)); O.updateMatrix(); b.setMatrixAt(k, O.matrix); b.setColorAt(k++, new THREE.Color(far ? '#4d4a55' : '#fff')); } }
    O.position.set(10.2, FLOOR_Y + 0.26, -31.6); O.rotation.set(0, 1.1, 0); O.scale.set(0.62, 0.07, 0.62); /* flat on the floor, its tip not sunk into it */ O.updateMatrix(); b.setMatrixAt(k, O.matrix); b.setColorAt(k, new THREE.Color('#e0a060')); b.frustumCulled = false; group.add(b, new THREE.Mesh(merge(tr), std({ ...scan('table'), vertexColors: true, roughness: 1 }))); }

  /* the neighbourhood below: houses with somebody home, and two lines of trees */
  const win = new THREE.MeshBasicMaterial({ map: windowSheet() });
  // The windows stand in the same haze as their walls; a lit one shines through most of it after dark. Without it the lit ones jumped out of a pale
  // house and the dark ones were black.
  win.userData.fold = true; win.customProgramCacheKey = () => 'window'; win.onBeforeCompile = (s) => { Object.assign(s.uniforms, { uHdr: U.uHdr, uHaze: U.uHaze, uHazeK: U.uHazeK, uNite: U.uNite }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vFar;').replace('#include <project_vertex>', '#include <project_vertex>\nvFar = length(mvPosition.xyz);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vFar; uniform vec3 uHaze; uniform vec4 uHazeK; uniform float uNite; ${FOLD}`).replace('#include <tonemapping_fragment>', 'float hz = smoothstep(uHazeK.x, uHazeK.y, vFar) * uHazeK.w * (1. - .7 * uNite * step(.5, vColor.r)); gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, hz); if (uHdr > .5) gl_FragColor.a *= 2. - 1.4 * hz; gl_FragColor.rgb = sFold(gl_FragColor.rgb);\n#include <tonemapping_fragment>'); };
  { const walls = [], glow = [], roof = []; for (const [x, z, W, H, y0, d] of [[-29, ZB - 34, 17, 12, RIM, 8], [32, ZB - 33, 16, 11.5, RIM, 8], [12.2, -80, 9.4, 6.4, 2.3, 7], [-21.5, -84, 9, 6.4, 1.6, 7], [0.5, -92, 10, 6.8, 1.2, 7]]) { walls.push(at(softBox(W, H, d, 0.05, 9), x, y0 + H / 2, z)); const s = new THREE.Shape(); s.moveTo(-W / 2 - 0.8, 0); s.lineTo(0, W * 0.3); s.lineTo(W / 2 + 0.8, 0); s.lineTo(W / 2 + 0.5, -0.35); s.lineTo(-W / 2 - 0.5, -0.35); roof.push(at(new THREE.ExtrudeGeometry(s, { depth: d + 1.4, bevelEnabled: false }), x, y0 + H, z - d / 2 - 0.7), at(softBox(1, 2.4, 1, 0.05), x + W * 0.27, y0 + H + W * 0.17, z)); const big = H > 10, ww = big ? 2.1 : 1.35, wh = big ? 2.7 : 1.75; for (let q = -1; q <= 1; q++) for (const y of big ? [4.8, 9.4] : [H - 1.45]) { const attic = z < -90, i = Math.floor(R() * 4), on = R() > 0.24 || !big; if (attic ? q : x < -20 && !big && q < 1) continue; /* a nearer roof cut across these: a window is whole or not there. The house at the back has one light, under its roof */ const g = attic ? new THREE.PlaneGeometry(1.25, 1.5) : new THREE.PlaneGeometry(ww, wh), u = g.attributes.uv; for (let j = 0; j < 4; j++) u.setX(j, (i + u.getX(j)) / 4); glow.push(tint(at(g, x + q * W * 0.3, attic ? y0 + H + 0.95 : y0 + y, z + d / 2 + (attic ? 0.76 : 0.06)), on ? '#ffffff' : '#2a3050')); } }
    win.vertexColors = true; add(merge(walls), std({ ...scan('plaster'), color: '#9d8890', roughness: 1 }), false, false); add(merge(roof), std({ color: '#57404c', roughness: 1 }), false, false); add(merge(glow), win, false, false);
    const trees = [[-86, 5.7, 1.3, '#3f4c44'], [-103, 6.9, 1.7, '#4d5058']].map(([z, y, a, c], q) => { const n = 220, w = 190, P = [], N = [], I = []; for (let i = 0; i <= n; i++) { const x = -w / 2 + (i / n) * w, h = y + a * (Math.sin(x * 0.21 + q * 2) * 0.5 + Math.abs(Math.sin(x * 0.63 + q)) * 0.6 + Math.abs(Math.sin(x * 1.9)) * 0.22) + R() * 0.16; P.push(x, -6, z, x, h, z); N.push(0, 0.3, 1, 0, 0.8, 0.6); if (i < n) { const k = i * 2; I.push(k, k + 2, k + 1, k + 2, k + 3, k + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((n + 1) * 4), 2)); g.setIndex(I); return tint(g, c); }); add(merge(trees), std({ vertexColors: true, roughness: 1 }, { key: 'trees' }), false, false); }

  /* string lights: one run low over the back wall, one high behind the cup, one down each side */
  const bulbs = [], wires = [], posts = []; for (const [a, b, sag, n] of [[V(-18.8, 10.4, -31), V(18.8, 10.4, -31), 3, 21], [V(-18.6, 14.5, -20), V(18.6, 14.5, -20), 3.1, 15], [V(-18.6, 14.5, -20), V(-17.5, 12.5, 16), 3.2, 11], [V(18.6, 14.5, -20), V(17.5, 12.5, 16), 3.2, 11]]) { const pts = []; for (let k = 0; k <= 36; k++) { const q = k / 36, p = a.clone().lerp(b, q); p.y -= Math.sin(q * Math.PI) * sag; pts.push(p); } const c = new THREE.CatmullRomCurve3(pts); wires.push(new THREE.TubeGeometry(c, 60, 0.035, 5)); for (let k = 1; k <= n; k++) bulbs.push(c.getPointAt(k / (n + 1)).add(V(0, -0.36, 0))); }
  for (const p of [V(-19.4, 14.7, -20), V(19.4, 14.7, -20), V(-19.4, 10.6, -31.2), V(19.4, 10.6, -31.2)]) posts.push(at(new THREE.CylinderGeometry(0.13, 0.17, p.y - RIM, 10), p.x, (p.y + RIM) / 2, p.z)); add(merge([...wires, ...posts]), std({ color: '#1a1a26', roughness: 0.7 }), false);
  const bug = moth(bulbs[6]), fumes = smoke(bbq.mouth, quality.fx < 0.5 ? 9 : 17); group.add(bug.mesh, fumes);

  // Everything here stands outside the sun's shadow map; its shadow is painted on the floor instead.
  const props = addProps(group, 'pool', [
    ...CHAIRS.map(([x, z, a]) => ['plastic_monobloc_chair_01', x, FLOOR_Y, z, a, 6.4]), 
    ['boombox', crate[0], FLOOR_Y + 2.1, crate[1], -0.32, 6.4], ['rubber_duck_toy', duck[0], FLOOR_Y - 0.16, duck[1], 0.6, 7.4], ['rubber_duck_toy', 9.6, FLOOR_Y - 0.12, 4.8, -0.6, 7],
    ['lifebuoy', X - 0.5, FLOOR_Y + 5.6, -22, 0, 6, { ry: -Math.PI / 2 }], ['WetFloorSign_01', 11.5, FLOOR_Y, -29.6, -0.35, 5.6], ['potted_plant_04', -13.4, PATIO, ZB - 4.4, 0, 6.4], ['football', 6.2, FLOOR_Y, -31.9, 0.4, 6.6],
  ].map((p) => { p[6] = { ...p[6], cast: false }; return p; }));
  // The boombox thumps with the music and the duck turns on its puddle.
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = V(), S = V(), warm = new THREE.Color('#ff9d4d'), aqua = new THREE.Color('#5fe3ee'), pane = new THREE.Color('#ffd0a0'); let kick = 0, posed = -1, show = 0;
  const pose = (name, i, x, y, z, rx, ry, rz, sx, sy) => { const list = props.nodes[name]; if (!list) return; M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S.set(sx, sy, sx)); for (const m of list) { m.setMatrixAt(i, M); m.instanceMatrix.needsUpdate = true; } };
  return {
    group, bulbs, light: POOL_LIGHT, felt: '#143aa6', envFloor: '#4f9aa8', bounce: { cR: '#7a262a', cW: '#cdbfa4', cT: '#6e4a30', cF: '#1c44b4', cP: '#c08a55' }, skyline: [10.4, -51], ready: props.ready,
    // `extra` is optional: { beat: 0..1, calm: true to hold everything still }.
    step(dt, time, sky, bulbK, extra) {
      const calm = !!extra?.calm, beat = calm ? 0 : extra?.beat || 0; kick = Math.max(beat, kick - dt * 6, 0);
      poolU.uSunDir.value.copy(sky.dir); poolU.uString.value.copy(warm).multiplyScalar(0.55 * bulbK); const lamp = Math.max(0, Math.min(1, (sky.tod - 1.1) / 0.9)); show += ((extra?.win ? 1 : 0) - show) * (calm ? 1 : 1 - Math.exp(-dt * 4)); /* they step back while somebody is celebrating */ poolU.uLamp.value.copy(aqua).multiplyScalar(lamp * 1.15 * (1 - 0.3 * show)); lensU.uLens.value = 0.03 + lamp * 1.5 * (1 - 0.45 * show);
      win.color.copy(pane).multiplyScalar(0.62 + sky.night * 1.5); bug.step(time, sky.night, calm); fumes.material.uniforms.k.value = 0.32 - sky.night * 0.14;
      if (props.nodes.boombox && Math.abs(kick - posed) > 0.004) { posed = kick; pose('boombox', 0, crate[0], FLOOR_Y + 2.1 + kick * 0.06, crate[1], 0, -0.32, kick * 0.012, 6.4 * (1 + kick * 0.035), 6.4 * (1 + kick * 0.06)); }
      const t = calm ? 0 : time; pose('rubber_duck_toy', 0, duck[0] + Math.sin(t * 0.23) * 0.35, FLOOR_Y - 0.16 + Math.sin(t * 1.3) * 0.03, duck[1] + Math.cos(t * 0.19) * 0.25, Math.sin(t * 1.1) * 0.03, 0.6 + Math.sin(t * 0.17) * 0.9, Math.sin(t * 1.4) * 0.035, 7.4, 7.4);
    },
    dispose() { for (const u of [poolU.tShade, floorU.tMark]) { u.value?.dispose(); u.value = null; } for (const o of group.children) if (o.material?.map && !o.material.map.name) o.material.map.dispose(); },
  };
}
