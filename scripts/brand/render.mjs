// Draws every icon, launch image and loading-screen picture from the 3D emblem in cup.js.
// Run it with "npm run icons" after changing the emblem or app/boot.mjs. The results are committed.
import { build } from 'esbuild';
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { BLUE, SCREENS, bootCss, splashFile } from '../../app/boot.mjs';

const root = path.resolve(import.meta.dirname, '../..'), at = (...p) => path.join(root, ...p), b64 = (f) => fs.readFileSync(f).toString('base64');
const put = (file, buf) => { fs.mkdirSync(path.dirname(at(file)), { recursive: true }); fs.writeFileSync(at(file), buf); console.log(`${file}  ${Math.round(buf.length / 1024)} KB`); };
const js = (await build({ entryPoints: [at('scripts/brand/cup.js')], bundle: true, write: false, format: 'iife', globalName: 'B', logLevel: 'error' })).outputFiles[0].text;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), page = await browser.newPage();
page.on('pageerror', (e) => { console.error(e); process.exitCode = 1; });
const font = `@font-face{font-family:Slab;src:url(data:font/woff2;base64,${b64(at('node_modules/@fontsource/alfa-slab-one/files/alfa-slab-one-latin-400-normal.woff2'))})}`, paintUrl = `data:image/webp;base64,${b64(at('public/tex/paint.webp'))}`;
async function shot(html, w, h, o = {}) { await page.setViewportSize({ width: w, height: h }); await page.setContent(`<!doctype html><style>${font}*{box-sizing:border-box}html,body{margin:0;width:100%;height:100%;overflow:hidden}</style>${html}`); await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())])); return page.screenshot({ type: 'png', ...o }); }
// Re-encodes a PNG. Chromium has a good WebP encoder, so no image library is needed.
async function encode(png, w, h, type, q) { return Buffer.from(await page.evaluate(async ([d, w, h, t, q]) => { const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode(); const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(i, 0, 0, w, h); return c.toDataURL(t, q).split(',')[1]; }, [png.toString('base64'), w, h, type, q]), 'base64'); }

await page.setContent('<body></body>'); await page.addScriptTag({ content: js });
const cup = Buffer.from(await page.evaluate(() => B.renderCup(1600).toDataURL('image/png').split(',')[1]), 'base64'), cupUrl = `data:image/png;base64,${cup.toString('base64')}`;

// Cream painted letters, chipped, with a red edge underneath: the sign from the table.
const letters = (px) => `<style>.w{position:relative;font:400 ${px}px/1 Slab;letter-spacing:.01em;white-space:nowrap}.w b{position:absolute;inset:0;font-weight:400}.w b,.w u{text-decoration:none}.w u{color:#8d1423;text-shadow:${Array.from({ length: 9 }, (_, i) => `0 ${((i + 1) * px) / 95}px 0 ${i < 5 ? '#a3182b' : '#610b17'}`).join(',')},0 ${px / 6}px ${px / 5}px rgba(4,0,24,.75)}.w b{color:transparent;background:linear-gradient(rgba(255,250,232,.55),transparent 45%,rgba(130,70,20,.28)),url(${paintUrl}) 12% 30%/${px * 2.6}px,#fff0d4;background-blend-mode:normal,multiply,normal;-webkit-background-clip:text;background-clip:text;filter:drop-shadow(0 ${px / 160}px 0 #cbb48b) brightness(1.13) saturate(1.15)}</style><div class="w"><u>SENDY</u><b>SENDY</b></div>`;
const word = await shot(`<style>body{display:grid;place-items:center;background:none}.w{margin-top:-60px}</style>${letters(400)}`, 1680, 600, { omitBackground: true }), wordUrl = `data:image/png;base64,${word.toString('base64')}`;

/* ----- what the loading screen shows ----- */
const small = await encode(cup, 520, 520, 'image/webp', 0.8), smallWord = await encode(word, 680, 243, 'image/webp', 0.72);
// Boards: the paint scan with seams between planks, cropped to a phone, warm where the lamp hits.
const boards = (tile) => `<div style="position:absolute;inset:0;background:linear-gradient(90deg,transparent,transparent),url(${paintUrl}) 40% 10%/${tile}px,#2a57d6;background-blend-mode:normal,multiply"></div>${[0.2, 1.2, 2.2, 3.2, 4.2, 5.2, 6.2, 7.2, 8.2].map((k, i) => `<div style="position:absolute;left:0;right:0;top:${k * tile * 0.31}px;height:${tile * 0.31}px;background:linear-gradient(rgba(255,255,255,.16),transparent 3%,rgba(${i % 2 ? '10,6,60,.16' : '255,230,190,.05'}) 50%,transparent 95%,rgba(4,0,30,.75));border-bottom:${tile / 260}px solid #0b0a2b"></div>`).join('')}`;
const wall = await shot(boards(760), 780, 1688);
const bg = await encode(wall, 640, 1385, 'image/webp', 0.5);
put('app/art/boot-bg.webp', bg); put('app/art/boot-cup.webp', small); put('app/art/boot-word.webp', smallWord);

