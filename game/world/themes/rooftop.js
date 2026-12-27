// Rooftop at night: a timber deck on a wet tar roof, brick parapet, stairwell, vents and planters, string
// lights overhead, and a city of lit windows behind. A light drizzle falls beyond the board only.
import * as THREE from 'three';
import * as T from '../../textures.js';
import { tex } from '../assets.js';
import { FLOOR_Y, V, softBox, at, merge, tint, rng } from '../common.js';
import { kit, beam, post, ground } from './kit.js';

export const ROOFTOP_LIGHT = {
  sun: [['#ffd6ac', 3.7], ['#ffcf9f', 3.6], ['#ffc997', 3.5], ['#ffc490', 3.5]], sky: [['#8d86ea', 1.0], ['#7a7ce4', 0.96], ['#626fdc', 0.94], ['#5668d2', 0.92]], ground: ['#54405f', '#473a62', '#332c56', '#2a2448'],
  env: [0.5, 0.46, 0.42, 0.4], bulb: [0.8, 0.9, 1.0, 1.15], expose: [1.14, 1.18, 1.22, 1.26], rim: [['#ff9a9e', 1.2], ['#e792c8', 1.1], ['#a08eff', 1.1], ['#7f8cff', 1.1]],
  dir: [[-0.56, 0.8, 0.3], [-0.52, 0.82, 0.3], [-0.46, 0.84, 0.3], [-0.4, 0.86, 0.3]], haze: ['#7d5468', '#5f4668', '#3b3560', '#232853'], skyK: [0.85, 0.62, 0.42, 0.2], zenith: ['#2f3a86', '#212b70', '#131b4c', '#080d28'], tex: 'sky_roof', yaw: -0.12,
};
const ROOF_Y = FLOOR_Y - 0.5, PZ0 = -27, TOP = 1.5;

