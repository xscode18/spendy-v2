// Opens the game in headless Chromium with a hand-cranked clock, so any moment can be captured exactly.
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
const root = path.resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = createRequire('/opt/')('playwright'); }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.map': 'application/json', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };

export async function bundle(src = path.join(root, 'game')) {
  const out = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'sendy-')), fonts = ['alfa-slab-one/400', 'barlow/500', 'barlow/600', 'barlow/700'];
  await build({
    stdin: { contents: `${fonts.map((f) => `import '@fontsource/${f}.css';`).join('')} import '${src}/sendy.css'; import { mount } from '${src}/main.js'; import * as THREE from 'three'; window.THREE = THREE; window.mountSendy = mount;`, resolveDir: root },
    bundle: true, format: 'esm', outfile: path.join(out, 'app.js'), nodePaths: [path.join(root, 'node_modules')], loader: { '.woff2': 'file', '.woff': 'file' }, logLevel: 'error', sourcemap: 'inline',
  });
  fs.writeFileSync(path.join(out, 'index.html'), '<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><link rel="stylesheet" href="app.css"><body style="margin:0"><div id="app"></div><script type="module" src="app.js"></script>');
  for (const d of ['tex', 'mdl', 'snd']) if (fs.existsSync(path.join(root, 'public', d))) fs.symlinkSync(path.join(root, 'public', d), path.join(out, d));
  return out;
}
// Compresses text the way a real host does, so download sizes are honest.
export function serve(dir) {
  const packed = new Map(); return new Promise((r) => { const s = http.createServer((q, a) => {
    let f = path.join(dir, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; if (!fs.existsSync(f) && fs.existsSync(`${f}.html`)) f += '.html';
    fs.readFile(f, (e, b) => { if (e) { a.writeHead(404); a.end(); return; } const h = { 'cache-control': 'max-age=3600', 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }; if (/\.(html|js|css|json|svg|txt|webmanifest)$/.test(f) && b.length < 4e6 && /br/.test(q.headers['accept-encoding'] || '')) { if (!packed.has(f)) packed.set(f, zlib.brotliCompressSync(b, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 6 } })); b = packed.get(f); h['content-encoding'] = 'br'; } a.writeHead(200, h); a.end(b); });
  }).listen(0, () => r({ url: `http://localhost:${s.address().port}/`, close: () => s.close() })); });
}
export const browser = () => pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

