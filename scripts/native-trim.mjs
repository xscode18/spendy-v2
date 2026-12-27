// Runs after "cap copy". The apps have every file inside them, so the web-only parts are left out.
import fs from 'node:fs';
import path from 'node:path';
const dir = { android: 'android/app/src/main/assets/public', ios: 'ios/App/App/public' }[process.env.CAPACITOR_PLATFORM_NAME];
if (dir) for (const f of ['splash', 'icons', 'sw.js', '_headers', 'manifest.webmanifest', 'favicon.ico', '404.html', '_not-found', '_not-found.html', '_not-found.txt', 'index.txt']) fs.rmSync(path.resolve(import.meta.dirname, '..', dir, f), { recursive: true, force: true });
