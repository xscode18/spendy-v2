// Plays whole games back to back and checks that nothing piles up: GPU memory, programs, JS heap.
// Every game goes on after the first one is out: odd games to the last player, even ones until the second question. Each ends with a look at the rundown.
// Also samples what the frame loop creates and throws away. usage: node tools/soak.mjs [games=10] [tier=high]
import { bundle, serve, browser, open, save, NAMES } from './harness.mjs';
const [, , games = '10', tier = 'high'] = process.argv, dir = await bundle(), srv = await serve(dir), b = await browser();
const p = await open(b, srv.url, { opts: { tier, players: NAMES.slice(0, 4) }, gl: true, dpr: 1 }), cdp = await p.context().newCDPSession(p), rows = [];
const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); return Math.round(((await cdp.send('Runtime.getHeapUsage')).usedSize / 1048576) * 10) / 10; };
const click = (re) => p.evaluate((s) => { const e = [...document.querySelectorAll('button')].find((x) => new RegExp(s).test(x.textContent) && x.offsetParent !== null); e?.click(); return !!e; }, re);
await p.adv(0.5); await click('^Start with');
for (let n = 1; n <= +games; n++) {
  let turns = 0, asked = 0; for (let i = 0; i < 1500; i++) {
    const s = await p.evaluate(async () => { for (let i = 0; i < 8; i++) { g.step(1 / 20); await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); } const q = (x) => document.querySelector(x); if (q('.s-dock:not(.s-leaving) .s-win')) return 'win'; if (q('.s-dock:not(.s-leaving) .s-ask')) return 'ask'; if (window.dice.length < 3) { const me = g.S.players[g.S.turn], left = 34 - me.pos; window.dice.length = 0; window.dice.push(left <= 6 && left > 0 ? left : 5); } const b = q('.s-turn .red') || q('#sendy-go') || q('.s-swap button'); if (b) { b.click(); return 'click'; } return ''; });
    if (s === 'ask') { asked++; await p.adv(2); await p.evaluate(() => g.render()); await click(asked === 1 || n % 2 ? '^Keep going$' : '^Finish game$'); await p.adv(0.4); }
    if (s === 'click' && ++turns % 6 === 0) await p.evaluate(() => g.render()); if (s === 'win') break; }
  if (!turns || !(await p.$('.s-win'))) { console.log(`game ${n} never ended`, await p.evaluate(() => g.phase)); break; } await p.waitForFunction(() => !document.querySelector('.filling'), null, { timeout: 30000 }); await p.adv(1); await p.evaluate(() => g.render());
  if (!(await click('^See the rundown$'))) console.log('no rundown button'); await p.waitForFunction(() => !document.querySelector('.counting'), null, { timeout: 30000 }); await p.adv(0.5); await p.evaluate(() => g.render()); const m = await p.memory(), i = await p.evaluate(() => ({ ...g.world.renderer.info.memory })); rows.push({ game: n, turns, questions: asked, heapMB: await heap(), gpuMB: m.totalMB, textures: i.textures, geometries: i.geometries, programs: m.programs }); if (n < +games && !(await click('^Rematch'))) { console.log('no rematch button', await p.evaluate(() => [g.phase, document.querySelector('.s-win')?.isConnected, ...[...document.querySelectorAll('button')].map((x) => x.textContent.slice(0, 20))].join('|'))); break; } if (n < +games) { await p.adv(0.5); await p.waitForFunction(() => !document.querySelector('.s-win'), null, { timeout: 10000 }); } // the old panel leaves in real time, however fast the game is stepped
}
console.table(rows);
// What the frame loop throws away. Everything it creates is counted, also what was already cleaned up again (left out, the
// figure is hundreds of times too low), every frame is prepared in full with only the drawing left out, sound is off (its notes are worked out once, right after the first touch) and the counters of the harness are off, because they allocate too.
const party = save([6, 14, 21, 9, 27, 6, 6, 14, 30, 2, 19, 19, 25, 11, 11, 11], { v: 4 }); party.players.forEach((q) => { q.style = { pattern: 'stars', lid: 'flat', straw: 'umbrella', hat: 'cowboy', sticker: 'heart', trail: 'sparks' }; });
const q = await open(b, srv.url, { save: party, opts: { tier }, nodraw: true, prefs: { sound: false } }), cdq = await q.context().newCDPSession(q); await q.evaluate(() => [...document.querySelectorAll('button')].find((x) => /^Continue/.test(x.textContent)).click()); await q.until('.s-turn'); await q.adv(6); await q.evaluate(() => g.world.settled());
async function sample(name, seconds) {
  const go = (s) => q.evaluate(async (s) => { for (let i = 0; i < s * 60; i++) { g.step(1 / 60); g.render(); await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); } }, s); await go(2);
  await cdq.send('HeapProfiler.startSampling', { samplingInterval: 1024, includeObjectsCollectedByMajorGC: true, includeObjectsCollectedByMinorGC: true }); await go(seconds); const { profile } = await cdq.send('HeapProfiler.stopSampling'), by = {}; let total = 0; const walk = (n) => { const k = n.callFrame.functionName || '(anonymous)'; by[k] = (by[k] || 0) + n.selfSize; total += n.selfSize; n.children.forEach(walk); }; walk(profile.head);
  console.log(`${name}: ${(total / 1024 / seconds / 60).toFixed(0)} KB a frame, ${(total / 1048576 / seconds).toFixed(1)} MB a second at 60 frames.`, Object.entries(by).sort((a, c) => c[1] - a[1]).slice(0, 12).map(([k, v]) => `${k} ${(v / 1024 / seconds / 60).toFixed(1)}`).join(', '));
}
await sample('quiet turn, 16 dressed cups', 4); await q.evaluate(() => window.dice.push(3)); await q.click$('.s-turn .red'); await sample('a throw and a card', 4); p.errors.push(...q.errors);
const last = rows[rows.length - 1], first = rows[1] || rows[0]; console.log(`growth from game 2: heap ${(last.heapMB - first.heapMB).toFixed(1)} MB, GPU ${(last.gpuMB - first.gpuMB).toFixed(1)} MB, textures ${last.textures - first.textures}, geometries ${last.geometries - first.geometries}`);
console.log(p.errors.length ? `ERRORS\n${[...new Set(p.errors)].join('\n')}` : 'no errors'); await b.close(); srv.close();
