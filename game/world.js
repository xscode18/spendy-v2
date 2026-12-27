// The 3D scene: table, stair-stepped board, cups, die, cards, particles and camera.
import * as THREE from 'three';
import * as T from './textures.js';
import { TILES, COLS, COUNT, WIN } from './board.js';
import { throwDie, DIE_HALF } from './physics.js';
import { sfx, buzz } from './audio.js';

const PX = 1.2, PZ = 1.25, RISE = 0.45, TH = 0.15, SHELF_Y = 3.6, SHELF_Z = -9.05;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = { out: (k) => 1 - (1 - k) ** 3, in: (k) => k * k * k, io: (k) => (k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2), back: (k) => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2 };
export const TRAY = { x0: -2.72, x1: 2.72, z0: 1.3, z1: 4.75, y: 0.06 };

export function tilePos(i) {
  const r = Math.floor(i / COLS), k = i % COLS, c = r % 2 ? COLS - 1 - k : k;
  return V((c - 2) * PX, (r + 1) * RISE + TH, -r * PZ);
}
function groundAt(x, z) {
  if (Math.abs(x) > 3.25) return Math.abs(x) < 4.9 && z < 8.8 ? 0 : -5;
  if (z > PZ / 2) return z > 8.8 ? -5 : 0;
  const r = Math.floor((PZ / 2 - z) / PZ);
  return r < 7 ? (r + 1) * RISE : z > SHELF_Z - 0.75 ? SHELF_Y : 0;
}

// Alfa Slab One outlines (SIL Open Font License), extruded into the 3D sign.
const GLYPHS = [[674, 'M17 40V238H237Q237 207 251 193Q265 179 302 179Q333 179 346 188Q360 198 360 217Q360 233 347 244Q334 256 302 268L216 298Q105 340 56 397Q8 454 8 551Q8 669 86 730Q163 792 344 792Q431 792 508 774Q584 757 631 728V549H431Q431 599 369 599Q339 599 326 592Q314 584 314 565Q314 548 328 538Q343 528 376 517L463 487Q569 451 618 394Q666 336 666 243Q666 116 580 51Q495 -14 330 -14Q234 -14 148 2Q63 19 17 40Z'], [713, 'M20 0V164H70V614H20V778H695V476H471V614H350V456H438V342H350V164H471V322H695V0Z'], [942, 'M596 778H924V614H874V0H593L300 451V164H348V0H20V164H70V614H20V778H381L644 377V614H596Z'], [804, 'M20 164H70V613H20V778H426Q593 778 692 686Q790 595 790 389Q790 183 692 92Q593 0 426 0H20ZM408 164Q442 164 459 182Q476 200 476 238V540Q476 614 408 614H350V164Z'], [776, 'M457 778H764V614H724L531 268V164H581V0H201V164H251V268L52 614H12V778H399V614H364L423 459H433L492 614H457Z']];
function glyphShapes(d, k) {
  const p = new THREE.ShapePath(); let x = 0, y = 0;
  for (const [, c, a] of d.matchAll(/([MLHVQZ])([^MLHVQZ]*)/g)) {
    const n = a.trim().split(/[\s,]+/).map((v) => v * k);
    if (c === 'M') { [x, y] = n; p.moveTo(x, y); } else if (c === 'L') { [x, y] = n; p.lineTo(x, y); } else if (c === 'H') { x = n[0]; p.lineTo(x, y); } else if (c === 'V') { y = n[0]; p.lineTo(x, y); } else if (c === 'Q') { x = n[2]; y = n[3]; p.quadraticCurveTo(n[0], n[1], x, y); } else p.currentPath.closePath();
  }
  return p.toShapes(false);
}
function roundedShape(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
function planarUV(geo, w, h, flip) { const p = geo.attributes.position, u = geo.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, (flip ? -1 : 1) * p.getX(i) / w + 0.5, p.getY(i) / h + 0.5); return geo; }

const CUP_H = 0.82;
function cupGeo() {
  const P = (a) => a.map(([x, y]) => new THREE.Vector2(x, y));
  const outer = new THREE.LatheGeometry(P([[0.001, 0.03], [0.19, 0.03], [0.198, 0], [0.206, 0.01], [0.222, 0.2], [0.231, 0.212], [0.247, 0.4], [0.256, 0.412], [0.274, 0.66], [0.284, 0.672], [0.29, 0.765], [0.304, 0.77], [0.314, 0.79], [0.311, 0.812], [0.298, 0.82]]), 40);
  const inner = new THREE.LatheGeometry(P([[0.3, 0.82], [0.284, 0.808], [0.272, 0.66], [0.244, 0.4], [0.202, 0.05], [0.001, 0.05]]), 40);
  const p = outer.attributes.position, u = outer.attributes.uv;
  for (let i = 0; i < p.count; i++) u.setY(i, p.getY(i) / CUP_H);
  return { outer, inner };
}
function dieGeo() {
  const g = new THREE.BoxGeometry(DIE_HALF * 2, DIE_HALF * 2, DIE_HALF * 2, 10, 10, 10), p = g.attributes.position, n = g.attributes.normal, r = 0.12, lim = DIE_HALF - r, a = V(), b = V();
  for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(p, i); b.set(clamp(a.x, -lim, lim), clamp(a.y, -lim, lim), clamp(a.z, -lim, lim)); a.sub(b).normalize(); n.setXYZ(i, a.x, a.y, a.z); b.addScaledVector(a, r); p.setXYZ(i, b.x, b.y, b.z); }
  return g;
}
// BoxGeometry face order is +x -x +y -y +z -z. Opposite faces add to seven.
const FACE = [3, 4, 1, 6, 2, 5];
const NORMALS = [V(1), V(-1), V(0, 1), V(0, -1), V(0, 0, 1), V(0, 0, -1)];

