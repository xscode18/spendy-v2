import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { BLUE, SCREENS, bootCss, bootJs, splashFile } from './boot.mjs';
import bg from './art/boot-bg.webp';
import cup from './art/boot-cup.webp';
import word from './art/boot-word.webp';

const site = process.env.SENDY_SITE_URL;
const title = 'Sendy', description = 'The party board game for one phone and a table full of friends.';
export const metadata: Metadata = {
  title, description, applicationName: title, manifest: '/manifest.webmanifest',
  icons: {
    icon: [{ url: '/favicon.ico', sizes: '48x48' }, { url: '/icons/favicon-96.png', sizes: '96x96', type: 'image/png' }, { url: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }],
    apple: { url: '/icons/apple-touch-icon.png', sizes: '180x180' },
  },
  appleWebApp: {
    capable: true, title, statusBarStyle: 'black-translucent',
    startupImage: SCREENS.map((s) => ({ url: `/${splashFile(s)}`, media: `(device-width: ${s[0]}px) and (device-height: ${s[1]}px) and (-webkit-device-pixel-ratio: ${s[2]}) and (orientation: portrait)` })),
  },
  formatDetection: { telephone: false, date: false, address: false, email: false },
  other: { 'sendy-build': process.env.SENDY_BUILD || 'dev', 'mobile-web-app-capable': 'yes', 'apple-mobile-web-app-capable': 'yes' },
  // Link previews need a full address, so the picture is only announced when the site's address is known.
  ...(site ? { metadataBase: new URL(site), openGraph: { title, description, type: 'website', images: [{ url: '/icons/share.jpg', width: 1200, height: 630, alt: 'A red party cup with a star next to the word Sendy' }] }, twitter: { card: 'summary_large_image' } } : {}),
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, maximumScale: 1, userScalable: false, viewportFit: 'cover', interactiveWidget: 'resizes-visual', themeColor: BLUE, colorScheme: 'dark' };

// The loading screen's look is part of the page itself, so it is there before any script or stylesheet.
// scripts/build.mjs also puts these three pictures inside the finished page.
const css = bootCss({ bg: bg.src, cup: cup.src, word: word.src });
const turn = '<svg viewBox="0 0 48 48" fill="none" stroke="#f3ead9" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><rect x="13" y="4" width="22" height="40" rx="5" fill="#c8172c"/><path d="M21 38.5h6"/><path d="M24 14l2.2 4.6 5 .7-3.6 3.5.9 5L24 25.4l-4.5 2.4.9-5-3.6-3.5 5-.7z" fill="#f3ead9" stroke="none"/></svg><div>Turn your phone upright to play</div>';

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <style dangerouslySetInnerHTML={{ __html: css }} />
        <script dangerouslySetInnerHTML={{ __html: bootJs({ assets: process.env.SENDY_ASSET_PATH || '' }) }} />
      </head>
      <body>
        {children}
        <div id="turn" role="status" dangerouslySetInnerHTML={{ __html: turn }} />
      </body>
    </html>
  );
}
