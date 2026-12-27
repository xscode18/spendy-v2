// Records play as numbered pictures, one per frame of game time, so the clip is smooth however slow this machine is.
// usage: node tools/clip.mjs <out dir> <start|night|win> [fps=30] [tier=high] [theme]   then join them with ffmpeg
import { bundle, serve, browser, open, save, NAMES } from './harness.mjs';
import fs from 'node:fs';
const [, , out, part = 'start', fps = '30', tier = 'high', theme] = process.argv, dt = 1 / +fps; fs.mkdirSync(out, { recursive: true });
const dir = await bundle(), srv = await serve(dir), b = await browser(); let n = 0;
const go = async (o) => open(b, srv.url, { ...o, theme, opts: { tier, ...o.opts } });
let p;
// CSS animations follow the same hand-cranked clock as the game.
const frame = async () => { await p.evaluate(async (d) => { g.step(d); for (const a of document.getAnimations()) { try { const end = a.effect.getComputedTiming().endTime, t = (+a.currentTime || 0); if (a.playState === 'running') { a.pause(); a.currentTime = a.__t = 0; } else if (a.__t !== undefined) { a.__t = t + d * 1000; if (a.__t >= end) a.finish(); else a.currentTime = a.__t; } } catch {} } await new Promise((r) => requestAnimationFrame(r)); }, dt); await p.screenshot({ path: `${out}/${String(n++).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 93 }); };
const run = async (s) => { for (let i = 0; i < s * +fps; i++) await frame(); };
const till = async (sel, max = 14) => { for (let i = 0; i < max * +fps; i++) { await frame(); if (await p.$(sel)) return; } throw new Error(`never saw ${sel}`); };
const roll = async (v) => { await p.evaluate((x) => dice.push(x), v); await p.click$('.s-turn .red'); };
const next = async () => { await p.evaluate(() => document.querySelector('#sendy-go').click()); };
if (part === 'start') { p = await go({ opts: { players: NAMES.slice(0, 5) } }); await p.adv(2.5); await run(2.2); await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => /^Start/.test(x.textContent)).click()); await till('.s-turn'); await run(1); await roll(2); await till('#sendy-go'); await run(2); await next(); await till('.s-turn'); await run(.7); await roll(6); await till('#sendy-go'); await run(1.8); await next(); await till('.s-turn'); await run(.6); }
if (part === 'night') { p = await go({ save: save([18, 14, 21, 9, 27], { round: 6 }) }); await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => /^Continue/.test(x.textContent)).click()); await p.until('.s-turn'); await p.adv(2); await run(.8); await roll(6); await till('#sendy-go'); await run(1.8); }
if (part === 'win') { p = await go({ save: save([31, 14, 21, 29, 8], { round: 9 }) }); await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => /^Continue/.test(x.textContent)).click()); await p.until('.s-turn'); await p.adv(2); await run(.8); await roll(3); await till('.s-win'); await run(4.5); }
console.log(part, n, 'frames', p.errors.length ? p.errors : 'no errors'); await b.close(); srv.close();
