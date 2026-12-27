// Switches through every setting twice and to every quality level, and checks memory, late shaders and errors.
import { bundle, serve, browser, open, save } from './harness.mjs';
const dir = await bundle(), srv = await serve(dir), b = await browser(), rows = [], p = await open(b, srv.url, { save: save([6, 14, 21, 9]), gl: true, dpr: 1 });
await p.evaluate(() => [...document.querySelectorAll('button')].find((x) => /^Continue/.test(x.textContent)).click()); await p.until('.s-turn'); await p.evaluate(() => g.render());
const row = async (name) => { const a = await p.memory(); await p.adv(0.2); await p.evaluate(() => g.render()); const m = await p.memory(), i = await p.evaluate(() => ({ ...g.world.renderer.info.memory })); rows.push({ step: name, gpuMB: m.totalMB, textures: i.textures, geometries: i.geometries, programs: m.programs, 'built on first frame': m.linked - a.linked }); };
await row('start'); for (const t of ['rooftop', 'beach', 'cabin', 'pool', 'rooftop', 'beach', 'cabin', 'pool']) { await p.evaluate((n) => g.world.setTheme(n), t); await row(t); }
for (const t of ['medium', 'low', 'ultra', 'high']) { await p.evaluate((n) => g.world.setTier(n), t); await row(t); }
console.table(rows); console.log(p.errors.length ? `ERRORS\n${[...new Set(p.errors)].join('\n')}` : 'no errors'); await b.close(); srv.close();
