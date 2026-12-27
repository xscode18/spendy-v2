// The stair board and its 35 tiles. Treads are oak with a rounded nose, risers are painted boards
// with paint flaking to bare timber, tiles are one instanced mesh reading from a painted atlas.
import * as THREE from 'three';
import { TILES, COUNT, WIN } from '../board.js';
import * as T from '../textures.js';
import { std, lit } from './shade.js';
import { scan, tex } from './assets.js';
import { cull, crease } from './shapes.js';
import { castBy } from './shadow.js';
import { PX, PZ, RISE, TH, SHELF_Y, SHELF_Z, STAIR_W, V, softBox, merge, tint, at, roundedShape, planarUV, tilePos, clamp, rng } from './common.js';

// Paint that wears through at the edges. uv is in world units, so wear lines up with real size.
export function paintMat(o = {}, wearPars = {}) {
  const m = new THREE.MeshStandardMaterial({ ...scan('paint'), vertexColors: true, roughness: 0.62, normalScale: new THREE.Vector2(0.7, 0.7), ...o });
  return lit(m, { key: 'paint', extraPars: 'varying vec2 vEdge;', vertPars: 'attribute vec2 edge; varying vec2 vEdge;', extraVert: 'vEdge = edge;',
    // the usual colour multiply is replaced: only the painted part takes the paint colour
    extraColor: `{ vec4 pt = texture2D(map, vMapUv); vec2 e = min(vEdge, 1. - vEdge); float near = 1. - smoothstep(.0, ${(wearPars.width || 0.16).toFixed(3)}, min(e.x * 3., e.y)); float keep = clamp(pt.a + mix(.72, -.12, near), 0., 1.); vec3 pc = pow(max(pt.rgb, 0.), vec3(1.)); float lm = dot(pc, vec3(.333)); vec3 painted = vColor * mix(.82, 1.12, clamp(lm * 1.05, 0., 1.)); vec3 timber = mix(vec3(.50, .29, .15), pc * vec3(.95, .78, .6), .55) * .9; diffuseColor.rgb = mix(timber, painted, sStep(.35, .75, keep)); ${wearPars.extra || ''} }` });
}
function withEdge(g, w, h) { const p = g.attributes.position, a = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { a[i * 2] = clamp(p.getX(i) / w + 0.5); a[i * 2 + 1] = clamp(p.getY(i) / h + 0.5); } g.setAttribute('edge', new THREE.BufferAttribute(a, 2)); return g; }
function mergeEdge(list) { const g = merge(list), a = new Float32Array(g.attributes.position.count * 2); let o = 0; for (const p of list) { a.set(p.attributes.edge.array, o); o += p.attributes.edge.array.length; } g.setAttribute('edge', new THREE.BufferAttribute(a, 2)); return g; }

const SCREWS = [[0, -3.12, 0.3], [0, -3.1, 0.74], [0, 3.13, 0.7], [1, 3.08, 0.28], [1, -3.14, 0.66], [2, 3.12, 0.72], [3, -3.1, 0.26], [3, -3.05, 0.7], [3, 3.12, 0.34], [5, 3.1, 0.68], [5, -3.13, 0.4], [6, 3.06, 0.3], [6, 3.14, 0.74], [7, -3.1, 0.6]]; // riser, x, height
// Every bulb on a riser sits in a dark ring of its own shade, with a short shadow below it.
const BULBS = `{ vec2 q = vec2(mod(vWP.x + 3.315, .51) - .255, mod(vWP.y + .36, .45) - .225); float a = length(q), b = length(q - vec2(.022, -.05)); float on = step(abs(vWP.x), 3.2); gRise = 1.;
  diffuseColor.rgb *= 1. - on * max(.72 * smoothstep(.105, .07, a), .5 * smoothstep(.13, .05, b)); }`;