// Counts what the game really asks of the GPU: texture, render buffer and vertex memory, programs, and
// draw calls split by the pass they belong to. Runs in the page before any game code.
function meterGL() {
  const F = { 6406: 1, 6409: 1, 6410: 2, 6407: 3, 6408: 4, 6403: 1, 33319: 2, 6402: 4, 34041: 4 }, fmt = { 32856: 4, 35907: 4, 34842: 8, 34836: 16, 33321: 1, 33323: 2, 33325: 2, 33326: 4, 33327: 4, 33328: 8, 33189: 2, 33190: 4, 35056: 4, 36012: 4, 32849: 3, 35905: 3, 35898: 4, 34843: 6, 34837: 12, 35901: 4 };
  const typ = { 5121: 1, 5126: 4, 5131: 2, 36193: 2, 5123: 2, 5125: 1, 34042: 1, 35899: 1, 35902: 1 };
  const X = (window.__gl = { tex: new Map(), rb: new Map(), buf: new Map(), programs: 0, live: new Set(), passes: null, log: [], uploads: 0, ctx: null });
  const real = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (type, ...r) {
    const gl = real.call(this, type, ...r); if (!gl || !/webgl/.test(type) || gl.__m) return gl; gl.__m = true; if (this.isConnected || !X.ctx) X.ctx = gl;
    const bound = {}, unit = { u: 0 }, wrap = (n, f) => { const o = gl[n]; if (!o) return; const skip = /^draw(Arrays|Elements)/.test(n); gl[n] = function (...a) { if (skip && window.__nodraw) { f(a); return; } const q = o.apply(gl, a); f(a, q); return q; }; };
    let fb = null, vp = [0, 0, 0, 0], rb = null; const cube = (t) => (t >= 34069 && t <= 34074 ? 34067 : t), cur = (t) => bound[`${unit.u}:${cube(t)}`], at = (t) => { const k = cur(t); if (!k) return null; if (!X.tex.has(k)) X.tex.set(k, { levels: {}, w: 0, h: 0, mip: false }); return X.tex.get(k); };
    wrap('activeTexture', (a) => { unit.u = a[0]; }); wrap('bindTexture', (a) => { bound[`${unit.u}:${a[0]}`] = a[1]; }); wrap('deleteTexture', (a) => X.tex.delete(a[0]));
    wrap('texImage2D', (a) => { X.uploads++; const t = at(a[0]); if (!t) return; let w, h, i = a[2], f, y; if (a.length >= 8) { [, , , w, h] = a; f = a[6]; y = a[7]; } else { const s = a[5]; w = s?.width || 0; h = s?.height || 0; f = a[3]; y = a[4]; } const n = fmt[i] || (F[f] || 4) * (typ[y] || 1); t.levels[`${a[0]}:${a[1]}`] = w * h * n; if (!a[1]) { t.w = w; t.h = h; t.n = n; } });
    wrap('texStorage2D', (a) => { const t = at(a[0]); if (!t) return; const astc = a[2] === 37808 || a[2] === 37840, n = astc ? 1 : fmt[a[2]] || 4; let s = 0, w = a[3], h = a[4]; for (let i = 0; i < a[1]; i++) { s += astc ? Math.ceil(w / 4) * Math.ceil(h / 4) * 16 : w * h * n; /* ASTC 4x4: 16 bytes a block */ w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); } t.levels = { all: s * (a[0] === 34067 ? 6 : 1) }; t.w = a[3]; t.h = a[4]; t.n = n; t.store = true; });
    wrap('texStorage3D', (a) => { const t = at(a[0]); if (t) t.levels = { all: a[3] * a[4] * a[5] * (fmt[a[2]] || 4) }; }); wrap('texSubImage2D', () => { X.uploads++; });
    wrap('compressedTexImage2D', (a) => { const t = at(a[0]); if (t) t.levels[`${a[0]}:${a[1]}`] = a[6]?.byteLength || 0; }); wrap('generateMipmap', (a) => { const t = at(a[0]); if (t && !t.store) t.mip = true; });
    wrap('bindRenderbuffer', (a) => { rb = a[1]; }); wrap('renderbufferStorage', (a) => { if (rb) X.rb.set(rb, a[2] * a[3] * (fmt[a[1]] || 4)); }); wrap('renderbufferStorageMultisample', (a) => { if (rb) X.rb.set(rb, a[3] * a[4] * (fmt[a[2]] || 4) * Math.max(1, a[1])); }); wrap('deleteRenderbuffer', (a) => X.rb.delete(a[0]));
    wrap('bindBuffer', (a) => { bound[`b${a[0]}`] = a[1]; }); wrap('bindVertexArray', () => { bound.b34963 = null; }); wrap('bufferData', (a) => { const k = bound[`b${a[0]}`] || {}; X.buf.set(k, typeof a[1] === 'number' ? a[1] : a[1]?.byteLength || 0); }); wrap('deleteBuffer', (a) => X.buf.delete(a[0]));
    wrap('linkProgram', (a) => { X.programs++; X.live.add(a[0]); X.log.push(Math.round(performance.now())); }); wrap('deleteProgram', (a) => X.live.delete(a[0]));
    wrap('bindFramebuffer', (a) => { if (a[0] !== 36008) fb = a[1]; }); wrap('viewport', (a) => { vp = a; });
    const draw = (n, inst) => { X.calls = (X.calls || 0) + 1; X.tris = (X.tris || 0) + Math.round((n / 3) * inst); if (!X.passes) return; const k = `${fb ? 'target' : 'screen'} ${vp[2]}x${vp[3]}`, p = (X.passes[k] ||= { calls: 0, tris: 0 }); p.calls++; p.tris += Math.round((n / 3) * inst); };
    wrap('drawElements', (a) => draw(a[0] === 4 ? a[1] : 0, 1)); wrap('drawArrays', (a) => draw(a[0] === 4 ? a[2] : 0, 1)); wrap('drawElementsInstanced', (a) => draw(a[0] === 4 ? a[1] : 0, a[4])); wrap('drawArraysInstanced', (a) => draw(a[0] === 4 ? a[2] : 0, a[3]));
    return gl;
  };
  const MB = (v) => Math.round((v / 1048576) * 10) / 10, sum = (m, f = (v) => v) => [...m.values()].reduce((s, v) => s + f(v), 0), size = (t) => Object.values(t.levels).reduce((s, v) => s + v, 0) * (t.mip ? 4 / 3 : 1);
  X.report = () => { const t = MB(sum(X.tex, size)), r = MB(sum(X.rb)), b = MB(sum(X.buf)), c = X.ctx?.canvas, a = X.ctx?.getContextAttributes(), s = MB((c ? c.width * c.height : 0) * 4 * (3 + (a?.depth ? 1 : 0) + (a?.antialias ? 8 : 0))); return { texturesMB: t, renderbuffersMB: r, buffersMB: b, canvasMB: s, totalMB: Math.round((t + r + b + s) * 10) / 10, textures: X.tex.size, programs: X.live.size, linked: X.programs }; };
  X.biggest = (n = 25) => [...X.tex.values()].map((t) => [MB(size(t)), `${t.w}x${t.h}`, t.n]).sort((a, b) => b[0] - a[0]).slice(0, n);
}

