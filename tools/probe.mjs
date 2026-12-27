// Scratch probe: node tools/probe.mjs out.jpg "<js run in page before the final render>" [scene=cup|board|lobby] [tier]
import { bundle, serve, browser, open, save, NAMES } from './harness.mjs';
const [, , out, js = '', scene = 'cup', tier = 'high', w = '390', h = '844'] = process.argv, dir = await bundle(), srv = await serve(dir), b = await browser();
const p = await open(b, srv.url, { w: +w, h: +h, save: scene === 'lobby' ? undefined : save([11, 14, 21, 9, 27]), opts: { tier, ...(scene === 'lobby' ? { players: NAMES.slice(0, 5) } : {}) } });
if (scene === 'lobby') await p.adv(2); else { await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => /^Continue/.test(x.textContent)).click()); await p.until('.s-turn'); if (scene === 'board') await p.click$('.s-btn.icon'); await p.adv(2.2); }
const r = await p.evaluate(`(async () => { const w = g.world, T = window.THREE; ${js} })()`); if (r !== undefined) console.log(JSON.stringify(r)); await p.shot(out); console.log([...new Set(p.errors)].filter((e) => !/readback/.test(e)).join('\n')); await b.close(); srv.close();
