// The worst frame of everything that happens in a game. Every single frame is stepped through and counted, not one per scene
// like party.mjs, so a moment where many things move at once is not missed. Nothing is really drawn, so it is quick.
// usage: node tools/peaks.mjs [tier=high] [theme=pool] [cups=16d | 5p] [card regex, 'win' for the whole end, or 'resume']
import { bundle, serve, browser, open, save } from './harness.mjs';
const [, , tier = 'high', theme = 'pool', cups = '16d', only = ''] = process.argv, dir = await bundle(process.env.SRC), srv = await serve(dir), b = await browser(), n = parseInt(cups), dressed = cups.endsWith('d');
const pos = [6, 14, 21, 9, 27, 6, 6, 14, 30, 2, 19, 19, 25, 11, 11, 11], pick = { pattern: ['stripes', 'stars', 'dots', 'checker', 'flames', 'camo', 'splatter', 'waves'], lid: ['flat', 'dome', 'none'], straw: ['bendy', 'crazy', 'umbrella'], hat: ['party', 'cowboy', 'cap', 'crown', 'shades'], sticker: ['bolt', 'heart', 'smile', 'eight', 'flame', 'hello'], trail: ['sparks', 'bubbles', 'confetti', 'smoke'] };
const game = save(pos.slice(0, n), { v: 4 }); if (dressed) game.players.forEach((p, i) => { p.style = Object.fromEntries(Object.entries(pick).map(([k, l]) => [k, l[i % l.length]])); });
const p = await open(b, srv.url, { save: game, opts: { tier }, theme: theme === 'pool' ? undefined : theme, gl: true, nodraw: true });
await p.evaluate(() => { window.rec = {}; window.part = 'load'; window.play = async (secs, stop) => {
  const X = __gl; for (let t = 0; t < secs; t += 1 / 30) { g.step(1 / 30); X.calls = X.tris = 0; const built = X.programs; g.render(); const e = (rec[part] ||= { calls: 0, tris: 0, gpuMB: 0, built: 0, frames: 0 }); e.calls = Math.max(e.calls, X.calls); e.tris = Math.max(e.tris, X.tris); e.built += X.programs - built; if (e.frames++ % 8 === 0) e.gpuMB = Math.max(e.gpuMB, X.report().totalMB); await new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); if (stop && document.querySelector(stop)) return true; } return false; }; });
const ASK = '.s-dock:not(.s-leaving) .s-ask, .s-dock:not(.s-leaving) .s-win';
const run = (name, secs, stop) => p.evaluate(([n, s, q]) => { part = n; return play(s, q); }, [name, secs, stop]), tap = (re) => p.evaluate((s) => { const e = [...document.querySelectorAll('button')].find((x) => new RegExp(s).test(x.textContent) && !x.closest('.s-leaving')); e?.click(); return !!e; }, re), press = (sel) => p.evaluate((s) => document.querySelector(s)?.click(), sel);
// Shadows are drawn the way the real game does it, over two frames.
await p.evaluate(() => { g.world.shadows.whole(false); return g.world.settled(); }); await run('lobby', 2); await tap('^Continue'); await run('continue', 4, '.s-turn'); await run('turn', 3);
if (only !== 'resume') {
  await press('.s-btn.icon'); await run('board', 2.5); await press('.s-btn.icon'); await run('turn', 1);
  for (const [t, i] of Object.entries({ start: 0, safe: 1, sip3: 2, boost: 3, sip5: 4, rule: 5, sip2: 6, dare: 8, sip10: 9, snap: 10, back5: 12, tiktok: 13, chug: 20, swap: 23, shotgun: 24, social: 31, finish: 32 })) {
    if (only && !new RegExp(only).test(t)) continue; await p.evaluate((i) => { const q = g.S.players[g.S.turn]; q.pos = i; g.S.water = g.S.passed = false; g.world.moveTo?.(q.id, i); g.test.land(); }, i); await run(`${t}: arrives`, 5, '#sendy-go'); await run(`${t}: card`, 1.8); await press(t === 'swap' ? '.s-targets button, .s-swap button' : '#sendy-go');
    for (let k = 0; k < 3; k++) { if (await run(`${t}: after`, 8, '.s-turn')) break; await press('#sendy-go'); }
  }
  if (!only || /win/.test(only)) { await p.evaluate(() => { const q = g.S.players[g.S.turn]; q.pos = 33; g.world.moveTo?.(q.id, 33); dice.length = 0; dice.push(1); }); await press('.s-turn .red');
    // The first one is out: the party, the question, everybody back to their tiles. Then the next one, who makes room for the winner before the results.
    if (await run('out: party', 14, ASK) && (await p.$('.s-dock:not(.s-leaving) .s-ask'))) {
      await run('question', 4); await tap('^Keep going$'); await run('keep going', 6, '.s-turn'); await run('turn with one out', 2); await press('.s-btn.icon'); await run('board with one out', 2.5); await press('.s-btn.icon'); await run('turn with one out', 1);
      await p.evaluate(() => { const q = g.S.players[g.S.turn]; q.pos = 33; g.world.moveTo?.(q.id, 33); dice.length = 0; dice.push(1); }); await press('.s-turn .red'); await run('second out: party', 14, ASK); if (await p.$('.s-dock:not(.s-leaving) .s-ask')) { await run('second question', 3); await tap('^Finish game$'); }
    }
    await run('ending: party', 14, '.s-win'); await run('places', 5); await p.waitForFunction(() => !document.querySelector('.filling'), null, { timeout: 30000 }); if (await tap('^See the rundown$')) await run('rundown', 4); else console.log('NO RUNDOWN', await p.evaluate(() => g.phase)); }
}
const rows = Object.entries(await p.evaluate(() => rec)).map(([scene, r]) => ({ scene, ...r })), top = (k) => rows.reduce((a, r) => (r[k] > a[k] ? r : a)); console.table(rows);
console.log(`${tier} ${theme} ${cups}: most calls ${top('calls').calls} (${top('calls').scene}), most triangles ${top('tris').tris} (${top('tris').scene}), most memory ${top('gpuMB').gpuMB} MB (${top('gpuMB').scene}), shaders built late ${rows.reduce((s, r) => s + r.built, 0)}`); console.log([...new Set(p.errors)].join('\n') || 'no errors'); await b.close(); srv.close();
