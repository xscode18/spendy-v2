// Opens the game in headless Chromium with a hand-cranked clock, so any moment can be captured exactly.
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = createRequire('/opt/')('playwright'); }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.woff': 'font/woff', '.map': 'application/json', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg' };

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
export function serve(dir) {
  return new Promise((r) => { const s = http.createServer((q, a) => { let f = path.join(dir, decodeURIComponent(q.url.split('?')[0])); if (f.endsWith('/')) f += 'index.html'; if (!fs.existsSync(f) && fs.existsSync(`${f}.html`)) f += '.html'; fs.readFile(f, (e, b) => { if (e) { a.writeHead(404); a.end(); } else { a.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); a.end(b); } }); }).listen(0, () => r({ url: `http://localhost:${s.address().port}/`, close: () => s.close() })); });
}
export const browser = () => pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });

export async function open(b, url, { w = 390, h = 844, dpr = 2, save, prefs, opts = {}, reduced = false, seed = 1 } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: true, isMobile: true, reducedMotion: reduced ? 'reduce' : 'no-preference' }), page = await ctx.newPage(); page.errors = []; page.setDefaultTimeout(180000);
  page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && !/GPU stall|swiftshader|software/i.test(m.text()))) page.errors.push(`${m.type()}: ${m.text()}`); }); page.on('pageerror', (e) => page.errors.push(`pageerror: ${e.message}`));
  await page.addInitScript(([s, p, sd]) => { if (s) localStorage.setItem('sendy_v3', JSON.stringify(s)); if (p) localStorage.setItem('sendy_prefs', JSON.stringify(p)); let x = sd; Math.random = () => { x = (x * 1664525 + 1013904223) >>> 0; return x / 4294967296; }; window.dice = []; const real = crypto.getRandomValues.bind(crypto); crypto.getRandomValues = (a) => { if (window.dice.length && a instanceof Uint32Array) { a[0] = window.dice.shift() - 1; return a; } return real(a); }; }, [save, prefs, seed]);
  await page.goto(url); await page.waitForFunction(() => window.mountSendy);
  await page.evaluate(async (o) => { window.g = await window.mountSendy(document.getElementById('app'), { manual: true, tier: 'high', ...o }); document.querySelector('.s-boot')?.remove(); }, opts);
  page.adv = (s, dt = 1 / 30) => page.evaluate(async ([s, dt]) => { for (let t = 0; t < s - 1e-6; t += dt) { g.step(dt); await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); } }, [s, dt]);
  page.until = async (sel, max = 40) => { for (let i = 0; i < max * 2; i++) { if (await page.$(sel)) return; await page.adv(0.5); } throw new Error(`never saw ${sel}`); };
  page.shot = async (file) => { await page.evaluate(() => g.render()); await page.waitForTimeout(450); fs.mkdirSync(path.dirname(file), { recursive: true }); await page.screenshot({ path: file, type: file.endsWith('.jpg') ? 'jpeg' : 'png', ...(file.endsWith('.jpg') ? { quality: 88 } : {}) }); };
  page.click$ = (sel) => page.evaluate((s) => { const e = document.querySelector(s); if (!e) throw new Error(`no ${s}`); e.click(); }, sel);
  page.stats = () => page.evaluate(() => { const r = g.world.renderer, i = r.info; i.autoReset = false; i.reset(); const t = performance.now(); g.render(); r.getContext().finish(); const px = new Uint8Array(4); r.getContext().readPixels(0, 0, 1, 1, 6408, 5121, px); const ms = performance.now() - t, o = { calls: i.render.calls, tris: i.render.triangles, textures: i.memory.textures, geometries: i.memory.geometries, programs: i.programs?.length, ms: Math.round(ms) }; i.autoReset = true; return o; });
  // Rough texture memory: every texture reachable from the scene, with mipmaps.
  page.texMB = () => page.evaluate(() => { const T = window.__texlog; return T ? Math.round(T() / 1048576) : null; });
  return page;
}
const C = ['#e3203b', '#2468f2', '#14a05a', '#f5a800', '#7c3aed', '#ff6b1a', '#e83e9c', '#0aa3a3', '#0c1f5c', '#8bbf1f', '#8a4b22', '#4fb4f5', '#a3123f', '#5b6b8c', '#c77dff', '#1d6b4a'];
export const NAMES = ['Maya', 'Jordan', 'Theo', 'Priya', 'Sam', 'Alex', 'Rosa', 'Kenji', 'Lena', 'Omar', 'Wes', 'Zoe', 'Ines', 'Bo', 'Cass', 'Dev'];
export const save = (pos, o = {}) => ({ v: 3, mode: 'full', turn: 0, round: 2, pending: false, timers: [], rules: [], players: pos.map((p, i) => ({ id: `p${i}`, name: NAMES[i], tag: NAMES[i][0], pos: p, color: C[i], rolls: 3 })), ...o });