export function createWorld(canvas, clock, opts = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: !!opts.manual });
  renderer.toneMapping = THREE.NeutralToneMapping; renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.autoClear = false;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(36, 1, 0.3, 140);
  scene.fog = new THREE.Fog('#b5475f', 34, 92);
  let mode = 'full', time = 0, W = 1, H = 1, calm = !!opts.calm;
  const T0 = T.wear();

  /* ----- light ----- */
  const skyTex = T.sky();
  {
    const e = new THREE.Scene();
    e.add(new THREE.Mesh(new THREE.SphereGeometry(30, 24, 16), new THREE.MeshBasicMaterial({ map: T.envSky(), side: THREE.BackSide })));
    const panel = (x, y, z, w, h, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); e.add(m); };
    panel(-9, 12, 8, 9, 5, '#ffffff', 9); panel(11, 8, 4, 3, 10, '#dfe8ff', 5); panel(0, 7, -14, 16, 2, '#ffe9e2', 4); panel(2, 16, 0, 4, 4, '#ffffff', 6);
    const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(e, 0.03).texture; scene.environmentIntensity = 0.55; pm.dispose();
  }
  scene.add(new THREE.HemisphereLight('#dfe7ff', '#8d8378', 1.05));
  const sun = new THREE.DirectionalLight('#fff0dd', 2.7);
  sun.position.set(-7, 15, 8); sun.target.position.set(0, 0, -3);
  sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 5;
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 12, bottom: -10, near: 2, far: 40 });
  scene.add(sun, sun.target);
  const rim = new THREE.DirectionalLight('#ff8d78', 0.8); rim.position.set(6, 5, -16); scene.add(rim);

  const add = (geo, mat, x = 0, y = 0, z = 0, cast = true, parent = scene) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m; };
  const std = (o) => new THREE.MeshStandardMaterial(o);

  /* ----- backyard ----- */
  const dome = add(new THREE.SphereGeometry(100, 32, 24), new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false }), 0, 0, 0, false); dome.receiveShadow = false;
  const lawn = add(new THREE.CircleGeometry(80, 48), std({ map: T.grass(), roughness: 1, color: '#a9b7c9' }), 0, -5, 0, false); lawn.rotation.x = -Math.PI / 2;
  const line = add(new THREE.CylinderGeometry(46, 46, 17, 64, 1, true), new THREE.MeshBasicMaterial({ map: T.skyline(), side: THREE.BackSide, transparent: true, fog: false }), 0, 3.4, 0, false); line.rotation.y = 0.5; line.receiveShadow = false;

  /* ----- table ----- */
  const tableWood = T.wood({ base: '#a4622f', dark: '#5a2d12', light: '#d79a5a', planks: 5, seed: 4 });
  {
    const g = new THREE.BoxGeometry(9.8, 0.36, 23.8), u = g.attributes.uv, p = g.attributes.position;
    for (let i = 0; i < p.count; i++) u.setXY(i, p.getZ(i) / 9 + 0.5, p.getX(i) / 9.8 + 0.5 + p.getY(i) * 0.1);
    add(g, std({ ...tableWood, map: tableWood.map, roughness: 0.62, roughnessMap: T0, normalScale: new THREE.Vector2(0.8, 0.8) }), 0, -0.18, -3.1);
    tableWood.map.wrapS = tableWood.map.wrapT = tableWood.normalMap.wrapS = tableWood.normalMap.wrapT = THREE.RepeatWrapping;
    for (const x of [-4.2, 4.2]) for (const z of [7.9, -14]) add(new THREE.BoxGeometry(0.6, 5, 0.6), std({ color: '#7a4522', roughness: 0.8 }), x, -2.6, z, false);
  }

  /* ----- stair board: flag stripes on the risers ----- */
  const pine = T.wood({ base: '#dcb382', dark: '#8d5a2c', light: '#f7dcb0', planks: 2, seed: 11, screws: false, repeat: [1, 1] });
  const paintR = T.wood({ base: '#d11a31', dark: '#8c0c1d', light: '#ef4a5b', planks: 1, seed: 5, paint: 0.7, screws: false, size: 512, repeat: [2.2, 1] });
  const paintW = T.wood({ base: '#f4f1ec', dark: '#b9b0a6', light: '#ffffff', planks: 1, seed: 6, paint: 0.7, screws: false, size: 512, repeat: [2.2, 1] });
  const mPine = std({ ...pine, roughness: 0.6 }), mR = std({ ...paintR, roughness: 0.42 }), mW = std({ ...paintW, roughness: 0.45 }), mSide = std({ color: '#c79a66', map: pine.map, roughness: 0.7 });
  for (let r = 0; r < 7; r++) {
    const h = (r + 1) * RISE, f = r % 2 ? mW : mR;
    // One slab per step, tall enough to hide the join behind it.
    add(new THREE.BoxGeometry(6.5, RISE + 0.02, PZ), [mSide, mSide, mPine, mSide, f, mSide], 0, h - RISE / 2, -r * PZ);
    add(new THREE.BoxGeometry(6.5, h, PZ), mSide, 0, h / 2 - RISE - 0.01, -r * PZ, false);
  }
  add(new THREE.BoxGeometry(6.5, SHELF_Y, 1.5), [mSide, mSide, mPine, mSide, mW, mSide], 0, SHELF_Y / 2, SHELF_Z + 0.02);

  /* ----- dice tray ----- */
  {
    const F = T.felt(), w = TRAY.x1 - TRAY.x0, d = TRAY.z1 - TRAY.z0, cz = (TRAY.z0 + TRAY.z1) / 2;
    const m = add(new THREE.PlaneGeometry(w + 0.1, d + 0.1), std({ map: F.map, normalMap: F.normalMap, roughness: 0.96, envMapIntensity: 0.25 }), 0, TRAY.y, cz, false); m.rotation.x = -Math.PI / 2;
    const lip = roundedShape(w + 0.62, d + 0.62, 0.42), hole = roundedShape(w, d, 0.2); lip.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(lip, { depth: 0.22, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 4, curveSegments: 10 });
    const rimM = T.wood({ base: '#6d2e17', dark: '#35120a', light: '#a8592f', planks: 3, seed: 14, size: 512, repeat: [0.3, 0.3] });
    const l = add(g, std({ ...rimM, roughness: 0.32 }), 0, 0.06, cz); l.rotation.x = -Math.PI / 2;
  }

  /* ----- tiles ----- */
  const tiles = [];
  {
    const sh = roundedShape(1.02, 1.02, 0.17), g = new THREE.ExtrudeGeometry(sh, { depth: TH - 0.06, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 8 });
    planarUV(g, 1.08, 1.08); g.rotateX(-Math.PI / 2); g.translate(0, 0.03, 0);
    const side = std({ color: '#fdfcf8', roughness: 0.35 }), gold = std({ color: '#e9ab25', roughness: 0.25, metalness: 0.7 });
    for (let i = 0; i < COUNT; i++) {
      const top = std({ roughness: 0.62, envMapIntensity: 0.55, roughnessMap: T0, emissive: '#ffffff', emissiveIntensity: 0 }), p = tilePos(i);
      const m = add(g, [top, i === WIN ? gold : side], p.x, p.y - TH, p.z);
      m.userData.tile = i; tiles.push({ m, top, y: p.y - TH, off: 0, vel: 0, glow: 0 });
    }
  }
  const outline = (() => { const s = roundedShape(1.17, 1.17, 0.22); s.holes.push(roundedShape(1.05, 1.05, 0.18)); const g = new THREE.ShapeGeometry(s, 8); g.rotateX(-Math.PI / 2); return g; })();
  const ring = (c) => { const m = new THREE.Mesh(outline, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0, depthWrite: false, toneMapped: false })); scene.add(m); return m; };
  const here = ring('#ffffff'), aim = ring('#ffd23f'); let hereI = -1, aimI = -1;

  /* ----- bulbs along the steps ----- */
  const BC = ['#ff2d47', '#ffffff', '#3f78ff'].map((c) => new THREE.Color(c)), bulbs = [];
  for (let r = 0; r < 7; r++) for (let k = 0; k < 12; k++) bulbs.push(V(-3.03 + k * 0.551, (r + 1) * RISE - 0.1, -r * PZ + PZ / 2 + 0.03));
  for (let k = 0; k < 12; k++) bulbs.push(V(-3.03 + k * 0.551, SHELF_Y - 0.1, SHELF_Z + 0.8));
  const stepBulbs = bulbs.length;
  const posts = [[V(-9, 13, -16), V(9, 13, -16), 3], [V(-9, 10.6, -16), V(9, 10.6, -16), 2.2], [V(-9, 13, -16), V(-11, 9, 3), 2], [V(9, 13, -16), V(11, 9, 3), 2]];
  for (const [a, b, sag] of posts) {
    const pts = []; for (let i = 0; i <= 30; i++) { const k = i / 30, p = a.clone().lerp(b, k); p.y -= Math.sin(k * Math.PI) * sag; pts.push(p); if (i % 2 && i) bulbs.push(p.clone().add(V(0, -0.16, 0))); }
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.025, 5), std({ color: '#10142e', roughness: 0.8 }), 0, 0, 0, false);
  }
  for (const p of [V(-9, 13, -16), V(9, 13, -16)]) add(new THREE.CylinderGeometry(0.11, 0.14, p.y + 5, 10), std({ color: '#e8eaf6', roughness: 0.5 }), p.x, (p.y - 5) / 2, p.z, false);
  const bulbM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), bulbs.length);
  const O = new THREE.Object3D();
  bulbs.forEach((p, i) => { O.position.copy(p); O.scale.setScalar(i < stepBulbs ? 1 : 2.3); O.updateMatrix(); bulbM.setMatrixAt(i, O.matrix); bulbM.setColorAt(i, BC[i % 3]); }); O.scale.setScalar(1);
  bulbM.frustumCulled = false; scene.add(bulbM);
  let party = 0;

  /* ----- glow points: bulb halos, sparks and fireworks share one shader ----- */
  const glowTex = T.glow();
  function points(n) {
    const g = new THREE.BufferGeometry(), a = { position: new Float32Array(n * 3), color: new Float32Array(n * 3), size: new Float32Array(n) };
    g.setAttribute('position', new THREE.BufferAttribute(a.position, 3)); g.setAttribute('color', new THREE.BufferAttribute(a.color, 3)); g.setAttribute('size', new THREE.BufferAttribute(a.size, 1));
    const m = new THREE.ShaderMaterial({ uniforms: { map: { value: glowTex }, k: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float size;attribute vec3 color;varying vec3 c;uniform float k;void main(){c=color;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=min(size*k/-p.z,220.);}',
      fragmentShader: 'uniform sampler2D map;varying vec3 c;void main(){gl_FragColor=vec4(c*texture2D(map,gl_PointCoord).a,1.);}' });
    const o = new THREE.Points(g, m); o.frustumCulled = false; scene.add(o); return { o, a, g, m, n };
  }
  const halo = points(bulbs.length);
  bulbs.forEach((p, i) => p.toArray(halo.a.position, i * 3));
  const spark = points(1100), sp = Array.from({ length: spark.n }, () => ({ life: 0 })); let spi = 0;
  function emit(p, v, c, size, life, grav = 4, drag = 1.5) { const s = sp[spi]; s.p = p.clone(); s.v = v; s.c = c; s.size = size; s.life = s.max = life; s.g = grav; s.d = drag; spi = (spi + 1) % spark.n; }
  const rand = (a, b) => a + Math.random() * (b - a);
  const ball = (r) => { const v = V(rand(-1, 1), rand(-1, 1), rand(-1, 1)); return v.normalize().multiplyScalar(r); };
  function puff(p, n = 10, c = '#ffffff', r = 2, size = 0.3) { const k = new THREE.Color(c).multiplyScalar(0.55); for (let i = 0; i < n; i++) { const v = ball(rand(0.4, 1) * r); v.y = Math.abs(v.y) * 0.7; emit(p, v, k, rand(0.5, 1) * size, rand(0.3, 0.6), 3, 3); } }
  function firework(p) { const c = BC[(Math.random() * 3) | 0], R = rand(6, 9); for (let i = 0; i < 90; i++) emit(p, ball(R * rand(0.86, 1)), c, 0.62, rand(1.1, 1.9), 2.4, 1.15); emit(p, V(), BC[1], 7, 0.18, 0); }

  /* ----- instanced confetti, droplets and ping-pong balls ----- */
  function pool(geo, mat, n, cast) { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; m.castShadow = cast; m.receiveShadow = true; O.scale.setScalar(0); O.updateMatrix(); for (let i = 0; i < n; i++) { m.setMatrixAt(i, O.matrix); m.setColorAt(i, BC[i % 3]); } O.scale.setScalar(1); scene.add(m); return { m, items: Array.from({ length: n }, () => ({ on: false })), i: 0, live: false }; }
  const conf = pool(new THREE.PlaneGeometry(0.17, 0.1), std({ side: THREE.DoubleSide, roughness: 0.4 }), 320, false);
  const drops = pool(new THREE.SphereGeometry(0.05, 8, 6), std({ color: '#ffffff', roughness: 0.08, metalness: 0.1 }), 130, false);
  const pong = pool(new THREE.SphereGeometry(0.16, 18, 14), std({ color: '#ffffff', roughness: 0.38 }), 60, true);
  pong.items.forEach((_, i) => pong.m.setColorAt(i, new THREE.Color(i % 4 ? '#ffffff' : '#ffb27a')));
  const spawn = (P, o) => { Object.assign(P.items[P.i], { on: true, ...o }); const i = P.i; P.i = (P.i + 1) % P.items.length; P.live = true; return i; };
  const conf1 = (p, v) => { const i = spawn(conf, { p: p.clone(), v, r: rand(0, 6), s: rand(4, 11), t: rand(4, 7) }); conf.m.setColorAt(i, BC[(Math.random() * 3) | 0]); conf.m.instanceColor.needsUpdate = true; };
  const drinkColor = () => new THREE.Color(mode === 'dry' ? '#ff4d74' : '#ffb01f');
  function splash(p, n = 22, k = 1) { const c = drinkColor(); for (let i = 0; i < n; i++) { const a = rand(0, 6.28), r = rand(0.4, 1.6) * k, j = spawn(drops, { p: p.clone().add(V(rand(-0.1, 0.1), 0, rand(-0.1, 0.1))), v: V(Math.cos(a) * r, rand(2.4, 5) * k, Math.sin(a) * r), s: rand(0.6, 1.5) }); drops.m.setColorAt(j, i % 5 ? c : BC[1]); } drops.m.instanceColor.needsUpdate = true; }
  [[-3.9, 4.6], [-4.3, 0.4], [3.8, -1.4], [4.2, 5.2], [3.7, 1.2]].forEach(([x, z]) => spawn(pong, { p: V(x, 0.16, z), v: V(), rest: true }));

  /* ----- cups ----- */
  const CG = cupGeo(), mInner = std({ color: '#fbfaf7', roughness: 0.4, side: THREE.DoubleSide });
  const cupMat = (color, letter) => std({ map: T.cupWrap(color, letter), roughness: 0.3, envMapIntensity: 1.15 });
  function cupMesh(mat) { const g = new THREE.Group(); add(CG.outer, mat, 0, 0, 0, true, g); add(CG.inner, mInner, 0, 0, 0, false, g); return g; }
  const mRed = cupMat('#d5142e', '');
  const giant = cupMesh(std({ map: T.giantWrap(), roughness: 0.32 })); giant.scale.setScalar(8.6); giant.position.set(0, 0, -12.4); giant.rotation.y = 0.78; scene.add(giant);
  for (const [x, z, n, y] of [[-4.1, 2.6, 5, 0.2], [-4.25, -3.4, 3, 1], [4.15, -5.4, 4, 2]]) for (let i = 0; i < n; i++) { const c = cupMesh(mRed); c.scale.setScalar(1.5); c.position.set(x, 0.0 + i * 0.27, z); c.rotation.y = y + i; if (n > 3 || i < n) scene.add(c); }
  {
    const canG = new THREE.LatheGeometry([[0.001, 0], [0.24, 0], [0.3, 0.06], [0.3, 1.0], [0.262, 1.09]].map((a) => new THREE.Vector2(...a)), 32), p = canG.attributes.position, u = canG.attributes.uv;
    for (let i = 0; i < p.count; i++) u.setY(i, clamp((p.getY(i) - 0.04) / 0.98));
    const a = std({ map: T.canWrap('#1b46c9'), roughness: 0.24, metalness: 0.55 }), b = std({ map: T.canWrap('#d5142e'), roughness: 0.24, metalness: 0.55 });
    const lidG = new THREE.LatheGeometry([[0.262, 1.085], [0.268, 1.12], [0.25, 1.135], [0.236, 1.12], [0.23, 1.07], [0.001, 1.075]].map((q) => new THREE.Vector2(...q)), 32), lidM = std({ color: '#d7dbe4', roughness: 0.28, metalness: 0.9, side: THREE.DoubleSide }), tabG = new THREE.TorusGeometry(0.055, 0.018, 6, 16); tabG.scale(1, 1.5, 1); tabG.rotateX(Math.PI / 2); tabG.translate(0, 1.095, 0.05);
    for (const [m, x, z, r, tip] of [[a, 4.05, 2.7, 1.9], [b, 4.3, 3.6, 0.3], [a, -4.2, -0.9, 2.4], [b, -4.05, 5.5, 1, 1], [a, 4.2, -2.6, 4]]) { const c = add(canG, m, x, tip ? 0.32 : 0, z); add(lidG, lidM, 0, 0, 0, false, c); add(tabG, lidM, 0, 0, 0, false, c); c.scale.setScalar(1.08); c.rotation.set(tip ? Math.PI / 2 : 0, tip ? 0 : r, tip ? 0.6 : 0); }
  }
  const liqMatMap = (d) => T.liquid(d);
  const cups = new Map(), liqG = new THREE.CircleGeometry(1, 28); liqG.rotateX(-Math.PI / 2);
  const liqMat = std({ roughness: 0.2, emissive: '#ff9a1f', emissiveIntensity: 0.12 }), liqMaps = [liqMatMap(false), liqMatMap(true)];
  const SLOTS = { 1: [1, [[0, 0]]], 2: [0.8, [[-0.25, 0], [0.25, 0]]], 3: [0.7, [[-0.24, 0.18], [0.24, 0.18], [0, -0.22]]], 4: [0.68, [[-0.24, -0.23], [0.24, -0.23], [-0.24, 0.23], [0.24, 0.23]]] };
  const slotsFor = (n) => {
    if (SLOTS[n]) return SLOTS[n];
    const cols = n <= 9 ? 3 : 4, rows = Math.ceil(n / cols), s = n <= 6 ? 0.58 : n <= 9 ? 0.5 : 0.39, dx = n <= 9 ? 0.33 : 0.25, dz = n <= 6 ? 0.42 : n <= 9 ? 0.32 : 0.25;
    return (SLOTS[n] = [s, Array.from({ length: n }, (_, i) => { const row = Math.floor(i / cols), w = row === rows - 1 ? n - row * cols : cols; return [((i % cols) - (w - 1) / 2) * dx, (row - (rows - 1) / 2) * dz]; })]);
  };

  function addCup(p, drop = true) {
    const mat = cupMat(p.color, p.tag || '?'), g = cupMesh(mat), root = new THREE.Group(), pivot = new THREE.Group();
    const liq = new THREE.Mesh(liqG, liqMat); liq.receiveShadow = true; g.add(liq); pivot.add(g); root.add(pivot); scene.add(root);
    const tag = new THREE.Sprite(new THREE.SpriteMaterial({ map: T.nameTag(p.name, p.color), transparent: true, depthTest: false, toneMapped: false, opacity: 0 })); tag.scale.set(1.5, 0.42, 1); tag.center.set(0.5, 0); tag.renderOrder = 5; scene.add(tag);
    const c = { id: p.id, root, pivot, g, liq, tag, mat, tile: p.pos || 0, level: 1, want: 1, busy: false, sq: 0, sv: 0, slosh: V(), pv: V(), lp: V(), tagOn: 0, lobby: null };
    cups.set(p.id, c); g.rotation.y = -Math.PI / 4 + rand(-0.12, 0.12);
    place(c, true);
    if (drop) { c.busy = true; const y = root.position.y, i = cups.size; clock.tween(0.42, (k) => { root.position.y = y + (1 - k) * 5; root.rotation.z = (1 - k) * 1.2; }, ease.in).then(() => { c.busy = false; root.rotation.z = 0; c.sv = -7; puff(root.position, 8); sfx.add(i); }); root.position.y = y + 5; }
    return c;
  }
  function removeCup(id) { const c = cups.get(id); if (!c) return; cups.delete(id); scene.remove(c.root, c.tag); c.mat.map.dispose(); c.mat.dispose(); c.tag.material.map.dispose(); c.tag.material.dispose(); }
  function goal(c) {
    if (c.stand) return [c.stand, 1.2];
    if (lobbyOn) { const a = [...cups.values()], i = a.indexOf(c), n = a.length, per = n <= 6 ? n : Math.ceil(n / 2), r = Math.floor(i / per), inRow = Math.min(per, n - r * per), d = Math.min(0.92, 5.4 / per); return [V((i % per - (inRow - 1) / 2) * d, 0.0, 8.3 - r * 0.72), n <= 6 ? 1 : 0.84]; }
    const mates = [...cups.values()].filter((o) => o.tile === c.tile && !o.stand), [s, sl] = slotsFor(mates.length), [x, z] = sl[mates.indexOf(c)], p = tilePos(c.tile);
    return [V(p.x + x, p.y + tiles[c.tile].off, p.z + z), s * 1.1];
  }
  function place(c, now) { const [p, s] = goal(c); if (now) { c.root.position.copy(p); c.root.scale.setScalar(s); } return [p, s]; }

  /* ----- the sign ----- */
  const letters = []; let lobbyOn = true;
  {
    const k = 0.00166; let x = 0; const gap = 0.03, total = GLYPHS.reduce((s, g) => s + g[0] * k + gap, -gap);
    const cols = ['#d5142e', '#ffffff', '#1b46c9', '#ffffff', '#d5142e'];
    GLYPHS.forEach(([w, d], i) => {
      const g = new THREE.ExtrudeGeometry(glyphShapes(d, k), { depth: 0.42, bevelEnabled: true, bevelSize: 0.035, bevelThickness: 0.05, bevelSegments: 4, curveSegments: 8 }); g.translate((-w * k) / 2, 0.03, -0.21);
      const face = std({ color: cols[i], roughness: 0.28, roughnessMap: null, envMapIntensity: 1.2 }), side = std({ color: i % 2 ? '#1b46c9' : '#ffffff', roughness: 0.35 });
      const m = add(g, [face, side]), home = V(x + (w * k) / 2 - total / 2, 0, 0); x += w * k + gap;
      letters.push({ m, home, vel: 0, off: 0, tilt: 0, tv: 0 });
    });
  }
  const signSpot = (i, up) => (up ? letters[i].home.clone().multiplyScalar(1).add(V(0, SHELF_Y, SHELF_Z - 0.3)) : letters[i].home.clone().add(V(0, 0, 5.4 + Math.abs(i - 2) * 0.1)));
  letters.forEach((l, i) => l.m.position.copy(signSpot(i, false)));
  let signUp = false;
  async function moveSign(up) {
    if (signUp === up) return; signUp = up;
    await Promise.all(letters.map(async (l, i) => {
      const a = l.m.position.clone(), b = signSpot(i, up); await clock.wait(i * 0.07);
      await clock.tween(0.85, (k) => { l.m.position.lerpVectors(a, b, k); l.m.position.y += Math.sin(k * Math.PI) * 3.4; l.m.rotation.x = (up ? -1 : 1) * k * Math.PI * 2; }, ease.io);
      l.m.rotation.x = 0; l.vel = 2; puff(b, 8, '#ffffff', 2.4); sfx.hop(i);
    }));
  }

  /* ----- die ----- */
  const die = new THREE.Group(), dieIn = new THREE.Mesh(dieGeo(), FACE.map((n) => { const f = T.dieFace(n); return std({ map: f.map, normalMap: f.normalMap, roughness: 0.22 }); }));
  dieIn.castShadow = true; die.add(dieIn); die.visible = false; scene.add(die);
  const resTag = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, toneMapped: false })); resTag.visible = false; resTag.renderOrder = 6; scene.add(resTag);
  const resMaps = [0, 1, 2, 3, 4, 5, 6].map((n) => (n ? T.resultTag(n) : null));

  /* ----- card overlay ----- */
  const over = new THREE.Scene(), oc = new THREE.PerspectiveCamera(30, 1, 0.1, 40); over.environment = scene.environment; over.environmentIntensity = 0.3;
  over.add(new THREE.AmbientLight('#ffffff', 1.9)); const ol = new THREE.DirectionalLight('#ffffff', 1.5); ol.position.set(-2, 3, 6); over.add(ol);
  const dim = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ color: '#060d2b', transparent: true, opacity: 0 })); dim.position.z = -14; over.add(dim);
  const cardG = new THREE.Group(), CWD = 2.1, CHT = 2.9, cs = roundedShape(CWD, CHT, 0.15);
  const front = new THREE.Mesh(planarUV(new THREE.ShapeGeometry(cs, 10), CWD, CHT), new THREE.MeshPhysicalMaterial({ roughness: 0.5, clearcoat: 0.7, clearcoatRoughness: 0.22 })); front.position.z = 0.012;
  const back = new THREE.Mesh(planarUV(new THREE.ShapeGeometry(cs, 10), CWD, CHT), new THREE.MeshPhysicalMaterial({ map: T.cardBack(), roughness: 0.5, clearcoat: 0.7, clearcoatRoughness: 0.22 })); back.position.z = -0.012; back.rotation.y = Math.PI;
  const edge = new THREE.Mesh(new THREE.ExtrudeGeometry(cs, { depth: 0.022, bevelEnabled: false, curveSegments: 10 }), std({ color: '#ffffff', roughness: 0.7 })); edge.position.z = -0.011;
  cardG.add(front, back, edge); cardG.visible = false; over.add(cardG);
  const cardS = { y: 0, s: 1, px: 0, py: 0, tx: 0, ty: 0, up: false, bottom: 190, top: 64 };
  function layoutCard() {
    const D = 8, vh = 2 * D * Math.tan((oc.fov * Math.PI) / 360), u = vh / H, h = Math.max(120, H - cardS.top - cardS.bottom) * u, w = W * 0.86 * u;
    cardS.s = Math.min(h / CHT, w / CWD, 1.5); cardS.y = ((cardS.bottom - cardS.top) / 2) * u; cardS.D = D; cardS.u = u;
  }
  let cardRun = 0; // a newer show or hide always wins, even if the last one is still animating
  async function showCard(type, text, bottom = 190) {
    const run = ++cardRun; cardS.spin = 0; cardS.bottom = bottom; layoutCard();
    front.material.map?.dispose(); front.material.map = T.cardFront(type, mode, text); front.material.needsUpdate = true;
    cardG.visible = true; cardS.up = false; sfx.card(); buzz(12);
    await clock.tween(0.62, (k, raw) => {
      if (run !== cardRun) return;
      cardG.position.set(lerp(1.6, 0, k), lerp(-4.6, cardS.y, k), -cardS.D + Math.sin(raw * Math.PI) * 1.7);
      cardG.rotation.set(lerp(-0.9, 0, k), Math.PI * (1 - ease.io(raw)) , lerp(0.7, 0, k)); cardG.scale.setScalar(cardS.s); dim.material.opacity = raw * 0.62;
    }, ease.out);
    if (run === cardRun) cardS.up = true;
  }
  async function flipCard(type, text) { // swap the text on the back side of a full spin
    let done = false;
    await clock.tween(0.55, (k, raw) => { if (!cardG.visible) return; if (raw > 0.5 && !done) { done = true; front.material.map.dispose(); front.material.map = T.cardFront(type, mode, text); } cardS.spin = k * Math.PI * 2; cardG.rotation.y = cardS.spin; }, ease.io);
    cardS.spin = 0;
  }
  async function hideCard() {
    if (!cardG.visible) return; const run = ++cardRun; cardS.up = false; const y = cardG.position.y, o = dim.material.opacity;
    await clock.tween(0.3, (k) => { if (run !== cardRun) return; cardG.position.y = y + k * 6; cardG.rotation.z = -k * 0.4; cardG.rotation.x = k * 0.7; dim.material.opacity = o * (1 - k); }, ease.in);
    if (run === cardRun) { cardG.visible = false; dim.material.opacity = 0; }
  }
  function moveCard(bottom) { if (!cardG.visible) return; const a = { s: cardS.s, y: cardS.y }; cardS.bottom = bottom; layoutCard(); const b = { s: cardS.s, y: cardS.y }; clock.tween(0.25, (k) => { cardS.s = lerp(a.s, b.s, k); cardS.y = lerp(a.y, b.y, k); }, ease.out); }
  function cardRect() { const h = (CHT * cardS.s) / cardS.u, w = (CWD * cardS.s) / cardS.u, cy = H / 2 - cardS.y / cardS.u; return { x: W / 2 - w / 2, y: cy - h / 2, w, h }; }

  /* ----- camera ----- */
  const cam = { p: V(0, 4, 20), t: V(0, 1, 0), gp: V(0, 4, 20), gt: V(0, 1, 0), vp: V(), vt: V(), time: 0.5, yaw: 0, pitch: 0, peek: 0, trauma: 0 };
  let shot = null, safe = { top: 70, bottom: 120 };
  const deg = Math.PI / 180;
  function fitShot(pts, pitch, yaw, sideK = 0.95, align = 0) { // align: -1 sits on the bottom of the free area, 1 hangs from the top
    const d = V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)), f = d.clone().negate(), r = V().crossVectors(f, V(0, 1, 0)).normalize(), u = V().crossVectors(r, f);
    const tv = Math.tan((camera.fov * deg) / 2), th = tv * camera.aspect, yb = -1 + (2 * safe.bottom) / H, yt = 1 - (2 * safe.top) / H, t = V(); pts.forEach((p) => t.add(p)); t.divideScalar(pts.length);
    let D = 14; const q = V();
    for (let i = 0; i < 24; i++) {
      let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
      for (const p of pts) { q.copy(p).sub(t).addScaledVector(d, -D); const z = Math.max(0.5, q.dot(f)), x = q.dot(r) / z / th, y = q.dot(u) / z / tv; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const room = Math.max(0, (yt - yb - (y1 - y0)) / 2) * align;
      t.addScaledVector(r, ((x0 + x1) / 2) * D * th).addScaledVector(u, ((y0 + y1) / 2 - (yb + yt) / 2 - room) * D * tv);
      D = clamp(D * Math.max((x1 - x0) / (2 * sideK), (y1 - y0) / (yt - yb)) ** 0.85, 3, 90);
    }
    return { p: t.clone().addScaledVector(d, D), t };
  }
  const SHOTS = {
    lobby: () => fitShot([V(-3.35, 0, 5.7), V(3.35, 0, 5.7), V(-3.3, 3.4, 5.7), V(3.3, 3.4, 5.7), V(0, -0.3, 8.8)], 17 * deg, Math.sin(time * 0.25) * 0.09 + cam.yaw, 0.96, -0.85),
    board: () => fitShot([V(-3.3, 0, 1.5), V(3.3, 0, 1.5), V(-3.1, SHELF_Y + 1.4, SHELF_Z), V(3.1, SHELF_Y + 1.4, SHELF_Z)], (47 + cam.pitch * 20) * deg, cam.yaw, 0.97),
    dice: () => fitShot([V(-2.95, 0, 5.1), V(2.95, 0, 5.1), V(-2.95, 0.6, 0.6), V(2.95, 1.1, 0.6)], 56 * deg, 0, 0.98, -0.45),
    cup: () => { const c = cups.get(shot.id), q = c ? c.root.position : V(), y = c ? (c.busy ? tilePos(c.tile).y : q.y) : 0, p = V(clamp(q.x, -1.5, 1.5), y, q.z); return fitShot([p.clone().add(V(-2.35, -0.4, 1.5)), p.clone().add(V(2.35, -0.4, 1.5)), p.clone().add(V(0, 1.9, -2.4)), p.clone().add(V(0, 1.6, 0))], (37 + cam.pitch * 20) * deg, p.x * -0.07 + cam.yaw, 0.96, -0.75); },
    win: () => fitShot([V(-3.5, SHELF_Y - 1.3, SHELF_Z + 1), V(3.5, SHELF_Y - 1.3, SHELF_Z + 1), V(-2.7, 8.4, -12), V(2.7, 8.4, -12)], 7 * deg, Math.sin(time * 0.3) * 0.16 + cam.yaw, 0.96),
  };
  function look(name, id, time = 0.42) { shot = { name, id }; cam.time = time; cam.pitch = 0; cam.yaw = 0; }
  function damp(cur, goalV, vel, st, dt) { const w = 2 / st, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x); for (const a of ['x', 'y', 'z']) { const ch = cur[a] - goalV[a], tm = (vel[a] + w * ch) * dt; vel[a] = (vel[a] - w * tm) * e; cur[a] = goalV[a] + (ch + tm) * e; } }
  const shake = (k) => { if (!calm) cam.trauma = Math.min(1, cam.trauma + k); };

  /* ----- moves ----- */
  const press = (i, v = -2.6) => { tiles[i].vel += v; };
  async function hop(id, to, step = 0, { h = 0.95, t = 0.25, quiet } = {}) {
    const c = cups.get(id), a = c.root.position.clone(), s0 = c.root.scale.x; c.busy = true; c.sv = -3.2;
    await clock.wait(0.045);
    press(c.tile, 1.2); c.tile = to; const [b, s1] = goal(c); c.sv = 5;
    await clock.tween(t, (k) => { c.root.position.lerpVectors(a, b, k); c.root.position.y = lerp(a.y, b.y, k) + Math.sin(k * Math.PI) * h; c.root.scale.setScalar(lerp(s0, s1, k)); });
    c.sv = -6.5; c.busy = false; press(to); tiles[to].glow = Math.max(tiles[to].glow, 0.5); puff(b, 6, '#ffffff', 1.6, 0.24);
    if (!quiet) { sfx.hop(step); buzz(6); }
  }
  async function roll(n, aimV) {
    const r = throwDie(TRAY, aimV);
    die.visible = true; resTag.visible = false;
    // Turn the die inside its own frame so the winning number is the side that ends up on top.
    const q = new THREE.Quaternion().setFromUnitVectors(NORMALS[FACE.indexOf(n)], r.up), tw = new THREE.Quaternion().setFromAxisAngle(r.up, (Math.floor(Math.random() * 4) * Math.PI) / 2);
    dieIn.quaternion.copy(tw.multiply(q));
    let h = 0; sfx.throwIt(); const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();
    await clock.tween(r.time, (_, raw) => {
      const t = raw * r.time, f = t * r.rate, i = Math.min(r.frames.length - 1, Math.floor(f)), A = r.frames[i], B = r.frames[Math.min(r.frames.length - 1, i + 1)], k = f - i;
      die.position.set(lerp(A[0], B[0], k), lerp(A[1], B[1], k), lerp(A[2], B[2], k)); die.quaternion.copy(qa.set(A[3], A[4], A[5], A[6]).slerp(qb.set(B[3], B[4], B[5], B[6]), clamp(k)));
      while (h < r.hits.length && r.hits[h].t <= t) { const x = r.hits[h++]; sfx.die(x.power); buzz(4 + x.power * 14); shake(x.power * 0.28); if (x.power > 0.3) puff(x.p.clone().add(V(0, -0.35, 0)), 5, '#6f93ff', 1.6, 0.22); }
    });
    sfx.result(n); buzz(24); puff(die.position, 16, '#ffd23f', 3.4, 0.34);
    resTag.material.map = resMaps[n]; resTag.material.needsUpdate = true; resTag.visible = true; resTag.material.opacity = 1;
    const p = die.position.clone();
    await clock.tween(0.38, (k) => { resTag.position.set(p.x, p.y + 0.9 + k * 0.45, p.z); resTag.scale.setScalar(Math.max(0.01, k * 1.35)); }, ease.back);
    await clock.wait(0.34);
    clock.tween(0.3, (k) => { resTag.material.opacity = 1 - k; resTag.scale.setScalar(1.35 + k * 0.5); }).then(() => { resTag.visible = false; });
    return n;
  }
  function clearDie() { if (!die.visible) return; const s = die.position.clone(); clock.tween(0.3, (k) => { die.scale.setScalar(1 - k); die.position.y = s.y + k * 0.6; }, ease.in).then(() => { die.visible = false; die.scale.setScalar(1); }); }
  async function drink(id, amount = 0.3) {
    const c = cups.get(id); if (!c) return; const y0 = c.root.position.y; c.busy = true;
    await clock.tween(0.3, (k) => { c.root.position.y = y0 + k * 0.7; c.pivot.rotation.x = -k * 0.15; }, ease.out);
    const gulps = amount > 0.7 ? 4 : amount > 0.35 ? 3 : 2, a = c.want, b = Math.max(0, c.want - amount);
    for (let i = 0; i < gulps; i++) { sfx.gulp(); await clock.tween(0.17, (k) => { c.pivot.rotation.x = 0.55 + Math.sin(k * Math.PI) * 0.35; c.level = c.want = lerp(a, b, (i + k) / gulps); }); }
    splash(c.root.position.clone().add(V(0, 0.7, 0.1)), 14, 0.7); sfx.splash();
    await clock.tween(0.24, (k) => { c.pivot.rotation.x = 0.55 * (1 - k); c.root.position.y = y0 + 0.7 * (1 - k); }, ease.in);
    c.pivot.rotation.x = 0; c.busy = false; c.sv = -6; press(c.tile);
  }
  const refill = (id) => { const c = cups.get(id); if (c) clock.tween(0.5, (k) => { c.want = Math.max(c.want, k); c.level = Math.max(c.level, k); }); };
  async function slideBack(id, to) {
    const c = cups.get(id); sfx.back(); shake(0.25); c.busy = true;
    while (c.tile > to) { const a = c.root.position.clone(), y = tiles[c.tile]; c.tile--; const [b] = goal(c); y.vel -= 1; await clock.tween(0.15, (k) => { c.root.position.lerpVectors(a, b, k); c.root.position.y = lerp(a.y, b.y, b.y < a.y ? k * k : k) + 0.05; c.root.rotation.z = Math.sin((k + c.tile) * 7) * 0.22; }); puff(b, 4, '#ff8d9a', 1.4, 0.26); }
    c.root.rotation.z = 0; c.busy = false; c.sv = -7; press(to, -3); sfx.land();
  }
  async function launch(id, to) {
    const c = cups.get(id); press(c.tile, -3); c.sv = -8; await clock.wait(0.16); sfx.boost(); shake(0.3); tiles[c.tile].vel = 5; puff(c.root.position, 22, '#9db9ff', 3.6, 0.4);
    c.busy = true; const a = c.root.position.clone(), s = c.root.scale.x; c.tile = to; const [b, s1] = goal(c);
    await clock.tween(0.85, (k) => { c.root.position.lerpVectors(a, b, k); c.root.position.y = lerp(a.y, b.y, k) + Math.sin(k * Math.PI) * 2.7; c.root.rotation.x = -k * Math.PI * 2; c.root.scale.setScalar(lerp(s, s1, k)); if (Math.random() < 0.7) emit(c.root.position, ball(0.4), BC[(Math.random() * 3) | 0], 0.4, 0.5, 1); }, ease.io);
    c.root.rotation.x = 0; c.busy = false; c.sv = -8; press(to, -4); puff(b, 12, '#ffffff', 2.4); sfx.land(); buzz(18);
  }
  async function swap(a, b) {
    const A = cups.get(a), B = cups.get(b), pa = A.root.position.clone(), pb = B.root.position.clone(), ta = A.tile; sfx.swap(); A.tile = B.tile; B.tile = ta; A.busy = B.busy = true;
    const [ga, sa] = goal(A), [gb, sb] = goal(B), s1 = A.root.scale.x, s2 = B.root.scale.x;
    await clock.tween(1.05, (k) => {
      for (const [c, p, g, d, s0, s] of [[A, pa, ga, 1, s1, sa], [B, pb, gb, -1, s2, sb]]) { c.root.position.lerpVectors(p, g, k); const o = Math.sin(k * Math.PI); c.root.position.y += o * 1.9; c.root.position.x += o * d * 0.9; c.root.rotation.y = k * Math.PI * 4 * d; c.root.scale.setScalar(lerp(s0, s, k)); emit(c.root.position, ball(0.3), BC[d > 0 ? 0 : 2], 0.35, 0.45, 0); }
    }, ease.io);
    for (const c of [A, B]) { c.root.rotation.y = 0; c.busy = false; c.sv = -7; press(c.tile, -3); puff(c.root.position, 10); } sfx.land(); buzz(18);
  }
  function burst(kind, id) {
    const c = cups.get(id), p = c ? c.root.position.clone().add(V(0, 0.6, 0)) : V(0, 2, 0);
    if (kind === 'can') { sfx.can(); shake(0.75); buzz([20, 40, 50]); splash(p, 60, 1.35); puff(p, 26, '#ffffff', 4.5, 0.5); }
    if (kind === 'safe') { sfx.safe(); puff(p, 22, '#7da2ff', 2.6, 0.32); }
    if (kind === 'camera') { sfx.camera(); emit(p.clone().add(V(0, 0.4, 0.4)), V(), BC[1], calm ? 3 : 9, 0.3, 0); }
    if (kind === 'spark') { sfx.result(5); puff(p, 18, '#ff5d73', 3, 0.34); }
    if (kind === 'party') party = 1.5;
  }
  function cheers() { sfx.cheers(); for (const c of cups.values()) { c.sv = 9; splash(c.root.position.clone().add(V(0, 0.8 * c.root.scale.x, 0)), 7, 0.6); } party = 2; }
  let show = 0;
  async function celebrate(id) {
    const c = cups.get(id); shake(0.4); sfx.win(); buzz([30, 60, 30, 60, 90]); party = 60; look('win', id, 0.9);
    const a = c.root.position.clone(), b = signSpot(3, true).add(V(0, 1.36, 0)); c.busy = true; // up on the D
    await clock.tween(1.1, (k) => { c.root.position.lerpVectors(a, b, k); c.root.position.y += Math.sin(k * Math.PI) * 3; c.root.rotation.y = k * Math.PI * 4; c.root.scale.setScalar(lerp(1.1, 1.2, k)); }, ease.io);
    c.stand = b; c.busy = false; c.tagOn = 1; letters[3].vel = -3; letters[3].tv = 2; c.root.rotation.y = 0; c.sv = -9; show = 1e9; shake(0.5); fountain(46);
    for (let i = 0; i < 120; i++) conf1(V(rand(-2.4, 2.4), 7.2, -12.2), V(rand(-2.6, 2.6), rand(6, 12), rand(1, 6)));
  }
  function fountain(n) { let i = 0; const f = () => { if (i++ >= n) return; spawn(pong, { p: V(rand(-1.4, 1.4), 7, -12.4 + rand(-1, 1)), v: V(rand(-1.9, 1.9), rand(7, 10), rand(3.2, 6.4)), rest: false }); clock.wait(0.055).then(f); }; f(); }
  function calmDown() { show = 0; party = 0; for (const c of cups.values()) c.stand = null; pong.items.forEach((b, i) => { if (i > 4) b.on = false; }); pong.live = true; }

  /* ----- pointer ----- */
  const ray = new THREE.Raycaster(), P2 = new THREE.Vector2();
  const setRay = (x, y) => { P2.set((x / W) * 2 - 1, 1 - (y / H) * 2); ray.setFromCamera(P2, camera); };
  function pickTile(x, y) { setRay(x, y); const h = ray.intersectObjects(tiles.map((t) => t.m), false)[0]; if (!h) return -1; const i = h.object.userData.tile; press(i, -2); tiles[i].glow = 0.8; return i; }
  function pokeSign(x, y) { setRay(x, y); const h = ray.intersectObjects(letters.map((l) => l.m), false)[0]; if (!h) return false; const i = letters.findIndex((l) => l.m === h.object); letters[i].vel = 5; letters[i].tv = 3; puff(h.point, 10, '#ffffff', 2.6); sfx.hop(i); buzz(8); return true; }
  const peek = (dx, dy) => { cam.yaw = clamp(cam.yaw - dx * 0.006, -0.7, 0.7); cam.pitch = clamp(cam.pitch + dy * 0.004, -0.6, 0.8); cam.peek = 2.4; };
  const tilt = (x, y) => { cardS.tx = clamp(x / W, 0, 1) * 2 - 1; cardS.ty = clamp(y / H, 0, 1) * 2 - 1; };

  function setMode(m) { mode = m; tiles.forEach((t, i) => { t.top.map = T.tile(TILES[i], m); t.top.needsUpdate = true; }); liqMat.map = liqMaps[+(m === 'dry')]; liqMat.emissive.set(m === 'dry' ? '#ff2a5c' : '#ff9a1f'); liqMat.needsUpdate = true; }
  setMode('full');

  /* ----- per frame ----- */
  const wq = V(), col = new THREE.Color();
  function step(dt) {
    time += dt;
    // tiles and markers
    tiles.forEach((t) => { t.vel += (-t.off * 260 - t.vel * 15) * dt; t.off = clamp(t.off + t.vel * dt, -0.1, 0.14); t.glow = Math.max(0, t.glow - dt * 1.9); t.m.position.y = t.y + t.off; t.top.emissiveIntensity = t.glow * 0.4; });
    for (const [m, i, k] of [[here, hereI, 0.55], [aim, aimI, 0.95]]) { const on = i >= 0 ? k * (0.72 + Math.sin(time * 6) * 0.28) : 0; m.material.opacity = lerp(m.material.opacity, on, 1 - Math.exp(-dt * 10)); if (i >= 0) { const p = tilePos(i); m.position.set(p.x, p.y - TH + 0.03, p.z); const s = 1 + (m === aim ? Math.sin(time * 6) * 0.025 + 0.02 : 0); m.scale.set(s, 1, s); } m.visible = m.material.opacity > 0.01; }
    // cups
    for (const c of cups.values()) {
      const [g, s] = goal(c);
      if (!c.busy) { const k = 1 - Math.exp(-dt * 13); c.root.position.lerp(g, k); c.root.scale.setScalar(lerp(c.root.scale.x, s, k)); if (Math.abs(c.root.position.y - g.y) < 0.2) c.root.position.y = g.y; }
      c.sv += (-c.sq * 330 - c.sv * 15) * dt; c.sq = clamp(c.sq + c.sv * dt, -0.34, 0.34); c.g.scale.set(1 - c.sq * 0.55, 1 + c.sq, 1 - c.sq * 0.55);
      wq.copy(c.root.position).sub(c.lp).divideScalar(Math.max(dt, 0.001)); c.lp.copy(c.root.position); const acc = wq.clone().sub(c.pv).multiplyScalar(0.02); c.pv.copy(wq); c.slosh.x = clamp(c.slosh.x + acc.z * 0.5, -0.4, 0.4); c.slosh.z = clamp(c.slosh.z - acc.x * 0.5, -0.4, 0.4); c.slosh.multiplyScalar(Math.exp(-dt * 5));
      const y = 0.1 + c.level * 0.58, rr = 0.206 + (y / CUP_H) * 0.082; c.liq.position.y = y; c.liq.scale.setScalar(rr); c.liq.rotation.set(c.slosh.x * Math.cos(time * 13), 0, c.slosh.z * Math.cos(time * 13)); c.liq.visible = c.level > 0.03;
      c.tag.material.opacity = lerp(c.tag.material.opacity, c.tagOn, 1 - Math.exp(-dt * 9)); c.tag.visible = c.tag.material.opacity > 0.02; const d = camera.position.distanceTo(c.root.position), ts = d * 0.05; c.tag.scale.set(ts * 3.55, ts, 1); c.tag.position.set(c.root.position.x, c.root.position.y + CUP_H * c.root.scale.x + 0.12 + Math.sin(time * 3) * 0.04, c.root.position.z);
    }
    letters.forEach((l) => { l.vel += (-l.off * 120 - l.vel * 7) * dt; l.off += l.vel * dt; l.tv += (-l.tilt * 90 - l.tv * 5) * dt; l.tilt += l.tv * dt; const y = Math.max(-0.12, l.off); l.m.scale.y = l.m.scale.x * (1 + y * 0.5); l.m.rotation.z = l.tilt * 0.4; });
    // bulbs
    party = Math.max(0, party - dt);
    bulbs.forEach((p, i) => { const run = party > 0 ? 0.25 + 0.75 * +((Math.floor(time * 7) + i) % 3 === 0) : 0.78 + Math.sin(time * 1.7 + i * 1.3) * 0.18, c = BC[i % 3]; col.copy(c).multiplyScalar(0.35 + run * 0.9); bulbM.setColorAt(i, col); c.toArray(halo.a.color, i * 3); for (let j = 0; j < 3; j++) halo.a.color[i * 3 + j] *= run * 0.5; halo.a.size[i] = i < stepBulbs ? 0.42 : 1.5; });
    bulbM.instanceColor.needsUpdate = true; halo.g.attributes.color.needsUpdate = halo.g.attributes.size.needsUpdate = true;
    // sparks
    if (show > 0 && Math.random() < dt * 2.1) firework(V(rand(-9, 9), rand(12, 18), rand(-34, -26)));
    sp.forEach((s, i) => { if (s.life > 0) { s.life -= dt; s.v.y -= s.g * dt; s.v.multiplyScalar(Math.exp(-s.d * dt)); s.p.addScaledVector(s.v, dt); s.p.toArray(spark.a.position, i * 3); const k = clamp(s.life / s.max), f = Math.min(1, k * 1.8); spark.a.color[i * 3] = s.c.r * f; spark.a.color[i * 3 + 1] = s.c.g * f; spark.a.color[i * 3 + 2] = s.c.b * f; spark.a.size[i] = s.size * (0.5 + k * 0.5); } else spark.a.size[i] = 0; });
    for (const n of ['position', 'color', 'size']) spark.g.attributes[n].needsUpdate = true;
    if (show > 0 && Math.random() < dt * 26) conf1(V(rand(-5, 5), 12, rand(-13, -5)), V(rand(-1, 1), -1, rand(-0.5, 1.5)));
    if (conf.live) { conf.live = false; conf.items.forEach((c, i) => { if (!c.on) { O.scale.setScalar(0); } else { conf.live = true; O.scale.setScalar(1); const gy = groundAt(c.p.x, c.p.z) + 0.03; if (c.p.y > gy) { c.v.y -= 9 * dt; c.v.multiplyScalar(Math.exp(-dt * 2.4)); c.p.addScaledVector(c.v, dt); c.p.x += Math.sin(time * 3 + c.r) * dt * 0.8; c.r += c.s * dt; O.rotation.set(c.r, c.r * 0.7, 0); } else { O.rotation.set(-Math.PI / 2, 0, c.r); c.p.y = gy - 0.001; } c.t -= dt; if (c.t < 0) c.on = false; O.position.copy(c.p); } O.updateMatrix(); conf.m.setMatrixAt(i, O.matrix); }); conf.m.instanceMatrix.needsUpdate = true; }
    if (drops.live) { drops.live = false; drops.items.forEach((c, i) => { if (!c.on) O.scale.setScalar(0); else { drops.live = true; c.v.y -= 14 * dt; c.p.addScaledVector(c.v, dt); O.rotation.set(0, 0, 0); O.position.copy(c.p); O.scale.set(c.s, c.s * (1 + Math.abs(c.v.y) * 0.08), c.s); if (c.p.y < groundAt(c.p.x, c.p.z)) c.on = false; } O.updateMatrix(); drops.m.setMatrixAt(i, O.matrix); }); drops.m.instanceMatrix.needsUpdate = true; }
    if (pong.live) { pong.live = false; let snd = 0; pong.items.forEach((b, i) => { if (!b.on) O.scale.setScalar(0); else { if (!b.rest) { pong.live = true; b.v.y -= 13 * dt; const oz = b.p.z, g0 = groundAt(b.p.x, oz); b.p.addScaledVector(b.v, dt); let g = groundAt(b.p.x, b.p.z); if (g > g0 + 0.2 && b.p.y - 0.16 < g - 0.05) { b.p.z = oz; b.v.z = Math.abs(b.v.z) * 0.6; g = g0; } if (b.p.y - 0.16 < g) { b.p.y = g + 0.16; if (b.v.y < -1.2) { b.v.y *= -0.72; if (snd++ < 1 && Math.random() < 0.25) sfx.bounce(); } else { b.v.y = 0; b.v.multiplyScalar(Math.exp(-dt * 0.8)); if (b.v.lengthSq() < 0.01) b.rest = true; } } } O.position.copy(b.p); O.scale.setScalar(1); O.rotation.set(0, 0, 0); } O.updateMatrix(); pong.m.setMatrixAt(i, O.matrix); }); pong.m.instanceMatrix.needsUpdate = true; }
    O.scale.setScalar(1);
    // card
    if (cardG.visible && cardS.up) { cardS.px = lerp(cardS.px, cardS.tx, 1 - Math.exp(-dt * 6)); cardS.py = lerp(cardS.py, cardS.ty, 1 - Math.exp(-dt * 6)); cardG.position.set(0, cardS.y + Math.sin(time * 1.5) * 0.025, -cardS.D); cardG.scale.setScalar(cardS.s); cardG.rotation.set(cardS.py * 0.2 + Math.sin(time * 1.1) * 0.03, (cardS.spin || 0) + cardS.px * 0.3 + Math.sin(time * 0.9) * 0.06, 0); }
    // camera
    if (cam.peek > 0) cam.peek -= dt; else { cam.yaw *= Math.exp(-dt * 2.4); cam.pitch *= Math.exp(-dt * 2.4); }
    if (shot) { const g = SHOTS[shot.name](); cam.gp.copy(g.p); cam.gt.copy(g.t); }
    damp(cam.p, cam.gp, cam.vp, cam.time, dt); damp(cam.t, cam.gt, cam.vt, cam.time, dt);
    cam.trauma = Math.max(0, cam.trauma - dt * 1.5); const k = cam.trauma ** 2, t = time * 30;
    camera.position.copy(cam.p).add(wq.set(Math.sin(t * 1.7), Math.sin(t * 2.3), 0).multiplyScalar(k * 0.3)); camera.lookAt(cam.t); camera.rotateZ(Math.sin(t * 1.1) * k * 0.03);
  }
  function snap() { if (shot) { const g = SHOTS[shot.name](); cam.p.copy(g.p); cam.t.copy(g.t); cam.vp.set(0, 0, 0); cam.vt.set(0, 0, 0); } }
  function render() { renderer.clear(); renderer.render(scene, camera); if (cardG.visible || dim.material.opacity > 0) { renderer.clearDepth(); renderer.render(over, oc); } }
  let ratio = 2;
  function resize(w, h) { W = w; H = h; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, ratio)); renderer.setSize(w, h, false); camera.aspect = oc.aspect = w / h; camera.updateProjectionMatrix(); oc.updateProjectionMatrix(); const k = (renderer.getPixelRatio() * h) / (2 * Math.tan((camera.fov * deg) / 2)); halo.m.uniforms.k.value = spark.m.uniforms.k.value = k; layoutCard(); }
  function setRatio(r) { ratio = r; resize(W, H); }
  look('lobby');

  return {
    step, render, resize, setRatio, snap, look, setMode, addCup, removeCup, moveSign, roll, clearDie, hop, drink, refill, slideBack, launch, swap, burst, cheers, celebrate, calmDown, showCard, hideCard, flipCard, moveCard, cardRect, pickTile, pokeSign, peek, tilt, shake, renderer,
    get ratio() { return ratio; },
    setCalm(v) { calm = v; }, setSafe(top, bottom) { safe = { top, bottom }; }, setLobby(v) { lobbyOn = v; },
    mark(i) { hereI = i; }, target(i) { aimI = i; }, glow(i, v = 1) { tiles[i].glow = v; },
    tag(id) { for (const c of cups.values()) c.tagOn = c.id === id ? 1 : 0; }, tagAll(v) { for (const c of cups.values()) c.tagOn = v; },
    moveTo(id, i) { const c = cups.get(id); c.tile = i; }, scatter() { sfx.oops(); },
    dispose() { renderer.dispose(); },
  };
}