// `nodraw` leaves drawing out (with `gl` it is still counted), which makes stepping through every frame quick.
export async function open(b, url, { w = 390, h = 844, dpr = 2, save, prefs, opts = {}, reduced = false, seed = 1, theme, gl = false, nodraw = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: true, isMobile: true, reducedMotion: reduced ? 'reduce' : 'no-preference' }), page = await ctx.newPage(); page.errors = []; page.setDefaultTimeout(240000); if (theme) prefs = { ...prefs, theme };
  page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && !/GPU stall|swiftshader|software|readback/i.test(m.text()))) page.errors.push(`${m.type()}: ${m.text()}`); }); page.on('pageerror', (e) => page.errors.push(`pageerror: ${e.message}`));
  if (gl) await page.addInitScript(meterGL); if (nodraw) await page.addInitScript((counted) => { window.__nodraw = true; if (!counted) for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) WebGL2RenderingContext.prototype[n] = () => {}; }, gl);
  await page.addInitScript(([s, p, sd]) => { if (s) localStorage.setItem('sendy_v3', JSON.stringify(s)); if (p) localStorage.setItem('sendy_prefs', JSON.stringify(p)); let x = sd; Math.random = () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; }; window.dice = []; const real = crypto.getRandomValues.bind(crypto); crypto.getRandomValues = (a) => { if (window.dice.length && a instanceof Uint32Array) { a[0] = window.dice.shift() - 1; return a; } return real(a); }; }, [save, prefs, seed]);
  await page.goto(url); await page.waitForFunction(() => window.mountSendy);
  await page.evaluate(async (o) => { window.g = await window.mountSendy(document.getElementById('app'), { manual: true, tier: 'high', ...o }); document.querySelector('.s-boot')?.remove(); }, { ...opts, ...(theme ? { theme } : {}) });
  if (theme) await page.evaluate((t) => g.world.setTheme(t), theme);
  page.adv = (s, dt = 1 / 30) => page.evaluate(async ([s, dt]) => { for (let t = 0; t < s - 1e-6; t += dt) { g.step(dt); await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); } }, [s, dt]);
  page.until = async (sel, max = 40) => { for (let i = 0; i < max * 2; i++) { if (await page.$(sel)) return; await page.adv(0.5); } throw new Error(`never saw ${sel}`); };
  page.shot = async (file) => { page.last = await page.stats(); await page.waitForTimeout(350); fs.mkdirSync(path.dirname(file), { recursive: true }); await page.screenshot({ path: file, type: file.endsWith('.jpg') ? 'jpeg' : 'png', ...(file.endsWith('.jpg') ? { quality: 88 } : {}) }); };
  page.click$ = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) throw new Error(`no ${s}`); e.click(); }, sel);
  page.stats = () => page.evaluate(() => { const r = g.world.renderer, i = r.info; i.autoReset = false; i.reset(); const t = performance.now(); g.render(); const px = new Uint8Array(4); r.getContext().readPixels(0, 0, 1, 1, 6408, 5121, px); const ms = performance.now() - t, o = { calls: i.render.calls, tris: i.render.triangles, textures: i.memory.textures, geometries: i.memory.geometries, programs: i.programs?.length, ms: Math.round(ms) }; i.autoReset = true; return o; });
  // One frame, split into passes. `fresh` forces the shadow map to redraw, which is the worst case.
  page.passes = (fresh = true) => page.evaluate((f) => { const X = window.__gl; if (f) g.world.renderer.shadowMap.needsUpdate = true; X.passes = {}; g.render(); const p = X.passes; X.passes = null; const sum = (k) => Object.entries(p).filter(([n]) => k(n)).reduce((s, [, v]) => ({ calls: s.calls + v.calls, tris: s.tris + v.tris }), { calls: 0, tris: 0 }), sq = (n) => { const [a, b] = n.split(' ')[1].split('x'); return a === b && +a >= 512; }; return { total: sum(() => true), shadow: sum(sq), rest: sum((n) => !sq(n)), passes: p }; }, fresh);
  // Textures are packed in the background, so let that finish and draw once first.
  page.memory = () => page.evaluate(async () => { await g.world.settled?.(); g.render(); return window.__gl.report(); });
  return page;
}
// Up to `n` jobs at once.
export async function pool(jobs, n) { const q = [...jobs]; await Promise.all(Array.from({ length: Math.max(1, Math.min(n, q.length)) }, async () => { while (q.length) await q.shift()(); })); }
const C = ['#e3203b', '#2468f2', '#14a05a', '#f5a800', '#7c3aed', '#ff6b1a', '#e83e9c', '#0aa3a3', '#0c1f5c', '#8bbf1f', '#8a4b22', '#4fb4f5', '#a3123f', '#5b6b8c', '#c77dff', '#1d6b4a'];
export const NAMES = ['Maya', 'Jordan', 'Theo', 'Priya', 'Sam', 'Alex', 'Rosa', 'Kenji', 'Lena', 'Omar', 'Wes', 'Zoe', 'Ines', 'Bo', 'Cass', 'Dev'];
export const save = (pos, o = {}) => ({ v: 3, mode: 'full', turn: 0, round: 2, pending: false, timers: [], rules: [], players: pos.map((p, i) => ({ id: `p${i}`, name: NAMES[i], tag: NAMES[i][0], pos: p, color: C[i], rolls: 3 })), ...o });
