// Things standing around the drained pool that are built in code: hose, skateboard, grill, pool lights,
// smoke, a moth, fallen leaves, and the painted-on layers (chalk, skate marks, soft shadows).
import * as THREE from 'three';
import * as T from '../../textures.js';
import { std, lit, U } from '../shade.js';
import { V, at, merge, tint, softBox, lathe, rng, clamp } from '../common.js';

const col = new THREE.Color();
// Colour a shape corner by corner.
export function paint(g, fn) { const p = g.attributes.position, n = g.attributes.normal, a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) col.set(fn(p.getX(i), p.getY(i), p.getZ(i), n.getX(i), n.getY(i), n.getZ(i))).toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
const tube = (pts, r, seg, sides = 7) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), seg, r, sides);

/* ----- garden hose: a loose coil whose tail runs to the puddle it made ----- */
export function hose(x, y, z, tail) {
  const R = rng(21), pts = [], n = 66; for (let i = 0; i <= n; i++) { const a = (i / 12) * Math.PI * 2, turn = i / 12, r = 1.42 - turn * 0.07 + Math.sin(a * 1.3 + turn) * 0.07 + (R() - 0.5) * 0.03; pts.push(V(x + Math.cos(a) * r, y + 0.13 + Math.floor(turn) * 0.13 + (turn % 1) * 0.13, z + Math.sin(a) * r)); }
  const l = pts[pts.length - 1]; pts.push(V(l.x + 0.4, y + 0.5, l.z + 0.7)); for (const [tx, tz] of tail) pts.push(V(tx, y + 0.13, tz));
  const g = tube(pts, 0.125, 330, 7), u = g.attributes.uv, p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) col.set(Math.abs(u.getY(i) - 0.5) < 0.1 ? '#e2c353' : '#2f8a4c').toArray(c, i * 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  const e = pts[pts.length - 1], b = pts[pts.length - 2], a = Math.atan2(e.x - b.x, e.z - b.z), nozzle = at(at(lathe([[0.1, 0], [0.17, 0.02], [0.17, 0.3], [0.12, 0.36], [0.1, 0.7], [0.16, 0.76], [0.16, 0.84], [0.06, 0.84]], 12), 0, 0, 0, Math.PI / 2), e.x, e.y, e.z, 0, a);
  return { rubber: g, brass: tint(nozzle, '#c79a45') };
}

/* ----- skateboard, stood on its tail against a wall behind it, so its painted underside shows ----- */
export function skateboard(x, y, z, lean = 0.2) {
  const g = new THREE.BoxGeometry(1.36, 0.1, 5.3, 12, 1, 44), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const Z = p.getZ(i), a = Math.abs(Z), e = clamp((a - 1.95) / 0.7), w = Math.sqrt(1 - e * e * 0.985); p.setX(i, p.getX(i) * w); p.setY(i, p.getY(i) + Math.max(0, a - 1.6) ** 1.6 * 0.42 + (p.getX(i) / 0.68) ** 2 * 0.05); } g.computeVertexNormals();
  paint(g, (X, Y, Z, nx, ny) => { if (ny > 0.4) return '#20222b'; if (Math.abs(ny) < 0.4) return '#c99c62'; const b = Z + Math.abs(X) * 0.9; return b > 1.5 ? '#c8172c' : b > 1.22 ? '#f3ead9' : b > -0.9 ? '#1f8aa0' : b > -1.18 ? '#f3ead9' : b > -1.46 ? '#f3b52e' : '#0b1a47'; });
  const soft = [g], hard = []; for (const s of [-1, 1]) { hard.push(at(softBox(0.42, 0.2, 0.6, 0.05), 0, -0.14, s * 1.45), at(new THREE.CylinderGeometry(0.055, 0.055, 1.24, 8), 0, -0.3, s * 1.45, 0, 0, Math.PI / 2)); for (const q of [-1, 1]) soft.push(tint(at(lathe([[0.05, -0.16], [0.18, -0.16], [0.215, -0.1], [0.215, 0.1], [0.18, 0.16], [0.05, 0.16]], 16), q * 0.5, -0.3, s * 1.45, 0, 0, Math.PI / 2), '#f1dfb6')); }
  const place = (h) => at(h, x, y + 2.62 * Math.cos(lean), z, -Math.PI / 2 - lean); return { painted: soft.map(place), metal: hard.map((h) => tint(place(h), '#c6cbd2')) };
}

