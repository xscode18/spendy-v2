# Build and run Sendy

Written for Windows and for someone who does not do this every day. Mac and Linux use the same commands. Lines in grey boxes are typed into a terminal, one at a time, each followed by Enter.

The Windows steps have not been tried on a Windows PC, and the iPhone project has never been compiled. The Android app was compiled on Linux, and it installs and starts in an emulator, but it has not been seen running on a phone. On the same Linux machine, steps 1 to 3 were run from a clean copy on 27 December 2026 and worked: install, `dev`, `build`, `preview`, `preview` with `--https`, and the page answered at the computer's network address. No phone was connected.

| I want to... | Go to | Needs a Mac? |
|---|---|---|
| Play on this computer | 1 and 2 | No |
| Play on my phone over Wi-Fi | 3 | No |
| Test offline play, sharing and "keep screen on" on my phone | 4 | No |
| Put it on the internet | 5 | No |
| Add it to a phone's home screen | 6 | No |
| Make the Android app | 7 | No |
| Make the iPhone app | 8 | **Yes** |

## 1. Install (once)

1. Install **Node.js**, version 24 or newer: download the LTS installer from <https://nodejs.org> and keep every default.
2. Open the project folder in File Explorer, click the address bar, type `cmd` and press Enter. A black window opens in the right folder. Use this rather than PowerShell.
3. Check Node, then install:

```
node --version
npm install
```

The first line should say `v24` or higher. (The game itself also builds on Node 22, with an `EBADENGINE` warning you can ignore. The phone apps need 24.)

## 2. Run it on this computer

```
npm run dev
```

Open <http://localhost:3000>. The page updates by itself when a file changes. Stop with **Ctrl+C**.

This is the working version: it loads slower and has no offline mode. For the real thing:

```
npm run build
npm run preview
```

Open <http://localhost:4173>. `npm run build` puts the finished website in the `out` folder. Run it again after every change.

## 3. Open it on your phone (same Wi-Fi)

1. Phone and computer must be on the same Wi-Fi. Guest networks often block this.
2. Run `npm run build`, then `npm run preview`.
3. **Windows Firewall** asks the first time. Tick **Private networks** and choose **Allow access**.
4. The window prints a line such as `On your phone: http://192.168.1.23:4173`. Type that address into the phone's browser exactly, including `http://` and `:4173`.

If it prints several addresses, use the one next to `Wi-Fi`. To look it up yourself, run `ipconfig` and find **IPv4 Address** under "Wireless LAN adapter Wi-Fi".

The game plays normally this way, but phones switch some features off when the address starts with `http://`:

| Needs `https://` | What you notice without it |
|---|---|
| Offline mode (service worker) | It does not open without a connection |
| Keep the screen on (wake lock) | The screen dims during a long talk |
| Share the winner card | It saves the picture instead |

## 4. HTTPS, free

### Easiest: a temporary public link

Leave `npm run preview` running and open a second terminal:

```
winget install --id Cloudflare.cloudflared
cloudflared tunnel --url http://localhost:4173
```

Close and reopen the terminal after installing if the second line is not found. It prints an address ending in `trycloudflare.com`. Open that on the phone. No account is needed. Anyone who has the link can open the game while both windows are running. The address changes every time, so do not add this one to a home screen.

### Android only: a USB cable, nothing public

1. On the phone, turn on **Developer options** (Settings, About phone, tap Build number seven times), then **USB debugging**.
2. Plug it in, open `chrome://inspect/#devices` in Chrome on the computer, click **Port forwarding**, enter `4173` and `localhost:4173`, and tick **Enable**.
3. On the phone open `http://localhost:4173`. Phones treat `localhost` as secure, so everything works.

### HTTPS on your own Wi-Fi

More work, but private and works for iPhone too. Replace the number with your computer's address from step 3.

```
winget install --id FiloSottile.mkcert
mkcert -install
mkdir certs
mkcert -key-file certs/key.pem -cert-file certs/cert.pem localhost 192.168.1.23
npm run preview -- --https
```

Then make the phone trust it. Run `mkcert -CAROOT` to find the folder that holds `rootCA.pem`, and send **only that file** to your phone.

- **iPhone:** open the file, then Settings, General, VPN & Device Management, install it. Then Settings, General, About, Certificate Trust Settings, and switch it on.
- **Android:** Settings, search for "CA certificate", install it.

Open `https://192.168.1.23:4173`. Never share `rootCA-key.pem` or the `certs` folder. Remove the certificate from the phone when you are done.

## 5. Put it on the internet

`npm run build`, then upload the **contents** of `out` to any static host (Vercel, Netlify, Cloudflare Pages). All of them give free HTTPS.

- It must sit at the top of an address, like `sendy.example.com`. A subfolder like `example.com/sendy` will not work.
- Build command `npm run build`, output folder `out`. `vercel.json` already says this for Vercel, and `out/_headers` sets caching for Netlify and Cloudflare.
- On another host, make sure `sw.js` is served with `Cache-Control: no-cache`.
- To get a picture when someone shares the link, set the environment variable `SENDY_SITE_URL` to the full address, for example `https://sendy.example.com`, before building.

**How updates reach players.** With a connection, a phone opens the newest version straight away and saves it in the background, downloading only files that changed. Without one, it opens the last version it saved completely. It never mixes two versions, and never changes during a game.

Check the offline mode after changing anything about it. It opens the built game in a real browser, stops the server and plays on:

```
npx playwright install chromium
npm run build
npm run test:offline
```

