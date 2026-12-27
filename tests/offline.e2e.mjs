// "npm run test:offline" (after "npm run build"). Opens the finished website in a real browser, then takes the server away.
// 1. The loading screen is complete without any script. 2. Loaded once, the game starts and plays with no server.
// 3. A phone holding an old version moves to the new one without ever mixing the two. 4. A broken upload changes nothing.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { serve } from '../scripts/serve.mjs';

const out = path.resolve(import.meta.dirname, '../out'); if (!fs.existsSync(path.join(out, 'sw.js'))) { console.error('Run "npm run build" first.'); process.exit(1); }
const t0 = Date.now(), say = (m) => console.log(`${String(Math.round((Date.now() - t0) / 1000)).padStart(3)}s  ${m}`), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sendy-offline-'));
const read = (d, f) => fs.readFileSync(path.join(d, f), 'utf8'), edit = (d, f, fn) => fs.writeFileSync(path.join(d, f), fn(read(d, f)));
const NEW = read(out, 'index.html').match(/name="sendy-build" content="(\w+)"/)[1], art = fs.readdirSync(path.join(out, 'a'))[0], OLD = 'old0000001', OLDART = 'oldart0001';

// Last week's version: the same game under another version number, with its art at another address.
const old = path.join(tmp, 'old'); fs.cpSync(out, old, { recursive: true }); fs.renameSync(path.join(old, 'a', art), path.join(old, 'a', OLDART));
if (fs.existsSync(path.join(old, '_next/static', NEW))) fs.renameSync(path.join(old, '_next/static', NEW), path.join(old, '_next/static', OLD));
for (const f of ['index.html', 'sw.js']) edit(old, f, (s) => s.replaceAll(NEW, OLD).replaceAll(`a/${art}/`, `a/${OLDART}/`));
// A half-finished upload: a worker for a version whose files are not there yet.
const bad = path.join(tmp, 'bad'); fs.cpSync(out, bad, { recursive: true }); edit(bad, 'sw.js', (s) => s.replaceAll(NEW, 'bad0000001').replace(/"[0-9a-f]{20}"/, '"00000000000000000000"'));

let site = await serve(old, { host: '127.0.0.1' }); const { port } = site, url = `http://localhost:${port}/`;
const off = async () => { await site.close(); site = null; await assert.rejects(fetch(url), 'the server should be gone'); }, on = async (dir) => { site = await serve(dir, { port, host: '127.0.0.1' }); };
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let failed = false;
try {
  const plain = await (await b.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } })).newPage(), asked = []; plain.on('request', (r) => asked.push(new URL(r.url()).pathname)); await plain.goto(url);
  assert.equal(await plain.evaluate(() => ['.b-cup', '.b-word'].every((s) => { const e = document.querySelector(`#boot ${s}`); return e && getComputedStyle(e).backgroundImage.includes('data:image/webp') && e.getBoundingClientRect().height > 60; })), true);
  assert.ok(!asked.some((p) => p.includes('boot-')), 'the loading screen should not need a second download'); if (process.env.SHOTS) await plain.screenshot({ path: path.join(process.env.SHOTS, 'loading.png') }); await plain.context().close(); say('loading screen is complete without scripts');

  const ctx = await b.newContext({ viewport: { width: 320, height: 568 }, hasTouch: true, isMobile: true, reducedMotion: 'reduce' }), page = await ctx.newPage(); page.setDefaultTimeout(60000); let errors = [], seen = [];
  ctx.on('serviceworker', (w) => w.on('console', (m) => say(`worker: ${m.text()}`)));
  page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && !/GPU stall|swiftshader|software|readback|EXT_disjoint_timer/i.test(m.text()))) errors.push(m.text()); }); page.on('request', (r) => seen.push(new URL(r.url()).pathname));
  await page.addInitScript(() => { if (!localStorage.getItem('sendy_prefs')) localStorage.setItem('sendy_prefs', JSON.stringify({ sound: false, shake: false, tier: 'low' })); });
  const version = () => page.evaluate(() => document.querySelector('meta[name="sendy-build"]').content);
  const open = async (want, first) => {
    seen = []; errors = []; await (first ? page.goto(url) : page.reload()); await page.waitForFunction(() => window.__sendy); assert.equal(await version(), want); assert.deepEqual(errors, []);
    const mine = want === OLD ? OLDART : art, files = seen.filter((p) => p.startsWith('/a/')); assert.ok(files.length > 5 && files.every((p) => p.startsWith(`/a/${mine}/`)), `art from another version: ${files.find((p) => !p.startsWith(`/a/${mine}/`))}`);
  };
  const saved = async (v) => { for (let i = 0; !(await page.evaluate(async (v) => { const r = await navigator.serviceWorker.getRegistration(), k = await caches.keys(); return r?.active && !r.waiting && !r.installing && navigator.serviceWorker.controller && k.length === 1 && k[0] === `sendy-${v}` && (await (await caches.open(k[0])).match('/__sendy-complete')); }, v)); i++) { if (i > 200) throw new Error(`version ${v} was never fully saved: ${await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); return JSON.stringify([r?.installing?.state, r?.waiting?.state, r?.active?.state, await caches.keys()]); })}`); await page.waitForTimeout(300); } };
  // Without a graphics card a frame takes so long that the game waits, so move its clock along by hand.
  const until = async (what, f) => { for (let i = 0; i < 120; i++) { if (await page.evaluate(f)) return; await page.evaluate(async () => { for (let k = 0; k < 8; k++) { window.__sendy.step(1 / 20); await new Promise((r) => setTimeout(r, 0)); } }); } throw new Error(`never saw ${what}`); };
  const play = async () => {
    for (const n of ['Ann', 'Ben']) { await page.fill('#sendy-name', n); await page.press('#sendy-name', 'Enter'); }
    await page.evaluate(() => [...document.querySelectorAll('button')].find((e) => /^Start with 2 players/.test(e.textContent.trim())).click()); await until('the Roll button', () => [...document.querySelectorAll('button')].some((e) => e.textContent.trim() === 'Roll')); await page.evaluate(() => [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === 'Roll').click());
    await until('a card', () => window.__sendy.S.players.some((p) => p.pos > 0) && window.__sendy.phase === 'card'); assert.deepEqual(errors, []);
  };

  await open(OLD, true); say('first visit'); await saved(OLD); say('everything is saved on the phone');
  await off(); await open(OLD); say('server gone, reloaded: the game starts'); await play(); say('and plays: two players, a roll, a card');
  if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, 'offline-play.png') });

  await on(out); await open(NEW); say('new version online: the page and all its art are new'); seen = [];
  await saved(NEW); say('the new version replaced the old one'); await off(); await open(NEW); say('server gone again: the new version starts');

  await on(bad); const state = await page.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); const found = new Promise((ok) => r.addEventListener('updatefound', () => { const w = r.installing; w.addEventListener('statechange', () => { if (/installed|redundant/.test(w.state)) ok(w.state); }); })); await r.update().catch(() => {}); return found; });
  assert.equal(state, 'redundant'); await off(); await open(NEW); say('a half-finished upload was refused, the good version still starts');
} catch (e) { failed = true; console.error(e); } finally { await b.close(); await site?.close(); fs.rmSync(tmp, { recursive: true, force: true }); }
if (failed) process.exit(1); say('all offline checks passed');