/* ----- the ice box: enamelled steel with a pressed cream band, a cream lid and nickel fittings. The boombox stands on it (top at 2.1) ----- */
export function cooler(x, y, z, turn = 0) {
  const W = 3.7, D = 2.3, place = (g) => at(g, x, y, z, 0, turn), soft = [], hard = [], box = (w, h, d, r, h0, c) => soft.push(tint(at(softBox(w, h, d, r, 1, 3), 0, h0 + h / 2, 0), c));
  box(W - 0.24, 0.14, D - 0.24, 0.05, 0, '#22181c'); box(W, 1.6, D, 0.17, 0.08, '#1c3f9c'); box(W + 0.05, 0.3, D + 0.05, 0.1, 0.86, '#efe3cb'); box(W - 0.06, 0.09, D - 0.06, 0.03, 1.63, '#0d1a40'); box(W + 0.14, 0.4, D + 0.14, 0.15, 1.7, '#f1e7d3');
  { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.13 : 0.31; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } s.closePath(); soft.push(tint(at(new THREE.ExtrudeGeometry(s, { depth: 0.04, bevelEnabled: false }), 0, 0.46, D / 2 - 0.01), '#efe3cb')); } // a pressed star under the latch
  hard.push(at(softBox(0.46, 0.5, 0.1, 0.04), 0, 1.7, D / 2 + 0.08), at(softBox(0.24, 0.62, 0.1, 0.04), 0, 1.6, D / 2 + 0.15), at(new THREE.CylinderGeometry(0.07, 0.07, 0.56, 10), 0, 1.92, D / 2 + 0.12, 0, 0, Math.PI / 2)); // latch
  hard.push(at(new THREE.CylinderGeometry(0.1, 0.1, 0.16, 10), W / 2 - 0.42, 0.3, D / 2 + 0.06, Math.PI / 2), at(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 12), W / 2 - 0.42, 0.3, D / 2 + 0.14, Math.PI / 2)); // drain
  for (const s of [-1, 1]) { hard.push(tube([V(s * (W / 2 + 0.03), 1.3, -0.62), V(s * (W / 2 + 0.2), 1.12, -0.6), V(s * (W / 2 + 0.26), 0.86, -0.5), V(s * (W / 2 + 0.27), 0.82, 0), V(s * (W / 2 + 0.26), 0.86, 0.5), V(s * (W / 2 + 0.2), 1.12, 0.6), V(s * (W / 2 + 0.03), 1.3, 0.62)], 0.055, 18, 7)); for (const q of [-1, 1]) hard.push(at(softBox(0.1, 0.3, 0.26, 0.04), s * (W / 2 + 0.03), 1.32, q * 0.62), at(softBox(0.24, 0.24, 0.24, 0.05), s * (W / 2 - 0.08), 0.16, q * (D / 2 - 0.08))); }
  return { painted: soft.map(place), metal: hard.map((g) => tint(place(g), '#c9ccd0')) };
}

/* ----- kettle grill on the patio ----- */
export function grill(x, y, z, s = 1) {
  const bowl = lathe([[0, -1.18], [0.5, -1.12], [0.98, -0.82], [1.26, -0.4], [1.36, 0], [1.4, 0.03], [1.36, 0.06]], 30), lid = lathe([[1.42, 0.08], [1.4, 0.16], [1.28, 0.56], [0.98, 0.94], [0.52, 1.18], [0, 1.26]], 30), q = [tint(bowl, '#7d1826'), tint(at(lid, 0.34, 0.1, 0, 0, 0, -0.2), '#8f1c2b')], m = [];
  m.push(at(new THREE.TorusGeometry(0.2, 0.045, 6, 14), 0.62, 1.52, 0, 0, 0, -0.2)); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5, dx = Math.cos(a), dz = Math.sin(a); m.push(tube([V(dx * 0.8, -0.8, dz * 0.8), V(dx * 1.3, -3, dz * 1.3)], 0.055, 2, 7)); if (i) q.push(tint(at(new THREE.CylinderGeometry(0.34, 0.34, 0.14, 16), dx * 1.34, -2.75, dz * 1.34, 0, -a, Math.PI / 2), '#22222b')); }
  m.push(at(new THREE.CylinderGeometry(0.86, 0.86, 0.05, 22), 0, -2.1, 0)); const place = (g) => at(g, x, y + 3.05 * s, z, 0, 0, 0, s); return { painted: q.map(place), metal: m.map((g) => tint(place(g), '#b9bcc4')), mouth: V(x - 0.7 * s, y + 3.35 * s, z) };
}