The first line is only needed once. The test takes about two minutes.

## 6. Add it to a home screen

Needs the `https://` address from step 5. Open it once and wait about half a minute so it is saved (about 6 MB; 10 MB with all settings, which come along on Wi-Fi or once the game is on the home screen).

- **iPhone:** in Safari tap **Share**, then **Add to Home Screen**.
- **Android:** in Chrome open the menu, then **Add to Home screen** or **Install app**.

It opens full screen with its own icon. iPhones do not let websites lock the rotation, so turning the phone sideways shows a reminder instead.

## 7. Android app

1. Install **Android Studio** 2026.1.4 or newer from <https://developer.android.com/studio>, open it once and accept the default downloads.
2. In the project folder:

```
npm run app:sync
npm run app:android
```

3. Android Studio opens. Wait for the bar at the bottom to finish. The first time takes several minutes. If it offers to install SDK 37, accept.
4. Turn on USB debugging on the phone (see step 4), plug it in, choose it at the top and press the green **Run** arrow.

Run `npm run app:sync` after every change to the game. It works on Android 8 and newer.

**Without Android Studio.** With Java 21 and the Android command line tools, `npm run app:sync`, then in the `android` folder `gradlew assembleDebug` (Windows) or `./gradlew assembleDebug`. The app is `android/app/build/outputs/apk/debug/app-debug.apk`. Send that file to the phone, open it there and allow installing from that source. It is a test version: it cannot go to the store. A copy built on another computer is signed with another key, so the phone wants the old one removed first, and a saved game goes with it.

**For the Play Store:** first change the app ID, because it is permanent once uploaded. `app.sendy.party` is a placeholder: replace it in `capacitor.config.ts`, `android/app/build.gradle` (twice), `android/app/src/main/res/values/strings.xml`, the folder and first line of `MainActivity.java`, and in Xcode for iPhone. Then in Android Studio use **Build, Generate Signed App Bundle**. Keep the key file and its password somewhere safe: without them you cannot update the app. Raise `versionCode` in `android/app/build.gradle` for every upload.

## 8. iPhone app

Needs a Mac with **Xcode 27** or newer. There is no way to do this part on Windows.

1. On the Mac, do step 1, then `npm run app:sync` and `npm run app:ios`.
2. In Xcode click **App** on the left, then **Signing & Capabilities**, and pick your Apple ID as the team. A free Apple ID works for your own phone, for 7 days at a time. The App Store needs the paid developer program.
3. Plug in the iPhone, choose it at the top and press **Run**. It works on iOS 16 and newer.

Read [STORE_NOTES.md](STORE_NOTES.md) before paying for anything. Apple's rules name drinking games as unwanted, so a rejection is likely.

## 9. Everything else

| Command | What it does |
|---|---|
| `npm test` | The rules tests and the other automatic checks |
| `npm run icons` | Redraws every icon and launch image from the 3D cup in `scripts/brand`. Needs `npx playwright install chromium` once |
| `npm audit` | Looks for known security problems in the packages |
| `node tools/page.mjs <folder>` | Packs the game as plain files for a private test page. It empties that folder first, so name a new one |

**Security check, 27 December 2026:** `npm audit` reports 0 problems. Two packages used only by the 3D model tool (`glob` and `minimatch`) had moderate warnings, so `overrides` in `package.json` holds them at fixed versions. Neither is ever part of the game.

**Do not raise `three` above 0.180.0.** The board disappears in newer versions. See [DECISIONS.md](DECISIONS.md). All versions are exact on purpose. To install precisely what was tested, use `npm ci` instead of `npm install`.

## Troubleshooting

| What you see | What to do |
|---|---|
| `npm` or `node` is not recognized | Close the terminal and open a new one. If it stays, reinstall Node.js |
| `running scripts is disabled on this system` | You are in PowerShell. Use `cmd`, or type `npm.cmd` instead of `npm` |
| `EBADENGINE` warning, or "Capacitor CLI requires NodeJS >=24" | Install Node.js 24 or newer |
| `Port 4173 is already in use` | Another copy is running. Close that window, or run `set PORT=4180` first and use 4180 in the address |
| The phone says the site cannot be reached | Same Wi-Fi? Does the address start with `http://`, not `https://`? In Windows Settings, Network, set the Wi-Fi to **Private**. Then search for "Allow an app through Windows Firewall" and tick **Private** for Node.js. Turn off any VPN |
| It worked yesterday, not today | The computer's address changes sometimes. Read the new one from the window |
| "Sendy did not finish loading" | The connection dropped. Press **Try again** |
| "This browser can't show 3D graphics" | Update the browser. On a computer, turn on hardware acceleration in its settings |
| The phone shows an old version | Close the game completely and open it twice with a connection. Still old: check that the host sends `no-cache` for `sw.js` |
| The old icon stays on an iPhone | Remove it from the Home Screen and add it again |
| No sound on an iPhone | Check the silent switch or Action button, then the volume |
| No vibration on an iPhone | Safari does not allow it. Only the app from step 8 can vibrate |
| Android Studio: "SDK location not found" | Close it and run `npm run app:android` again, so it opens the `android` folder |
| Android Studio: Gradle or Java version error | Settings, Build Tools, Gradle, and set the Gradle JDK to the one that comes with Android Studio |
| Xcode: "Missing package product CapApp-SPM" | Run `npm install` and `npm run app:sync` on the Mac, then File, Packages, Reset Package Caches |
