// Soft contact shadows: one instanced set of discs that tighten and darken as things land.
import * as THREE from 'three';
export function createContacts(scene, n = 110) {
  const g = new THREE.PlaneGeometry(2, 2); g.rotateX(-Math.PI / 2); const k = new THREE.InstancedBufferAttribute(new Float32Array(n), 1); k.setUsage(THREE.DynamicDrawUsage); g.setAttribute('k', k);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, blendEquation: THREE.AddEquation, toneMapped: false,
    vertexShader: 'attribute float k; varying vec2 q; varying float a; void main(){ q = position.xz; a = k; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }',
    fragmentShader: 'varying vec2 q; varying float a; void main(){ float r = length(q); float s = 1. - smoothstep(.12, 1., r); s = s * s * .65 + s * .35; vec3 t = mix(vec3(1.), vec3(.10, .09, .20), clamp(s * a, 0., .92)); gl_FragColor = vec4(t, 1.);\n#include <colorspace_fragment>\n}' });
  const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; o.renderOrder = 1; o.count = 0; scene.add(o); const M = new THREE.Matrix4(); let i = 0;
  return {
    begin() { i = 0; },
    // r: footprint radius, h: height of the object above the ground at y
    add(x, y, z, r, h = 0, strength = 1, stretch = 1, rot = 0) { if (i >= n) return; const s = r * 1.75 + h * 0.75, a = (strength * 0.95 * r * r * 4) / (r * r * 4 + h * h * 2.4); if (a < 0.03) return; const c = Math.cos(rot), q = Math.sin(rot); M.set(c * s * stretch, 0, q * s, x, 0, 1, 0, y + 0.007, -q * s * stretch, 0, c * s, z, 0, 0, 0, 1); o.setMatrixAt(i, M); k.array[i++] = a; },
    end() { o.count = i; o.instanceMatrix.needsUpdate = true; k.needsUpdate = true; },
  };
}
