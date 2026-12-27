// "npm run preview": serves the finished website in out/ to this computer and to phones on the same Wi-Fi.
// Put a certificate in certs/ (see docs/BUILD.md) and add --https to get the offline mode and sharing on phones.
import fs from 'node:fs';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { pathToFileURL } from 'node:url';

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.txt': 'text/plain; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.mp3': 'audio/mpeg', '.wasm': 'application/wasm' };
export function serve(dir, { port = 0, host, tls } = {}) {
  const root = path.resolve(dir), zipped = new Map();
  const answer = (req, res) => {
    let p; try { p = decodeURIComponent(new URL(req.url, 'http://x').pathname); } catch { res.writeHead(400).end(); return; }
    let file = path.join(root, p), code = 200; if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    if (p.endsWith('/')) file = path.join(file, 'index.html'); else if (!path.extname(file) && fs.existsSync(`${file}.html`)) file += '.html';
    let info; try { info = fs.statSync(file); if (!info.isFile()) throw 0; } catch { code = 404; file = path.join(root, '404.html'); try { info = fs.statSync(file); } catch { res.writeHead(404).end(); return; } }
    const ext = path.extname(file), head = { 'content-type': TYPES[ext] || 'application/octet-stream', 'cache-control': /^\/(_next\/static|a)\//.test(p) && code === 200 ? 'public, max-age=31536000, immutable' : 'no-cache' };
    let body = fs.readFileSync(file);
    if (/^\.(html|js|css|txt|json|webmanifest)$/.test(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) { const k = `${file}:${info.mtimeMs}:${info.size}`; if (!zipped.has(k)) zipped.set(k, gzipSync(body)); body = zipped.get(k); head['content-encoding'] = 'gzip'; }
    res.writeHead(code, { ...head, 'content-length': body.length }); res.end(req.method === 'HEAD' ? undefined : body);
  };
  const s = tls ? https.createServer(tls, answer) : http.createServer(answer);
  return new Promise((ok, no) => { s.once('error', no); s.listen(port, host, () => ok({ port: s.address().port, close: () => new Promise((r) => { s.close(r); s.closeAllConnections(); }) })); });
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  const root = path.resolve(import.meta.dirname, '..'), secure = process.argv.includes('--https'), port = Number(process.env.PORT) || 4173, out = path.join(root, 'out');
  if (!fs.existsSync(path.join(out, 'index.html'))) { console.error('There is no finished build yet. Run "npm run build" first.'); process.exit(1); }
  let tls; if (secure) { try { tls = { key: fs.readFileSync(path.join(root, 'certs/key.pem')), cert: fs.readFileSync(path.join(root, 'certs/cert.pem')) }; } catch { console.error('--https needs certs/key.pem and certs/cert.pem. See "HTTPS on your own Wi-Fi" in docs/BUILD.md.'); process.exit(1); } }
  try { await serve(out, { port, tls }); } catch (e) { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is already in use. Close the other window, or set another port with the PORT variable.` : e.message); process.exit(1); }
  const web = `http${secure ? 's' : ''}://`, lan = Object.entries(os.networkInterfaces()).flatMap(([n, a]) => (a || []).filter((i) => i.family === 'IPv4' && !i.internal).map((i) => [n, i.address]));
  console.log(`\nSendy is running.\n  On this computer:  ${web}localhost:${port}\n${lan.map(([n, a]) => `  On your phone:     ${web}${a}:${port}   (${n})`).join('\n')}\n\nThe phone has to be on the same Wi-Fi. Press Ctrl+C to stop.`);
}
