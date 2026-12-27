// Hero props: the giant cup, the 3D letters, and the stacks and cans around the board.
import * as THREE from 'three';
import * as T from '../textures.js';
import { std, phys, lit, U } from './shade.js';
import { LITE, V, clamp, ease, at, merge, lathe, softBox, SHELF_Y, SHELF_Z } from './common.js';
import { cupGeo, cupMaterial, cupShade, giantMaterial } from './cups.js';
import { castBy } from './shadow.js';
import { crease } from './shapes.js';
import { scan, tex } from './assets.js';
import { GLYPHS, glyphShapes } from './glyphs.js';
import { sfx, buzz } from '../audio.js';
// The cup that fell over lies beside the stairs in its own spill, clear of the letters in every shot.
const PERCH = [[1, 0.26, 1.366], [3, -0.12, 1.366], [2, 0.36, 1.366], [2, -0.36, 1.366], [0, 0.34, 1.385], [0, -0.34, 1.385]]; // letter, how far from its middle, how high its top is
const TIPPED = [4.05, 0.43, -0.75];
export function createHero(scene, clock, fx) {
  const add = (g, m, cast = true, bake = false, p = scene) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; o.userData.bake = bake; p.add(o); return o; };
  /* giant cup */
  const map = T.giantPrint(), gm = giantMaterial(map), giant = castBy(add(cupGeo(LITE.v ? 30 : 48, 'big').all, gm), cupShade(40)); giant.scale.setScalar(8.6); giant.position.set(0, 0, -12.6); giant.rotation.y = Math.PI / 4 * -1;
  /* stacked spare cups: none stands where the low sun would throw it across the felt as a slab of shade */
  const cm = cupMaterial(T.cupPrint('#d5142e', '')), stacks = [[-4.1, 6.15, 3, 0.2], [-4.2, -3.5, 6, 1], [4.15, -5.5, 5, 2], [-4.1, -9.6, 4, 0.5]], spots = []; for (const [x, z, n, y] of stacks) for (let i = 0; i < n; i++) spots.push([x + Math.sin(i * 3 + y) * 0.02, i * 0.29, z, y + i * 1.7]); const S = 1.5, im = new THREE.InstancedMesh(cupGeo(LITE.v ? 14 : 20, true).all, cm, spots.length + 1), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(); spots.forEach(([x, y, z, r], i) => im.setMatrixAt(i, M.compose(V(x, y, z), Q.setFromEuler(E.set(0, r, 0)), V(S, S, S)))); im.setMatrixAt(spots.length, M.compose(V(...TIPPED), Q.setFromEuler(E.set(Math.PI / 2 - 0.09, 0.4, 0.75, 'YXZ')), V(S, S, S))); im.receiveShadow = true; im.frustumCulled = false; castBy(im, cupShade()); scene.add(im);
  /* cans */
  const cg = lathe([[0.001, 0.03], [0.17, 0.03], [0.2, 0], [0.235, 0.005], [0.29, 0.07], [0.3, 0.1], [0.3, 0.98], [0.292, 1.02], [0.252, 1.095], [0.25, 1.11], [0.262, 1.12], [0.264, 1.135], [0.252, 1.14], [0.242, 1.12], [0.236, 1.085], [0.001, 1.085]], 24); { const p = cg.attributes.position, u = cg.attributes.uv; for (let i = 0; i < p.count; i++) u.setY(i, clamp((p.getY(i) - 0.05) / 1.0, 0.002, 0.998)); } const tab = merge([at(new THREE.TorusGeometry(0.06, 0.02, 4, 12), 0, 1.105, 0.06, Math.PI / 2, 0, 0, [1, 1.45, 1]), at(new THREE.CylinderGeometry(0.03, 0.03, 0.03, 10), 0, 1.1, -0.03)]);
  const cans = [[4.05, 2.75, 1.9, 0], [4.35, 3.7, 0.3, 1], [-4.25, -0.75, 2.4, 0], [4.25, -2.7, 4, 1], [-4.35, 2.2, 1.1, 0], [-4.3, 4.05, 0, 2]], colors = ['#1b46c9', '#d5142e'];
  for (const k of [0, 1]) { const list = cans.filter(([, , , t]) => t === k || (t === 2 && k === 1)), w = T.canPrint(colors[k]), m = lit(new THREE.MeshPhysicalMaterial({ map: w.map, metalnessMap: w.orm, roughnessMap: w.orm, metalness: 1, roughness: 1, normalMap: w.normalMap, normalScale: new THREE.Vector2(0.8, 0.8), clearcoat: 0.5, clearcoatRoughness: 0.1, envMapIntensity: 1.3 }), { key: 'can' }), a = new THREE.InstancedMesh(cg, m, list.length), b = new THREE.InstancedMesh(tab, std({ color: '#dfe3ea', metalness: 1, roughness: 0.22 }), list.length); list.forEach(([x, z, r, t], i) => { M.compose(V(x, t === 2 ? 0.325 : 0, z), Q.setFromEuler(E.set(t === 2 ? Math.PI / 2 : 0, t === 2 ? 0.9 : r, 0, 'YXZ')), V(1.1, 1.1, 1.1)); a.setMatrixAt(i, M); b.setMatrixAt(i, M); }); for (const o of [a, b]) { o.castShadow = o.receiveShadow = true; o.frustumCulled = false; o.userData.bake = true; scene.add(o); } }
  /* letters */
  const feet = { value: [V(), V(), V()] }; // the cups that stand on the name: x, radius, how much shade (moves.js)
  const stage = { value: 0 }; // warm light on the name while somebody stands on it
  const letters = [], K = 0.00166, gap = 0.035, total = GLYPHS.reduce((s, g) => s + g[0] * K + gap, -gap), cols = ['#cf142c', '#f6eedd', '#1c45c0', '#f6eedd', '#cf142c']; let x = 0;
  GLYPHS.forEach(([w, d], i) => { let g = new THREE.ExtrudeGeometry(glyphShapes(d, K), { depth: 0.4, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 6 }); g.translate((-w * K) / 2, 0.035, -0.2); { const u = g.attributes.uv; for (let j = 0; j < u.count; j++) u.setXY(j, u.getX(j) * 0.42 + i * 0.31, u.getY(j) * 0.42 + i * 0.13); } g = flatCaps(crease(g, 0.62));
    const face = paintFace(cols[i]), side = paintFace(i % 2 ? '#1c45c0' : '#f3ead8', 0.6), m = new THREE.Mesh(g, [face, side]); m.castShadow = m.receiveShadow = true; scene.add(m); letters.push({ m, w: w * K, home: V(x + (w * K) / 2 - total / 2, 0, 0), vel: 0, off: 0, tilt: 0, tv: 0, big: 0.92 }); x += w * K + gap; });
  // The faces are flat: every corner that lies on one points straight out, and the bevel rolls off from there.
  // Left averaged, the first ring of the bevel bent the long thin triangles of the faces into visible creases.
  function flatCaps(g) { g.computeBoundingBox(); const { min, max } = g.boundingBox, p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const z = p.getZ(i); if (z > max.z - 1e-4) n.setXYZ(i, 0, 0, 1); else if (z < min.z + 1e-4) n.setXYZ(i, 0, 0, -1); } return g; }
  // Sign-painter's enamel on timber. Paint lifts in a few patches and along the rounded edges, not everywhere.
  function paintFace(c, wear = 0.5) { return lit(new THREE.MeshPhysicalMaterial({ ...scan('paint'), roughness: 0.6, clearcoat: 0.5, clearcoatRoughness: 0.22, normalScale: new THREE.Vector2(0.5, 0.5) }), { key: 'letter', fair: 0.8, uniforms: { uPaint: { value: new THREE.Color(c) }, uLit: stage, uFeet: feet }, extraLight: 'reflectedLight.indirectDiffuse += material.diffuseColor * (vec3(1., .88, .70) * uLit + vec3(1.25, .80, .42) * uNite * (1. - .7 * smoothstep(.0, .3, uLit)) * (1.15 * exp(-max(vPo.y, 0.) * 2.1) + .10) * (.55 + .45 * abs(vNo.z)));', vertPars: 'varying vec3 vNo, vPo;', extraVert: 'vNo = normal; vPo = position + modelMatrix[3].xyz * vec3(1., 0., 0.);', extraPars: 'uniform vec3 uPaint, uFeet[3]; uniform float uLit; varying vec3 vNo, vPo;',
    extraColor: '{ vec4 pt = texture2D(map, vMapUv), p2 = texture2D(map, vMapUv.yx * 1.9 + .21); float az = abs(vNo.z), bev = smoothstep(.12, .4, az) * (1. - smoothstep(.8, .97, az)), zone = .5 + .5 * sin(vPo.x * 2.3 + sin(vPo.y * 3.1) * 1.4) * sin(vPo.y * 2.7 + vPo.x * .9 + 1.); float low = 1. - smoothstep(.0, .5, vPo.y); float keep = sStep(.34, .5, pt.a * .62 + p2.a * .2 + zone * .42 - low * .12 - bev * (.36 + .3 * (1. - zone))); vec3 timber = mix(vec3(.46, .25, .12), pt.rgb * vec3(.9, .68, .46), .6), coat = uPaint * mix(.84, 1.1, dot(pt.rgb, vec3(.35))) * mix(.9, 1.05, zone); coat = mix(coat, coat * 1.22 + .02, bev); float lip = keep * (1. - keep) * 4.; diffuseColor.rgb = mix(timber, coat, keep) * (1. - lip * .3); for (int i = 0; i < 3; i++) if (uFeet[i].z > 0.) diffuseColor.rgb *= 1. - uFeet[i].z * smoothstep(1.12, .78, abs(vPo.x - uFeet[i].x) / uFeet[i].y) * smoothstep(1.27, 1.375, vPo.y); }' }); } // seen from nearly level the top of a letter is a sliver, so the shade of the cup on it also rolls over its front edge
  // In the lobby the name stands on the front rail of the dice tray, a hand behind the players' cups, so the foot of every letter shows.
  // It is a little smaller there, as wide as the rail.
  const SMALL = 0.92, spot = (i, up) => (up ? letters[i].home.clone().add(V(0, SHELF_Y, SHELF_Z - 0.1)) : letters[i].home.clone().multiplyScalar(SMALL).add(V(0, 0.375, 4.92))); letters.forEach((l, i) => l.m.position.copy(spot(i, false))); let up = false, won = 0, wt = 0, aside = 0;
  async function move(v) { if (up === v) return; up = v; await Promise.all(letters.map(async (l, i) => { const a = l.m.position.clone(), b = spot(i, v); await clock.wait(i * 0.06); l.vel = -2; await clock.tween(0.72, (k, raw) => { l.m.position.lerpVectors(a, b, k); l.big = v ? SMALL + (1 - SMALL) * k : 1 - (1 - SMALL) * k; l.m.position.y += 4 * raw * (1 - raw) * 3.4; l.m.rotation.x = (v ? -1 : 1) * k * Math.PI * 2; }, ease.io); l.m.rotation.x = 0; l.vel = -4.5; fx.dustRing(b, 10, 2, 1.6); sfx.hop(i); buzz('hop'); })); }
  return {
    halt() { letters.forEach((l, i) => { l.big = up ? 1 : SMALL; l.m.position.copy(spot(i, up)); l.m.rotation.x = 0; }); },
    letters, giant, move, feet: feet.value, theme() {}, podium: () => spot(4, true).add(V(-0.12, 1.38, 0)),
    // Where the others stand to cheer: on the letters too, spread along the name. Nobody ever stands in front of it.
    perch: (i) => { const [l, x, y] = PERCH[i % PERCH.length]; return spot(l, true).add(V(x, y, 0)); }, thump(i) { letters[i].vel = -4; letters[i].tv = 2; letters.forEach((l, j) => { if (j !== i) { l.vel += 1.6; l.tv += (j - i) * 0.4; } }); },
    poke(ray) { const h = ray.intersectObjects(letters.map((l) => l.m), false)[0]; if (!h) return false; const i = letters.findIndex((l) => l.m === h.object); letters[i].vel = 5; letters[i].tv = 3; fx.puff(h.point, 10, '#ffe2a8', 2.6, 0.3, 1.4); sfx.hop(i); buzz('hop'); return true; },
    // While someone is celebrating on the letters the giant cup hops away to the far left corner of the table, so the sky behind the
    // three on the name is open. It draws in as it goes: only its lip shows over the S, and its print is hidden behind the letters.
    // `v`: 0 no, 1 yes, 2 yes and without the jump.
    set winning(v) { won = v; },
    step(dt) { wt = won ? wt + dt : 0; if (won > 1) aside = 1; else if (wt > 1.02) aside = Math.min(1, aside + dt / 0.5); else if (!won && aside > 0) aside = Math.max(0, aside - dt / 0.5);
      { const k = ease.io(aside), h = Math.sin(aside * Math.PI); giant.position.set(-3.45 * k, h * 0.45, -12.6 - k); giant.rotation.set(0, -Math.PI / 4 - 1.3 * k, h * 0.05); giant.scale.setScalar(8.6 * (1 - 0.2 * k)); gm.userData.uniforms.uRim.value.setRGB(0.5 * k, 0.33 * k, 0.18 * k); }
      stage.value += ((won ? 0.32 : 0) - stage.value) * (1 - Math.exp(-dt * 3)); const d = gm.userData.uniforms.uDim; d.value += ((won ? 0.5 : 1) - d.value) * (1 - Math.exp(-dt * 4)); for (const l of letters) { l.vel += (-l.off * 120 - l.vel * 7) * dt; l.off += l.vel * dt; l.tv += (-l.tilt * 90 - l.tv * 5) * dt; l.tilt += l.tv * dt; const y = clamp(l.off, -0.14, 0.4); l.m.scale.set(1 - y * 0.2, 1 + y * 0.5, 1).multiplyScalar(l.big); l.m.rotation.z = l.tilt * 0.4; } },
    contacts(k) { letters.forEach((l) => { const p = l.m.position, g = Math.abs(p.x) < 3.3 && p.z < -8.2 ? SHELF_Y : p.z > 0.7 ? 0 : p.y; // on the rail the soft shade falls on the table below it
      k.add(p.x, g, p.z, 0.25, Math.max(0, p.y - g), 1, l.w / 0.5, 0, 1); }); k.add(giant.position.x, 0, giant.position.z, 0.213 * giant.scale.x, giant.position.y, 1); for (const [sx, sz] of stacks) k.add(sx, 0, sz, 0.32, 0, 1); k.add(TIPPED[0], 0, TIPPED[2], 0.36, 0.05, 0.8, 1.6, 0.4 - Math.PI / 2); },
  };
}
