// Records play as numbered pictures, one per frame of game time, so the clip is smooth however slow this machine is.
// usage: node tools/clip.mjs <out dir> <start|night|win|end> [fps=30] [tier=high] [theme]   LIMIT=12 stops after 12 frames, for a test. High takes about 2 s a frame in software.
// "night" is played with the leader on 27, which the game lights as dusk; "win" is full night. Join the parts with ffmpeg: H.264, yuv420p, faststart, 0.3 s fades.
import { bundle, serve, browser, open, save, NAMES } from './harness.mjs';
import fs from 'node:fs';
const [, , out, part = 'start', fps = '30', tier = 'high', theme] = process.argv, dt = 1 / +fps; fs.mkdirSync(out, { recursive: true });
const dir = await bundle(), srv = await serve(dir), b = await browser(); let n = 0;
const go = async (o) => open(b, srv.url, { ...o, theme, opts: { tier, ...o.opts } });
const LIMIT = +process.env.LIMIT || 0; let p;
// CSS animations and the interface's own timers follow the same hand-cranked clock as the game.
const crank = () => p.evaluate(() => {
  const real = window.setTimeout.bind(window), stop = window.clearTimeout.bind(window), q = new Map(), t0 = performance.now(); let now = 0, id = 1e9; performance.now = () => t0 + now;
  window.setTimeout = (f, ms = 0, ...a) => { if (ms < 100) return real(f, ms, ...a); q.set(++id, { at: now + ms, f: () => f(...a) }); return id; }; window.clearTimeout = (k) => { if (!q.delete(k)) stop(k); };
  // A new animation is held at its first frame at once, so no real time leaks into the picture.
  const hold = () => { for (const a of document.getAnimations()) if (a.playState === 'running') { a.pause(); a.currentTime = 0; a.__t = 0; } }, breath = () => new Promise((r) => real(r, 0));
  window.__tick = async (d) => {
    now += d * 1000; for (const a of document.getAnimations()) if (a.__t !== undefined && a.playState === 'paused') { a.__t += d * 1000; if (a.__t >= a.effect.getComputedTiming().endTime) a.finish(); else a.currentTime = a.__t; }
    await breath(); for (const [k, t] of [...q]) if (t.at <= now) { q.delete(k); t.f(); }
    g.step(d); g.render(); await breath(); hold(); await new Promise((r) => requestAnimationFrame(r)); hold();
  }; hold();
});
const frame = async () => { await p.evaluate((d) => window.__tick(d), dt); await p.screenshot({ path: `${out}/${String(n++).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 93 }); if (n % 60 === 0) console.log(part, n, 'frames', process.uptime().toFixed(0), 's'); if (LIMIT && n >= LIMIT) { console.log(part, 'stopped at', n, 'after', process.uptime().toFixed(1), 's', p.errors); process.exit(0); } };
const mark = (what) => console.log(part, what, 'at frame', n);
const run = async (s) => { for (let i = 0; i < s * +fps; i++) await frame(); };
const till = async (sel, max = 14) => { for (let i = 0; i < max * +fps; i++) { await frame(); if (await p.$(sel)) { mark(sel); return; } } throw new Error(`never saw ${sel}`); };
const roll = async (v) => { mark(`throws ${v}`); await p.evaluate((x) => dice.push(x), v); await p.click$('.s-turn .red'); };
const next = async () => { await p.evaluate(() => document.querySelector('#sendy-go').click()); };
if (part === 'start') { p = await go({ opts: { players: NAMES.slice(0, 5) } }); await p.adv(2.5); await crank(); await run(2.2); await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => /^Start/.test(x.textContent)).click()); await till('.s-turn'); await run(1); await roll(2); await till('#sendy-go'); await run(2); await next(); await till('.s-turn'); await run(.7); await roll(6); await till('#sendy-go'); await run(1.8); await next(); await till('.s-turn'); await run(.6); }
if (part === 'night') { p = await go({ save: save([18, 14, 21, 9, 27], { round: 6 }) }); await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => /^Continue/.test(x.textContent)).click()); await p.until('.s-turn'); await p.adv(2); await crank(); await run(.8); await roll(6); await till('#sendy-go'); await run(1.8); }
if (part === 'win') { p = await go({ save: save([31, 14, 21, 29, 8], { round: 9 }) }); await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => /^Continue/.test(x.textContent)).click()); await p.until('.s-turn'); await p.adv(2); await crank(); await run(.8); await roll(3); await till('.s-win'); await run(4.5); }
// Someone is out, the others play on, the next one gets there, and they call it: the places fill up and the numbers follow.
const say = (re) => p.evaluate((x) => [...document.querySelectorAll('.s-dock:not(.s-leaving) .s-btn')].find((e) => new RegExp(x).test(e.textContent)).click(), re);
if (part === 'end') { const s = save([31, 33, 21, 29, 8], { round: 9, v: 4 }); s.players.forEach((q, i) => { q.rolls = 12 + (i % 3); q.stats = { sips: [44, 31, 58, 27, 12][i], total: 38 + i * 4, dares: i % 3, chugs: i % 2, sixes: (i * 3) % 4, bounces: i === 1 ? 3 : 0, skips: i === 4 ? 2 : 0 }; });
  p = await go({ save: s }); await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => /^Continue/.test(x.textContent)).click()); await p.until('.s-turn'); await p.adv(2); await crank(); await run(.5); await roll(3); await till('.s-ask'); await run(1.8); mark('keep going'); await say('Keep going'); await till('.s-turn'); await run(.6); await roll(1); await till('.s-ask'); await run(1.6); mark('finish'); await say('Finish'); await till('.s-win'); await run(4.6); mark('rundown'); await say('rundown'); await run(3); }
console.log(part, n, 'frames', p.errors.length ? p.errors : 'no errors'); await b.close(); srv.close();
