'use client';
import { useEffect, useRef } from 'react';
import '@fontsource/alfa-slab-one/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow/700.css';
import '../game/sendy.css';

export default function Page() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let gone = false;
    let game: { dispose(): void } | undefined;
    import('../game/main.js').then(async ({ mount }) => {
      if (gone || !root.current) return;
      game = await mount(root.current);
      if (gone) game?.dispose();
      else (window as unknown as { __sendy: unknown }).__sendy = game;
    }).catch((e) => console.error(e));
    return () => { gone = true; game?.dispose(); };
  }, []);
  return <div ref={root} />;
}
