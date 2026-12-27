// Packs the game as plain files for a private test page: index.html, one script, one stylesheet, pictures and models.
// usage: node tools/page.mjs <out dir> [one]
// With `one` it writes a single file instead, Sendy.html, that opens by double click: no server, no connection, nothing round it.
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { bootCss, bootHtml, bootJs } from '../app/boot.mjs';
const root = path.resolve(import.meta.dirname, '..'), at = (...p) => path.join(root, ...p), out = path.resolve(process.argv[2]), one = process.argv[3] === 'one';
const unused = /garden_gnome|metal_trash_can|old_tyre|trashbag|wicker_basket_01/, art = (n) => `data:image/webp;base64,${fs.readFileSync(at('app/art', n)).toString('base64')}`;
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
// In the single file every picture and model comes from memory, so each place in the game that builds an address asks for it by name instead.
const TICK = String.fromCharCode(96), held = { name: 'held', setup(b) { b.onLoad({ filter: /\/game\/.*\.js$/ }, (a) => { let c = fs.readFileSync(a.path, 'utf8');
  c = c.replace(/`\$\{base\(\)\}([^`]*)`/g, (_, p) => `SENDY_F(${TICK}${p}${TICK})`).replace(/base\(\) \+ (full|p)\b/g, 'SENDY_F($1)').replace(/\$\{\(typeof window !== 'undefined' && window\.SENDY_ASSETS\) \|\| ''\}tex\/spot_\$\{id\}\.webp/, () => "${SENDY_F('tex/spot_' + id + '.webp')}"); return { contents: c, loader: 'js' }; }); } };
await build({ plugins: one ? [held] : [], stdin: { contents: `import { mount } from './app/game.ts'; import { stepBack } from './app/boot.mjs';
  const boot = document.getElementById('boot'); mount(document.getElementById('app'), { onLobby: (t, b) => stepBack(boot, t, b) }).then((g) => { window.__sendy = g; if (!boot.classList.contains('under')) boot.classList.add('out'); setTimeout(() => boot.classList.add('gone'), 700); }).catch((e) => { console.error(e); window.sendyFail(); });`, resolveDir: root },
  bundle: true, minify: true, format: 'esm', target: 'es2021', outfile: path.join(out, 'app.js'), loader: { '.woff2': one ? 'dataurl' : 'file', '.woff': 'empty', '.webp': one ? 'dataurl' : 'file' }, assetNames: 'fonts/[name]-[hash]', logLevel: 'error' });
for (const d of ['tex', 'mdl', 'snd']) if (fs.existsSync(at('public', d))) fs.cpSync(at('public', d), path.join(out, d), { recursive: true, filter: (f) => !unused.test(f) });
fs.writeFileSync(path.join(out, 'index.html'), `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>Sendy 3D</title>
<meta name="claude:search" content="Sendy, a pass-and-play party board game for one phone and 2 to 16 players. Add names, roll the die and move red solo cups up a 35-tile 3D stair board; tiles deal cards with sips, dares and timers. Portrait 3D game with four settings, cup customizing and a no-booze mode.">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover,interactive-widget=resizes-visual">
<meta name="theme-color" content="#122257">
<style>${bootCss({ bg: art('boot-bg.webp'), cup: art('boot-cup.webp'), word: art('boot-word.webp') })}</style>
<script>${bootJs({ assets: '' })}</script>
<script>/* The host may refuse fetch() of blob: addresses, which the model loader uses for its pictures, so those are answered from memory. */
{ const kept = new Map(), make = URL.createObjectURL.bind(URL), drop = URL.revokeObjectURL.bind(URL), get = window.fetch.bind(window); URL.createObjectURL = (b) => { const u = make(b); if (b instanceof Blob) kept.set(u, b); return u; }; URL.revokeObjectURL = (u) => { kept.delete(u); drop(u); };
window.fetch = (q, o) => { const b = kept.get(typeof q === 'string' ? q : q?.url); return b ? Promise.resolve(new Response(b)) : get(q, o); }; }</script>
<link rel="stylesheet" href="app.css">
<style>#full{position:fixed;z-index:40;top:calc(70px + env(safe-area-inset-top));right:calc(14px + env(safe-area-inset-right));width:44px;height:44px;padding:0;border:0;border-radius:12px;color:#fff1dc;background:rgba(9,7,28,.72);box-shadow:inset 0 0 0 1.5px rgba(255,214,150,.55),0 4px 10px rgba(6,2,14,.5);cursor:pointer;display:grid;place-items:center}#full svg{width:22px;height:22px}#full:focus-visible{outline:3px solid #ffd27a;outline-offset:2px}#full[hidden],body:has(.s-cine) #full,body:has(.s-shooting) #full,body:has(.s-sheet:not([hidden])) #full,body:has(#boot:not(.gone):not(.out):not(.under)) #full{display:none}</style>
</head>
<body>
<div id="boot">${bootHtml}</div><main id="app"></main>
<button id="full" type="button" aria-label="Full screen" title="Full screen (F)" hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 3H3v6M15 3h6v6M9 21H3v-6M15 21h6v-6"/></svg></button>
<script>/* Full screen, where the browser has it. iPhones do not, so there the button stays away. */
{ const b = document.getElementById('full'), e = document.documentElement, ask = e.requestFullscreen || e.webkitRequestFullscreen, on = () => document.fullscreenElement || document.webkitFullscreenElement, can = !!ask && (document.fullscreenEnabled || document.webkitFullscreenEnabled);
const show = () => { b.hidden = !can || !!on(); }, go = async () => { try { await ask.call(e, { navigationUI: 'hide' }); } catch { b.hidden = true; } };
if (can) { b.onclick = go; addEventListener('keydown', (k) => { if (k.key.toLowerCase() !== 'f' || k.ctrlKey || k.metaKey || k.altKey || /^(INPUT|TEXTAREA)$/.test(k.target.tagName)) return; if (on()) (document.exitFullscreen || document.webkitExitFullscreen).call(document); else go(); }); for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, show); } show(); }</script>
<script type="module" src="app.js"></script>
</body>
</html>
`);
if (one) {
  const read = (n) => fs.readFileSync(path.join(out, n), 'utf8'), kept = {}; for (const d of ['tex', 'mdl']) for (const f of fs.readdirSync(path.join(out, d), { recursive: true, withFileTypes: true })) if (f.isFile()) { const p = path.join(f.parentPath, f.name); kept[path.relative(out, p).split(path.sep).join('/')] = fs.readFileSync(p).toString('base64'); }
  const store = `<script>{ const D = ${JSON.stringify(kept)}, U = {}; window.SENDY_F = (n) => { if (!U[n]) { const s = atob(D[n]), a = new Uint8Array(s.length); for (let i = 0; i < a.length; i++) a[i] = s.charCodeAt(i); D[n] = ''; U[n] = URL.createObjectURL(new Blob([a], { type: n.endsWith('.glb') ? 'model/gltf-binary' : 'image/webp' })); } return U[n]; }; }</script>`;
  const html = read('index.html').replace('<link rel="stylesheet" href="app.css">', () => `<style>${read('app.css').replace(/<\/style/gi, '<\\/style')}</style>`).replace('<script type="module" src="app.js"></script>', () => `${store}\n<script type="module">${read('app.js').replace(/<\/script/gi, '<\\/script')}</script>`);
  fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true }); fs.writeFileSync(path.join(out, 'Sendy.html'), html);
}
const files = fs.readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => path.relative(out, path.join(f.parentPath, f.name)));
console.log(`${files.length} files, ${(files.reduce((s, f) => s + fs.statSync(path.join(out, f)).size, 0) / 1048576).toFixed(1)} MB`);