// A painted sign with glass tubes: dark board, tube outline and letters.
function neon(w = 768, h = 384) {
  const [c, g] = T.make(w, h); g.fillStyle = '#0c0d1c'; g.fillRect(0, 0, w, h); const R = rng(4); for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${90 + R() * 60},${60 + R() * 30},${60 + R() * 40},${R() * 0.16})`; g.fillRect(R() * w, R() * h, 2 + R() * 40, 1 + R() * 3); }
  g.lineJoin = g.lineCap = 'round';
  // One bent tube per letter, on a 4 x 6 grid, the way a sign maker would do it.
  const A = { O: [[1, 0, 3, 0, 4, 1.4, 4, 4.6, 3, 6, 1, 6, 0, 4.6, 0, 1.4, 1, 0]], P: [[0, 6, 0, 0, 2.9, 0, 4, 1, 4, 2.4, 2.9, 3.4, 0, 3.4]], E: [[4, 0, 0, 0, 0, 6, 4, 6], [0, 3, 3.1, 3]], N: [[0, 6, 0, 0, 4, 6, 4, 0]], T: [[0, 0, 4, 0], [2, 0, 2, 6]], I: [[2, 0, 2, 6]], L: [[0, 0, 0, 6, 4, 6]], A: [[0, 6, 2, 0, 4, 6], [0.8, 4, 3.2, 4]], ' ': [] };
  const word = (t, y, k) => { const adv = 5.7 * k, x0 = w / 2 - (t.length * adv - 1.7 * k) / 2; g.beginPath(); [...t].forEach((ch, i) => { for (const l of A[ch]) for (let j = 0; j < l.length; j += 2) g[j ? 'lineTo' : 'moveTo'](x0 + i * adv + l[j] * k, y + l[j + 1] * k); }); g.stroke(); };
  const tube = (draw, a, b) => { for (const [lw, col, al] of [[34, a, 0.07], [20, a, 0.16], [9, a, 0.95], [3.4, b, 1]]) { g.lineWidth = lw; g.strokeStyle = col; g.globalAlpha = al; draw(); } g.globalAlpha = 1; };
  tube(() => { g.beginPath(); g.roundRect(28, 28, w - 56, h - 56, 46); g.stroke(); }, '#ff2438', '#ffb0a4'); tube(() => word('OPEN', 78, 21), '#ff9a2a', '#ffe6b4'); tube(() => word('TILL LATE', 252, 11), '#ff2f4a', '#ffc4bc'); return T.tex(c);
}

export function createRooftop(scene, { quality }) {
  const lamps = [[-6.5, 7, -21, '#ffb765', 1.5, 0.028], [7, 7, -21, '#ffb765', 1.5, 0.028], [-11, 6.5, 1, '#ffb765', 1.2, 0.022], [11, 6.5, 1, '#ffb765', 1.2, 0.022], [-10.2, 2.2, -15.2, '#ffc98a', 2.0, 0.05], [-7.6, 6.4, -41, '#ff4f5e', 0.9, 0.02]];
  const K = kit(scene, 'roof', lamps, { reach: [15, 40], far: 0.05, shade: 0.24, lite: quality.name === 'Low' }), { mat, surf, add } = K, R = rng(11);
  /* deck and roof */
  const wetN = 'if (gWet > .01) { vec2 g = vWP.xz * 1.15, ci = floor(g), cf = fract(g) - .5; float tt = fract(uWind * .8 + h1(ci) * 9.); vec2 o = cf - (vec2(h1(ci + 3.), h1(ci + 8.)) - .5) * .5; float d = length(o), rg = sin((d - tt * .5) * 44.) * exp(-abs(d - tt * .5) * 24.) * (1. - tt); vec3 up = (viewMatrix * vec4(0., 1., 0., 0.)).xyz; normal = normalize(mix(normal, up, gWet * .93) + (viewMatrix * vec4(o.x, 0., o.y, 0.)).xyz * rg * .55 * gWet); }';
  const deckM = mat({ ...surf('deck', 1.3), color: '#c9b8a6' }, { key: 'deck', ground: true, wet: true, norm: 'normal = normalize(mix(normal, nonPerturbedNormal, gWet * .7));', rough: 'roughnessFactor = mix(roughnessFactor * .92, .1, gWet);',
    color: '{ vec2 p = vWP.xz; float row = floor(p.x), v = h1(vec2(row, 4.)); diffuseColor.rgb *= .74 + v * .46; diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.25, .92, .7), step(.72, h1(vec2(row, 9.))) * .5); float w = fbm(p * vec2(.34, .15) + 3.); gWet = smoothstep(.5, .72, w) * .5; diffuseColor.rgb *= mix(1., .62, smoothstep(.42, .66, w)); float e = max(abs(p.x) - 11.2, max(p.y - 15.4, -19.6 - p.y)); diffuseColor.rgb *= mix(1., .7, smoothstep(-1.4, .3, e)); }' });
  add(ground(-12, 12, -20.4, 16.2, FLOOR_Y, 5), deckM, { recv: false }); const trim = [];
  for (const [w, d, x, z] of [[24.4, 0.34, 0, -20.5], [24.4, 0.34, 0, 16.3], [0.34, 36.6, -12.1, -2.1], [0.34, 36.6, 12.1, -2.1]]) trim.push(tint(beam(w, 0.62, d, x, FLOOR_Y - 0.26, z, 0, 0, 0, 5), '#8f8275'));
  const roofM = mat({ ...surf('roof', 1.6), color: '#a6a3b4' }, { key: 'tar', ground: true, wet: true, norm: wetN, rough: 'roughnessFactor = mix(roughnessFactor * .86, .05, gWet);',
    color: '{ vec2 p = vWP.xz; float big = fbm(p * .07), w = fbm(p * .13 + 11.) + (big - .5) * .35; gWet = smoothstep(.53, .6, w); diffuseColor.rgb *= mix(.75, 1.2, big) * mix(1., .4, smoothstep(.44, .56, w)); float s = abs(fract(p.x / 6.6 + .5) - .5) * 6.6; diffuseColor.rgb *= mix(.45, 1., smoothstep(.03, .12, abs(s - .16))) * mix(1.12, 1., step(.16, s)); gK *= mix(.3, 1., smoothstep(0., 5., p.y + 27.)) * mix(.35, 1., smoothstep(0., 1.6, max(abs(p.x) - 12.2, max(p.y - 16.4, -20.6 - p.y)))); }' });
  add(ground(-34, 34, PZ0, 42, ROOF_Y, 8), roofM, { recv: false });
  /* parapet and stairwell */
  const wallUV = (g, k = 7) => { const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, (Math.abs(n.getX(i)) > 0.5 ? p.getZ(i) : p.getX(i)) / k, p.getY(i) / k); return g; }, box = (w, h, d, x, y, z) => at(new THREE.BoxGeometry(w, h, d), x, y + h / 2, z);
  const brickM = mat({ ...surf('brick', 1.5) }, { key: 'brick', color: '{ float a = vWP.x + vWP.z, y = vWP.y; float s = fbm(vec2(a * .22, y * .1)); diffuseColor.rgb *= mix(.55, 1.12, s) * mix(.42, 1., smoothstep(-5.5, -1.5, y)); float drip = smoothstep(.55, .8, n2(vec2(a * 1.3, y * .06))) * smoothstep(-3., 1.5, y); diffuseColor.rgb *= 1. - drip * .45; float eff = smoothstep(.6, .85, fbm(vec2(a, y) * .5 + 4.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.46, .42, .4), eff * .35); }' });
  const H = TOP - ROOF_Y; add(merge([wallUV(box(68, H, 1.7, 0, ROOF_Y, PZ0 - 0.85)), wallUV(box(1.7, H, 70, -34, ROOF_Y, 8)), wallUV(box(1.7, H, 70, 34, ROOF_Y, 8)), wallUV(box(11.5, 12.2, 9, -13.6, ROOF_Y, -22.4))]), brickM, { cast: true });
  const conc = []; for (let x = -34; x < 34; x += 3.4) conc.push(tint(beam(3.36, 0.42, 2.5, x + 1.7, TOP + 0.21 + R() * 0.03, PZ0 - 0.85, 0, (R() - 0.5) * 0.01, 0, 5), new THREE.Color().setScalar(0.8 + R() * 0.3))); conc.push(beam(12.6, 0.5, 10, -13.6, ROOF_Y + 12.4, -22.4, 0, 0, 0, 6));
  add(merge(conc.map((g) => (g.attributes.color ? g : tint(g, '#cfc8c4')))), mat({ ...surf('facade', 1.2), vertexColors: true, color: '#d8cfcb' }, { key: 'conc' }), { cast: true });
  const ironM = mat({ ...surf('iron', 1.4), metalness: 0.35, vertexColors: true }, { key: 'iron', color: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.34, .15, .07), smoothstep(.52, .8, fbm(vWP.xy * .7 + vWP.z)) * .7);', rough: 'roughnessFactor = .42 + .3 * n2(vWP.xy * 2.);' });
  const iron = [tint(at(softBox(4.2, 7.8, 0.22, 0.06, 4), -10.9, ROOF_Y + 4, -17.86), '#a43b34'), tint(at(softBox(4.8, 0.3, 1.5, 0.06, 4), -10.9, ROOF_Y + 8.9, -17.3), '#59606c')];
  // vents: a tall stack with a cowl, two short pipes and a turbine
  const cyl = (r, h, x, y, z, r2 = r) => { const g = new THREE.CylinderGeometry(r2, r, h, 16, 1); const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * r * 0.9, (u.getY(i) * h) / 6); return at(g, x, y + h / 2, z); };
  iron.push(...[cyl(0.72, 8.6, 6.1, ROOF_Y, -23.6), cyl(1.16, 0.7, 6.1, ROOF_Y + 9, -23.6, 0.2), cyl(0.78, 0.22, 6.1, ROOF_Y + 5, -23.6), cyl(0.95, 0.3, 6.1, ROOF_Y, -23.6), cyl(0.42, 6.3, 8, ROOF_Y, -24.4), cyl(0.66, 0.5, 8, ROOF_Y + 6.4, -24.4, 0.12), cyl(0.34, 5.1, 9.2, ROOF_Y, -23.2), cyl(0.55, 0.4, 9.2, ROOF_Y + 5.2, -23.2, 0.1)].map((g, i) => tint(g, ['#9aa3b4', '#aeb6c4', '#7d8594', '#5d626e', '#8f98a8', '#a7afbd', '#8a8f9e', '#9ba4b2'][i])));
  for (let i = 0; i < 14; i++) iron.push(tint(at(new THREE.PlaneGeometry(0.34, 1.35), 6.1 + Math.sin(i * 0.449) * 0.78, ROOF_Y + 8.3, -23.6 + Math.cos(i * 0.449) * 0.78, 0, i * 0.449 + 0.6), '#aab2c0'));
  // cable run and conduit along the parapet
  for (const y of [-2.9, -3.35]) iron.push(tint(at(new THREE.CylinderGeometry(0.09, 0.09, 34, 6), 10, y, PZ0 + 0.14, 0, 0, Math.PI / 2), '#4c515e')); for (let x = -5; x < 26; x += 4.2) iron.push(tint(beam(0.16, 0.8, 0.22, x, -3.1, PZ0 + 0.12), '#6b7180'));
  add(merge(iron), ironM, { cast: true });
  /* city */
  const cityM = mat({ roughness: 0.85, vertexColors: true }, { key: 'city', vpars: 'varying vec2 vC;', vert: 'vC = uv;', more: ' varying vec2 vC; vec3 gW; uniform sampler2D tFac; uniform float uCity;', uniforms: { tFac: { value: tex('facade') }, uCity: { value: 1 } },
    color: `{ vec3 fn = normalize(cross(dFdx(vWP), dFdy(vWP))); float side = step(abs(fn.y), .5), id = floor(vC.x / 200.), st = h1(vec2(id, 3.7)); vec2 cell = floor(vC), f = fract(vC), aa = fwidth(vC) * .8; vec2 m = st < .4 ? vec2(.22, .25) : st < .7 ? vec2(.06, .3) : vec2(.32, .2);
      float win = smoothstep(m.x - aa.x, m.x + aa.x, f.x) * smoothstep(1. - m.x + aa.x, 1. - m.x - aa.x, f.x) * smoothstep(m.y - aa.y, m.y + aa.y, f.y) * smoothstep(.86 + aa.y, .86 - aa.y, f.y) * side;
      float r = h1(cell + id * 7.3), rowOn = step(.93, h1(vec2(cell.y, id + 2.))) * step(.25, r), on = max(step(.845, r), rowOn); vec3 wc = mix(vec3(1., .50, .16), vec3(1., .72, .38), h1(cell + 9.1)); wc = mix(wc, vec3(.34, .62, 1.), step(.9, h1(cell + 5.7)));
      float room = mix(1., .5, f.y) * (.45 + .75 * h1(cell + 2.3)), blind = mix(1., .4, step(h1(cell + 12.) * 1.5, 1. - f.y)); float mull = 1. - .55 * step(abs(f.x - .5), .03 + aa.x * .3);
      vec3 w = texture2D(tFac, vC * vec2(.16, .13) + id * .37).rgb; diffuseColor.rgb *= w * 1.5; diffuseColor.rgb *= mix(.62, 1.25, step(.14, f.y)) * (st > .7 ? mix(1.3, .8, step(.12, f.x)) : 1.) * mix(.62, 1.25, smoothstep(-.2, .5, -fn.x + fn.z * .4)) * mix(vec3(1.25, .95, .8), vec3(.8, .92, 1.2), h1(vec2(id, 8.))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.03, .04, .09), win);
      gW = wc * on * win * room * blind * mull * uCity; gW += vec3(1., .42, .18) * .22 * smoothstep(-4., -34., vWP.y) * side; }`,
    end: 'gl_FragColor.rgb += gW * 1.15;' });
  const blocks = [], bits = []; let id = 1; const block = (x, z, w, d, top, cw, ch, tone) => { const h = top + 60, g = new THREE.BoxGeometry(w, h, d), u = g.attributes.uv, n = g.attributes.normal; const nx = Math.round(w / cw), nz = Math.round(d / cw), ny = Math.round(h / ch); for (let i = 0; i < u.count; i++) u.setXY(i, id * 200 + 20 + u.getX(i) * (Math.abs(n.getX(i)) > 0.5 ? nz : nx) + (n.getX(i) > 0.5 ? 40 : 0), u.getY(i) * ny); id++; blocks.push(tint(at(g, x, top - h / 2, z), tone)); };
  const tones = ['#6a5e70', '#3f4263', '#7a5c58', '#34375c', '#5a5068', '#4b4450'];
  for (const [z, tops, cw, ch, x0, w0] of [[-54, [-7, -2.5, -9, 1.5, -5, -1, -8, 3], 0.86, 1.12, -58, 11], [-74, [4, 9, 1, 12, 6, 2.5, 13.5, 5, 8], 0.74, 0.98, -66, 9], [-96, [13, 20, 9, 24, 15, 11, 27, 17, 12, 22, 14], 0.62, 0.82, -76, 8]]) { let x = x0, i = 0; while (x < -x0) { const w = w0 * (0.7 + R() * 0.6), tp = tops[i++ % tops.length] + (R() - 0.5) * 3, zz = z - R() * 8; block(x + w / 2, zz, w, 11, tp, cw, ch, tones[(R() * 6) | 0]); if (R() > 0.45) block(x + w * (0.35 + R() * 0.3), zz, w * 0.42, 5, tp + 2 + R() * 3, cw, ch, tones[(R() * 6) | 0]); if (R() > 0.4) bits.push(beam(0.14, 4 + R() * 5, 0.14, x + w * 0.5, tp + 4, zz + 2)); for (let q = 0; q < 2; q++) bits.push(beam(1.4 + R(), 1 + R(), 1.6, x + w * R(), tp + 0.6, zz + 4)); x += w + 0.6 + R() * 2.4; } }
  add(merge(blocks), cityM, { recv: false });
  // a timber water tank on the next roof, the neon sign and its scaffold
  { const wood = [], tx = 9.6, tz = -43; for (let i = 0; i < 22; i++) { const a = (i / 22) * Math.PI * 2; wood.push(tint(beam(0.84, 6.4, 0.2, tx + Math.sin(a) * 2.8, 5.4, tz + Math.cos(a) * 2.8, 0, a, 0, 4), new THREE.Color().setHSL(0.06, 0.3, 0.3 + R() * 0.16))); } wood.push(tint(at(new THREE.ConeGeometry(3.5, 2.5, 22), tx, 9.8, tz), '#5b4a52')); for (const [a, b] of [[-1.9, -1.9], [1.9, -1.9], [-1.9, 1.9], [1.9, 1.9]]) wood.push(tint(beam(0.36, 12, 0.36, tx + a, -3.8, tz + b), '#4b3f48')); for (const s of [-1, 1]) wood.push(tint(beam(5.4, 0.22, 0.2, tx, -1.6, tz + 1.9, 0, 0, s * 0.62), '#4b3f48'));
    for (const x of [-10.6, -7.6, -4.6]) wood.push(tint(beam(0.2, 17, 0.2, x, -0.2, -45.4), '#30303e')); for (const y of [0.4, 4.2]) wood.push(tint(beam(7, 0.18, 0.18, -7.6, y, -45.4), '#30303e')); for (const x of [-9.1, -6.1]) wood.push(tint(beam(0.14, 4.9, 0.14, x, 2.3, -45.4, 0, 0, x < -8 ? 0.68 : -0.68), '#30303e')); wood.push(...bits.map((g) => tint(g, '#2a2c46')), ...trim); add(merge(wood), mat({ ...surf('deck', 1), vertexColors: true }, { key: 'wood' }), { recv: true });
    const bands = [3.2, 5.4, 7.4].map((y) => at(new THREE.TorusGeometry(2.92, 0.07, 5, 28), tx, y, tz, Math.PI / 2)); add(merge(bands), mat({ color: '#3a3d4c', roughness: 0.5, metalness: 0.5 }, { key: 'band' })); }
  const signM = new THREE.MeshBasicMaterial({ map: neon() }), beacon = new THREE.MeshBasicMaterial({ color: '#ff2a2a' }), glass = new THREE.MeshBasicMaterial({ color: '#ffd9a0' }); add(at(new THREE.PlaneGeometry(7.4, 3.7), -7.6, 6.4, -45.1), signM, { recv: false });
  add(merge([[-20, 30.5, -96], [14, 26, -92], [3.4, 19, -75]].map(([x, y, z]) => at(new THREE.SphereGeometry(0.34, 8, 6), x, y, z))), beacon, { recv: false }); add(at(new THREE.SphereGeometry(0.42, 14, 10), -10.9, ROOF_Y + 9.9, -17.1, 0, 0, 0, [1, 1.2, 1]), glass, { recv: false });
  /* string lights on four poles */
  // Two poles by the deck and hooks on the stairwell and parapet. Nothing hangs in front of z = -16, where the camera swings.
  const top = 10.6, L = K.strings([[V(-11.4, top, -20.8), V(11.4, top, -20.8), 3.0, 11], [V(-11.4, top, -20.8), V(12.4, 12.6, -28), 2.6, 9], [V(11.4, top, -20.8), V(-8.2, 12.6, -28), 2.6, 8], [V(11.4, top, -20.8), V(26, 9, -28), 1.8, 6], [V(-11.4, top, -20.8), V(-26, 9, -28), 1.8, 6]]);
  add(merge([...L.wires, ...[[-11.4, -20.8, top], [11.4, -20.8, top], [12.4, -28, 12.6], [-8.2, -28, 12.6], [26, -28, 9], [-26, -28, 9]].map(([x, z, h]) => post(0.16, h + 5.8, x, FLOOR_Y - 0.4, z))]), mat({ color: '#1b1b28', roughness: 0.6 }, { key: 'wire' }));
  /* props */
  const ready = K.props([
    ['planter_box_02', 6.7, TOP + 0.4, PZ0 - 0.8, 0.02, 5.2], ['planter_box_02', -5, FLOOR_Y, -18.6, -0.04, 6], ['planter_box_02', 8.2, FLOOR_Y, -18.4, 0.06, 6], ['fern', 5.6, TOP + 2.3, PZ0 - 0.8, 0.4, 5], ['fern', 7.8, TOP + 2.3, PZ0 - 0.8, 2.2, 5.4], ['fern', -6.4, FLOOR_Y + 2.3, -18.6, 1.1, 5.4], ['fern', -3.6, FLOOR_Y + 2.3, -18.6, 3.3, 5.8], ['fern', 6.8, FLOOR_Y + 2.3, -18.4, 5.1, 5.4], ['fern', 9.6, FLOOR_Y + 2.3, -18.4, 0.2, 5.8],
    ['potted_plant_02', -4.7, TOP + 0.4, PZ0 - 0.8, 0.7, 4.1], ['potted_plant_02', 10.6, FLOOR_Y, -9.6, 2.6, 7], ['aircon', 11.4, ROOF_Y + 3.4, -25.1, 0, 6.6], ['aircon', -9.4, ROOF_Y + 9.2, -17.7, 0, 3.6],
    ['wooden_crate_02', -8.6, FLOOR_Y, -8.4, 0.25, 5.4], ['throw_pillows_01', -8.6, FLOOR_Y + 2.4, -8.4, 1.75, 4.6], ['plastic_crate_02', 8.7, FLOOR_Y, 3.6, 0.5, 6.4], ['plastic_crate_02', 8.9, FLOOR_Y + 1.75, 3.5, 0.18, 6.4], ['boombox', -8.9, FLOOR_Y, 4.4, 1.0, 7],
  ], { fern: { tint: '#b9c7a6', rough: 0.6 }, aircon: { rough: 0.5 }, boombox: { rough: 0.4 }, planter_box_02: { tint: '#c9b7a8' } });
  K.blobs([[-5, FLOOR_Y, -18.5, 9, 4.6], [8.2, FLOOR_Y, -18.3, 9, 4.6], [10.6, FLOOR_Y, -9.6, 5, 5], [-8.6, FLOOR_Y, -8.4, 5.4, 8.4], [8.7, FLOOR_Y, 3.6, 4.6, 5.2], [-8.9, FLOOR_Y, 4.4, 4.4, 5.2], [6.1, ROOF_Y, -23.6, 3.4, 3.4], [8, ROOF_Y, -24.4, 2.4, 2.4], [9.2, ROOF_Y, -23.2, 2.2, 2.2], [-11.4, FLOOR_Y, -21, 1.6, 1.6], [11.4, FLOOR_Y, -21, 1.6, 1.6]]);
  /* weather */
  K.smoke(9, [[6.1, ROOF_Y + 9.4, -23.6]], { rise: 9, drift: [3.4, 0, -2], size: [0.9, 4.6], color: '#a79dbb', alpha: 0.3, speed: 0.11 }); K.smoke(8, [[-19, 6, -58], [15, 2, -56]], { rise: 15, drift: [6, 0, 0], size: [2, 9], color: '#6d6390', alpha: 0.3, speed: 0.05 });
  K.fall(Math.round(60 + 90 * quality.fx), [[-15, 15, -6, 15, -42, -17]], { size: 0.04, streak: 34, speed: 24, sway: 0, slant: -1.6, color: [0.62, 0.7, 1], alpha: 0.26 });
  const neonC = new THREE.Color('#ffffff');
  return { group: K.group, bulbs: L.bulbs, light: ROOFTOP_LIGHT, felt: '#4a1d5e', envFloor: '#4a4264', bounce: { cR: '#c8172c', cW: '#e8ddc8', cT: '#7a4524', cF: '#5a2a78', cP: '#c08a55' }, motes: 'none', weather: 'drizzle', music: 'rooftop', ready, calm: K.calm, dispose: K.dispose,
    step(dt, time, sky, bulbK) { K.step(dt, time, 0.55 + bulbK * 0.45, sky); const t = K.clock.value; signM.color.copy(neonC).multiplyScalar((1.5 + sky.night * 0.7) * (Math.sin(t * 0.7) > -0.985 ? 1 : 0.55)); beacon.color.setRGB(0.5 + 2.6 * Math.max(0, Math.sin(t * 1.7)) ** 3, 0.05, 0.06); glass.color.set('#ffcf90').multiplyScalar(2.2); } };
}