/* ----- icons ----- */
// `size` is how much of the square the cup fills. Maskable icons keep it inside the middle 80 percent circle.
const icon = (px, k, { clear, bare } = {}) => shot(`<style>body{background:${clear || bare ? 'none' : BLUE}}</style><div style="position:absolute;inset:0;overflow:hidden">${clear ? '' : `${boards(px * 1.15)}<div style="position:absolute;inset:0;background:radial-gradient(circle at 42% 36%,rgba(255,206,140,.62),rgba(255,160,90,.14) 42%,transparent 62%),radial-gradient(circle at 48% 44%,transparent 40%,rgba(8,2,44,.78) 92%)"></div>`}${bare ? '' : `<img src="${cupUrl}" style="position:absolute;width:${k * 100}%;left:${50 - k * 50}%;top:${50 - k * 50}%;filter:drop-shadow(${px * 0.022}px ${px * 0.04}px ${px * 0.03}px rgba(4,0,30,.72))">`}</div>`, px, px, { omitBackground: !!clear });
const full = await icon(1024, 0.96), masked = await icon(1024, 0.78), PNG = 'image/png';
for (const s of [192, 512]) { put(`public/icons/icon-${s}.png`, await encode(full, s, s, PNG)); put(`public/icons/maskable-${s}.png`, await encode(masked, s, s, PNG)); }
put('public/icons/apple-touch-icon.png', await encode(full, 180, 180, PNG));
const fav = await icon(1024, 1.08, { clear: true }), f32 = await encode(fav, 32, 32, PNG), f48 = await encode(fav, 48, 48, PNG); put('public/icons/favicon-96.png', await encode(fav, 96, 96, PNG));
// An .ico is a short directory followed by the PNG files.
{ const list = [[32, f32], [48, f48]], head = Buffer.alloc(6 + 16 * list.length); head.writeUInt16LE(1, 2); head.writeUInt16LE(list.length, 4); let off = head.length; list.forEach(([s, b], i) => { const o = 6 + i * 16; head[o] = head[o + 1] = s; head.writeUInt16LE(1, o + 4); head.writeUInt16LE(32, o + 6); head.writeUInt32LE(b.length, o + 8); head.writeUInt32LE(off, o + 12); off += b.length; }); put('public/favicon.ico', Buffer.concat([head, ...list.map(([, b]) => b)])); }

/* ----- launch images: the loading screen without its text ----- */
const css = bootCss({ bg: `data:image/png;base64,${wall.toString('base64')}`, cup: cupUrl, word: wordUrl }), still = (extra = '') => `<style>${css}#boot{transition:none}${extra}</style><div id="boot"><div class="b-cup"></div><div class="b-word"></div></div>`;
for (const s of SCREENS) { const [w, h, r] = s, v = await shot(still(), w * r, h * r); put(`public/${splashFile(s)}`, await encode(v, w * r, h * r, 'image/jpeg', 0.62)); }
const wide = await shot(`<div style="position:absolute;inset:0">${boards(900)}<div style="position:absolute;inset:0;background:radial-gradient(ellipse at 36% 40%,rgba(255,206,140,.5),transparent 55%),radial-gradient(ellipse at 45% 45%,transparent 40%,rgba(8,2,44,.8))"></div><img src="${cupUrl}" style="position:absolute;left:6px;top:15px;width:600px;filter:drop-shadow(16px 26px 22px rgba(4,0,30,.7))"><img src="${wordUrl}" style="position:absolute;left:530px;top:195px;width:620px"></div>`, 1200, 630);
put('public/icons/share.jpg', await encode(wide, 1200, 630, 'image/jpeg', 0.84));

/* ----- native projects, when they exist ----- */
if (fs.existsSync(at('ios/App'))) {
  const a = 'ios/App/App/Assets.xcassets'; put(`${a}/AppIcon.appiconset/AppIcon-512@2x.png`, await shotOpaque(full, 1024));
  const sq = await shot(still('#boot{--u:.462vh;background-size:auto,auto,auto 100%;background-repeat:no-repeat,no-repeat,repeat-x}'), 1366, 1366); put(`${a}/Splash.imageset/splash.jpg`, await encode(sq, 1366, 1366, 'image/jpeg', 0.75));
  put(`${a}/Splash.imageset/Contents.json`, Buffer.from(`${JSON.stringify({ images: [{ idiom: 'universal', filename: 'splash.jpg' }], info: { version: 1, author: 'xcode' } }, null, 2)}\n`));
}
async function shotOpaque(png, s) { return shot(`<img src="data:image/png;base64,${png.toString('base64')}" style="width:${s}px;height:${s}px;display:block">`, s, s); }
if (fs.existsSync(at('android/app'))) {
  const res = 'android/app/src/main/res', fore = await icon(1024, 0.62, { clear: true }), back = await icon(1024, 1, { bare: true }), round = await shot(`<style>body{background:none}img{width:1024px;height:1024px;border-radius:50%;display:block}</style><img src="data:image/png;base64,${masked.toString('base64')}">`, 1024, 1024, { omitBackground: true }), soft = await shot(`<style>body{background:none}img{width:1024px;height:1024px;border-radius:20%;display:block}</style><img src="data:image/png;base64,${full.toString('base64')}">`, 1024, 1024, { omitBackground: true });
  for (const [d, k] of Object.entries({ mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 })) {
    put(`${res}/mipmap-${d}/ic_launcher.png`, await encode(soft, 48 * k, 48 * k, PNG)); put(`${res}/mipmap-${d}/ic_launcher_round.png`, await encode(round, 48 * k, 48 * k, PNG));
    put(`${res}/mipmap-${d}/ic_launcher_foreground.webp`, await encode(fore, 108 * k, 108 * k, 'image/webp', 0.9)); put(`${res}/mipmap-${d}/ic_launcher_background.webp`, await encode(back, 108 * k, 108 * k, 'image/webp', 0.8));
  }
  put(`${res}/drawable-nodpi/splash_cup.webp`, await encode(await icon(1024, 0.66, { clear: true }), 768, 768, 'image/webp', 0.88));
}
await browser.close();