/* ----- underwater light: a chrome ring with a glass eye in the pool wall ----- */
export const poolLamp = (x, y, z, ry = 0) => ({ metal: [tint(at(at(lathe([[0.62, 0], [0.86, 0.02], [0.88, 0.1], [0.8, 0.16], [0.66, 0.12]], 28), 0, 0, 0, Math.PI / 2), x, y, z, 0, ry), '#d5dbe0'), ...[0, 1, 2, 3].map((i) => tint(at(new THREE.SphereGeometry(0.05, 6, 5), x + Math.cos(i * 1.571 + 0.78) * 0.78, y + Math.sin(i * 1.571 + 0.78) * 0.78, z + 0.13), '#8b9096'))], glass: at(at(new THREE.SphereGeometry(0.66, 22, 7, 0, 6.2832, 0, 1.2), 0, -0.24, 0, 0, 0, 0, [1, 0.55, 1]), 0, 0, 0, Math.PI / 2).applyMatrix4(new THREE.Matrix4().makeTranslation(x, y, z + 0.03)) });

/* ----- smoke: a handful of soft billows, moved entirely on the graphics chip ----- */
export function smoke(p, n = 16) {
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); const s = new Float32Array(n); for (let i = 0; i < n; i++) s[i] = i / n; g.setAttribute('seed', new THREE.InstancedBufferAttribute(s, 1)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, at: { value: p.clone() }, tone: { value: new THREE.Color('#cdb9b8') }, k: { value: 0.32 } },
    vertexShader: 'attribute float seed; uniform float uTime; uniform vec3 at; varying vec2 u2; varying float a, r; void main(){ float t = fract(seed + uTime * .055), w = seed * 40.; r = w + t * 1.6; vec3 p = at + vec3(t * t * 3.4 + sin(w + t * 5.) * .35 * t, t * 8.5, -t * 1.2); a = smoothstep(0., .05, t) * pow(1. - t, 1.7); vec4 c = viewMatrix * vec4(p, 1.); float s = 1.25 + t * 4.; c.xy += mat2(cos(r), -sin(r), sin(r), cos(r)) * position.xy * s; gl_Position = projectionMatrix * c; u2 = uv - .5; }',
    fragmentShader: 'uniform vec3 tone; uniform float k; varying vec2 u2; varying float a, r; float n2(vec2 p){ return sin(p.x * 7. + r * 2.) * sin(p.y * 6. - r) * .5 + .5; } void main(){ float d = length(u2) * 2., m = smoothstep(1., .1, d + n2(u2 * 1.4 + r) * .28 - .1); gl_FragColor = vec4(tone, m * m * a * k);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 3; return o;
}

/* ----- a moth that will not leave one bulb alone ----- */
export function moth(home) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, -0.15, 0, 0, 0.17, 0.36, 0, -0.17, 0, 0, 0.17, 0.27, 0, 0.23, 0.36, 0, -0.17, 0, 0, -0.15, -0.36, 0, -0.17, 0, 0, 0.17, 0, 0, 0.17, -0.36, 0, -0.17, -0.27, 0, 0.23]), 3));
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uTime: U.uTime, tone: { value: new THREE.Color('#e8cfa2') }, near: { value: 1 } }, vertexShader: 'uniform float uTime; varying float w; void main(){ vec3 p = position; float f = sin(uTime * 46.) * .95 + .25; w = abs(p.x); p.y += w * f; p.x *= 1. - .3 * abs(f); p *= .7; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }', fragmentShader: 'uniform vec3 tone; uniform float near; varying float w; void main(){ gl_FragColor = vec4(tone * (.22 + near) * (1. - w * .9), 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.visible = false;
  return { mesh: o, step(time, night, calm) { o.visible = !calm && night > 0.3; if (!o.visible) return; const a = time * 3.1 + Math.sin(time * 1.7) * 1.3, r = 0.62 + Math.sin(time * 2.3) * 0.26 + Math.sin(time * 0.61) * 0.2; o.position.set(home.x + Math.cos(a) * r, home.y + Math.sin(time * 2.9) * 0.42 + Math.sin(time * 5.3) * 0.13, home.z + Math.sin(a) * r); o.rotation.set(0.5 + Math.sin(time * 4) * 0.4, -a, 0.3); m.uniforms.near.value = 0.75 / (0.3 + r * r); } };
}

