// Post-processing. Scene -> HDR target with MSAA -> ambient occlusion (High up), bloom, depth of
// field (close-ups), tone curve, grade, vignette, grain and dither, in one final pass.
import * as THREE from 'three';
import { GRADE, gradeU } from './shade.js';

const VS = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, w | 0), Math.max(1, h | 0), { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, ...o });
export function createPost(renderer) {
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.Camera(); quad.frustumCulled = false; qs.add(quad);
  const mat = (fragmentShader, uniforms, o = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...o });
  const S = () => ({ value: null }), px = () => ({ value: new THREE.Vector2() });
  const down = mat(`varying vec2 u; uniform sampler2D t; uniform vec2 px; uniform float first;
    vec3 s(vec2 o){ vec3 c = texture2D(t, u + o * px).rgb; if (first > .5) { c = min(c, 24.); float b = max(c.r, max(c.g, c.b)), k = clamp(b - 1.05, 0., 1.6); k = max(k * k / 3.2, b - 1.85) / max(b, 1e-4); c *= k; c /= 1. + max(c.r, max(c.g, c.b)) * .12; } return c; }
    void main(){ vec3 c = s(vec2(0.)) * .125; c += (s(vec2(-2.,-2.)) + s(vec2(2.,-2.)) + s(vec2(-2.,2.)) + s(vec2(2.,2.))) * .03125; c += (s(vec2(0.,-2.)) + s(vec2(0.,2.)) + s(vec2(-2.,0.)) + s(vec2(2.,0.))) * .0625; c += (s(vec2(-1.,-1.)) + s(vec2(1.,-1.)) + s(vec2(-1.,1.)) + s(vec2(1.,1.))) * .125; gl_FragColor = vec4(c, 1.); }`, { t: S(), px: px(), first: { value: 0 } });
  const up = mat(`varying vec2 u; uniform sampler2D t; uniform vec2 px; uniform float k; void main(){ vec3 c = texture2D(t, u).rgb * 4.; c += (texture2D(t, u + vec2(px.x, 0.)).rgb + texture2D(t, u - vec2(px.x, 0.)).rgb + texture2D(t, u + vec2(0., px.y)).rgb + texture2D(t, u - vec2(0., px.y)).rgb) * 2.; c += texture2D(t, u + px).rgb + texture2D(t, u - px).rgb + texture2D(t, u + px * vec2(1., -1.)).rgb + texture2D(t, u - px * vec2(1., -1.)).rgb; gl_FragColor = vec4(c / 16. * k, 1.); }`, { t: S(), px: px(), k: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true });
  const DEPTH = 'uniform sampler2D td; uniform vec2 nf; float lin(float d){ return nf.x * nf.y / (nf.y - d * (nf.y - nf.x)); }';
  const ssao = mat(`varying vec2 u; ${DEPTH} uniform vec2 px, tan2; uniform float rad;
    vec3 pos(vec2 q){ float z = lin(texture2D(td, q).r); return vec3((q * 2. - 1.) * tan2 * z, -z); }
    void main(){ vec3 P = pos(u); if (-P.z > 60.) { gl_FragColor = vec4(1., -P.z, 0., 1.); return; }
      vec3 r = pos(u + vec2(px.x, 0.)) - P, l = P - pos(u - vec2(px.x, 0.)), t = pos(u + vec2(0., px.y)) - P, b = P - pos(u - vec2(0., px.y));
      vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
      float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2831853, o = 0., R = rad / -P.z / tan2.y * .5;
      for (int i = 0; i < 12; i++) { float a = float(i) * 2.39996 + n, q = (float(i) + .6) / 12.; vec2 d = vec2(cos(a), sin(a)) * q * R; d.x *= tan2.y / tan2.x; vec3 D = pos(u + d) - P; float dd = dot(D, D), f = max(0., dot(D, N) - .015 - .0012 * -P.z) ; o += f / (dd + .02) * max(0., 1. - dd / (rad * rad)) ; }
      gl_FragColor = vec4(clamp(1. - o * rad * .22, 0., 1.), -P.z, 0., 1.); }`, { td: S(), nf: px(), px: px(), tan2: px(), rad: { value: 0.55 } });
  const blur = mat(`varying vec2 u; uniform sampler2D t; uniform vec2 px; void main(){ vec2 c = texture2D(t, u).rg; float s = 0., w = 0.; for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 q = texture2D(t, u + vec2(float(x), float(y)) * px).rg; float k = exp(-abs(q.y - c.y) * 7.) * exp(-float(x * x + y * y) * .18); s += q.x * k; w += k; } gl_FragColor = vec4(s / w, c.y, 0., 1.); }`, { t: S(), px: px() });
  const final = mat(`varying vec2 u; uniform sampler2D t, tb, ta; ${DEPTH} uniform vec2 px; uniform float bloom, time, grain, vig, ao, dim, blurK; uniform vec4 dof; uniform float asp, uExpose;
    ${GRADE}
    float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
    void main(){ vec3 c = texture2D(t, u).rgb;
      #ifdef DOF
      if (dof.w > .001) { float z = lin(texture2D(td, u).r), coc = clamp((abs(z - dof.x) - dof.y) / dof.z, 0., 1.) * dof.w; if (coc > .02) { vec3 s = c; float w = 1.; for (int i = 0; i < 22; i++) { float a = float(i) * 2.39996, r = sqrt((float(i) + .5) / 22.); vec2 q = u + vec2(cos(a), sin(a) * asp) * r * coc * .0135; float zz = lin(texture2D(td, q).r), cc = clamp((abs(zz - dof.x) - dof.y) / dof.z, 0., 1.), k = zz < z - .5 ? cc : 1.; k = max(k, .02); vec3 v = min(texture2D(t, q).rgb, 6.); s += v * k; w += k; } c = s / w; } }
      #endif
      #ifdef AO
        float o = texture2D(ta, u).r, l = dot(c, vec3(.2126, .7152, .0722)); c *= mix(vec3(1.), mix(vec3(.13, .15, .3), vec3(1.), o), ao * (1. - smoothstep(.55, 1.5, l) * .85));
      #endif
      vec3 b = texture2D(tb, u).rgb; c += b * bloom;
      if (blurK > .001) { vec3 s = vec3(0.); for (int i = 0; i < 16; i++) { float a = float(i) * 2.39996, r = sqrt((float(i) + .5) / 16.); s += min(texture2D(t, u + vec2(cos(a), sin(a) * asp) * r * .022 * blurK).rgb, 3.); } c = mix(c, s / 16. + b * bloom, min(1., blurK * 1.6)); }
      c *= mix(vec3(1.), vec3(.16, .19, .36), dim);
      c = sendyGrade(c * uExpose);
      vec2 q = (u - vec2(.5, .54)) * vec2(1.05, .92); c *= 1. - vig * smoothstep(.18, .82, dot(q, q) * 1.7);
      c = mix(c * 12.92, 1.055 * pow(max(c, 1e-5), vec3(1. / 2.4)) - .055, step(.0031308, c));
      float n = h(gl_FragCoord.xy + fract(time) * 61.) + h(gl_FragCoord.yx + fract(time) * 37. + 11.) - 1.; c += n * (grain * (1. - .6 * dot(c, vec3(.33))) + .0040);
      gl_FragColor = vec4(c, 1.); }`, { t: S(), tb: S(), ta: S(), td: S(), nf: px(), px: px(), bloom: { value: 0.5 }, time: { value: 0 }, grain: { value: 0.012 }, vig: { value: 0.42 }, ao: { value: 1 }, dim: { value: 0 }, blurK: { value: 0 }, dof: { value: new THREE.Vector4(10, 3, 9, 0) }, asp: { value: 1 }, ...gradeU });
  let main, chain = [], a0, a1, W = 0, H = 0, cfg = {};
  function free() { main?.depthTexture?.dispose(); main?.dispose(); chain.forEach((c) => c.dispose()); a0?.dispose(); a1?.dispose(); main = a0 = a1 = null; chain = []; }
  function draw(m, t) { quad.material = m; renderer.setRenderTarget(t); renderer.render(qs, qc); }
  return {
    final: final.uniforms, get main() { return main; },
    setup(c) { cfg = c; W = H = 0; final.defines = {}; if (c.dof) final.defines.DOF = ''; if (c.ao) final.defines.AO = ''; final.needsUpdate = true; },
    size(w, h) {
      w = Math.round(w); h = Math.round(h); if (w === W && h === H) return; free(); W = w; H = h;
      main = rt(w, h, { depthBuffer: true, samples: cfg.msaa, depthTexture: cfg.ao || cfg.dof ? new THREE.DepthTexture(w, h, THREE.UnsignedIntType) : null });
      let a = w / 2, b = h / 2; for (let i = 0; i < cfg.levels && b > 6; i++) { chain.push(rt(a, b)); a /= 2; b /= 2; } if (cfg.ao) { a0 = rt(w / 2, h / 2, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); a1 = rt(w / 2, h / 2); }
    },
    render(scene, camera, time) {
      renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, camera);
      let src = main.texture, sw = W, sh = H; chain.forEach((c, i) => { down.uniforms.t.value = src; down.uniforms.px.value.set(1 / sw, 1 / sh); down.uniforms.first.value = i ? 0 : 1; draw(down, c); src = c.texture; sw = c.width; sh = c.height; });
      for (let i = chain.length - 1; i > 0; i--) { up.uniforms.t.value = chain[i].texture; up.uniforms.px.value.set(1 / chain[i].width, 1 / chain[i].height); up.uniforms.k.value = 0.86; draw(up, chain[i - 1]); }
      const nf = [camera.near, camera.far], ty = Math.tan((camera.fov * Math.PI) / 360) / camera.zoom, f = final.uniforms;
      if (cfg.ao) { ssao.uniforms.td.value = main.depthTexture; ssao.uniforms.nf.value.set(...nf); ssao.uniforms.px.value.set(2 / W, 2 / H); ssao.uniforms.tan2.value.set(ty * camera.aspect, ty); draw(ssao, a0); blur.uniforms.t.value = a0.texture; blur.uniforms.px.value.set(2 / W, 2 / H); draw(blur, a1); f.ta.value = a1.texture; }
      f.t.value = main.texture; f.tb.value = chain[0].texture; f.td.value = main.depthTexture; f.nf.value.set(...nf); f.px.value.set(1 / W, 1 / H); f.time.value = time; f.asp.value = W / H; draw(final, null);
    },
    dispose() { free(); [down, up, ssao, blur, final].forEach((m) => m.dispose()); quad.geometry.dispose(); },
  };
}
