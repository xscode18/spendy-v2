// Contact shadows: one instanced set of decals. Each has a tight dark core hugging the edge of the
// thing that stands there and a wide soft one around it; both fade and spread as the thing lifts off.
// A little of the object's own colour is bounced into the rim, so contact still reads on navy.
import * as THREE from 'three';
import { U } from './shade.js';
const NONE = new THREE.Color(0, 0, 0);
export function createContacts(scene, n = 110) {
  const g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2); const buf = (w) => { const b = new THREE.InstancedBufferAttribute(new Float32Array(n * w), w); b.setUsage(THREE.DynamicDrawUsage); return b; }, k = buf(4), k2 = buf(1), tint = buf(3); g.setAttribute('k', k); g.setAttribute('k2', k2); g.setAttribute('tint', tint);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, blendEquation: THREE.AddEquation, toneMapped: false, uniforms: { uHdr: U.uHdr },
    vertexShader: 'attribute vec4 k; attribute float k2; attribute vec3 tint; varying vec2 q; varying vec4 a; varying float sq; varying vec3 c; void main(){ q = position.xz; a = k; sq = k2; c = tint; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }',
    // a: core darkness, wide darkness, footprint radius, core width, the last two as parts of the quad
    fragmentShader: `varying vec2 q; varying vec4 a; varying float sq; varying vec3 c; uniform float uHdr;
      void main(){ vec2 e = abs(q) - a.z * .74; float box = length(max(e, 0.)) + min(max(e.x, e.y), 0.) - a.z * .26, d = mix(length(q) - a.z, box, sq);
        float core = 1. - smoothstep(-a.w * .4, a.w, d), wide = 1. - smoothstep(-a.z * .3, 1. - a.z, d), rim = smoothstep(-a.w * .2, a.w * .7, d) * wide * wide;
        gl_FragColor = vec4(c * rim, (1. - core * a.x) * (1. - wide * wide * a.y)); if (uHdr < .5) gl_FragColor = vec4(c * rim * 2., pow(gl_FragColor.a, .4545)); }` });
  const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.renderOrder = 1; o.count = 0; scene.add(o); const M = new THREE.Matrix4(); let i = 0;
  return {
    begin() { i = 0; },
    // r: footprint radius, h: height of the object above the ground at y, square: 1 for a boxy footprint,
    // glow: light thrown back onto the ground around it
    add(x, y, z, r, h = 0, strength = 1, stretch = 1, rot = 0, square = 0, glow = NONE) {
      if (i >= n) return; const near = Math.exp(-((h / (r * 0.55)) ** 2)), far = (r * r * 4) / (r * r * 4 + h * h * 2.4), a = strength * 0.88 * near, b = strength * 0.55 * far; if (a + b < 0.03) return;
      const R = r + h * 0.25, s = R * 1.9 + h * 0.6, c = Math.cos(rot), q = Math.sin(rot); M.set(c * s * stretch, 0, q * s, x, 0, 1, 0, y + 0.007, -q * s * stretch, 0, c * s, z, 0, 0, 0, 1); o.setMatrixAt(i, M);
      k.setXYZW(i, a, b, R / s, (r * 0.42 + h * 0.5) / s); k2.setX(i, square); tint.setXYZ(i, glow.r * far, glow.g * far, glow.b * far); i++;
    },
    end() { o.count = i; o.visible = i > 0; o.instanceMatrix.needsUpdate = true; k.needsUpdate = k2.needsUpdate = tint.needsUpdate = true; },
  };
}