// Snow or sand that has settled on wood: deepest at the ends of a tread and in the corner under the next riser.
export const GRAIN = 'float cHash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); } float cGrain(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(cHash(i), cHash(i + vec2(1., 0.)), f.x), mix(cHash(i + vec2(0., 1.)), cHash(i + 1.), f.x), f.y); }';
// Snow breaks up at its edge, melts into a dark wet line where it meets the wood, and has a crust with hollows that takes the light from the left.
const SNOW = `if (uCovC.b > uCovC.r) { vec2 sq = vWP.xz; float s1 = cGrain(sq * 2.3 + 3.), s2 = cGrain(sq * 6.1), s0 = s1 * .62 + s2 * .38; amt += (cGrain(sq * 1.15 + 9.) - .5) * .42 + (s0 - .5) * .34; }`,
  CRUST = `if (uCovC.b > uCovC.r) { vec2 sq = vWP.xz, so = sq + vec2(-.05, .03); float s0 = cGrain(sq * 5.3 + 3.) * .5 + cGrain(sq * 12.7) * .5, s3 = cGrain(so * 5.3 + 3.) * .5 + cGrain(so * 12.7) * .5, rl = clamp((s0 - s3) * 1.5 + .5, 0., 1.), body = smoothstep(.5, .8, amt);
      diffuseColor.rgb *= 1. - .72 * smoothstep(.22, .44, amt) * (1. - smoothstep(.52, .64, amt)) * (1. - cov * .8); diffuseColor.rgb *= mix(vec3(1.), mix(vec3(.80, .87, 1.02), vec3(1.10, 1.08, 1.04), rl) * mix(.93, 1.05, s0) * mix(.84, 1.14, crumb * .4 + grit * .6), cov * mix(.6, 1., body));
      vec2 sc = floor(sq * 24.); vec3 sv = normalize(cameraPosition - vWP); float gl = step(.985, cHash(sc)) * step(length(fract(sq * 24.) - .5), .42) * pow(.5 + .5 * sin(cHash(sc + 7.) * 40. + dot(sv, vec3(31., 17., 23.))), 6.); diffuseColor.rgb += vec3(1.5, 1.6, 1.8) * gl * body * fine; }`;
export const COVER = (kind) => `cov = 0.; if (uCovK.${kind} > 0.) { vec3 c1 = texture2D(map, vWP.xz * .31, 3.).rgb; float rough1 = dot(c1, vec3(.33)) * 1.6, w1 = .5 + .5 * sin(vWP.x * 3.1 + sin(vWP.z * 2.3) * 1.7), w2 = .5 + .5 * sin(vWP.z * 4.3 + vWP.x * 1.7);
  ${kind === 'x' ? 'float back = fract((.625 - vWP.z) / 1.25), dz = smoothstep(.72, 1., back) * .75 + smoothstep(.10, .0, back) * .42, dx = smoothstep(2.5, 3.25, abs(vWP.x));' : 'float dx = smoothstep(3.0, 4.3, abs(vWP.x)), dz = smoothstep(6.6, 8.8, vWP.z) * .8 + smoothstep(-9.8, -12., vWP.z);'}
  float amt = max(dx, dz * (.55 + .45 * w1)) * uCovK.${kind} + (w1 * w2 - .35) * .34 + (rough1 - .5) * .42; ${SNOW} ${kind === 'x' ? 'amt *= smoothstep(.25, .7, vNo.y);' : 'amt *= step(-.04, vWP.y);'} cov = sStep(.52, .66, amt); vec2 sp = vWP.xz * 30.; float fine = 1. - smoothstep(.17, .4, max(fwidth(sp.x), fwidth(sp.y))), sg = mix(.5, cGrain(sp) * .65 + cGrain(sp * .43 + 7.3) * .35, fine), crumb = mix(.5, cGrain(mat2(.8, .6, -.6, .8) * sp * .62 + 3.1), 1. - smoothstep(.45, .9, fwidth(sp.x) * .62 + fwidth(sp.y) * .2)), grit = clamp((mix(.5, cGrain(mat2(.6, -.8, .8, .6) * sp * 1.2 + 9.4), 1. - smoothstep(.5, .95, max(fwidth(sp.x), fwidth(sp.y)) * 1.2)) - .5) * 1.5 + .5, 0., 1.); /* coarse enough to be seen from the board view */
  // Loose grains thin out towards bare wood. Once a grain is smaller than two pixels only their average is left, so nothing crawls.
  cov = max(sStep(.50, .72, amt + (sg - .5) * .30), smoothstep(.22, .56, amt) * mix(.34, .62 * smoothstep(.44, .66, sg), fine)); if (uCovC.b > uCovC.r) cov = max(sStep(.47, .55, amt), smoothstep(.34, .5, amt) * .4 * smoothstep(.45, .6, sg)); float hold = .94, tone = .82 + .3 * smoothstep(.55, .95, amt); if (uCovC.r > uCovC.b) {
    // Sand lies in the grain and in patches the wind has left, longer than they are wide; the ridges of the wood stay bare.
    vec2 sq = vWP.xz; float k1 = cGrain(mat2(.96, .28, -.28, .96) * sq * vec2(1.3, 2.6) + 5.), k2 = cGrain(mat2(.8, -.6, .6, .8) * sq * 5.3 + 2.), gr = grit * .72 + crumb * .28, wood = dot(diffuseColor.rgb, vec3(.33)), ridge = smoothstep(.10, .34, wood + (k2 - .5) * .1), pa = k1 * .58 + k2 * .42;
    cov = smoothstep(.22, .80, amt * .74 + (pa - .5) * .95 + (gr - .5) * .62) * mix(1., .66, ridge) * smoothstep(.1, .45, amt); hold = .86; tone = (.76 + .3 * smoothstep(.4, .9, amt)) * mix(.52, 1.34, gr); }
  diffuseColor.rgb = mix(diffuseColor.rgb, uCovC * tone, cov * hold); ${CRUST} }`;

