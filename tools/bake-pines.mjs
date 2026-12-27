// Photographs the scanned Poly Haven fir trees (72 MB of needles) into one small snowy cut-out sheet
// plus a normal map, for the cabin's forest. usage: node tools/bake-pines.mjs <folder with fir_sapling_medium> <out folder>
import { build } from 'esbuild';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { browser } from './harness.mjs';
const [, , src, out] = process.argv, root = path.resolve(import.meta.dirname, '..');
const js = await build({ stdin: { contents: "import * as THREE from 'three'; import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'; window.T = THREE; window.GL = GLTFLoader;", resolveDir: root }, bundle: true, format: 'iife', write: false });
const srv = http.createServer((q, a) => { if (q.url === '/') return a.end('<body><script src="/a.js"></script>'); if (q.url === '/a.js') return a.end(js.outputFiles[0].text); fs.readFile(path.join(src, decodeURIComponent(q.url)), (e, b) => { a.writeHead(e ? 404 : 200); a.end(b); }); });
await new Promise((r) => srv.listen(0, r)); const b = await browser(), p = await b.newPage(); p.setDefaultTimeout(600000); p.on('console', (m) => console.log(m.text())); await p.goto(`http://localhost:${srv.address().port}/`);
const shots = await p.evaluate(async () => {
  const g = await new Promise((r, j) => new GL().load('/fir_sapling_medium.gltf', r, undefined, j)), W = 512, H = 1024, SS = 3, res = [];
  const R = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); R.setSize(W * SS, H * SS, false); R.outputColorSpace = T.SRGBColorSpace; R.setClearColor(0, 0);
  const trees = []; g.scene.updateMatrixWorld(true); g.scene.traverse((o) => { if (o.isMesh) { let r = o; while (r.parent && r.parent !== g.scene) r = r.parent; let t = trees.find((x) => x.r === r); if (!t) trees.push(t = { r, m: [] }); t.m.push(o); } });
  for (const t of trees) for (const pass of ['c', 'n']) {
    const s = new T.Scene(), box = new T.Box3(), parts = [];
    for (const o of t.m) { box.expandByObject(o); const m = new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { map: { value: o.material.map }, n: { value: pass === 'n' } }, vertexShader: 'varying vec3 N, P; varying vec2 u; void main(){ u = uv; N = mat3(modelMatrix) * normal; P = (modelMatrix * vec4(position,1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }',
      fragmentShader: `varying vec3 N, P; varying vec2 u; uniform sampler2D map; uniform bool n; float h(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); } float ns(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
        void main(){ vec3 k = normalize(gl_FrontFacing ? N : -N); vec3 c = texture2D(map, u).rgb; float s = smoothstep(.05, .55, k.y + (ns(P * 3.2) - .42) * 1.5); vec3 C = mix(c * vec3(.72, .95, .88), vec3(.80, .86, .95), s);
          gl_FragColor = n ? vec4(k * .5 + .5, 1.) : vec4(C, 1.);
          if (!n) { gl_FragColor.rgb = pow(gl_FragColor.rgb, vec3(1. / 2.2)); } }` }); const q = new T.Mesh(o.geometry, m); q.matrixAutoUpdate = false; q.matrix.copy(o.matrixWorld); s.add(q); parts.push(q); }
    // A second copy turned about the trunk fills the crown out.
    { const x = t.r.position.x, turn = new T.Matrix4().makeTranslation(x, 0, 0).multiply(new T.Matrix4().makeRotationY(0.5)).multiply(new T.Matrix4().makeTranslation(-x, 0, 0)); for (const q of parts) { const d = new T.Mesh(q.geometry, q.material); d.matrixAutoUpdate = false; d.matrix.copy(turn).multiply(q.matrix); s.add(d); } }
    const c = box.getCenter(new T.Vector3()), z = box.getSize(new T.Vector3()), hh = Math.max(z.y, Math.max(z.x, z.z) * 2.1) / 2 * 1.01, hw = hh * W / H; console.log(t.r.name, pass, z.toArray().map((v) => v.toFixed(2)).join(' '));
    const cam = new T.OrthographicCamera(-hw, hw, hh, -hh, 0.1, 60); const cy = box.min.y + hh; cam.position.set(c.x, cy + 1.2, c.z + 30); cam.lookAt(c.x, cy, c.z); R.render(s, cam);
    const q = document.createElement('canvas'); q.width = W; q.height = H; const x = q.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(R.domElement, 0, 0, W, H); res.push([pass, q.toDataURL('image/png')]);
  }
  return res;
});
let i = 0; for (const [k, d] of shots) fs.writeFileSync(path.join(out, `pine_${k}${Math.floor(i++ / 2)}.png`), Buffer.from(d.split(',')[1], 'base64'));
await b.close(); srv.close();