/* ----- dry leaves blown into the corners ----- */
export function dryLeaves(n, floorY, spots) {
  const [c, g] = T.make(64, 128); g.translate(32, 64); const f = g.createLinearGradient(-26, 0, 26, 0); f.addColorStop(0, '#b9b0a2'); f.addColorStop(0.5, '#f6efe2'); f.addColorStop(1, '#cfc6b6'); g.fillStyle = f; g.beginPath(); g.moveTo(0, -60); g.bezierCurveTo(34, -30, 30, 26, 0, 48); g.bezierCurveTo(-30, 26, -34, -30, 0, -60); g.fill(); g.strokeStyle = '#7d705c'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -56); g.lineTo(0, 62); g.stroke(); g.lineWidth = 1.4; for (let y = -34; y < 36; y += 13) for (const s of [-1, 1]) { g.beginPath(); g.moveTo(0, y + 8); g.lineTo(s * 20, y - 6); g.stroke(); }
  const q = new THREE.PlaneGeometry(0.36, 0.72, 2, 4); q.rotateX(-Math.PI / 2); const p = q.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, 0.03 + (p.getX(i) / 0.18) ** 2 * 0.07 + (p.getZ(i) / 0.36) ** 2 * 0.1); q.computeVertexNormals();
  const R = rng(77), O = new THREE.Object3D(), m = new THREE.InstancedMesh(q, std({ map: T.tex(c, { aniso: 2 }), alphaTest: 0.5, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 0.8 }, { key: 'dry' }), n), tones = ['#a8622c', '#c98a3c', '#7d4a2a', '#b5512b', '#8d7a3c', '#d1a04e'];
  for (let i = 0; i < n; i++) { const s = spots[i % spots.length], a = R() * 6.283, r = Math.sqrt(R()) * s[2]; O.position.set(s[0] + Math.cos(a) * r * (s[3] || 1), floorY + (s[4] || 0) + R() * 0.03, s[1] + Math.sin(a) * r); O.rotation.set((R() - 0.5) * 0.5, R() * 6.283, (R() - 0.5) * 0.7); O.scale.setScalar(0.7 + R() * 0.75); O.updateMatrix(); m.setMatrixAt(i, O.matrix); m.setColorAt(i, col.set(tones[(R() * 6) | 0])); } m.frustumCulled = false; m.receiveShadow = false; return m;
}

