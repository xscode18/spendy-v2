// Bakes the table top into two small top-down textures, once per theme:
//   A: rgb = light from the red, white and blue bulbs, a = ambient occlusion
//   B: rgb = colour bounced off the surface below, a = height of that surface
import * as THREE from 'three';
import { U } from './shade.js';

const W = 512, H = 1152, TOP = 9;
const VS = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
export function createBaker(renderer) {
  const opt = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false, depthBuffer: false };
  const hgt = new THREE.WebGLRenderTarget(W, H, { ...opt, depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), A = new THREE.WebGLRenderTarget(W, H, opt), B = new THREE.WebGLRenderTarget(W, H, opt);
  const r = U.uRect.value, x0 = r.x, z0 = r.y, w = 1 / r.z, d = 1 / r.w;
  const cam = new THREE.OrthographicCamera(-w / 2, w / 2, d / 2, -d / 2, 0.1, TOP + 8); cam.position.set(x0 + w / 2, TOP, z0 + d / 2); cam.up.set(0, 0, 1); cam.lookAt(x0 + w / 2, -5, z0 + d / 2); cam.updateMatrixWorld();
  const hm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying float y; void main(){ vec4 p = vec4(position,1.);\n#ifdef USE_INSTANCING\np = instanceMatrix*p;\n#endif\np = modelMatrix*p; y = p.y; gl_Position = projectionMatrix*viewMatrix*p; }', fragmentShader: 'varying float y; void main(){ gl_FragColor = vec4(y,0.,0.,1.); }' });
  // looking straight down with +z up flips x, so sample mirrored.
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)), qs = new THREE.Scene(), qc = new THREE.Camera(); quad.frustumCulled = false; qs.add(quad);
  const N = 110, bp = Array.from({ length: N }, () => new THREE.Vector4());
  const pars = `varying vec2 u; uniform sampler2D h; const vec2 S = vec2(${w.toFixed(4)}, ${d.toFixed(4)}); const vec2 O = vec2(${x0.toFixed(4)}, ${z0.toFixed(4)}); float ht(vec2 q){ return texture2D(h, vec2(1. - q.x, q.y)).r; }`;
  const ma = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { h: { value: hgt.texture }, b: { value: bp }, n: { value: 0 } }, vertexShader: VS, fragmentShader: `${pars} uniform vec4 b[${N}]; uniform int n;
    void main(){ float y = ht(u); vec3 P = vec3(O.x + u.x * S.x, y, O.y + u.y * S.y); float occ = 0.;
      for (int i = 0; i < 20; i++) { float a = (float(i) + .37) * .31415927, m = 0.; vec2 dir = vec2(cos(a), sin(a));
        for (int j = 1; j <= 11; j++) { float t = .022 * pow(1.42, float(j)); vec2 q = u + dir * t / S; float dy = ht(clamp(q, .002, .998)) - y; m = max(m, dy / sqrt(dy * dy + t * t) * (1. - smoothstep(.7, 1.15, t))); }
        occ += m * m * .55 + m * .45; }
      float ao = 1. - occ / 20.; ao = ao * ao * .35 + ao * .65;
      vec3 l = vec3(0.);
      for (int i = 0; i < ${N}; i++) { if (i >= n) break; vec3 D = b[i].xyz - P; float q = dot(D, D), c = max(0., (D.y + .09) / sqrt(q)); float e = c / (q + .035) * .034; if (b[i].w < .5) l.r += e; else if (b[i].w < 1.5) l.g += e; else l.b += e; }
      gl_FragColor = vec4(l * (.45 + .55 * ao), ao); }` });
  const mb = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { h: { value: hgt.texture }, cR: { value: new THREE.Color() }, cW: { value: new THREE.Color() }, cT: { value: new THREE.Color() }, cF: { value: new THREE.Color() }, cP: { value: new THREE.Color() } }, vertexShader: VS, fragmentShader: `${pars} uniform vec3 cR, cW, cT, cF, cP;
    void main(){ float y = ht(u), x = O.x + u.x * S.x, z = O.y + u.y * S.y; vec3 c = cT;
      if (abs(x) < 3.25 && z < .625 && z > -9.8) { float r = floor((.625 - z) / 1.25), back = (.625 - r * 1.25) - z; float k = exp(-(1.25 - back) / .3), o = mod(r, 2.); vec3 rise = o < .5 ? cW : cR; c = mix(cP * .5, rise, k * .95 + .05); c *= .5 + .9 * k; }
      else if (abs(x) < 3.25 && z >= .625 && z < 1.3) c = mix(cT, cR, exp(-(z - .625) / .3));
      else if (abs(x) < 2.72 && z > 1.3 && z < 4.75) c = cF;
      gl_FragColor = vec4(c, y); }` });
  U.tA.value = A.texture; U.tB.value = B.texture;
  const pass = (m, t) => { quad.material = m; renderer.setRenderTarget(t); renderer.render(qs, qc); };
  return {
    // `skip` hides anything that moves or overhangs before the height is taken.
    run(scene, bulbs, colors, skip) {
      const hid = [], old = renderer.getRenderTarget(), sm = renderer.shadowMap.enabled, bg = scene.background, tm = renderer.toneMapping; scene.traverse((o) => { if (o.visible && (o.isMesh || o.isPoints || o.isSprite || o.isLine) && (!o.userData.bake || skip?.(o))) { o.visible = false; hid.push(o); } });
      renderer.shadowMap.enabled = false; renderer.toneMapping = THREE.NoToneMapping; scene.background = null; scene.overrideMaterial = hm; const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(); renderer.setClearColor(0x000000, 1); renderer.setRenderTarget(hgt); renderer.clear(); renderer.render(scene, cam); scene.overrideMaterial = null; hid.forEach((o) => { o.visible = true; });
      bulbs.slice(0, N).forEach((p, i) => bp[i].set(p.x, p.y, p.z, i % 3)); ma.uniforms.n.value = Math.min(N, bulbs.length); for (const k of ['cR', 'cW', 'cT', 'cF', 'cP']) mb.uniforms[k].value.set(colors[k]);
      pass(ma, A); pass(mb, B); hgt.dispose(); renderer.setRenderTarget(old); renderer.setClearColor(cc, ca); renderer.shadowMap.enabled = sm; renderer.toneMapping = tm; scene.background = bg;
    },
    release() { hgt.dispose(); A.dispose(); B.dispose(); ma.dispose(); mb.dispose(); hm.dispose(); quad.geometry.dispose(); },
    dispose() { hgt.dispose(); A.dispose(); B.dispose(); ma.dispose(); mb.dispose(); hm.dispose(); },
  };
}
