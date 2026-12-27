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
  // Let the opening shot settle before spending the phone's time on saving files.
  setTimeout(start, 2500);
  const lock = (screen.orientation as unknown as { lock?: (o: string) => Promise<void> })?.lock;
  if (lock && matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches) lock.call(screen.orientation, 'portrait').catch(() => {});
}