/* ----- soft shadows of everything on the floor: red = tucked underneath, green = cast away from the sun ----- */
export function shadeMap(rect, list) {
  const S = 1024, [c, g] = T.make(S), [x0, z0, w, d] = rect, k = S / w, kz = S / d; g.fillStyle = '#000'; g.fillRect(0, 0, S, S); g.globalCompositeOperation = 'lighter';
  const blob = (x, z, rx, rz, turn, tone, a) => { g.save(); g.translate((x - x0) * k, (z - z0) * kz); g.scale(k, kz); g.rotate(-turn); g.scale(rx, rz); const f = g.createRadialGradient(0, 0, 0, 0, 0, 1); f.addColorStop(0, `rgba(${tone},${a})`); f.addColorStop(0.45, `rgba(${tone},${a * 0.8})`); f.addColorStop(1, `rgba(${tone},0)`); g.fillStyle = f; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore(); };
  for (const o of list) { const [x, z, rx, rz = rx, turn = 0, h = 0, a = 0.9] = o; blob(x, z, rx * 1.5, rz * 1.5, turn, '255,0,0', a); if (h) { const L = h * 1.3, n = 7; for (let i = 0; i <= n; i++) { const t = i / n; blob(x + L * t, z - L * 0.2 * t, rx * (1.05 + t * 0.35), rz * (1.05 + t * 0.35), turn, '0,255,0', 0.34 * (1 - t * 0.55)); } } }
  const t = T.tex(c); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

/* ----- drawn on the floor: red = chalk, green = skate rubber, blue = damp ----- */
export function markMap(rect) {
  const [x0, z0, w, d] = rect, W = 1024, H = Math.round((W * d) / w), [c, g] = T.make(W, H), k = W / w, R = rng(12); g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round'; g.scale(k, k); g.translate(-x0, -z0);
  const skid = (pts, a) => { for (const off of [-0.24, 0.24]) for (let i = 0; i < 5; i++) { g.strokeStyle = `rgba(0,255,0,${a * (0.25 + R() * 0.35)})`; g.lineWidth = 0.05 + R() * 0.07; const j = off + (R() - 0.5) * 0.1; g.beginPath(); g.moveTo(pts[0] + j, pts[1]); g.bezierCurveTo(pts[2] + j, pts[3] + j, pts[4] + j, pts[5] + j, pts[6] + j, pts[7] + j); g.stroke(); } };
  skid([4.6, -15.6, 5.2, -22, 8.4, -26, 12.8, -28], 1); skid([12.6, -17, 9.4, -20, 7, -25, 6.2, -32.6], 0.8); skid([-12.6, -29, -9, -29.5, -3, -29, 1.6, -31.6], 0.9); skid([-4.8, -16.4, -6, -21, -10, -23, -12.8, -22.4], 0.6);
  // Chalk skips over the grout, so every line is laid down as many short dabs.
  const chalk = (pts, close, wd = 0.13) => { const P = close ? [...pts, pts[0]] : pts; for (let i = 1; i < P.length; i++) { const [ax, az] = P[i - 1], [bx, bz] = P[i], L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 0.05); for (let j = 0; j <= n; j++) { const t = j / n; g.fillStyle = `rgba(255,0,0,${0.15 + R() * 0.55})`; const s = wd * (0.5 + R() * 0.7); g.fillRect(ax + (bx - ax) * t - s / 2 + (R() - 0.5) * 0.05, az + (bz - az) * t - s / 2 + (R() - 0.5) * 0.05, s, s); } } };
  const star = (x, z, r, rot = 0) => chalk(Array.from({ length: 10 }, (_, i) => { const a = (i / 10) * 6.283 - 1.571 + rot, q = i % 2 ? r * 0.42 : r; return [x + Math.cos(a) * q, z + Math.sin(a) * q]; }), true);
  star(7.9, -23.9, 1.15, 0.2); star(10.4, -25.5, 0.6, -0.3); star(5.9, -30.6, 0.55, 0.5);
  // a wobbly party cup, an arrow and a tally of games won
  chalk([[9.4, -22.2], [9.7, -19.9], [10.9, -19.8], [11.4, -22.1]], true); chalk([[9.35, -22.2], [10.4, -22.55], [11.45, -22.1]], false); chalk([[9.52, -21.4], [11.25, -21.35]], false, 0.09);
  for (let i = 0; i < 4; i++) chalk([[-10.9 + i * 0.36, -19.9 + R() * 0.12], [-10.8 + i * 0.36, -18.7 + R() * 0.12]], false); chalk([[-11.2, -18.9], [-9.4, -19.7]], false); for (let i = 0; i < 2; i++) chalk([[-8.9 + i * 0.36, -19.9], [-8.8 + i * 0.36, -18.7]], false);
  chalk([[-3.9, -30.9], [-1.2, -30.5]], false); chalk([[-1.9, -31.1], [-1.2, -30.5], [-2, -30]], false);
  const t = T.tex(c); t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; return t;
}

