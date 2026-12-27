// The emblem: one party cup with a star, lit like a product photo. Rendered once by render.mjs, never shipped.
import * as THREE from 'three';

// Same outline as the cup in the game (game/world/cups.js), base to lip.
const OUT = [[0.17, 0.035], [0.192, 0.028], [0.197, 0.004], [0.206, 0], [0.213, 0.006], [0.2165, 0.05], [0.2192, 0.096], [0.2228, 0.103], [0.2196, 0.112], [0.2222, 0.146], [0.2258, 0.153], [0.2226, 0.162], [0.257, 0.626], [0.2656, 0.636], [0.2684, 0.648], [0.2712, 0.7], [0.2748, 0.706], [0.2718, 0.715], [0.2765, 0.75], [0.2805, 0.768], [0.2855, 0.776], [0.2985, 0.776], [0.3085, 0.784], [0.3125, 0.8], [0.3105, 0.818], [0.3015, 0.83], [0.2905, 0.832]];
const INN = [[0.2905, 0.832], [0.2815, 0.822], [0.2775, 0.8], [0.2705, 0.742], [0.2505, 0.6], [0.2065, 0.05], [0.001, 0.045]];
const H = 0.832;
let seed = 7; const R = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };

// Rounds the profile's corners so highlights roll over the lip and rings.
function smooth(raw, n = 7) {
  const pts = []; raw.forEach((p, i) => { const q = raw[i - 1]; if (q && Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.06) for (let k = 1; k < 12; k++) pts.push([q[0] + ((p[0] - q[0]) * k) / 12, q[1] + ((p[1] - q[1]) * k) / 12]); pts.push(p); }); // long walls stay straight
  const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, 'centripetal'); return c.getPoints(pts.length * n).map((p) => new THREE.Vector2(Math.max(0.0005, p.x), p.y));
}
function shell(pts) { const g = new THREE.LatheGeometry(smooth(pts), 220), u = g.attributes.uv, p = g.attributes.position; for (let i = 0; i < u.count; i++) u.setY(i, p.getY(i) / H); return g; }
function star(g, r, round) { g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.43 : r; g[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.lineJoin = 'round'; g.lineWidth = round; }

function print() {
  const W = 4096, Y = 1536, [c, g] = canvas(W, Y); g.fillStyle = '#c4122a'; g.fillRect(0, 0, W, Y);
  const kx = W / (Math.PI * 2 * 0.241), ky = Y / H, at = (x, f) => { g.save(); g.translate(x, Y * (1 - 0.392 / H)); g.scale(kx, ky); f(); g.restore(); };
  // LatheGeometry starts at +z, so the seam faces the camera; the star goes on the far side and the cup is turned round.
  at(W / 2, () => { star(g, 0.206, 0.026); g.strokeStyle = '#fff6e4'; g.stroke(); g.fillStyle = '#c4122a'; star(g, 0.191, 0.022); g.fill(); g.strokeStyle = '#c4122a'; g.stroke(); star(g, 0.164, 0.02); g.fillStyle = g.strokeStyle = '#fff6e4'; g.fill(); g.stroke(); });
  for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(150,10,30,${0.1 + R() * 0.4})`; const x = W / 2 + (R() - 0.5) * 1100, y = Y * (0.25 + R() * 0.6), s = 0.6 + R() ** 6 * 7; g.beginPath(); g.ellipse(x, y, s, s * (0.5 + R()), R() * 3, 0, 7); g.fill(); } // chips in the ink
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 16; return t;
}
function wear() {
  const [c, g] = canvas(2048, 1024); g.fillStyle = 'rgb(0,74,0)'; g.fillRect(0, 0, 2048, 1024);
  for (let i = 0; i < 90; i++) { const x = R() * 2048, y = R() * 1024, r = 30 + R() * 130, k = g.createRadialGradient(x, y, 0, x, y, r); k.addColorStop(0, `rgba(0,150,0,${0.1 + R() * 0.22})`); k.addColorStop(1, 'rgba(0,150,0,0)'); g.fillStyle = k; g.fillRect(x - r, y - r, r * 2, r * 2); }
  for (let i = 0; i < 420; i++) { g.strokeStyle = `rgba(0,${150 + R() * 80},0,${0.15 + R() * 0.4})`; g.lineWidth = 0.6 + R() * 1.5; const x = R() * 2048, y = R() * 1024, a = R() * 7, l = 10 + R() * 110; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a) * l * 0.5 + 8, y + Math.sin(a) * l * 0.5, x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; return t;
}
function dents() {
  const [c, g] = canvas(1024, 512); g.fillStyle = '#808080'; g.fillRect(0, 0, 1024, 512);
  for (let i = 0; i < 26; i++) { const x = R() * 1024, y = 120 + R() * 280, r = 40 + R() * 90, k = g.createRadialGradient(x, y, 0, x, y, r), d = R() > 0.5 ? 0 : 255; k.addColorStop(0, `rgba(${d},${d},${d},.2)`); k.addColorStop(1, `rgba(${d},${d},${d},0)`); g.fillStyle = k; g.fillRect(x - r, y - r, r * 2, r * 2); }
  const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; return t;
}
// A dark studio at golden hour: a tall warm window on the left, a cool sky strip on the right, one lamp above.
function studio(r) {
  const s = new THREE.Scene(), box = (w, h, x, y, z, col, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color('#2a2450').multiplyScalar(0.55), side: THREE.BackSide })));
  box(3.4, 7.5, -6.2, 2.6, 3.6, '#ffe2b8', 11); box(1.1, 8, 6.4, 1.6, 0.6, '#8fb6ff', 9); box(6, 3, 0, 8, 1, '#ffe9cc', 4.5); box(9, 4, 0, -6, 3, '#6b2a18', 1.2); box(3.2, 5, 1.2, 1.4, 8, '#fff0dc', 1.5);
  const p = new THREE.PMREMGenerator(r), t = p.fromScene(s, 0.012).texture; p.dispose(); return t;
}
// Draws the cup on a clear background. `tilt` leans it, `up` is the camera's height angle in degrees.
export function renderCup(size, { tilt = -9, up = 17, zoom = 1 } = {}) {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(size, size, false); r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.02; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.setClearColor(0, 0);
  const s = new THREE.Scene(); s.environment = studio(r); const cup = new THREE.Group(), rough = wear(), bump = dents();
  const out = new THREE.Mesh(shell(OUT), new THREE.MeshPhysicalMaterial({ map: print(), roughnessMap: rough, roughness: 1, bumpMap: bump, bumpScale: 1.2, clearcoat: 0.7, clearcoatRoughness: 0.1, side: THREE.DoubleSide, sheen: 0.25, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ff5a3a') }));
  const inn = new THREE.Mesh(shell(INN), new THREE.MeshPhysicalMaterial({ color: '#efe6d6', roughness: 0.42, clearcoat: 0.4, clearcoatRoughness: 0.2, side: THREE.DoubleSide }));
  for (const m of [out, inn]) { m.castShadow = m.receiveShadow = true; cup.add(m); } cup.rotation.y = Math.PI + 0.1;
  const lean = new THREE.Group(); cup.position.y = -H / 2; lean.add(cup); lean.rotation.z = THREE.MathUtils.degToRad(tilt); s.add(lean);
  const key = new THREE.DirectionalLight('#ffe0b4', 1.7); key.position.set(-1.7, 2.6, 3); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 9; Object.assign(key.shadow.camera, { left: -0.7, right: 0.7, top: 0.7, bottom: -0.7, near: 1, far: 8 }); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.006; s.add(key);
  const a = THREE.MathUtils.degToRad(up), cam = new THREE.PerspectiveCamera(20, 1, 0.1, 20); cam.position.set(0, Math.sin(a) * 2.9, Math.cos(a) * 2.9).divideScalar(zoom); cam.lookAt(0, 0, 0); r.render(s, cam); return r.domElement;
}
