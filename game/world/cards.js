// The card that is dealt over the scene: thick stock that bends in flight, foil that shifts with the
// tilt, and the cut-out pieces of its picture floating above it (painted in cardart.js).
import * as THREE from 'three';
import * as T from '../textures.js';
import { clamp, lerp, ease, roundedShape } from './common.js';
import { cardSet, cardBackSet, CW as PW, CH as PH, WIN, CX, CY, SHEET } from './cardart.js';
import { DECK } from './table.js';
import { sfx, buzz } from '../audio.js';

const CW = 2.1, CH = 2.9, TH = 0.036, PXU = CW / PW, MAX = 64;
export function createCards(ctx, clock) {
  const over = new THREE.Scene(), oc = new THREE.PerspectiveCamera(28, 1, 0.1, 40), uB = { value: 0 }, uTilt = { value: new THREE.Vector2() }, uTime = { value: 0 }, uShade = { value: 0 };
  const key = new THREE.DirectionalLight('#fff3e2', 2.5), fill = new THREE.DirectionalLight('#ffb070', 1.1); key.position.set(-3, 5, 6); fill.position.set(5, -2, 3); over.add(key, fill, new THREE.HemisphereLight('#dfe8ff', '#8a6f78', 1.25));
  const BEND_N = 'vec3 objectNormal = vec3(normal); objectNormal.yz = mat2(1., uB * position.y * .55, -uB * position.y * .55, 1.) * objectNormal.yz; objectNormal = normalize(objectNormal);', BEND = 'vec3 transformed = vec3(position); transformed.z += uB * position.y * position.y * .28 - uB * .2;';
  // kind: 0 card edge, 1 printed face, 2 cut-out pieces. `flip` is for the back, which is turned round, so its bend is mirrored.
  const bend = (m, kind, flip) => {
    const way = (t) => (flip ? t.replaceAll('uB', '(-uB)') : t); m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uB, uTilt, uTime, uShade }); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uB;${kind === 2 ? 'attribute vec3 aux; varying vec3 vAux; varying vec2 vC;' : ''}`).replace('#include <beginnormal_vertex>', way(BEND_N)).replace('#include <begin_vertex>', `${way(BEND)}${kind === 2 ? ' vAux = aux; vC = position.xy;' : ''}`);
      if (!kind) return; s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec2 uTilt; uniform float uTime, uShade;${kind === 2 ? 'varying vec3 vAux; varying vec2 vC;' : ''}`);
      const at = kind === 2 ? 'vC * .45' : 'vMapUv', band = `pow(.5 + .5 * cos((fq.x + fq.y * .7 + uTilt.x * .9 + uTilt.y * .6 + uTime * .05) * 9.), 10.)`;
      s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float foil = metalnessFactor; if (foil > .05) { vec2 fq = ${at}; vec3 vv = normalize(vViewPosition); float ph = dot(normal, vv) * 5. + (fq.x * 1.6 + fq.y * 1.1) + uTilt.x * 1.3 + uTilt.y * .9; vec3 rb = .5 + .5 * cos(6.2831 * (ph + vec3(0., .33, .67))); float band = ${band}; outgoingLight = mix(outgoingLight, outgoingLight * (.72 + .55 * rb) + vec3(1., .86, .6) * band * .42 + diffuseColor.rgb * ${kind === 2 ? '.3' : '.26'}, foil); }\n#include <opaque_fragment>`);
      if (kind === 2) { const f = (v) => v.toFixed(4), x = (CX - PW / 2) * PXU, y = (PH / 2 - CY) * PXU, w = (WIN.w / 2 - 3) * PXU, h = (WIN.h / 2 - 3) * PXU, r = (WIN.r - 3) * PXU;
        // stay inside the picture window; pieces marked `pop` may rise past its top and sides, but never over the words or the badge
        s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n{ vec2 q = vC - vec2(${f(x)}, ${f(y)}), e = abs(q) - vec2(${f(w)}, ${f(h)}) + ${f(r)}; float d = length(max(e, 0.)) + min(max(e.x, e.y), 0.) - ${f(r)}; float a = 1. - smoothstep(-.004, .004, d), floorA = smoothstep(-.004, .004, q.y + ${f(h)}); vec2 lim = 1. - smoothstep(vec2(${f(CW / 2 - 0.02)}, ${f(CH / 2 - 0.02)}) - .02, vec2(${f(CW / 2 - 0.02)}, ${f(CH / 2 - 0.02)}), abs(vC)); a = max(a, vAux.z * floorA * lim.x * lim.y); float b = length(vC - vec2(${f(x)}, ${f((PH / 2 - (WIN.y + WIN.h - 2)) * PXU)})); a *= smoothstep(${f(58 * PXU)}, ${f(61 * PXU)}, b); diffuseColor.a *= vAux.x * a; }`)
          .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.52, .28, vAux.y);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vAux.y;'); }
    }; m.customProgramCacheKey = () => `card${kind}${flip ? 'b' : ''}`; return m;
  };
  const mask = (() => { const [c, g] = T.make(256, 354); g.fillStyle = '#000'; g.fillRect(0, 0, 256, 354); g.fillStyle = '#fff'; T.round(g, 0.5, 0.5, 255, 353, 18); g.fill(); return T.tex(c, { srgb: false, aniso: 4 }); })(), plane = () => new THREE.PlaneGeometry(CW, CH, 4, 22);
  const face = (flip) => bend(new THREE.MeshPhysicalMaterial({ roughness: 1, metalness: 1, alphaMap: mask, alphaTest: 0.5, clearcoat: 0.35, clearcoatRoughness: 0.3, normalScale: new THREE.Vector2(0.9, 0.9) }), 1, flip);
  const group = new THREE.Group(), front = new THREE.Mesh(plane(), face()), back = new THREE.Mesh(plane(), face(true)); front.position.z = TH / 2 + 0.001; back.position.z = -TH / 2 - 0.001; back.rotation.y = Math.PI;
  group.add(new THREE.Mesh(edgeGeo(), bend(new THREE.MeshStandardMaterial({ color: '#f3ead8', roughness: 0.8, side: THREE.DoubleSide }), 0)), front, back); group.visible = false; over.add(group);

  /* ----- cut-outs: one mesh, one draw call ----- */
  const pg = new THREE.BufferGeometry(), pos = new Float32Array(MAX * 12), uv = new Float32Array(MAX * 8), aux = new Float32Array(MAX * 12), nor = new Float32Array(MAX * 12), idx = new Uint16Array(MAX * 6); for (let i = 0; i < MAX; i++) { for (let j = 0; j < 4; j++) nor[(i * 4 + j) * 3 + 2] = 1; idx.set([0, 2, 1, 2, 3, 1].map((v) => v + i * 4), i * 6); }
  for (const [n, a, s] of [['position', pos, 3], ['uv', uv, 2], ['aux', aux, 3], ['normal', nor, 3]]) pg.setAttribute(n, new THREE.BufferAttribute(a, s)); pg.setIndex(new THREE.BufferAttribute(idx, 1)); pg.attributes.position.setUsage(THREE.DynamicDrawUsage); pg.attributes.aux.setUsage(THREE.DynamicDrawUsage); pg.setDrawRange(0, 0);
  const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1); blank.colorSpace = THREE.SRGBColorSpace; blank.needsUpdate = true;
  const bits = new THREE.Mesh(pg, bend(new THREE.MeshPhysicalMaterial({ map: blank, transparent: true, depthTest: false, depthWrite: false, roughness: 0.52, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.35 }), 2)); bits.frustumCulled = false; bits.renderOrder = 2; bits.position.z = TH / 2; group.add(bits);
  let art = null; const store = new Map(); // the shown card and one prepared ahead
  function set(type, text) { const k = `${type}|${mode}|${text || ''}`; let s = store.get(k); if (s) { store.delete(k); store.set(k, s); return s; } s = cardSet(type, mode, text); store.set(k, s); for (const [n, o] of store) { if (store.size <= 2) break; if (o !== art && o !== s) { store.delete(n); o.dispose(); } } return s; }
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
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(CW * 2, CH * 1.75), new THREE.MeshBasicMaterial({ map: T.glow(), color: '#000', transparent: true, opacity: 0, depthWrite: false })); shade.renderOrder = -1; over.add(shade); dress(back, cardBackSet());

  const S = { y: 0, s: 1, px: 0, py: 0, tx: 0, ty: 0, up: false, bottom: 190, top: 64, D: 8, u: 1, spin: 0, wob: 0, wv: 0, t: 0 }, from = new THREE.Vector3(); let W = 1, H = 1, run = 0, dim = 0, mode = 'full', calm = false;
  function layout() { const vh = 2 * S.D * Math.tan((oc.fov * Math.PI) / 360), u = vh / H, h = Math.max(120, H - S.top - S.bottom) * u, w = W * 0.86 * u; S.s = Math.min(h / CH, w / CW, 1.5); S.y = ((S.bottom - S.top) / 2) * u; S.u = u; }
  // Where the deck on the table sits in this overlay, so the card really leaves it. Off screen is fine, within reason.
  function origin() { const c = ctx.cam?.camera; from.set(1.5, -4.4, -S.D); if (c) { from.copy(DECK.pos).project(c); const ok = from.z < 1, hh = S.D * Math.tan((oc.fov * Math.PI) / 360); from.set(ok ? clamp(from.x, -1.5, 1.7) * hh * oc.aspect : 1.5, ok ? clamp(from.y, -1.5, 0.6) * hh : -4.4, -S.D); } }
  return {
    scene: over, camera: oc, get visible() { return group.visible; }, get dim() { return dim; }, state: S, setMode(m) { mode = m; }, setCalm(v) { calm = v; }, env(t) { over.environment = t; over.environmentIntensity = 0.75; },
    size(w, h) { W = w; H = h; oc.aspect = w / h; oc.updateProjectionMatrix(); layout(); },
    // Paint a card before it is needed (about to land on it), so the deal starts without a hitch.
    prep(type, text) { if (type !== 'win') set(type, text); },
    // Compile both card programs during loading.
    warm(renderer) { const v = group.visible; use(set('start')); group.visible = true; renderer.compile(over, oc); renderer.initTexture(back.material.map); group.visible = v; },
    async show(type, text, bottom = 190) {
      const me = ++run; S.spin = 0; S.bottom = bottom; layout(); origin(); use(set(type, text)); S.t = 0; pose(0); group.visible = true; S.up = false; DECK.take(true); sfx.card(type); const d0 = dim, x0 = from.x, y0 = from.y;
      await clock.tween(0.48, (_, raw) => { if (me !== run) return; dim = lerp(d0, 1, clamp(raw * 1.6)); const k = ease.out5(raw), f = ease.io(clamp(raw * 1.12)); if (calm) { group.position.set(0, S.y, -S.D); group.rotation.set(0, 0, 0); group.scale.setScalar(S.s * lerp(0.94, 1, k)); uB.value = 0; return; } group.position.set(lerp(x0, 0, k), lerp(y0, S.y, k), -S.D + Math.sin(raw * Math.PI) * 1.8); group.rotation.set(lerp(-0.9, 0, k), Math.PI * (1 - f), lerp(x0 < 0 ? -0.75 : 0.75, 0, k)); uB.value = Math.sin(raw * Math.PI) * 0.75; const grow = lerp(0.42, 1, ease.out(clamp(raw * 1.5))); group.scale.setScalar(S.s * grow * (raw < 0.8 ? lerp(0.9, 1.035, raw / 0.8) : lerp(1.035, 1, (raw - 0.8) / 0.2))); });
      if (me === run) { S.up = true; S.wv = 2.2; buzz('card'); }
    },
    async flip(type, text) { const next = set(type, text); let done = false; sfx.flick?.(); await clock.tween(0.42, (_, raw) => { if (!group.visible) return; const k = ease.io(raw); if (raw > 0.5 && !done) { done = true; use(next); } S.spin = calm ? 0 : k * Math.PI * 2; uB.value = Math.sin(raw * Math.PI) * 0.4; }); S.spin = 0; S.wv = 1.4; buzz('tap'); },
    async hide() { if (!group.visible) return; const me = ++run; S.up = false; const y = group.position.y, d0 = dim; sfx.away?.(); await clock.tween(0.18, (k) => { if (me !== run) return; group.position.y = y + k * 5.5; group.rotation.z = -k * 0.35; group.rotation.x = k * 0.6; uB.value = -k * 0.5; dim = d0 * (1 - k); }, ease.in2); if (me === run) { group.visible = false; dim = 0; DECK.take(false); } },
    move(bottom) { if (!group.visible) return; const a = { s: S.s, y: S.y }; S.bottom = bottom; layout(); const b = { s: S.s, y: S.y }; clock.tween(0.25, (k) => { S.s = lerp(a.s, b.s, k); S.y = lerp(a.y, b.y, k); }, ease.out); },
    rect() { const h = (CH * S.s) / S.u, w = (CW * S.s) / S.u, cy = H / 2 - S.y / S.u; return { x: W / 2 - w / 2, y: cy - h / 2, w, h }; }, tilt(x, y) { S.tx = clamp(x / W) * 2 - 1; S.ty = clamp(y / H) * 2 - 1; }, clear() { run++; group.visible = false; dim = 0; S.up = false; DECK.take(false); },
    step(dt, time) {
      uTime.value = calm ? 0 : time; S.wv += (-S.wob * 160 - S.wv * 10) * dt; S.wob += S.wv * dt; if (group.visible) { S.t += dt; pose(S.t); }
      if (group.visible && S.up) { const k = 1 - Math.exp(-dt * 7); S.px = lerp(S.px, S.tx, k); S.py = lerp(S.py, S.ty, k); const c = calm ? 0 : 1; group.position.set(0, S.y + Math.sin(time * 1.5) * 0.022 * c, -S.D); group.scale.setScalar(S.s); group.rotation.set(S.py * 0.24 + Math.sin(time * 1.1) * 0.035 * c - S.wob * 0.5, S.spin + S.px * 0.36 + Math.sin(time * 0.9) * 0.07 * c, S.wob * 0.12); if (!S.spin) uB.value = S.wob * 0.5; }
      uTilt.value.set(group.rotation.y, group.rotation.x); shade.visible = group.visible; shade.position.set(group.position.x + 0.14, group.position.y - 0.3, group.position.z - 0.6); shade.scale.setScalar(S.s * 1.12); shade.material.opacity = 0.55 * dim;
    },
  };
}
// The rim of the card: rounded corners from an extrusion, straight sides cut fine enough to bend.
function edgeGeo() {
  const src = new THREE.ExtrudeGeometry(roundedShape(CW, CH, 0.15), { depth: TH, bevelEnabled: false, curveSegments: 8 }), a = src.attributes.position, n = src.attributes.normal, P = [], N = [];
  for (let i = 0; i < a.count; i += 3) { if (Math.abs(n.getZ(i)) > 0.5) continue; const y = [a.getY(i), a.getY(i + 1), a.getY(i + 2)]; if (Math.max(...y) - Math.min(...y) >= 1) continue; for (let k = i; k < i + 3; k++) { P.push(a.getX(k), a.getY(k), a.getZ(k) - TH / 2); N.push(n.getX(k), n.getY(k), n.getZ(k)); } }
  for (const s of [-1, 1]) for (let j = 0; j < 22; j++) { const y = (k) => -CH / 2 + 0.15 + ((CH - 0.3) * k) / 22, x = (s * CW) / 2, z = TH / 2; for (const [u, v] of [[j, -z], [j + 1, -z], [j + 1, z], [j, -z], [j + 1, z], [j, z]]) { P.push(x, y(u), v); N.push(s, 0, 0); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); src.dispose(); return g;
}
