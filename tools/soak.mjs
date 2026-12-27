// Plays whole games back to back and checks that nothing piles up: GPU memory, programs, JS heap.
// Also samples what the frame loop allocates. usage: node tools/soak.mjs [games=10] [tier=high]
import { bundle, serve, browser, open, NAMES } from './harness.mjs';
const [, , games = '10', tier = 'high'] = process.argv, dir = await bundle(), srv = await serve(dir), b = await browser();
const p = await open(b, srv.url, { opts: { tier, players: NAMES.slice(0, 4) }, gl: true, dpr: 1 }), cdp = await p.context().newCDPSession(p), rows = [];
const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); return Math.round(((await cdp.send('Runtime.getHeapUsage')).usedSize / 1048576) * 10) / 10; };
const click = (re) => p.evaluate((s) => { const e = [...document.querySelectorAll('button')].find((x) => new RegExp(s).test(x.textContent) && x.offsetParent !== null); e?.click(); return !!e; }, re);
await p.adv(0.5); await click('^Start with');
for (let n = 1; n <= +games; n++) {
  let turns = 0; for (let i = 0; i < 900; i++) {
    const s = await p.evaluate(async () => { for (let i = 0; i < 8; i++) { g.step(1 / 20); await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); } const q = (x) => document.querySelector(x); if (q('.s-win')) return 'win'; if (window.dice.length < 3) { const me = g.S.players[g.S.turn], left = 34 - me.pos; window.dice.length = 0; window.dice.push(left <= 6 && left > 0 ? left : 5); } const b = q('.s-turn .red') || q('#sendy-go') || q('.s-swap button'); if (b) { b.click(); return 'click'; } return ''; });
    if (s === 'click' && ++turns % 6 === 0) await p.evaluate(() => g.render()); if (s === 'win') break; }
  await p.adv(1); await p.evaluate(() => g.render()); const m = await p.memory(), i = await p.evaluate(() => ({ ...g.world.renderer.info.memory })); rows.push({ game: n, turns, heapMB: await heap(), gpuMB: m.totalMB, textures: i.textures, geometries: i.geometries, programs: m.programs }); if (n < +games && !(await click('^Rematch'))) { console.log('no rematch button', await p.evaluate(() => [g.phase, document.querySelector('.s-win')?.isConnected, ...[...document.querySelectorAll('button')].map((x) => x.textContent.slice(0, 20))].join('|'))); break; } for (let i = 0; i < 40 && await p.$('.s-win'); i++) { await p.adv(0.5); await click('^Rematch'); }
}
console.table(rows);
// Allocation in the frame loop, on a quiet board and in play.
async function sample(name, seconds) { await cdp.send('HeapProfiler.startSampling', { samplingInterval: 1024 }); await p.evaluate(async (s) => { for (let i = 0; i < s * 60; i++) { g.step(1 / 60); if (i % 6 === 0) g.render(); await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); } }, seconds); const { profile } = await cdp.send('HeapProfiler.stopSampling'), by = {}; let total = 0; const walk = (q) => { const k = q.callFrame.functionName || '(anonymous)'; by[k] = (by[k] || 0) + q.selfSize; total += q.selfSize; q.children.forEach(walk); }; walk(profile.head); console.log(`${name}: ${Math.round(total / 1024 / seconds)} KB/s`, Object.entries(by).sort((a, c) => c[1] - a[1]).slice(0, 10).map(([k, v]) => `${k} ${Math.round(v / 1024 / seconds)}`).join(', ')); }
await click('^Rematch'); await p.until('.s-turn'); await p.adv(2); await sample('quiet board', 4); await p.evaluate(() => window.dice.push(3)); await p.click$('.s-turn .red'); await sample('a turn', 3);
const last = rows[rows.length - 1], first = rows[1] || rows[0]; console.log(`growth from game 2: heap ${(last.heapMB - first.heapMB).toFixed(1)} MB, GPU ${(last.gpuMB - first.gpuMB).toFixed(1)} MB, textures ${last.textures - first.textures}, geometries ${last.geometries - first.geometries}`);
console.log(p.errors.length ? `ERRORS\n${[...new Set(p.errors)].join('\n')}` : 'no errors'); await b.close(); srv.close();
