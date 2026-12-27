// The standard set of shots. usage: node tools/scenes.mjs <game dir> <out dir> [w h] [only]
import { bundle, serve, browser, open, save, NAMES } from './harness.mjs';
import { TILES } from '../game/board.js';
import path from 'node:path';
import fs from 'node:fs';
const [, , src = 'game', out = 'docs/after', w = '390', h = '844', only = ''] = process.argv, size = { w: +w, h: +h, dpr: 2 };
const dir = await bundle(path.resolve(src)), srv = await serve(dir), b = await browser(), stats = {}, errors = [], file = (n) => path.join(out, `${w}x${h}`, `${n}.jpg`);
const want = (n) => !only || new RegExp(only).test(n);
async function scene(name, o, fn) { if (!want(name)) return; const p = await open(b, srv.url, { ...size, ...o }); try { await fn(p); await p.shot(file(name)); stats[name] = await p.stats(); } catch (e) { errors.push(`${name}: ${e.message}`); } errors.push(...p.errors.map((e) => `${name}: ${e}`)); await p.context().close(); console.log(name, JSON.stringify(stats[name] || 'FAILED')); }
const resume = async (p) => { await p.evaluate(() => [...document.querySelectorAll('button')].find((b) => /^Continue/.test(b.textContent)).click()); };
await scene('lobby', { opts: { players: NAMES.slice(0, 5) } }, (p) => p.adv(3));
await scene('board', { save: save([6, 14, 21, 9, 27]) }, async (p) => { await resume(p); await p.until('.s-turn'); await p.click$('.s-btn.icon'); await p.adv(2.5); });
await scene('cup', { save: save([11, 14, 21, 9, 27]) }, async (p) => { await resume(p); await p.until('.s-turn'); await p.adv(2.5); });
await scene('die-air', { save: save([11, 14, 21]) }, async (p) => { await resume(p); await p.until('.s-turn'); await p.evaluate(() => { dice.push(5); }); await p.click$('.s-turn .red'); await p.adv(0.62); });
await scene('die-tray', { save: save([11, 14, 21]) }, async (p) => { await resume(p); await p.until('.s-turn'); await p.evaluate(() => { dice.push(5); window.rolled = 0; const s = g.world.clearDie; const l = g.world.look; g.world.look = (n, i, t) => { if (window.rolled) return; return l(n, i, t); }; }); await p.click$('.s-turn .red'); for (let i = 0; i < 80; i++) { await p.adv(0.1); if (await p.evaluate(() => g.phase === 'play' && g.clock.busy && g.world.dieSettled !== undefined ? g.world.dieSettled : false)) break; if (i > 22) break; } });
for (const type of [...new Set(TILES)].filter((t) => t !== 'win')) await scene(`card-${type}`, { save: save([TILES.indexOf(type), 14, 21, 9, 27], { pending: true }) }, async (p) => { await resume(p); await p.until('#sendy-go'); await p.adv(1.6); });
await scene('card-water', { save: save([1, 1], { turn: 1, round: 4, pending: true }) }, async (p) => { await resume(p); await p.until('#sendy-go'); await p.adv(1); await p.click$('#sendy-go'); await p.adv(2.6); await p.until('#sendy-go'); await p.adv(1.6); });
await scene('menu', { save: save([6, 14, 21, 9], { rules: [{ by: 'Maya', text: 'No first names.' }], timers: [{ id: 't', label: 'Theo’s Snap', endsAt: Date.now() + 400000 }] }) }, async (p) => { await resume(p); await p.until('.s-turn'); await p.adv(1); await p.click$('.s-round'); });
await scene('win', { save: save([33, 14, 21, 29, 8]) }, async (p) => { await resume(p); await p.until('.s-turn'); await p.evaluate(() => dice.push(1)); await p.click$('.s-turn .red'); await p.until('.s-win'); await p.adv(1.6); });
await scene('board-16', { save: save([6, 14, 21, 9, 27, 6, 6, 14, 30, 2, 19, 19, 25, 11, 11, 11]) }, async (p) => { await resume(p); await p.until('.s-turn'); await p.click$('.s-btn.icon'); await p.adv(2.5); });
fs.mkdirSync(out, { recursive: true }); if (!only) fs.writeFileSync(path.join(out, `stats-${w}x${h}.json`), JSON.stringify(stats, null, 1));
console.log(errors.length ? `ERRORS\n${[...new Set(errors)].join('\n')}` : 'no errors'); await b.close(); srv.close();
