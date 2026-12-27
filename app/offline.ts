// Saves the whole game on the phone so it opens without a connection, and keeps that copy current.
export function keepOffline() {
  if (process.env.SENDY_OFFLINE !== '1' || !('serviceWorker' in navigator)) return;
  const build = document.querySelector<HTMLMetaElement>('meta[name="sendy-build"]')?.content;
  // A new copy only takes over once it matches the page being played, so nothing changes under a game.
  const offer = (reg: ServiceWorkerRegistration) => reg.waiting?.postMessage({ type: 'take-over', build });
  const start = async () => {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' });
      const watch = () => { const w = reg.installing; w?.addEventListener('statechange', () => { if (w.state === 'installed') offer(reg); }); };
      reg.addEventListener('updatefound', watch); watch(); offer(reg);
      reg.update().catch(() => {});
      // A phone left open all evening looks for a new version when it is picked up again, at most once an hour.
      let last = Date.now(); document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - last > 3.6e6) { last = Date.now(); reg.update().catch(() => {}); } });
      // Ask the browser not to clear the saved games when the phone runs low on space.
      if (matchMedia('(display-mode: standalone)').matches) navigator.storage?.persist?.().catch(() => {});
    } catch { /* no secure connection, or storage is off: the game still plays online */ }
  };
  // The other settings are most of the download. They come along on Wi-Fi, on a computer, and once the game is on the home
  // screen; on mobile data only the one that is chosen, and never more than that for someone who saves data.
  const net = (navigator as unknown as { connection?: { saveData?: boolean; type?: string } }).connection, phone = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  const everything = !net?.saveData && (net?.type ? /wifi|ethernet/.test(net.type) : !phone || matchMedia('(display-mode: standalone)').matches);
  const worker = async () => (await Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(r, 1500, null))]))?.active;
  const places = () => { try { return [JSON.parse(localStorage.getItem('sendy_prefs') || '{}').theme || 'pool']; } catch { return ['pool']; } };
  navigator.serviceWorker.ready.then((r) => r.active?.postMessage({ type: 'keep', places: [...places(), ...(everything ? ['*'] : [])] })).catch(() => {});
  // The game calls this before it opens a setting. False means there is no connection and it was never saved.
  (window as unknown as { sendyPlace?: (id: string) => Promise<boolean> }).sendyPlace = async (id) => {
    const w = await worker(); if (!w) return true; if (navigator.onLine) { w.postMessage({ type: 'keep', places: [id] }); return true; }
    return new Promise<boolean>((done) => { const c = new MessageChannel(); c.port1.onmessage = (e) => done(!!e.data); w.postMessage({ type: 'has', place: id }, [c.port2]); setTimeout(done, 1500, true); });
  };
  // Let the opening shot settle before spending the phone's time on saving files.
  setTimeout(start, 2500);
  const lock = (screen.orientation as unknown as { lock?: (o: string) => Promise<void> })?.lock;
  if (lock && matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) lock.call(screen.orientation, 'portrait').catch(() => {});
}