export function createStairs(scene, theme) {
  const group = new THREE.Group(); scene.add(group); const add = (g, m, cast = true, bake = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; o.userData.bake = bake; group.add(o); return o; };
  const NOSE = 0.09, OUT = 0.05, R = rng(4), wood = [], paint = [], rises = [];
  // Every board is cut from another part of the plank: a place of its own in the scan, and half of them turned round.
  const cut = rng(71), shift = (g) => { const u = g.attributes.uv, x = cut() * 7, y = cut() * 7, k = cut() < 0.5 ? -1 : 1; for (let j = 0; j < u.count; j++) u.setXY(j, u.getX(j) * k + x, u.getY(j) + y); return g; };
  for (let r = 0; r < 8; r++) {
    const top = r < 7 ? (r + 1) * RISE : SHELF_Y, prev = r < 7 ? r * RISE : 7 * RISE, d = r < 7 ? PZ : 1.5, zc = r < 7 ? -r * PZ : SHELF_Z + 0.02, zf = zc + d / 2;
    // The seventh tread runs on under the shelf's riser. It used to stop a hand short, and the bulbs on that riser lit nothing.
    const ext = r === 6 ? 0.155 : 0; wood.push(shift(at(softBox(STAIR_W + 0.1, NOSE, d + OUT + ext, 0.032, 2.6), 0, top - NOSE / 2, zc + (OUT - ext) / 2), r));
    const h = top - prev - NOSE; paint.push(at(shift(tint(withEdge(softBox(STAIR_W, h, 0.12, 0.012, 2.4, 1), STAIR_W, h), r % 2 ? '#cdbfa4' : '#8a2a2f'), r + 0.3), 0, prev + h / 2, zf - 0.06)); rises.push({ z: zf, y0: prev, y1: top - NOSE });
    // cheeks: solid sides, stepped like the treads
    for (const s of [-1, 1]) wood.push(shift(at(softBox(0.14, top - NOSE, d - 0.02 + ext, 0.02, 2.6, 1), s * (STAIR_W / 2 - 0.08), (top - NOSE) / 2, zc - ext / 2), r + s * 3));
  }
  wood.push(at(softBox(STAIR_W, SHELF_Y - 0.1, 0.1, 0.02, 2.6, 1), 0, SHELF_Y / 2 - 0.05, SHELF_Z - 0.68));
  const unseen = (c, n) => !(n.y < -0.9 || (n.z < -0.9 && c.z < 8)); // undersides and backs of boards
  const oak = lit(new THREE.MeshStandardMaterial({ ...scan('oak'), roughness: 0.86, normalScale: new THREE.Vector2(1.6, 1.6), color: '#f6e6c8' }), { key: 'oak', extraPars: `varying vec3 vNo; float wetO, cov; ${GRAIN}`, vertPars: 'varying vec3 vNo;', extraVert: 'vNo = normal;',
    // the varnish is gone where cups and hands land: pale along the nose, dark in the grain, a few old rings
    extraColor: `{ vec3 t = diffuseColor.rgb; float g = dot(t, vec3(.33)), nose = smoothstep(.12, .5, vNo.z) * (1. - smoothstep(.85, 1., vNo.z)), big = .5 + .5 * sin(vWP.x * 1.3 + sin(vWP.z * 2.1) * 1.7) * sin(vWP.x * .47 + vWP.z * 1.9);
      t *= mix(.86, 1.1, big); t = mix(t, t * vec3(.70, .60, .52), smoothstep(.34, .16, g) * .55); t = mix(t, vec3(.86, .66, .43) * (.7 + g), nose * (.35 + .4 * big)); wetO = 0.;
      vec2 cl = vec2(floor(vWP.x / 1.9), floor((.625 - vWP.z) / 1.25)), h = fract(sin(vec2(dot(cl, vec2(12.9, 78.2)), dot(cl, vec2(39.3, 11.1)))) * 43758.5); vec2 q = vec2(vWP.x - (cl.x + .25 + h.x * .5) * 1.9, .625 - vWP.z - (cl.y + .3 + h.y * .5) * 1.25); float d = abs(length(q) - .29), ring = smoothstep(.022, .008, d) * smoothstep(-.7, .4, sin(atan(q.y, q.x) + h.x * 6.)) * step(.8, h.y) * step(.8, vNo.y); t *= 1. - ring * .42; diffuseColor.rgb = mix(vec3(dot(t, vec3(.3, .55, .15))), t, .6) * vec3(1.02, 1., .93); ${COVER('x')} diffuseColor.rgb *= mix(vec3(1.), vec3(.52, .66, 1.05), uNite); }`,
    // after dark the top tread takes the light of the row of bulbs on its own edge, so the name does not stand in the dark
    extraLight: `if (uNite > 0. && vWP.y > ${(SHELF_Y - 0.05).toFixed(2)}) reflectedLight.indirectDiffuse += material.diffuseColor * vec3(1.35, .74, .30) * uNite * (.22 + 1.1 * smoothstep(-.75, .72, vWP.z - ${SHELF_Z.toFixed(2)})) * smoothstep(3.6, 2.6, abs(vWP.x));` }); add(cull(merge(wood), unseen), oak); add(cull(mergeEdge(paint), unseen), paintMat({}, { extra: BULBS }));
  // brass screws where a riser was fixed or fixed again: some boards have two, some one, some none
  { const g = new THREE.SphereGeometry(0.034, 8, 3, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1, 0.42, 1); g.rotateX(Math.PI / 2); const s = new THREE.InstancedMesh(g, std({ color: '#ffd27a', metalness: 0.75, roughness: 0.34, emissive: '#5a3208', emissiveIntensity: 0.3 }), 14), m = new THREE.Matrix4(); let i = 0; for (const [r, x, k] of SCREWS) { const { z, y0, y1 } = rises[r]; s.setMatrixAt(i++, m.makeRotationZ(R() * 3).setPosition(x, y0 + (y1 - y0) * k, z + 0.001)); } group.add(s); }

  /* ----- tiles ----- */
  const N = 6, CELL = 340, S = N * CELL, HS = S / 2, kinds = [];
  let g0 = new THREE.ExtrudeGeometry(roundedShape(1.0, 1.0, 0.16), { depth: TH - 0.08, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2, curveSegments: 4 }); planarUV(g0, 1.08, 1.08); g0.rotateX(-Math.PI / 2); g0.translate(0, 0.04, 0); g0 = crease(cull(g0, (c, n) => n.y > -0.3), 0.75); g0.clearGroups();
  const cell = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 2), 2), glow = new THREE.InstancedBufferAttribute(new Float32Array(COUNT), 1); glow.setUsage(THREE.DynamicDrawUsage); g0.setAttribute('cell', cell); g0.setAttribute('glow', glow);
  const uT = { tCol: { value: null }, tNor: { value: null }, tRgh: { value: null }, tWear: { value: tex('paint') } };
  const tm = lit(new THREE.MeshStandardMaterial({ color: '#fff', roughness: 1, metalness: 1 }), { key: 'tile', cream: 1, uniforms: uT,
    vertPars: 'attribute vec2 cell; attribute float glow; varying vec2 tUv, tL, tW2; varying float tG, tTop;', extraVert: `tL = clamp(uv, .004, .996); tUv = (cell + tL) / ${N}.; tG = glow; tTop = smoothstep(.35, .8, normal.y); tW2 = position.xz * .52 + instanceMatrix[3].xz * .37 + position.y * vec2(.31, .5);`,
    extraPars: 'varying vec2 tUv, tL, tW2; varying float tG, tTop; uniform sampler2D tCol, tNor, tRgh, tWear; vec4 tR; float tW;',
    // enamel over timber: chips open at the rounded edge, never as streaks across the face
    extraColor: `{ vec4 c = texture2D(tCol, tUv); tR = texture2D(tRgh, tUv); vec2 e = abs(tL - .5) * 1.08 - .34; float sd = length(max(e, 0.)) + min(max(e.x, e.y), 0.) - .2, edge = 1. - smoothstep(0., .1, -sd);
      vec4 w = texture2D(tWear, tW2), w2 = texture2D(tWear, tW2.yx * 1.7 + .37); float n = w.a * .5 + w2.a * .3 + dot(w2.rgb, vec3(.1)); tW = (1. - sStep(.40, .50, n + .86 - edge * .98)) * (1. - tR.b);
      float lip = tW * (1. - tW) * 4., crest = (smoothstep(.2, .6, tTop) * (1. - smoothstep(.75, 1., tTop))) * (1. - tR.b); vec3 enamel = c.rgb * mix(.72, 1.02, tR.r); enamel = mix(enamel, enamel * 1.25 + .035, crest);
      vec3 timber = mix(vec3(.42, .22, .10), w2.rgb * vec3(.80, .56, .36), .6); diffuseColor.rgb = mix(enamel, timber, tW); diffuseColor.rgb *= 1. - lip * .35; diffuseColor.rgb *= mix(.82, 1., max(tTop, tR.b)); }`,
    // the win tile's frame: a rounded band of polished brass. It reflects a studio of its own (a dark room, a low warm
    // horizon and two soft boxes), so there is always bright next to dark, and a slow glint crosses it.
    extraLight: `
      if (tR.b > .02) { vec2 rc = tL - .5, rq = abs(rc) - .35, rs = sign(rc), ro = rq.x > 0. && rq.y > 0. ? normalize(rq) * rs : rq.x > rq.y ? vec2(rs.x, 0.) : vec2(0., rs.y);
        // The rounded profile is worked out here, not read from a picture, so the reflection runs evenly round all four sides.
        float across = clamp((.15 - length(max(rq, 0.)) - min(max(rq.x, rq.y), 0.)) / .125, 0., 1.), lean = cos(3.14159 * across) * .95;
        vec3 gN = normalize(mix(inverseTransformDirection(normal, viewMatrix), vec3(ro.x * lean, 1., -ro.y * lean), tTop)), gV = normalize(cameraPosition - vWP), gR = reflect(-gV, gN);
        float side = smoothstep(.45, -.45, gR.x), sky = smoothstep(.52, .86, gR.y) * mix(.62, 1., smoothstep(-.7, .5, gR.z)), line = smoothstep(-.16, .02, gR.y) * smoothstep(.34, .12, gR.y) * mix(.42, 1.25, side), lum = .10 + .80 * sky + .8 * line;
        float ph = fract(uTime / 5.5) * 5.5, gl = exp(-pow((tL.x + tL.y * .45 - ph * 2.1 + .3) * 7., 2.)); float key = 0.;
        #if NUM_DIR_LIGHTS > 0
          key = max(directionalLights[0].color.r, .4) * .16;
        #endif
        float room = (.62 + key * .3) * mix(.8, 1., tTop), met = smoothstep(.3, .7, tR.b); vec3 gold = mix(vec3(.90, .33, .02), vec3(1., .52, .11), smoothstep(.2, 1., lum)); reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, gold * (lum * room + tG * .22) + vec3(1., .76, .38) * gl * (.12 + .5 * lum) * tTop + reflectedLight.indirectSpecular * .1, met); reflectedLight.directSpecular *= mix(1., .16, met);
      }` });
  { const old = tm.onBeforeCompile; tm.onBeforeCompile = (s) => { old(s); s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(tR.g, .8, tW);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = tR.b;').replace('#include <normal_fragment_maps>', `if (tTop > .01) { vec3 q = sNrm(texture2D(tNor, tUv)); q.xy *= mix(1., mix(.35, .8, smoothstep(.012, .004, fwidth(tL.x))), tR.b); q.xy += vec2(dFdx(tW), dFdy(tW)) * -.8; vec3 wq = normalize(vec3(q.x, q.z * 1.1, -q.y)); vec3 vq = normalize((viewMatrix * vec4(wq, 0.)).xyz); normal = normalize(mix(normal, vq, tTop)); }`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += (diffuseColor.rgb * 1.1 + vec3(.05, .045, .03)) * tG * (1. - tR.b * .85) + diffuseColor.rgb * uNite * (.16 + .5 * smoothstep(.36, .47, max(abs(tL.x - .5), abs(tL.y - .5))) * tTop) * (1. - tR.b * .9);'); }; }
  const mesh = new THREE.InstancedMesh(g0, tm, COUNT); mesh.receiveShadow = true; mesh.userData.bake = true; mesh.frustumCulled = false; group.add(mesh);
  castBy(mesh, cull(new THREE.ExtrudeGeometry(roundedShape(1.06, 1.06, 0.19), { depth: TH - 0.01, bevelEnabled: false, curveSegments: 3 }).rotateX(-Math.PI / 2), (c, n) => n.y > -0.3));
  const st = Array.from({ length: COUNT }, (_, i) => { const p = tilePos(i); return { x: p.x, y: p.y - TH, z: p.z, off: 0, vel: 0, glow: 0, tx: 0, tz: 0, vx: 0, vz: 0, hold: 0 }; }), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = V(), ONE = V(1, 1, 1);
  function write() { st.forEach((t, i) => { mesh.setMatrixAt(i, M.compose(P.set(t.x, t.y + t.off, t.z), Q.setFromEuler(E.set(t.tx, 0, t.tz)), ONE)); glow.array[i] = Math.max(t.glow, t.hold); }); mesh.instanceMatrix.needsUpdate = true; glow.needsUpdate = true; } write();
  let painted = null;
  function setMode(mode) { for (const _ of paintMode(mode)); }
  // The same in small steps, for the first time: each `yield` is a good moment to let the page breathe.
  function* paintMode(mode) {
    if (mode === painted) return; painted = mode;
    // New canvases every time: the finished pictures are packed (pack.js) and these are let go.
    const [cc, cg] = T.make(S), [hc, hg] = T.make(HS, HS, true), [rc, rg] = T.make(HS); kinds.length = 0; hg.fillStyle = '#000'; hg.fillRect(0, 0, HS, HS); rg.fillStyle = 'rgb(255,90,0)'; rg.fillRect(0, 0, HS, HS);
    for (const [i, t] of TILES.entries()) { let k = kinds.indexOf(t); if (k < 0) { yield; k = kinds.push(t) - 1; const x = k % N, y = Math.floor(k / N); for (const [g, z] of [[cg, CELL], [hg, CELL / 2], [rg, CELL / 2]]) { g.save(); g.translate(x * z, y * z); g.beginPath(); g.rect(0, 0, z, z); g.clip(); g.scale(z / 340, z / 340); } T.tileFace(cg, hg, rg, t, mode); cg.restore(); hg.restore(); rg.restore(); } cell.setXY(i, k % N, N - 1 - Math.floor(k / N)); }
    yield; cell.needsUpdate = true; for (const k of ['tCol', 'tNor', 'tRgh']) uT[k].value?.dispose(); uT.tCol.value = T.tex(cc, { aniso: 16 }); uT.tNor.value = T.normalMap(hc, 4.2, { soft: [0, 1, 3], aniso: 8 }); uT.tRgh.value = T.tex(rc, { srgb: false, aniso: 4 });
  }
  return {
    group, tiles: st, mesh, rises, setMode, paintMode, oak,
    press(i, v = -2.6, kick = 0) { const t = st[i]; if (!t) return; t.vel += v; t.vx += (Math.random() - 0.5) * kick; t.vz += (Math.random() - 0.5) * kick; },
    step(dt) { let live = false; for (const t of st) { if (Math.abs(t.off) + Math.abs(t.vel) + Math.abs(t.tx) + Math.abs(t.tz) + Math.abs(t.vx) + Math.abs(t.vz) > 1e-4) { live = true; for (let n = 0; n < 2; n++) { const h = dt / 2; t.vel += (-t.off * 300 - t.vel * 14) * h; t.off = clamp(t.off + t.vel * h, -0.11, 0.16); t.vx += (-t.tx * 260 - t.vx * 11) * h; t.tx += t.vx * h; t.vz += (-t.tz * 260 - t.vz * 11) * h; t.tz += t.vz * h; } } if (t.glow > 0) { live = true; t.glow = Math.max(0, t.glow - dt * 1.7); } if (t.hold !== t.was) { live = true; t.was = t.hold; } } if (live) write(); return live; },
  };
}
