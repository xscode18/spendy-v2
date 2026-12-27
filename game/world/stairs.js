// The stair board and its 35 tiles. Treads are oak with a rounded nose, risers are painted boards
// with paint flaking to bare timber, tiles are one instanced mesh reading from a painted atlas.
import * as THREE from 'three';
import { TILES, COUNT, WIN } from '../board.js';
import * as T from '../textures.js';
import { std, lit } from './shade.js';
import { scan, tex } from './assets.js';
import { PX, PZ, RISE, TH, SHELF_Y, SHELF_Z, STAIR_W, V, softBox, merge, tint, at, roundedShape, planarUV, tilePos, clamp, rng } from './common.js';

// Paint that wears through at the edges. uv is in world units, so wear lines up with real size.
export function paintMat(o = {}, wearPars = {}) {
  const m = new THREE.MeshStandardMaterial({ ...scan('paint'), vertexColors: true, roughness: 0.62, normalScale: new THREE.Vector2(0.7, 0.7), ...o });
  return lit(m, { key: 'paint', extraPars: 'varying vec2 vEdge;', vertPars: 'attribute vec2 edge; varying vec2 vEdge;', extraVert: 'vEdge = edge;',
    // the usual colour multiply is replaced: only the painted part takes the paint colour
    extraColor: `{ vec4 pt = texture2D(map, vMapUv); vec2 e = min(vEdge, 1. - vEdge); float near = 1. - smoothstep(.0, ${(wearPars.width || 0.16).toFixed(3)}, min(e.x * 3., e.y)); float keep = clamp(pt.a + mix(.72, -.12, near), 0., 1.); vec3 pc = pow(max(pt.rgb, 0.), vec3(1.)); float lm = dot(pc, vec3(.333)); vec3 painted = vColor * mix(.82, 1.12, clamp(lm * 1.05, 0., 1.)); vec3 timber = mix(vec3(.50, .29, .15), pc * vec3(.95, .78, .6), .55) * .9; diffuseColor.rgb = mix(timber, painted, smoothstep(.35, .75, keep)); }` });
}
function withEdge(g, w, h) { const p = g.attributes.position, a = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) { a[i * 2] = clamp(p.getX(i) / w + 0.5); a[i * 2 + 1] = clamp(p.getY(i) / h + 0.5); } g.setAttribute('edge', new THREE.BufferAttribute(a, 2)); return g; }
function mergeEdge(list) { const g = merge(list), a = new Float32Array(g.attributes.position.count * 2); let o = 0; for (const p of list) { const q = p.index ? p.toNonIndexed() : p; a.set(q.attributes.edge.array, o); o += q.attributes.edge.array.length; } g.setAttribute('edge', new THREE.BufferAttribute(a, 2)); return g; }

