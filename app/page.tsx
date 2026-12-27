'use client';
import { useEffect, useRef } from 'react';
import { bootHtml, stepBack } from './boot.mjs';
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
      // The lobby opens first, in front of the loading screen. That one goes once the table has appeared over it.
      const boot = document.getElementById('boot');
      game = await mount(root.current, { onLobby: (top: number, bottom: number) => stepBack(boot, top, bottom) });
      if (gone) { game?.dispose(); return; }
      w.__sendy = game;
      if (!boot?.classList.contains('under')) boot?.classList.add('out'); setTimeout(() => boot?.classList.add('gone'), 700);
      if (!native()) keepOffline();
    })().catch((e) => { console.error(e); w.sendyFail?.(); });
    return () => { gone = true; game?.dispose(); };
  }, []);
  return <><div id="boot" suppressHydrationWarning dangerouslySetInnerHTML={{ __html: bootHtml }} /><main ref={root} /></>;
}