/* ----- enamel depth signs and a chalk scoreboard, all on one sheet ----- */
export function signSheet() {
  const [c, g] = T.make(1024, 512), R = rng(9), cell = (cx, cy, lines, fg = '#0b1a47') => { const w = 512, h = 256; g.save(); g.translate(cx * w, cy * h); g.beginPath(); g.rect(0, 0, w, h); g.clip(); for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) { g.fillStyle = ['#f1ebdc', '#e6decb', '#ebe5d4'][(x * 3 + y * 5) % 3]; g.fillRect(x * 64 + 1.5, y * 64 + 1.5, 61, 61); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x * 64 + 5, y * 64 + 5, 50, 4); }
    g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle'; lines.forEach((l, i) => { T.fit(g, l, w - 70, h * (lines.length > 1 ? 0.4 : 0.66)); g.fillText(l, w / 2, h * ((i + 0.5) / lines.length) + 6); }); g.strokeStyle = '#8fa39c'; g.lineWidth = 3; for (let x = 0; x <= 8; x++) { g.beginPath(); g.moveTo(x * 64, 0); g.lineTo(x * 64, h); g.stroke(); } for (let y = 0; y <= 4; y++) { g.beginPath(); g.moveTo(0, y * 64); g.lineTo(w, y * 64); g.stroke(); }
    g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 60; i++) { g.globalAlpha = 0.2 + R() * 0.6; g.fillRect(R() * w, R() * h, 2 + R() * 9, 1 + R() * 5); } g.globalAlpha = 1; for (const [x, y] of [[0, 0], [w, h], [w, 0]]) if (R() > 0.4) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + (x ? -1 : 1) * (30 + R() * 40), y); g.lineTo(x, y + (y ? -1 : 1) * (24 + R() * 34)); g.fill(); } g.restore(); };
  cell(0, 0, ['5 FT']); cell(1, 0, ['NO', 'DIVING']); cell(0, 1, ['DEEP END']);
  // chalk scoreboard straight on the plaster
  g.save(); g.translate(512, 256); g.lineCap = 'round'; const line = (ax, ay, bx, by, w = 6) => { const n = Math.hypot(bx - ax, by - ay) / 2; for (let i = 0; i <= n; i++) { const t = i / n; g.fillStyle = `rgba(243,234,217,${0.2 + R() * 0.55})`; const s = w * (0.5 + R() * 0.7); g.fillRect(ax + (bx - ax) * t + (R() - 0.5) * 3, ay + (by - ay) * t + (R() - 0.5) * 3, s, s); } };
  line(256, 34, 250, 226); line(60, 92, 450, 84); g.fillStyle = 'rgba(243,234,217,.8)'; g.textAlign = 'center'; g.font = `56px "Alfa Slab One", serif`; g.fillText('US', 150, 74); g.fillText('THEM', 356, 74); const tally = (x, n) => { for (let i = 0; i < n; i++) if (i % 5 === 4) line(x + Math.floor(i / 5) * 92 - 8, 196, x + Math.floor(i / 5) * 92 + 66, 128); else line(x + Math.floor(i / 5) * 92 + (i % 5) * 17, 120 + R() * 6, x + Math.floor(i / 5) * 92 + (i % 5) * 17 + 2, 204 + R() * 6); }; tally(68, 9); tally(292, 6); g.restore();
  return T.tex(c);
}

/* ----- lit windows: warm rooms behind curtains and glazing bars, four to a sheet ----- */
export function windowSheet() {
  const [c, g] = T.make(512, 160), R = rng(31); for (let i = 0; i < 4; i++) { g.save(); g.translate(i * 128, 0); g.beginPath(); g.rect(0, 0, 128, 160); g.clip(); const f = g.createLinearGradient(0, 0, 0, 160); f.addColorStop(0, '#ffe3ae'); f.addColorStop(0.45, '#ffb862'); f.addColorStop(1, '#a5531f'); g.fillStyle = f; g.fillRect(0, 0, 128, 160); const l = g.createRadialGradient(40 + R() * 48, 44, 4, 64, 60, 80); l.addColorStop(0, 'rgba(255,248,220,.95)'); l.addColorStop(1, 'rgba(255,200,120,0)'); g.fillStyle = l; g.fillRect(0, 0, 128, 160);
    g.fillStyle = 'rgba(90,40,24,.5)'; if (i === 0) g.fillRect(74, 92, 60, 70); if (i === 1) { g.beginPath(); g.arc(44, 98, 13, 0, 7); g.fill(); g.fillRect(27, 112, 34, 50); } if (i === 2) { g.fillRect(16, 118, 96, 44); g.fillRect(84, 70, 7, 50); g.beginPath(); g.moveTo(68, 74); g.lineTo(76, 52); g.lineTo(100, 52); g.lineTo(108, 74); g.fill(); }
    for (const s of [0, 1]) { const w = 14 + R() * 26; for (let x = 0; x < w; x += 5) { g.fillStyle = `rgba(${170 + R() * 50},${84 + R() * 30},50,.75)`; g.fillRect(s ? 128 - x - 5 : x, 0, 5, 160); } } if (i === 3) for (let y = 0; y < 76; y += 7) { g.fillStyle = 'rgba(120,60,34,.5)'; g.fillRect(0, y, 128, 4); }
    g.strokeStyle = '#4a2c2c'; g.lineWidth = 9; g.strokeRect(2, 2, 124, 156); g.lineWidth = 5; g.beginPath(); g.moveTo(64, 0); g.lineTo(64, 160); g.moveTo(0, 62); g.lineTo(128, 62); g.stroke(); g.restore(); }
  return T.tex(c);
}
