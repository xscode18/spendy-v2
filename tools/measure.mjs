// What each scene costs the GPU. usage: node tools/measure.mjs [tier=high] [theme=pool] [scene regex]
// Counts (draw calls, triangles, memory, programs) are exact. Times are from a software renderer, not a phone.
import { bundle, serve, browser, open, save, NAMES } from './harness.mjs';
const [, , tier = 'high', theme = 'pool', only = ''] = process.argv, want = (n) => !only || new RegExp(only).test(n);
const dir = await bundle(), srv = await serve(dir), b = await browser(), rows = [];
const resume = async (p) => { await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => /^Continue/.test(x.textContent)).click()); await p.until('.s-turn'); };
const p = await open(b, srv.url, { save: save([6, 14, 21, 9, 27]), opts: { tier }, theme: theme === 'pool' ? undefined : theme, gl: true });
async function note(name, first = {}) { const f = await p.passes(true), idle = await p.passes(false), m = await p.memory(); rows.push({ scene: name, calls: f.total.calls, tris: f.total.tris, shadowCalls: f.shadow.calls, shadowTris: f.shadow.tris, idleCalls: idle.total.calls, tex: m.texturesMB, rb: m.renderbuffersMB, buf: m.buffersMB, gpuMB: m.totalMB, programs: m.programs, linked: m.linked, ...first }); if (process.env.PASSES) console.log(name, JSON.stringify(f.passes)); }
await p.evaluate(() => g.render()); const boot = await p.memory(); console.log('after load', JSON.stringify(boot));
if (process.env.TEX) console.log(JSON.stringify(await p.evaluate(() => window.__gl.biggest(40))));
if (want('lobby')) { await p.adv(1); await note('lobby'); }
await resume(p); if (want('cup')) { await p.adv(2); await note('cup'); }
if (want('board')) { await p.click$('.s-btn.icon'); await p.adv(2.2); await note('board'); await p.click$('.s-btn.icon'); }
if (want('dice')) { await p.evaluate(() => dice.push(2)); await p.click$('.s-turn .red'); await p.adv(0.9); await note('dice'); }
if (want('card')) { await p.until('#sendy-go'); await p.adv(1); await note('card'); }
if (want('win')) { await p.context().close(); }
if (want('win')) { const q = await open(b, srv.url, { save: save([33, 14, 21, 29, 8]), opts: { tier }, theme: theme === 'pool' ? undefined : theme, gl: true }); await resume(q); await q.evaluate(() => dice.push(1)); const l0 = (await q.memory()).linked; await q.click$('.s-turn .red'); await q.until('.s-win'); await q.adv(1.5); const f = await q.passes(true), m = await q.memory(); rows.push({ scene: 'win', calls: f.total.calls, tris: f.total.tris, shadowCalls: f.shadow.calls, shadowTris: f.shadow.tris, tex: m.texturesMB, rb: m.renderbuffersMB, buf: m.buffersMB, gpuMB: m.totalMB, programs: m.programs, linked: m.linked, 'new since start': m.linked - l0 }); p.errors.push(...q.errors); }
console.table(rows); console.log(p.errors.length ? `ERRORS\n${[...new Set(p.errors)].join('\n')}` : 'no errors'); await b.close(); srv.close();
