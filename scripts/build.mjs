// "npm run build": the finished website in out/, ready for any static host, and for the phone apps.
// 1. next build. 2. Moves the art to an address that changes when the art does. 3. Writes the offline worker.
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..'), at = (...p) => path.join(root, ...p), ART = ['tex', 'mdl', 'snd'];
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const sha = (b) => createHash('sha256').update(b).digest('hex');
// Line endings are evened out so Windows and Mac produce the same version number from the same code.
const sum = (files) => sha(files.map((f) => { const b = fs.readFileSync(f); return `${path.relative(root, f).split(path.sep).join('/')}:${sha(/\.(m?[jt]sx?|css|json|webmanifest)$/.test(f) ? b.toString().replace(/\r\n/g, '\n') : b)}`; }).join('\n')).slice(0, 10);

const art = sum(ART.map((d) => at('public', d)).filter((d) => fs.existsSync(d)).flatMap(walk));
const build = sum([...walk(at('app')), ...walk(at('game')), ...walk(at('public')), at('next.config.ts'), at('scripts/sw.js'), at('scripts/build.mjs'), at('package-lock.json')]);
const r = spawnSync(process.execPath, [at('node_modules/next/dist/bin/next'), 'build'], { cwd: root, stdio: 'inherit', env: { ...process.env, NEXT_TELEMETRY_DISABLED: '1', SENDY_BUILD: build, SENDY_ASSET_PATH: `a/${art}/`, SENDY_OFFLINE: '1' } });
if (r.status) process.exit(r.status || 1);

const out = at('out'); fs.mkdirSync(path.join(out, 'a', art), { recursive: true });
for (const d of ART) if (fs.existsSync(path.join(out, d))) fs.renameSync(path.join(out, d), path.join(out, 'a', art, d));

// The loading screen's pictures go inside the page's first <style>, so the very first paint is complete. They are
// not put into Next's copy of the page data further down, which would send them twice.
for (const f of ['index.html', '404.html']) {
  const p = path.join(out, f); if (!fs.existsSync(p)) continue; const html = fs.readFileSync(p, 'utf8'), a = html.indexOf('<style'), b = html.indexOf('</style>', a); let n = 0;
  const css = html.slice(a, b).replace(/url\("(\/_next\/static\/media\/boot-[^"]+\.webp)"\)/g, (_, u) => { n++; return `url("data:image/webp;base64,${fs.readFileSync(path.join(out, u)).toString('base64')}")`; });
  if (n !== 3) { console.error(`Expected 3 loading-screen pictures in ${f}, found ${n}.`); process.exit(1); } fs.writeFileSync(p, html.slice(0, a) + css + html.slice(b));
}

// Launch images are only read when the game is added to an iPhone's Home Screen, so they are not worth saving.
const skip = /^\/(splash\/|icons\/share|sw\.js|_headers|404|_not-found|index\.html)|\.(txt|map)$|\/media\/boot-/;
const files = walk(out).map((f) => [`/${path.relative(out, f).split(path.sep).join('/')}`, f]).filter(([u]) => !skip.test(u)), list = files.map(([u, f]) => [u, sha(fs.readFileSync(f)).slice(0, 20)]);
fs.writeFileSync(path.join(out, 'sw.js'), fs.readFileSync(at('scripts/sw.js'), 'utf8').replace("'__BUILD__'", JSON.stringify(build)).replace("'__FILES__'", JSON.stringify(list)));
// Read by Netlify and Cloudflare Pages. vercel.json says the same for Vercel.
fs.writeFileSync(path.join(out, '_headers'), '/sw.js\n  Cache-Control: no-cache\n/\n  Cache-Control: no-cache\n/_next/static/*\n  Cache-Control: public, max-age=31536000, immutable\n/a/*\n  Cache-Control: public, max-age=31536000, immutable\n');
const mb = files.reduce((s, [, f]) => s + fs.statSync(f).size, 0) / 1048576;
console.log(`\nSendy ${build}: ${list.length} files, ${mb.toFixed(1)} MB kept for offline play. Website is in out/.`);
