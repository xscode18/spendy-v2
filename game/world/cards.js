// The card that is dealt over the scene: thick stock that bends in flight, foil that shifts with the
// tilt, and the cut-out pieces of its picture floating above it (painted in cardart.js).
import * as THREE from 'three';
import * as T from '../textures.js';
import { clamp, lerp, ease, roundedShape } from './common.js';
import { cardSet, cardBackSet, CW as PW, CH as PH, WIN, CX, CY, SHEET } from './cardart.js';
import { DECK } from './table.js';
import { sfx, buzz } from '../audio.js';
import { canColor } from '../features/catalog.js';

const CW = 2.1, CH = 2.9, TH = 0.036, PXU = CW / PW, MAX = 64;
export function createCards(ctx, clock) {
  const over = new THREE.Scene(), oc = new THREE.PerspectiveCamera(28, 1, 0.1, 40), uBend = { value: 0 }, uTilt = { value: new THREE.Vector2() }, uTime = { value: 0 }, uShade = { value: 0 };
  const key = new THREE.DirectionalLight('#fff3e2', 2.5), fill = new THREE.DirectionalLight('#ffb070', 1.1); key.position.set(-3, 5, 6); fill.position.set(5, -2, 3); over.add(key, fill, new THREE.HemisphereLight('#dfe8ff', '#8a6f78', 1.25));
  const BEND_N = 'vec3 objectNormal = vec3(normal); objectNormal.yz = mat2(1., uB * position.y * .55, -uB * position.y * .55, 1.) * objectNormal.yz; objectNormal = normalize(objectNormal);', BEND = 'vec3 transformed = vec3(position); transformed.z += uB * position.y * position.y * .28 - uB * .2;';
  // kind: 0 card edge, 1 printed face, 2 cut-out pieces. `flip` is for the back, which is turned round, so its bend is mirrored.
  // `uB` is how far it bends; the deck brings its own, which stays flat.
  const bend = (m, kind, flip, uB = uBend) => {
    const way = (t) => (flip ? t.replaceAll('uB', '(-uB)') : t); m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uB, uTilt, uTime, uShade }); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uB;${kind === 2 ? 'attribute vec3 aux; varying vec3 vAux; varying vec2 vC;' : ''}`).replace('#include <beginnormal_vertex>', way(BEND_N)).replace('#include <begin_vertex>', `${way(BEND)}${kind === 2 ? ' vAux = aux; vC = position.xy;' : ''}`);
      if (!kind) return; s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec2 uTilt; uniform float uTime, uShade;${kind === 2 ? 'varying vec3 vAux; varying vec2 vC;' : ''}`);
      const at = kind === 2 ? 'vC * .45' : 'vMapUv', band = `pow(.5 + .5 * cos((fq.x + fq.y * .7 + uTilt.x * .9 + uTilt.y * .6 + uTime * .05) * 9.), 10.)`;
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float foil = metalnessFactor; if (foil > .05) { vec2 fq = ${at}; vec3 vv = normalize(vViewPosition); float ph = dot(normal, vv) * 5. + (fq.x * 1.6 + fq.y * 1.1) + uTilt.x * 1.3 + uTilt.y * .9; vec3 rb = .5 + .5 * cos(6.2831 * (ph + vec3(0., .33, .67))); rb.g = min(rb.g, max(rb.r, rb.b) * .78); float band = ${band}; outgoingLight = mix(outgoingLight, outgoingLight * (.72 + .55 * rb) + vec3(1., .86, .6) * band * .42 + diffuseColor.rgb * ${kind === 2 ? '.3' : '.26'}, foil); outgoingLight.g = mix(outgoingLight.g, min(outgoingLight.g, outgoingLight.r * .6 + outgoingLight.b * .5), smoothstep(.8, 1., foil)); /* solid gold under a blue sky goes olive: keep it gold */ }\n#include <opaque_fragment>`);
      // Two passes through an old press never land in quite the same place: the red plate sits half a hair off the other two and
      // leaves a warm edge on one side of the shapes in the picture. It only ever adds red, so no edge turns green, and it needs
      // a broad patch of colour to lean on (`soft` is the picture out of focus): thin lines, the gold frame and the words stay sharp.
      const u4 = (v) => v.toFixed(5), e = WIN.x + 7, off = kind === 2 ? `vec2(${u4(-0.8 / SHEET)}, ${u4(0.6 / SHEET)})` : `vec2(${u4(-0.95 / PW)}, ${u4(0.65 / PH)}) * step(${u4(e / PW)}, vMapUv.x) * step(vMapUv.x, ${u4(1 - e / PW)}) * step(${u4(1 - (WIN.y + WIN.h - 7) / PH)}, vMapUv.y) * step(vMapUv.y, ${u4(1 - (WIN.y + 7) / PH)})`;
      s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `\n#ifdef USE_MAP\n vec4 ink = texture2D(map, vMapUv), red = texture2D(map, vMapUv + ${off}), soft = texture2D(map, vMapUv, 4.); { float r0 = ink.r * ink.a, up = max(red.r * red.a - r0, 0.), k = smoothstep(.26, .46, (soft.r * soft.a - r0) / max(up, .02)), a = max(ink.a, red.a * k * step(.02, up)); diffuseColor *= vec4(vec3(r0 + up * k, ink.gb * ink.a) / max(a, .001), a); }\n#endif\n${kind === 2 ? '\n#include <map_fragment>' : ''}`);
      if (kind === 2) { const f = (v) => v.toFixed(4), x = (CX - PW / 2) * PXU, y = (PH / 2 - CY) * PXU, w = (WIN.w / 2 - 3) * PXU, h = (WIN.h / 2 - 3) * PXU, r = (WIN.r - 3) * PXU;
        // stay inside the picture window; pieces marked `pop` may rise past its top and sides, but never over the words or the badge
        s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `\n{ vec2 q = vC - vec2(${f(x)}, ${f(y)}), e = abs(q) - vec2(${f(w)}, ${f(h)}) + ${f(r)}; float d = length(max(e, 0.)) + min(max(e.x, e.y), 0.) - ${f(r)}; float a = 1. - smoothstep(-.004, .004, d), floorA = smoothstep(-.004, .004, q.y + ${f(h)}); vec2 lim = 1. - smoothstep(vec2(${f(CW / 2 - 0.02)}, ${f(CH / 2 - 0.02)}) - .02, vec2(${f(CW / 2 - 0.02)}, ${f(CH / 2 - 0.02)}), abs(vC)); a = max(a, vAux.z * floorA * lim.x * lim.y); float b = length(vC - vec2(${f(x)}, ${f((PH / 2 - (WIN.y + WIN.h - 2)) * PXU)})); a *= smoothstep(${f(58 * PXU)}, ${f(61 * PXU)}, b); diffuseColor.a *= vAux.x * a; }`)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.52, .28, vAux.y);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vAux.y;'); }
    }; m.customProgramCacheKey = () => `card${kind}${flip ? 'b' : ''}`; return m;
  };
  const plane = () => faceGeo();
  const face = (flip) => bend(new THREE.MeshPhysicalMaterial({ roughness: 1, metalness: 1, clearcoat: 0.35, clearcoatRoughness: 0.3, normalScale: new THREE.Vector2(0.9, 0.9), name: 'face' }), 1, flip); // both faces share one look: world.js lends the front the back's pictures while loading
  const group = new THREE.Group(), front = new THREE.Mesh(plane(), face()), back = new THREE.Mesh(plane(), face(true)); front.position.z = TH / 2 + 0.001; back.position.z = -TH / 2 - 0.001; back.rotation.y = Math.PI;
  group.add(new THREE.Mesh(edgeGeo(), bend(new THREE.MeshStandardMaterial({ color: '#f3ead8', roughness: 0.8, side: THREE.DoubleSide }), 0)), front, back); group.visible = false; over.add(group);

  // The deck the card comes from. It looks over the bottom edge for the length of the deal and is gone before the buttons are there:
  // two draw calls with the card's own look, and only while nothing else is new on screen.
  const pile = new THREE.Group(), flat = { value: 0 }, lid = new THREE.Mesh(plane(), bend(front.material.clone(), 1, false, flat)); lid.name = 'deck'; lid.position.z = 0.003;
  pile.add(new THREE.Mesh(pileGeo(), bend(new THREE.MeshStandardMaterial({ color: '#f3ead8', roughness: 0.8, side: THREE.DoubleSide }), 0, false, flat)), lid); pile.visible = false; over.add(pile);

  /* ----- cut-outs: one mesh, one draw call ----- */
  const pg = new THREE.BufferGeometry(), pos = new Float32Array(MAX * 12), uv = new Float32Array(MAX * 8), aux = new Float32Array(MAX * 12), nor = new Float32Array(MAX * 12), idx = new Uint16Array(MAX * 6); for (let i = 0; i < MAX; i++) { for (let j = 0; j < 4; j++) nor[(i * 4 + j) * 3 + 2] = 1; idx.set([0, 2, 1, 2, 3, 1].map((v) => v + i * 4), i * 6); }
  for (const [n, a, s] of [['position', pos, 3], ['uv', uv, 2], ['aux', aux, 3], ['normal', nor, 3]]) pg.setAttribute(n, new THREE.BufferAttribute(a, s)); pg.setIndex(new THREE.BufferAttribute(idx, 1)); pg.attributes.position.setUsage(THREE.DynamicDrawUsage); pg.attributes.aux.setUsage(THREE.DynamicDrawUsage); pg.setDrawRange(0, 0);
  const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.colorSpace = THREE.SRGBColorSpace; blank.needsUpdate = true;
  const bits = new THREE.Mesh(pg, bend(new THREE.MeshPhysicalMaterial({ map: blank, transparent: true, depthTest: false, depthWrite: false, roughness: 0.52, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.35 }), 2)); bits.frustumCulled = false; bits.renderOrder = 2; bits.position.z = TH / 2; group.add(bits);
  let art = null; const store = new Map(); // the shown card and one prepared ahead
  function set(type, text) { const can = type === 'shotgun' ? canColor(ctx.cups.get(ctx.turn)?.color) : '', k = `${type}|${mode}|${text || ''}|${can}`; let s = store.get(k); if (s) { store.delete(k); store.set(k, s); return s; } s = cardSet(type, mode, text, can); store.set(k, s); for (const [n, o] of store) { if (store.size <= 2) break; if (o !== art && o !== s) { store.delete(n); o.dispose(); } } return s; }
  function dress(mesh, s) { Object.assign(mesh.material, { map: s.map, normalMap: s.normalMap, roughnessMap: s.orm, metalnessMap: s.orm }); mesh.material.needsUpdate = true; }
  function use(s) {
    if (s === art) return; art = s; dress(front, s); bits.material.map = s.sheet; const n = Math.min(MAX, s.items.length); pg.setDrawRange(0, n * 6);
    for (let i = 0; i < n; i++) { const { x, y, w, h } = s.items[i].sp, a = x / SHEET, b = (x + w) / SHEET, c = 1 - y / SHEET, d = 1 - (y + h) / SHEET; uv.set([a, c, b, c, a, d, b, d], i * 8); } pg.attributes.uv.needsUpdate = true; pose(0);
  }
  // Card time runs from the deal, so every picture opens on the same beat.
  function pose(t) {
    if (!art) return; art.pose(calm ? art.still : t); const l = art.items, n = Math.min(MAX, l.length);
    for (let i = 0; i < n; i++) { const o = l[i], c = Math.cos(o.rot), s = Math.sin(o.rot), hw = (o.sp.w / 2) * o.sx, hh = (o.sp.h / 2) * o.sy; for (let j = 0; j < 4; j++) { const x = j & 1 ? hw : -hw, y = j & 2 ? hh : -hh, k = (i * 4 + j) * 3; pos[k] = (CX + o.x + x * c - y * s - PW / 2) * PXU; pos[k + 1] = (PH / 2 - (CY + o.y + x * s + y * c)) * PXU; pos[k + 2] = o.z; aux[k] = o.a; aux[k + 1] = o.foil; aux[k + 2] = o.pop; } }
    pg.attributes.position.needsUpdate = pg.attributes.aux.needsUpdate = true;
  }
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(CW * 2, CH * 1.75), new THREE.MeshBasicMaterial({ map: T.glow(), color: '#000', transparent: true, opacity: 0, depthWrite: false })); shade.renderOrder = -1; over.add(shade); dress(back, cardBackSet()); dress(lid, cardBackSet());

  const S = { y: 0, s: 1, px: 0, py: 0, tx: 0, ty: 0, up: false, bottom: 190, lift: 0, top: 64, D: 8, u: 1, spin: 0, wob: 0, wv: 0, t: 0 }, from = new THREE.Vector3(); let W = 1, H = 1, run = 0, dim = 0, mode = 'full', calm = false;
  // The card is always centred at the same height. Extra controls under it (`lift`) shrink it by up to a tenth;
  // only when that is not enough does it move up. On a very small phone it keeps all the room there is, or its words get too small to read. All in screen pixels.
  function layout() {
    const u = (2 * S.D * Math.tan((oc.fov * Math.PI) / 360)) / H, full = Math.min(Math.max(120, H - S.top - S.bottom), (W * 0.86 * CH) / CW, (1.5 * CH) / u), end = H - S.bottom - (S.lift ? 8 : 0); let mid = (S.top + H - S.bottom + S.lift) / 2;
    const h = Math.max(full * (full < 330 ? 1 : 0.9), Math.min(full, 2 * (end - mid))); mid = Math.max(Math.min(mid, end - h / 2), Math.min(S.top + h / 2, H / 2)); S.s = (h * u) / CH; S.y = (H / 2 - mid) * u; S.u = u;
  }
  // Where the card starts: on the deck, at the bottom edge, on the side where the one beside the tray lies. That one is mostly out of view
  // during a turn, and a card flying in from there was cut by the edge of the screen, so for the deal this one looks over the edge instead.
  function origin() { const c = ctx.cam?.camera, hh = S.D * Math.tan((oc.fov * Math.PI) / 360), low = -hh + CH * S.s * 0.09; from.set(0.4, low, -S.D); if (c) { from.copy(DECK.pos).project(c); from.set((from.z < 1 ? clamp(from.x, -0.5, 0.5) : 0.4) * hh * oc.aspect, low, -S.D); } }
  return {
    scene: over, camera: oc, get visible() { return group.visible; }, get dim() { return dim; }, state: S, setMode(m) { mode = m; }, setCalm(v) { calm = v; }, env(t) { over.environment = t; over.environmentIntensity = 0.75; },
    size(w, h) { W = w; H = h; oc.aspect = w / h; oc.updateProjectionMatrix(); layout(); },
    // Paint a card before it is needed (about to land on it), so the deal starts without a hitch.
    prep(type, text) { if (type !== 'win') set(type, text); },
    // Compile both card programs during loading.
    warm(renderer) { const v = group.visible; use(set('start')); group.visible = true; /* no compile here: world.js draws this scene into the target it is really used with */ renderer.initTexture(back.material.map); group.visible = v; },
    async show(type, text, bottom = 190, lift = 0) {
      const me = ++run; S.spin = 0; S.bottom = bottom; S.lift = lift; layout(); origin(); use(set(type, text)); S.t = 0; pose(0); group.visible = true; S.up = false; DECK.take(true); sfx.card(type); const d0 = dim, x0 = from.x, y0 = from.y;
      // The deck looks up over the edge, the top card leaves it, turning over as it rises, and the deck drops out of sight. Its scale already allows for being
      // nearer while it swings, so it never fills the screen: the most it overshoots is a twentieth.
      await clock.tween(0.48, (_, raw) => { if (me !== run) return; dim = lerp(d0, 1, clamp(raw * 1.6)); const k = calm ? ease.out4(raw) : ease.out4(clamp((raw - 0.12) / 0.88)), f = ease.io(clamp(raw * 1.12)), sunk = (1 - ease.out(clamp(raw / 0.13)) + ease.in2(clamp((raw - 0.55) / 0.4))) * CH * S.s * 0.5;
        pile.visible = !calm && raw < 0.95; if (pile.visible) { pile.position.set(x0, y0 - sunk, -S.D - 0.05); pile.rotation.set(-0.7, 0, x0 < 0 ? 0.12 : -0.12); pile.scale.setScalar(S.s * 0.5); } if (calm) { group.position.set(0, S.y, -S.D); group.rotation.set(0, 0, 0); group.scale.setScalar(S.s * lerp(0.94, 1, k)); uBend.value = 0; return; } const z = Math.sin(raw * Math.PI) * 0.9; group.position.set(lerp(x0, 0, k), lerp(y0 - sunk * (1 - k), S.y, k), z - S.D); group.rotation.set(lerp(-0.7, 0, k), Math.PI * (1 - f), lerp(x0 < 0 ? -0.4 : 0.4, 0, k)); uBend.value = Math.sin(raw * Math.PI) * 0.6; const size = raw < 0.72 ? lerp(0.5, 1.045, ease.io(raw / 0.72)) : lerp(1.045, 1, ease.io((raw - 0.72) / 0.28)); group.scale.setScalar((S.s * size * (S.D - z)) / S.D); });
      if (me === run) { S.up = true; S.wv = 2.2; buzz('card'); }
    },
    async flip(type, text) { const next = set(type, text); let done = false; sfx.flick?.(); await clock.tween(0.42, (_, raw) => { if (!group.visible) return; const k = ease.io(raw); if (raw > 0.5 && !done) { done = true; use(next); } S.spin = calm ? 0 : k * Math.PI * 2; uBend.value = Math.sin(raw * Math.PI) * 0.4; }); S.spin = 0; S.wv = 1.4; buzz('tap'); },
    async hide() { if (!group.visible) return; const me = ++run; S.up = false; const y = group.position.y, d0 = dim; sfx.away?.(); await clock.tween(0.18, (k) => { if (me !== run) return; pile.visible = false; group.position.y = y + k * 5.5; group.rotation.z = -k * 0.35; group.rotation.x = k * 0.6; uBend.value = -k * 0.5; dim = d0 * (1 - k); }, ease.in2); if (me === run) { group.visible = false; dim = 0; DECK.take(false); } },
    move(bottom, lift = 0) { if (!group.visible) return; const a = { s: S.s, y: S.y }; S.bottom = bottom; S.lift = lift; layout(); const b = { s: S.s, y: S.y }; clock.tween(0.25, (k) => { S.s = lerp(a.s, b.s, k); S.y = lerp(a.y, b.y, k); }, ease.out); },
    rect() { const h = (CH * S.s) / S.u, w = (CW * S.s) / S.u, cy = H / 2 - S.y / S.u; return { x: W / 2 - w / 2, y: cy - h / 2, w, h }; }, tilt(x, y) { S.tx = clamp(x / W) * 2 - 1; S.ty = clamp(y / H) * 2 - 1; }, clear() { run++; group.visible = pile.visible = false; dim = 0; S.up = false; DECK.take(false); },
    step(dt, time) {
      uTime.value = calm ? 0 : time; S.wv += (-S.wob * 160 - S.wv * 10) * dt; S.wob += S.wv * dt; if (group.visible) { S.t += dt; pose(S.t); }
      if (group.visible && S.up) { const k = 1 - Math.exp(-dt * 7); S.px = lerp(S.px, S.tx, k); S.py = lerp(S.py, S.ty, k); const c = calm ? 0 : 1; group.position.set(0, S.y + Math.sin(time * 1.5) * 0.022 * c, -S.D); group.scale.setScalar(S.s); group.rotation.set(S.py * 0.24 + Math.sin(time * 1.1) * 0.035 * c - S.wob * 0.5, S.spin + S.px * 0.36 + Math.sin(time * 0.9) * 0.07 * c, S.wob * 0.12); if (!S.spin) uBend.value = S.wob * 0.5; }
      uTilt.value.set(group.rotation.y, group.rotation.x); shade.visible = group.visible; shade.position.set(group.position.x + 0.14, group.position.y - 0.3, group.position.z - 0.6); shade.scale.setScalar(S.s * 1.12); shade.material.opacity = 0.55 * dim;
    },
  };
}
// The printed face, cut to the card's own outline: rows of points that follow the round corners and bend with
// the sheet. A real edge is smoothed by the antialiasing; a corner cut out by a mask is not.
function faceGeo() {
  const r = 0.15, N = 6, ys = [], P = [], U = [], I = []; for (let i = 0; i <= N; i++) ys.push([-CH / 2 + r - r * Math.cos((i / N) * Math.PI / 2), CW / 2 - r + r * Math.sin((i / N) * Math.PI / 2)]); for (let i = 1; i < 20; i++) ys.push([-CH / 2 + r + ((CH - 2 * r) * i) / 20, CW / 2]); for (let i = N; i >= 0; i--) ys.push([-ys[i][0], ys[i][1]]);
  ys.forEach(([y, w], j) => { for (const s of [-1, 1]) { P.push(s * w, y, 0); U.push((s * w) / CW + 0.5, y / CH + 0.5); } if (j) { const k = j * 2; I.push(k - 2, k - 1, k, k - 1, k + 1, k); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => +(i % 3 === 2)), 3)); g.setIndex(I); return g;
}
// The rim of the card: rounded corners from an extrusion, straight sides cut fine enough to bend.
function edgeGeo() {
  const src = new THREE.ExtrudeGeometry(roundedShape(CW, CH, 0.15), { depth: TH, bevelEnabled: false, curveSegments: 8 }), a = src.attributes.position, n = src.attributes.normal, P = [], N = [];
  for (let i = 0; i < a.count; i += 3) { if (Math.abs(n.getZ(i)) > 0.5) continue; const y = [a.getY(i), a.getY(i + 1), a.getY(i + 2)]; if (Math.max(...y) - Math.min(...y) >= 1) continue; for (let k = i; k < i + 3; k++) { P.push(a.getX(k), a.getY(k), a.getZ(k) - TH / 2); N.push(n.getX(k), n.getY(k), n.getZ(k)); } }
  for (const s of [-1, 1]) for (let j = 0; j < 22; j++) { const y = (k) => -CH / 2 + 0.15 + ((CH - 0.3) * k) / 22, x = (s * CW) / 2, z = TH / 2; for (const [u, v] of [[j, -z], [j + 1, -z], [j + 1, z], [j, -z], [j + 1, z], [j, z]]) { P.push(x, y(u), v); N.push(s, 0, 0); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); src.dispose(); return g;
}
// The deck seen from its top card down: a dozen layers, none quite square with the next, each edge catching the light its own way.
function pileGeo() {
  const P = [], N = [], th = 0.05, R = (j, k) => Math.sin(j * 12.9 + k * 78.2) * 0.5; for (let j = 0; j < 12; j++) {
    const a = R(j, 1) * 0.05, dx = R(j, 2) * 0.05, dy = R(j, 3) * 0.05, co = Math.cos(a), si = Math.sin(a), up = R(j, 4) * 1.6, o = roundedShape(CW, CH, 0.15).getPoints(5).map((p) => [p.x * co - p.y * si + dx, p.x * si + p.y * co + dy]), z0 = -j * th, z1 = z0 - th * 0.92;
    o.forEach((p, i) => { const q = o[(i + 1) % o.length], ex = q[0] - p[0], ey = q[1] - p[1], l = Math.hypot(ex, ey); if (l < 1e-5) return; const n = [ey / l, -ex / l, up]; for (const [u, z] of [[p, z1], [q, z1], [q, z0], [p, z1], [q, z0], [p, z0]]) { P.push(u[0], u[1], z); N.push(...n); } });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.normalizeNormals(); return g;
}
