// Packs the game as plain files for a private test page: index.html, one script, one stylesheet, pictures and models.
// usage: node tools/page.mjs <out dir>
import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';
import { bootCss, bootHtml, bootJs } from '../app/boot.mjs';
const root = path.resolve(import.meta.dirname, '..'), at = (...p) => path.join(root, ...p), out = path.resolve(process.argv[2]);
const unused = /garden_gnome|metal_trash_can|old_tyre|trashbag|wicker_basket_01/, art = (n) => `data:image/webp;base64,${fs.readFileSync(at('app/art', n)).toString('base64')}`;
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
await build({ stdin: { contents: `import { mount } from './app/game.ts'; import { stepBack } from './app/boot.mjs';
  const boot = document.getElementById('boot'); mount(document.getElementById('app'), { onLobby: (t, b) => stepBack(boot, t, b) }).then((g) => { window.__sendy = g; if (!boot.classList.contains('under')) boot.classList.add('out'); setTimeout(() => boot.classList.add('gone'), 700); }).catch((e) => { console.error(e); window.sendyFail(); });`, resolveDir: root },
  bundle: true, minify: true, format: 'esm', target: 'es2021', outfile: path.join(out, 'app.js'), loader: { '.woff2': 'file', '.woff': 'empty', '.webp': 'file' }, assetNames: 'fonts/[name]-[hash]', logLevel: 'error' });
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
</head>
<body>
<div id="boot">${bootHtml}</div><main id="app"></main>
<script type="module" src="app.js"></script>
</body>
</html>
`);
const files = fs.readdirSync(out, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => path.relative(out, path.join(f.parentPath, f.name)));
console.log(`${files.length} files, ${(files.reduce((s, f) => s + fs.statSync(path.join(out, f)).size, 0) / 1048576).toFixed(1)} MB`);
