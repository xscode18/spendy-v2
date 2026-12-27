'use client';
import { useEffect, useRef } from 'react';
import { bootHtml } from './boot.mjs';
import { native, prepareNative } from './native';
import { keepOffline } from './offline';

export default function Page() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let gone = false;
    let game: { dispose(): void } | undefined;
    const w = window as unknown as { __sendy?: unknown; sendyFail?: () => void };
    (async () => {
      if (native()) await prepareNative();
      const { mount } = await import('./game');
      if (gone || !root.current) return;
      // The loading screen covers the game's own one, and lifts once the first frame is on screen.
      game = await mount(root.current);
      if (gone) { game?.dispose(); return; }
      w.__sendy = game;
      const boot = document.getElementById('boot');
      boot?.classList.add('out'); setTimeout(() => boot?.classList.add('gone'), 700);
      if (!native()) keepOffline();
    })().catch((e) => { console.error(e); w.sendyFail?.(); });
    return () => { gone = true; game?.dispose(); };
  }, []);
  return <><div id="boot" suppressHydrationWarning dangerouslySetInnerHTML={{ __html: bootHtml }} /><main ref={root} /></>;
}
