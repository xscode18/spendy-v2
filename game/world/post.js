// Post-processing. Scene -> HDR target with MSAA -> ambient occlusion (High up), bloom, depth of
// field (close-ups), tone curve, grade, vignette, grain and dither, in one final pass. The card is drawn
// into the same HDR target afterwards and laid on top, so it is antialiased without a second MSAA buffer.
import * as THREE from 'three';
import { UNFOLD, U, gradeU } from './shade.js';

const VS = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, ...o });
export function createPost(renderer) {
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.Camera(); quad.frustumCulled = false; qs.add(quad);
  const mat = (fragmentShader, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...o });
  const S = () => ({ value: null }), px = () => ({ value: new THREE.Vector2() });
  const down = mat(`varying vec2 u; uniform sampler2D t; uniform vec2 px; uniform float first; ${UNFOLD}
    // Lights bloom from a low level; anything else only when it is a real glint.
    vec3 s(vec2 o){ vec4 q = texture2D(t, u + o * px); vec3 c = q.rgb; if (first > 1.5) return min(sOpen(c), 3.); if (first > .5) { c = min(sOpen(c), 24.); float b = max(c.r, max(c.g, c.b)), on = mix(2.1, .75, smoothstep(1.04, 1.5, q.a)), k = clamp(b - on, 0., 1.6); k = max(k * k / 3.2, b - on - .8) / max(b, 1e-4); c *= k; c /= 1. + max(c.r, max(c.g, c.b)) * .12; } return c; }
    void main(){ vec3 c = s(vec2(0.)) * .125; c += (s(vec2(-2.,-2.)) + s(vec2(2.,-2.)) + s(vec2(-2.,2.)) + s(vec2(2.,2.))) * .03125; c += (s(vec2(0.,-2.)) + s(vec2(0.,2.)) + s(vec2(-2.,0.)) + s(vec2(2.,0.))) * .0625; c += (s(vec2(-1.,-1.)) + s(vec2(1.,-1.)) + s(vec2(-1.,1.)) + s(vec2(1.,1.))) * .125; gl_FragColor = vec4(c, 1.); }`, { t: S(), px: px(), first: { value: 0 } });
  const up = mat(`varying vec2 u; uniform sampler2D t; uniform vec2 px; uniform float k, a; void main(){ vec3 c = texture2D(t, u).rgb * 4.; c += (texture2D(t, u + vec2(px.x, 0.)).rgb + texture2D(t, u - vec2(px.x, 0.)).rgb + texture2D(t, u + vec2(0., px.y)).rgb + texture2D(t, u - vec2(0., px.y)).rgb) * 2.; c += texture2D(t, u + px).rgb + texture2D(t, u - px).rgb + texture2D(t, u + px * vec2(1., -1.)).rgb + texture2D(t, u - px * vec2(1., -1.)).rgb; gl_FragColor = vec4(c / 16. * k, a); }`, { t: S(), px: px(), k: { value: 1 }, a: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true });
  const DEPTH = 'uniform sampler2D td; uniform vec2 nf; float lin(float d){ return nf.x * nf.y / (nf.y - d * (nf.y - nf.x)); }';
  const ssao = mat(`varying vec2 u; ${DEPTH} uniform vec2 px, tan2, off; uniform float rad;
    vec3 pos(vec2 q){ float z = lin(texture2D(td, q).r); return vec3(((q * 2. - 1.) * tan2 + off) * z, -z); }
    void main(){ vec3 P = pos(u); if (-P.z > 60.) { gl_FragColor = vec4(1., -P.z, 0., 1.); return; }
      vec3 r = pos(u + vec2(px.x, 0.)) - P, l = P - pos(u - vec2(px.x, 0.)), t = pos(u + vec2(0., px.y)) - P, b = P - pos(u - vec2(0., px.y));
      vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
      float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2831853, o = 0., R = rad / -P.z / tan2.y * .5;
      for (int i = 0; i < 12; i++) { float a = float(i) * 2.39996 + n, q = (float(i) + .6) / 12.; vec2 d = vec2(cos(a), sin(a)) * q * R; d.x *= tan2.y / tan2.x; vec3 D = pos(u + d) - P; float dd = dot(D, D), f = max(0., dot(D, N) - .015 - .0012 * -P.z) ; o += f / (dd + .02) * max(0., 1. - dd / (rad * rad)) ; }
      gl_FragColor = vec4(clamp(1. - o * rad * .22, 0., 1.), -P.z, 0., 1.); }`, { td: S(), nf: px(), px: px(), tan2: px(), off: px(), rad: { value: 0.42 } });
  const blur = mat(`varying vec2 u; uniform sampler2D t; uniform vec2 px; void main(){ vec2 c = texture2D(t, u).rg; float s = 0., w = 0.; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 q = texture2D(t, u + vec2(float(x), float(y)) * px).rg; float k = exp(-abs(q.y - c.y) * 7.) * exp(-float(x * x + y * y) * .18); s += q.x * k; w += k; } gl_FragColor = vec4(s / w, c.y, 0., 1.); }`, { t: S(), px: px() });
  const final = mat(`varying vec2 u; uniform sampler2D t, tb, ta, ts; ${DEPTH} uniform vec2 px; uniform float bloom, time, grain, vig, ao, dim, blurK; uniform vec4 dof, win; uniform float asp, uExpose; ${UNFOLD}
    float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    void main(){ vec4 px0 = texture2D(t, u); vec3 c = sOpen(px0.rgb);
      // Labels leave no depth behind, so to the depth of field they would be as far off as whatever is behind them. They are the only thing that
      // clears the alpha (see label in world.js): where it is gone the picture stays sharp, and nothing around it takes from it.
      if (dof.w > .001) { float z = lin(texture2D(td, u).r), coc = clamp((abs(z - dof.x) - dof.y) / dof.z, 0., 1.) * dof.w * min(px0.a, 1.); if (coc > .02) { vec3 s = c; float w = 1.; for (int i = 0; i < 22; i++) { float a = float(i) * 2.39996, r = sqrt((float(i) + .5) / 22.); vec2 q = u + vec2(cos(a), sin(a) * asp) * r * coc * .0135 / win.z; float zz = lin(texture2D(td, q).r), cc = clamp((abs(zz - dof.x) - dof.y) / dof.z, 0., 1.), k = zz < z - .5 ? cc : 1.; vec4 p = texture2D(t, q); k = max(k * min(p.a, 1.), .02); vec3 v = min(sOpen(p.rgb), 6.); s += v * k; w += k; } c = s / w; } }
      if (ao > 0.) { float o = mix(1., texture2D(ta, u).r, min(1., px0.a)), l = dot(c, vec3(.2126, .7152, .0722)); c *= mix(vec3(1.), mix(vec3(.13, .15, .3), vec3(1.), o), ao * (1. - smoothstep(.55, 1.5, l) * .85)); }
      vec3 b = texture2D(tb, u).rgb; c += b * bloom;
      // Going soft behind a card. The radius grows: first a small disc of the sharp picture, then the first level of the
      // pyramid, which itself takes in wider and wider levels (render). Sharp and soft are never seen on top of each other.
      if (blurK > .001) { float q = min(1., blurK * 4.); if (q < 1.) { vec3 s = c; for (int i = 0; i < 12; i++) { float a = float(i) * 2.39996, r = sqrt((float(i) + .5) / 12.); s += min(sOpen(texture2D(t, u + vec2(cos(a), sin(a) * asp) * r * q * .011).rgb), 6.) + b * bloom; } c = s / 13.; } c = mix(c, texture2D(ts, u).rgb + b * bloom, smoothstep(.55, 1., q)); }
      c *= mix(vec3(1.), vec3(.16, .19, .36), dim);
      c = sendyGrade(c * uExpose);
      vec2 q = (win.xy + u * win.zw - vec2(.5, .54)) * vec2(1.05, .92); c *= 1. - vig * smoothstep(.18, .82, dot(q, q) * 1.7);
      c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
      float n = h(gl_FragCoord.xy + fract(time) * 61.) + h(gl_FragCoord.yx + fract(time) * 37. + 11.) - 1.; c += n * (grain * (1. - .6 * dot(c, vec3(.33))) + .0040);
      gl_FragColor = vec4(c, 1.); }`, { t: S(), tb: S(), ta: S(), ts: S(), td: S(), nf: px(), px: px(), bloom: { value: 0.5 }, time: { value: 0 }, grain: { value: 0.012 }, vig: { value: 0.42 }, ao: { value: 0.8 }, dim: { value: 0 }, blurK: { value: 0 }, dof: { value: new THREE.Vector4(10, 3, 9, 0) }, win: { value: new THREE.Vector4(0, 0, 1, 1) }, asp: { value: 1 }, ...gradeU });
  const over = mat(`varying vec2 u; uniform sampler2D t; uniform float uExpose;
    void main(){ vec4 c = texture2D(t, u); if (c.a < .003) discard; vec3 g = sendyGrade(c.rgb / c.a); g = mix(g * 12.92, 1.055 * pow(max(g, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, g)); gl_FragColor = vec4(g * c.a, c.a); }`, { t: S(), ...gradeU }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const each = [down, up, ssao, blur, final, over], first = () => (cfg.ao ? [down, up, ssao, blur, final] : [down, up, final]);
  let main = null, a0 = null, a1 = null, W = 0, H = 0, cfg = {}; const chain = [], soft = [], was = new THREE.Color();
  function free() { main?.depthTexture?.dispose(); main?.dispose(); for (const c of chain) c.dispose(); for (const c of soft) c.dispose(); soft.length = 0; a0?.dispose(); a1?.dispose(); main = a0 = a1 = null; chain.length = 0; }
  function draw(m, t) { quad.material = m; renderer.setRenderTarget(t); renderer.render(qs, qc); }
  return {
    final: final.uniforms, get main() { return main; },
    // Everything a level changes is a number or a size, so no level needs a shader of its own.
    setup(c) { cfg = c; W = H = 0; },
    size(w, h) {
      w = Math.round(w); h = Math.round(h); if (w === W && h === H) return; free(); W = w; H = h;
      main = rt(w, h, { depthBuffer: true, samples: w * h > 1.5e6 ? Math.min(2, cfg.msaa || 0) : cfg.msaa || 0, /* pixels this small need no more than two */ depthTexture: cfg.ao || cfg.dof ? new THREE.DepthTexture(w, h, THREE.UnsignedIntType) : null });
      let a = w / 2, b = h / 2; for (let i = 0; i < (cfg.levels || 0) && b > 6; i++) { chain.push(rt(a, b)); a /= 2; b /= 2; } for (let i = 4; i <= 16; i *= 2) soft.push(rt(w / i, h / i)); if (cfg.ao) { a0 = rt(w / 2, h / 2, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, format: THREE.RGFormat }); a1 = rt(w / 2, h / 2, { format: THREE.RGFormat }); }
    },
    render(scene, camera, time) {
      renderer.toneMappingExposure = 0; U.uHdr.value = 1; renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, camera); U.uHdr.value = 0;
      let src = main.texture, sw = W, sh = H; for (let i = 0; i < chain.length; i++) { const c = chain[i]; down.uniforms.t.value = src; down.uniforms.px.value.set(1 / sw, 1 / sh); down.uniforms.first.value = i ? 0 : 1; draw(down, c); src = c.texture; sw = c.width; sh = c.height; }
      for (let i = chain.length - 1; i > 0; i--) { up.uniforms.t.value = chain[i].texture; up.uniforms.px.value.set(1 / chain[i].width, 1 / chain[i].height); up.uniforms.k.value = 0.86; draw(up, chain[i - 1]); }
      // Behind a card the picture goes soft: a small pyramid down and back up, cheaper than one wide blur.
      const away = final.uniforms.blurK.value > 0.001; if (away) { src = main.texture; for (let i = 0; i < 3; i++) { const k = i ? 1 : 2; down.uniforms.t.value = src; down.uniforms.px.value.set(k / (i ? soft[i - 1].width : W), k / (i ? soft[i - 1].height : H)); down.uniforms.first.value = i ? 0 : 2; draw(down, soft[i]); src = soft[i].texture; } up.blending = THREE.NormalBlending; up.uniforms.k.value = 1; const deep = final.uniforms.blurK.value * 3 - 0.75; for (let i = 2; i > 0; i--) { up.uniforms.a.value = Math.min(1, Math.max(0, deep - (i - 1) * 0.9)); up.uniforms.t.value = soft[i].texture; up.uniforms.px.value.set(1 / soft[i].width, 1 / soft[i].height); draw(up, soft[i - 1]); } up.blending = THREE.AdditiveBlending; up.uniforms.a.value = 1; }
      const n = camera.near, r = camera.far, ty = Math.tan((camera.fov * Math.PI) / 360) / camera.zoom, f = final.uniforms, w = f.win.value; f.ao.value = 0;
      // Once the soft picture behind a card has taken over (see the last pass) there is nothing left for the shade in the corners to land on.
      if (cfg.ao && f.blurK.value < 0.25) { f.ao.value = 0.8; const q = ssao.uniforms; q.td.value = main.depthTexture; q.nf.value.set(n, r); q.px.value.set(2 / W, 2 / H); q.tan2.value.set(ty * camera.aspect * w.z, ty * w.w); q.off.value.set((w.x * 2 + w.z - 1) * ty * camera.aspect, (w.y * 2 + w.w - 1) * ty); draw(ssao, a0); blur.uniforms.t.value = a0.texture; blur.uniforms.px.value.set(2 / W, 2 / H); draw(blur, a1); f.ta.value = a1.texture; }
      f.ts.value = soft[0].texture; f.t.value = main.texture; f.tb.value = chain.length ? chain[0].texture : null; f.td.value = main.depthTexture; f.nf.value.set(n, r); f.px.value.set(1 / W, 1 / H); f.time.value = time; f.asp.value = W / H; draw(final, null);
    },
    // Draws a second scene over the finished picture.
    overlay(scene, camera) {
      const a = renderer.getClearAlpha(); renderer.toneMappingExposure = 0; renderer.getClearColor(was); renderer.setClearColor(0, 0); renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, camera); renderer.setClearColor(was, a); over.uniforms.t.value = main.texture; draw(over, null);
    },
    // Builds the full-screen passes ahead of time: first `order` them, later draw each once. Without `all` only those the first picture needs.
    order(all) { for (const m of all ? each : first()) { quad.material = m; renderer.compile(quad, qc, qs); } },
    async warm(all, pause) { const t = rt(2, 2); for (const m of all ? each : first()) { await pause?.(); const old = renderer.getRenderTarget(); draw(m, t); renderer.setRenderTarget(old); } t.dispose(); }, free() { free(); W = H = 0; },
    release() { free(); W = H = 0; quad.geometry.dispose(); for (const m of each) m.dispose(); },
    dispose() { free(); for (const m of each) m.dispose(); quad.geometry.dispose(); },
  };
}
