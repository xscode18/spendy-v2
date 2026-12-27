/* Sendy's offline copy. scripts/build.mjs fills in the two lines below and writes the result to out/sw.js.

   How it stays consistent: every script, style, picture and model has an address that changes when it changes, so
   whichever page is open can only ever ask for its own files. The page itself comes from the network when there is
   one, and from the newest COMPLETE copy when there is not. A copy only counts once every file has been checked. */
const BUILD = '__BUILD__';
const FILES = '__FILES__'; // [address, SHA-256 (first 20 hex digits)]
const NAME = 'sendy-', CACHE = NAME + BUILD, PAGE = '/', DONE = '/__sendy-complete', WAIT = 3500;
const wanted = new Map(FILES);

const hashOf = async (buf) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].slice(0, 10).map((b) => b.toString(16).padStart(2, '0')).join('');
const pack = (body, type, hash) => new Response(body, { headers: { 'content-type': type || 'application/octet-stream', 'x-sendy': hash } });
const ours = async () => (await caches.keys()).filter((k) => k.startsWith(NAME));
const isPage = (text, build) => text.includes('name="sendy-build"') && (!build || text.includes(`name="sendy-build" content="${build}"`));

async function fill() {
  const cache = await caches.open(CACHE), known = new Map();
  // Files that did not change are copied from the previous version, or from an earlier try, not downloaded again.
  for (const name of await ours()) { const c = await caches.open(name); for (const req of await c.keys()) { const h = (await c.match(req))?.headers.get('x-sendy'); if (h && !known.has(h)) known.set(h, [c, req]); } }
  const queue = [...FILES], work = async () => {
    for (let f; (f = queue.shift());) {
      const [url, hash] = f, old = known.get(hash); if (old) { const r = await old[0].match(old[1]); if (r) { await cache.put(url, r); continue; } }
      let ok = false;
      for (const mode of ['default', 'reload']) {
        const r = await fetch(url, { cache: mode }); if (!r.ok) continue; const buf = await r.arrayBuffer();
        if ((await hashOf(buf)) !== hash) continue; await cache.put(url, pack(buf, r.headers.get('content-type'), hash)); ok = true; break;
      }
      if (!ok) throw new Error(`Sendy: ${url} is not from version ${BUILD}`);
    }
  };
  await Promise.all(Array.from({ length: 6 }, work));
  const r = await fetch(PAGE, { cache: 'no-store' }), text = r.ok ? await r.text() : ''; if (!isPage(text, BUILD)) throw new Error('Sendy: the page is from another version');
  await cache.put(PAGE, pack(text, 'text/html; charset=utf-8', '')); await cache.put(DONE, new Response(BUILD));
}
self.addEventListener('install', (e) => e.waitUntil(fill()));
self.addEventListener('activate', (e) => e.waitUntil((async () => { for (const k of await ours()) if (k !== CACHE) await caches.delete(k); await self.clients.claim(); })()));
// The page asks for this once it is running the same version. With a second tab open it waits for that to close.
self.addEventListener('message', (e) => { if (e.data?.type === 'take-over' && e.data.build === BUILD) e.waitUntil((async () => { if ((await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).length < 2) await self.skipWaiting(); })()); });

async function page(req) {
  const cache = await caches.open(CACHE), saved = (await cache.match(DONE)) && (await cache.match(PAGE));
  // Hotel and train Wi-Fi like to answer with a page of their own, so check that it is really Sendy.
  const live = (async () => { const r = await fetch(PAGE, { cache: 'no-cache' }); return r.ok && !r.redirected && isPage(await r.clone().text()) ? r : null; })().catch(() => null);
  if (!saved) return (await live) || fetch(req);
  return (await Promise.race([live, new Promise((r) => setTimeout(r, WAIT, null))])) || saved;
}
async function file(req, path) {
  const hit = await (await caches.open(CACHE)).match(path); if (hit) return hit;
  // A newer page than this worker: its files may already be waiting in the next copy.
  for (const k of await ours()) { const r = await (await caches.open(k)).match(path); if (r) return r; } return fetch(req);
}
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url); if (req.method !== 'GET' || url.origin !== self.location.origin || req.headers.has('range')) return;
  if (req.mode === 'navigate') { if (url.pathname === '/' || url.pathname === '/index.html') e.respondWith(page(req)); return; }
  if (wanted.has(url.pathname) || /^\/(_next\/static|a)\//.test(url.pathname)) e.respondWith(file(req, url.pathname));
});
