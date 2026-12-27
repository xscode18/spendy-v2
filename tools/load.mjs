// Loads the finished website on a pretend phone connection. usage: node tools/load.mjs [out dir=out] [tier]
// The network part is realistic. The rest runs on a software renderer, so a phone's own time differs.
import { serve, browser } from './harness.mjs';
import path from 'node:path';
const [, , dir = 'out', tier = ''] = process.argv, srv = await serve(path.resolve(dir)), b = await browser();
const NETS = { 'no limit': null, '4G (9 Mbps, 60 ms)': [9, 60], 'slow 4G (1.6 Mbps, 150 ms)': [1.6, 150] }, rows = [];
for (const [name, net] of Object.entries(NETS)) {
  const c = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, serviceWorkers: 'block' }), p = await c.newPage(), cdp = await c.newCDPSession(p), errors = []; p.setDefaultTimeout(120000); p.on('pageerror', (e) => errors.push(e.message)); p.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  if (tier) await p.addInitScript((t) => localStorage.setItem('sendy_prefs', JSON.stringify({ tier: t })), tier);
  await cdp.send('Network.enable'); if (net) await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: net[1], downloadThroughput: (net[0] * 1e6) / 8, uploadThroughput: 3e5 });
  let bytes = 0, n = 0, last = 0; const kind = {}, by = new Map(), t0 = Date.now(); cdp.on('Network.requestWillBeSent', (e) => by.set(e.requestId, e.request.url)); cdp.on('Network.loadingFinished', (e) => { bytes += e.encodedDataLength; n++; last = Date.now() - t0; const u = by.get(e.requestId) || '', k = /\/(tex|mdl|snd|media|icons)\//.exec(u)?.[1] || (/\.js/.test(u) ? 'js' : /\.css/.test(u) ? 'css' : 'page'); kind[k] = (kind[k] || 0) + e.encodedDataLength; });
  await p.goto(srv.url, { waitUntil: 'commit' }); await p.waitForFunction(() => document.querySelector('#sendy-name') && window.__sendy, null, { polling: 50 }); const ready = Date.now() - t0, atReady = bytes, reqs = n, lastByte = last;
  await p.waitForTimeout(1500); rows.push({ network: name, 'playable s': (ready / 1000).toFixed(1), 'last byte before that s': (lastByte / 1000).toFixed(1), 'MB before playable': (atReady / 1048576).toFixed(2), requests: reqs, 'MB in all': (bytes / 1048576).toFixed(2), ...Object.fromEntries(Object.entries(kind).map(([k, v]) => [`${k} KB`, Math.round(v / 1024)])) }); if (errors.length) console.log(name, errors.slice(0, 4)); await c.close();
}
console.table(rows); await b.close(); srv.close();