export function createStairs(scene, theme) {
  const group = new THREE.Group(); scene.add(group); const add = (g, m, cast = true, bake = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; o.userData.bake = bake; group.add(o); return o; };
  const NOSE = 0.09, OUT = 0.05, R = rng(4), wood = [], paint = [], rises = [];
  const shift = (g, i) => { const u = g.attributes.uv; for (let j = 0; j < u.count; j++) u.setXY(j, u.getX(j) + i * 0.37, u.getY(j) + i * 0.61); return g; };
  for (let r = 0; r < 8; r++) {
    const top = r < 7 ? (r + 1) * RISE : SHELF_Y, prev = r < 7 ? r * RISE : 7 * RISE, d = r < 7 ? PZ : 1.5, zc = r < 7 ? -r * PZ : SHELF_Z + 0.02, zf = zc + d / 2;
    wood.push(shift(at(softBox(STAIR_W + 0.1, NOSE, d + OUT, 0.032, 2.6), 0, top - NOSE / 2, zc + OUT / 2), r));
    const h = top - prev - NOSE; paint.push(at(shift(tint(withEdge(softBox(STAIR_W, h, 0.12, 0.012, 2.4), STAIR_W, h), r % 2 ? '#f3ead9' : '#c8172c'), r + 0.3), 0, prev + h / 2, zf - 0.06)); rises.push({ z: zf, y0: prev, y1: top - NOSE });
    // cheeks: solid sides, stepped like the treads
    for (const s of [-1, 1]) wood.push(shift(at(softBox(0.14, top - NOSE, d - 0.02, 0.02, 2.6), s * (STAIR_W / 2 - 0.08), (top - NOSE) / 2, zc), r + s * 3));
  }
  wood.push(at(softBox(STAIR_W, SHELF_Y - 0.1, 0.1, 0.02, 2.6), 0, SHELF_Y / 2 - 0.05, SHELF_Z - 0.68));
  const oak = std({ ...scan('oak'), roughness: 0.86, normalScale: new THREE.Vector2(1.2, 1.2), color: '#ffeacb' }); add(merge(wood), oak); add(mergeEdge(paint), paintMat());
  // countersunk brass screws at the ends of every riser
  { const g = new THREE.SphereGeometry(0.034, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2); g.scale(1, 0.42, 1); g.rotateX(Math.PI / 2); const s = new THREE.InstancedMesh(g, std({ color: '#a9803f', metalness: 1, roughness: 0.38 }), 8 * 4), m = new THREE.Matrix4(); let i = 0; for (const { z, y0, y1 } of rises) for (const x of [-3.12, 3.12]) for (const k of [0.27, 0.73]) s.setMatrixAt(i++, m.makeRotationZ(R() * 3).setPosition(x, y0 + (y1 - y0) * k, z + 0.001)); group.add(s); }

  /* ----- tiles ----- */
  const N = 6, CELL = 340, S = N * CELL, HS = S / 2, [cc, cg] = T.make(S), [hc, hg] = T.make(HS), [rc, rg] = T.make(HS); const kinds = [];
  const colorT = T.tex(cc, { aniso: 16 }), roughT = T.tex(rc, { srgb: false, aniso: 4 }); let normT = null;
  const g0 = new THREE.ExtrudeGeometry(roundedShape(1.0, 1.0, 0.16), { depth: TH - 0.08, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 3, curveSegments: 5 }); planarUV(g0, 1.08, 1.08); g0.rotateX(-Math.PI / 2); g0.translate(0, 0.04, 0);
  const cell = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 2), 2), glow = new THREE.InstancedBufferAttribute(new Float32Array(COUNT), 1); glow.setUsage(THREE.DynamicDrawUsage); g0.setAttribute('cell', cell); g0.setAttribute('glow', glow);
  const uT = { tCol: { value: colorT }, tNor: { value: null }, tRgh: { value: roughT }, tWear: { value: tex('paint') } };
  const tm = lit(new THREE.MeshStandardMaterial({ color: '#fff', roughness: 1, metalness: 1 }), { key: 'tile', uniforms: uT,
    vertPars: 'attribute vec2 cell; attribute float glow; varying vec2 tUv; varying float tG, tTop;', extraVert: `tUv = (cell + clamp(uv, .004, .996)) / ${N}.; tG = glow; tTop = smoothstep(.35, .8, normal.y); vTuv = uv;`.replace(' vTuv = uv;', ''),
    extraPars: 'varying vec2 tUv; varying float tG, tTop; uniform sampler2D tCol, tNor, tRgh, tWear; vec4 tR; float tW;',
    extraColor: `{ vec4 c = texture2D(tCol, tUv); tR = texture2D(tRgh, tUv); vec2 l = fract(tUv * ${N}.), e = min(l, 1. - l); vec4 w = texture2D(tWear, vWP.xz * .55 + vWP.y * .3); float edge = 1. - smoothstep(.0, .075, min(e.x, e.y)); tW = smoothstep(.55, .15, w.a + .62 - edge * .75) * (1. - tR.b); vec3 timber = w.rgb * vec3(.78, .56, .38); diffuseColor.rgb = mix(c.rgb * mix(.94, 1.03, dot(w.rgb, vec3(.33))), timber, tW * .85); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * .9 + .02, (1. - tTop) * (1. - tR.b)); }` });
  { const old = tm.onBeforeCompile; tm.onBeforeCompile = (s) => { old(s); s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(tR.g, .8, tW);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = tR.b;').replace('#include <normal_fragment_maps>', `if (tTop > .01) { vec3 q = texture2D(tNor, tUv).xyz * 2. - 1.; vec3 wq = normalize(vec3(q.x, q.z * 1.25, -q.y)); vec3 vq = normalize((viewMatrix * vec4(wq, 0.)).xyz); normal = normalize(mix(normal, vq, tTop)); }`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += (diffuseColor.rgb * 1.1 + vec3(.05, .045, .03)) * tG;'); }; }
  const mesh = new THREE.InstancedMesh(g0, tm, COUNT); mesh.castShadow = mesh.receiveShadow = true; mesh.userData.bake = true; mesh.frustumCulled = false; group.add(mesh);
  const st = Array.from({ length: COUNT }, (_, i) => { const p = tilePos(i); return { x: p.x, y: p.y - TH, z: p.z, off: 0, vel: 0, glow: 0, tx: 0, tz: 0, vx: 0, vz: 0, hold: 0 }; }), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = V(), ONE = V(1, 1, 1);
  function write() { st.forEach((t, i) => { mesh.setMatrixAt(i, M.compose(P.set(t.x, t.y + t.off, t.z), Q.setFromEuler(E.set(t.tx, 0, t.tz)), ONE)); glow.array[i] = Math.max(t.glow, t.hold); }); mesh.instanceMatrix.needsUpdate = true; glow.needsUpdate = true; } write();
  function setMode(mode) {
    kinds.length = 0; cg.clearRect(0, 0, S, S); hg.fillStyle = '#000'; hg.fillRect(0, 0, HS, HS); rg.fillStyle = 'rgb(255,90,0)'; rg.fillRect(0, 0, HS, HS);
    TILES.forEach((t, i) => { let k = kinds.indexOf(t); if (k < 0) { k = kinds.push(t) - 1; const x = k % N, y = Math.floor(k / N); for (const [g, z] of [[cg, CELL], [hg, CELL / 2], [rg, CELL / 2]]) { g.save(); g.translate(x * z, y * z); g.beginPath(); g.rect(0, 0, z, z); g.clip(); g.scale(z / 340, z / 340); } T.tileFace(cg, hg, rg, t, mode); cg.restore(); hg.restore(); rg.restore(); } cell.setXY(i, k % N, N - 1 - Math.floor(k / N)); });
    cell.needsUpdate = true; normT?.dispose(); normT = T.normalMap(hc, 3.4, { aniso: 4 }); uT.tNor.value = normT; colorT.needsUpdate = roughT.needsUpdate = true;
  }
  return {
    group, tiles: st, mesh, rises, setMode, oak,
    press(i, v = -2.6, kick = 0) { const t = st[i]; if (!t) return; t.vel += v; t.vx += (Math.random() - 0.5) * kick; t.vz += (Math.random() - 0.5) * kick; },
    step(dt) { let live = false; for (const t of st) { if (Math.abs(t.off) + Math.abs(t.vel) + Math.abs(t.tx) + Math.abs(t.tz) + Math.abs(t.vx) + Math.abs(t.vz) > 1e-4) { live = true; for (let n = 0; n < 2; n++) { const h = dt / 2; t.vel += (-t.off * 300 - t.vel * 14) * h; t.off = clamp(t.off + t.vel * h, -0.11, 0.16); t.vx += (-t.tx * 260 - t.vx * 11) * h; t.tx += t.vx * h; t.vz += (-t.tz * 260 - t.vz * 11) * h; t.tz += t.vz * h; } } if (t.glow > 0) { live = true; t.glow = Math.max(0, t.glow - dt * 1.7); } if (t.hold !== t.was) { live = true; t.was = t.hold; } } if (live) write(); return live; },
  };
}
