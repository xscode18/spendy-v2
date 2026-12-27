# Sendy on phones: what is true in December 2026

Checked 27 December 2026. Nothing in the game was changed.

How far to trust each claim:

- **[read]** I opened the official page, package or source code myself.
- **[measured]** I ran the built game (`out/`) in headless Chromium at 390 x 844, pixel ratio 3, with 4 players. This gives exact counts and sizes, but says nothing about real phone speed.
- **[search]** I only saw it quoted in search results, because the site was blocked from this session. Check it before you rely on it.
- **[advice]** My judgement, not a published fact.

No iPhone or Android phone was available, so nothing here has been tested on a real device.

## Three things found in this game

1. **Low Power Mode makes the game permanently blurry.** Safari runs animation at 30 fps in Low Power Mode, about 33 ms per frame [[read]](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/platform/graphics/AnimationFrameRate.cpp). The frame loop in `game/main.js` treats anything slower than 27 ms as a slow phone and cuts the resolution. It goes from 2x to 1x in three steps, about 4.5 seconds in total, and never goes back up. The same happens when a hot iPhone is throttled. An iPhone at 1x looks very soft, so this may be part of "doesn't look as quality as I want". I worked this out from the code and have not seen it on a phone.
2. **After the graphics context is lost and restored, the scene comes back dark.** [measured] Average brightness fell from about 93 to 66 out of 255 and stayed there. The camera had moved a little between the two readings, but the wood and grass were plainly darker in the screenshots. The likely cause is `scene.environment`: it is rendered once at startup into GPU memory, and three.js does not rebuild it.
3. **iPhones get no vibration and no tilt.** `buzz()` calls `navigator.vibrate`, which iPhones do not have. The tilt effect needs `DeviceOrientationEvent.requestPermission()` on iOS, and the game never calls it.

## 1. Performance budget, heat and memory

### What the game uses now [measured]

| Item | Lobby, 4 players | Suggested ceiling [advice] |
|---|---|---|
| Draw calls per frame, shadows included | 357 | 150 |
| Triangles per frame, shadows included | 198,000 | 200,000 |
| Texture memory | 92 MB | 100 MB |
| Other GPU buffers seen (not the antialiased screen buffer) | 19 MB | keep flat |
| 2D canvases the textures were painted on | 81 canvases, 75 MB if all are kept | free after upload |
| Shadow map | 2048 x 2048, 16 MB, redrawn every frame | 1024 on mid Android |
| Drawing size | 780 x 1688 (ratio capped at 2) | 2 on iPhone, 1.5 on mid Android |

**Draw calls are the clearest problem.** Published advice varies a lot. Most guides say 50 to 100 calls on phones, and one says the CPU struggles at around 300 ([utsubo](https://www.utsubo.com/blog/threejs-best-practices-100-tips), [threejsresources](https://threejsresources.com/blog/why-is-my-three-js-scene-slow)) [search]. These are blogs, not standards. Merging still scenery and instancing repeated tiles, bulbs and cups would help most.

### Heat

- Safari drops to 30 fps for Low Power Mode, for "aggressive thermal mitigation" and when the page looks idle [[read]](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/platform/graphics/AnimationFrameRate.cpp). The page is not told why.
- Android says devices "can only maintain a high level of performance for a limited amount of time before being thermally throttled" [[read]](https://developer.android.com/games/optimize/adpf/thermal). Its thermal API is native only.
- A party game stays open for an hour, so sustained speed matters more than peak speed. [advice] Render at 60 fps only while something moves, 30 fps or less when the board is still, and stop when the page is hidden. The game already drops to about 30 fps after 8 quiet seconds.

### Memory

- **iPhone:** Apple publishes no limit for a web page. Developers report crashes anywhere from about 256 MB to 500 MB, depending on the phone ([guide](https://threejsresources.com/guides/mobile-performance)) [search]. Going over reloads the page or shows "A problem repeatedly occurred".
- **Resizing** the WebGL canvas over and over is reported to leak memory on iOS (same guide) [search]. The game resizes the canvas whenever the browser area changes size.
- **Android 17** has started enforcing per-app memory limits based on the phone's RAM, and kills apps that exceed them ([Google, August 2026](https://android-developers.googleblog.com/2026/08/app-broader-memory-limits.html)) [search]. Google says more makers will adopt this over the coming year, from 4 GB phones up.
- WebKit allows 16 live WebGL contexts per page [[read]](https://github.com/WebKit/WebKit/blob/main/Source/WebCore/html/canvas/WebGLRenderingContextBase.cpp). Sendy needs one. Dispose it properly on every remount.

## 2. Texture compression: is KTX2 relevant?

**Not for the textures painted in code.** KTX2 is a file format for images prepared in advance. three.js's `KTX2Loader` loads and converts those files and does not create them ([docs](https://threejs.org/docs/pages/KTX2Loader.html)) [search]. Compressing canvases on the phone would need a separate WebAssembly encoder, extra download and extra startup time.

It becomes relevant if you add photo textures or bake the painted ones at build time. iPhones and Android phones both support ASTC and ETC2 compressed textures in WebGL [[read]](https://github.com/mdn/browser-compat-data). ASTC 6x6 uses about 3.6 bits per pixel against 32 uncompressed, so roughly a ninth of the memory. Text and sharp edges can show artefacts, so keep cards and tiles uncompressed.

Cheaper wins for painted textures: smaller sizes where nobody can tell, freeing the source canvas after upload (then you must repaint after a context loss), and sharing textures.

## 3. Safe areas

- The app already sets `viewportFit: 'cover'` and uses `env(safe-area-inset-top/bottom)`. That is the right method and works on both platforms.
- Left and right insets are not used. That is fine in portrait and wrong if the phone is turned.
- **Capacitor 9 trap:** its System Bars plugin no longer injects the `--safe-area-inset-*` variables by default and relies on edge-to-edge being on. Its guide says to use the standard `env()` values, as Sendy does [[read]](https://github.com/ionic-team/capacitor-docs/blob/main/docs/main/updating/9-0.md).
- Keep the flick-to-roll area away from the bottom edge, where the system home gesture lives. [advice]

## 4. WebGL context loss on iOS

- iOS can take the graphics context away, most often after the app has been in the background. An iOS 17 bug did this on every switch and was reported fixed in Safari 17.1 ([forum](https://discourse.threejs.org/t/context-lost-when-backgrounding-safari-on-ios-17-developer-beta-8/55772)) [search]. A later report on iOS 18.7.2 had WebGL failing completely ([bug 301800](https://bugs.webkit.org/show_bug.cgi?id=301800)) [search].
- Safari 27 fixed some WebGL state not resetting after a context loss [[read]](https://developer.apple.com/documentation/safari-release-notes/safari-27-release-notes). I found nothing specific about iOS 27 backgrounding.
- three.js already calls `preventDefault()` and rebuilds its own state [read in `node_modules/three`]. It does not redraw anything you rendered once into a render target.
- What to do: on `webglcontextrestored`, rebuild the environment map and any one-time renders. If no restore arrives within a few seconds of the page being visible, save and reload. The game saves after each move, so a reload is cheap.
- Test with the `WEBGL_lose_context` extension, then on a real iPhone by switching apps for several minutes.

## 5. Installable web app or Capacitor?

| | Installed web app (PWA) | Capacitor 9 app |
|---|---|---|
| Store review | None | Both stores, and [likely rejection by Apple](../STORE_NOTES.md) |
| Install | iPhone: Share, then Add to Home Screen, by hand. Android: install prompt | Normal store install |
| iPhone vibration | Only on a direct tap, through a fragile trick | Full |
| Portrait lock on iPhone | No | Yes |
| Offline | Needs a service worker | Built in |
| Updates | Instant | New build and review for native changes |
| Cost | Hosting | Apple and Google accounts, a Mac |

iOS 26 opens every site added to the Home Screen as a web app by default ([MacRumors](https://www.macrumors.com/2025/06/18/safari-changes-on-ios-26/)) [search]. iPhones have no install prompt event [[read]](https://github.com/mdn/browser-compat-data), so you need a small "how to install" hint.

### Capacitor 9 requirements

Capacitor 9 is the current stable major. The latest is **9.2.1**, published 22 December 2026 [[read]](https://www.npmjs.com/package/@capacitor/core).

| Requirement | Value | Source |
|---|---|---|
| Node | 24 or newer | [upgrade guide](https://github.com/ionic-team/capacitor-docs/blob/main/docs/main/updating/9-0.md) and CLI package [read] |
| Xcode | 27 or newer | upgrade guide [read] |
| Minimum iOS | 16.0 | upgrade guide and project template [read] |
| Android Studio | 2026.1.4 or newer | upgrade guide [read] |
| Android minimum SDK | 26 (Android 8.0) | upgrade guide and template [read] |
| Android compile and target SDK | 37 (Android 17) | upgrade guide and template [read] |
| Android Gradle plugin / Gradle | 9.4.1 / 9.8.2 | upgrade guide and template [read] |

- This session runs Node 22 and the project allows 20.9, so Capacitor 9 needs a Node upgrade first.
- Xcode 27 satisfies Apple's rule that uploads use Xcode 26 or later [[read]](https://developer.apple.com/news/upcoming-requirements/). Target SDK 37 satisfies Google Play's minimum of 36 [[read]](https://developer.android.com/google/play/requirements/target-sdk).
- Point `webDir` at `out`. If the web page process dies on iOS, Capacitor reloads it. On Android its default handler does not, so a crash there can close the app [read in the packages].

## 6. iPhone vibration

- **`navigator.vibrate`:** not supported in Safari or in iPhone web views. Works in Chrome, Samsung Internet and Android web views after a tap [[read]](https://github.com/mdn/browser-compat-data).
- **The switch trick:** Safari 17.4 added `<input type="checkbox" switch>`, which gives a small tick when toggled. Libraries used to click a hidden one from code.
- **Status now:** WebKit closed the scripted version in May 2026 ([PR 65327](https://github.com/WebKit/WebKit/pull/65327)) [read], and libraries report it silent from iOS 26.5. The current WebKit code still requires a genuine tap [read].
- **What still works, according to library authors:** laying an invisible label or switch over a button so the finger really toggles it. You get one tick per tap, with no strength control, and nothing after a delay or from a timer ([tappt](https://github.com/mxerf/tappt)) [read]. I found no solid report on iOS 27.2, and Apple could close this too.
- For Sendy that could cover the Roll button. It cannot cover the die landing, cup hops or alarms, which are the moments that matter.
- **Capacitor Haptics 9.0.0** offers light, medium and heavy impacts, success, warning and error patterns, and selection ticks, from any code [read in the package]. This is the only dependable way to do it on iPhone.

## 7. Sharing, wake lock, orientation

| Feature | iPhone Safari | iPhone web view | Android Chrome | Android web view |
|---|---|---|---|---|
| Web Share | Yes, 12.2 | Yes | Yes | **No** |
| `canShare`, used to check files | Yes, 14 | Yes | Yes | **No** |
| Screen wake lock | Yes, 16.4 | Yes | Yes | Yes |
| Wake lock in an installed web app | **Only from 18.4** | n/a | Yes | n/a |
| `screen.orientation.lock` | **No** | **No** | Yes | **No** |
| Manifest `orientation` | **No** | n/a | Yes | n/a |

Source: [MDN browser data, 17 December 2026](https://github.com/mdn/browser-compat-data) [read].

- **Sharing a picture:** create the file before the tap, check `navigator.canShare({ files })`, then share directly from the tap. Offer a download as a fallback. In Capacitor use `@capacitor/share` with files saved in the cache folder.
- **Wake lock:** it is released whenever the page is hidden. The game already asks again on return. If the first request of a game fails, it does not try again during that game.
- **Orientation:** iPhone web apps cannot be locked, so show a "turn your phone back" screen in landscape. In Capacitor, set portrait in `Info.plist` and the Android manifest.
- On Android 17 tablets and foldables, orientation locks are ignored, **except for games** flagged with `android:appCategory="game"` [[read]](https://developer.android.com/about/versions/17/changes/ff-restrictions-ignored). Set that flag.

## 8. Working offline with the Next static export

- A static export is plain files, so a service worker works. There is currently no manifest, icon or service worker, and no `public/` folder.
- Simplest route [advice]: put `manifest.webmanifest`, icons and `sw.js` in `public/`. After `next build`, run a small script that lists every file in `out/` and writes that list, with a version, into `out/sw.js`. The game has no server data, so caching everything is enough.
- [Serwist](https://github.com/serwist/serwist) 9.6.0 is the maintained library. Its newer "configurator mode" builds the worker after Next finishes ([docs](https://serwist.pages.dev/docs/next/config)) [search]. I found no source confirming it with `output: 'export'`, so test it first.
- Next cannot set response headers in a static export [[read]](https://github.com/vercel/next.js/blob/v16.5.3/docs/01-app/02-guides/static-exports.mdx). Make your host serve `sw.js` with `Cache-Control: no-cache`, or players can be stuck on an old version.
- Do not take over with a new version in the middle of a game. Wait for the lobby.
- **Storage:** Safari can delete a site's saved data after 7 days of use without a visit. Home Screen apps keep their own count ([WebKit bug 237350](https://bugs.webkit.org/show_bug.cgi?id=237350)) [search]. Treat saved games as nice to have.
- In Capacitor, do not register the service worker. The files are already in the app.

## 9. Sound on iOS

- Audio starts only after a tap. The game does this correctly.
- **The mute switch silences the game**, because iOS treats Web Audio as background sound. Setting `navigator.audioSession.type = 'playback'` is the reported fix ([bug 237322](https://bugs.webkit.org/show_bug.cgi?id=237322)) [search]. It exists from iOS 16.4 [read]. The catch is that it can stop the group's music. For a party game I would leave the default and perhaps show a "phone is on silent" hint. [advice]
- **Interruptions:** iOS has an extra `interrupted` state for calls and screen lock. `sound.unlock()` only resumes from `suspended`, so sound could stay off after a call. Resume whenever the state is not `running`, on the next tap.
- Several WebKit bugs describe `resume()` failing after an interruption ([291892](https://bugs.webkit.org/show_bug.cgi?id=291892), [273511](https://bugs.webkit.org/show_bug.cgi?id=273511)) [search]. If it does not work, close the audio context and make a new one.
- **In the background, page code stops.** The 10 and 60 minute timers will not ring while the phone is locked. They use real clock time, so they are correct on return. Ringing on time needs local notifications in a Capacitor app.

## Recommendation

**Ship it as an installable web app first, and keep it ready for Capacitor.** It costs little, works offline, and needs nobody's approval. That matters because Apple's current rules name drinking games as unwanted (see [STORE_NOTES.md](../STORE_NOTES.md)).

Suggested order:

1. Fix the Low Power Mode blur. Judge speed by how long the work takes, or accept a steady 30 fps, and let the resolution recover.
2. Rebuild the environment map after a context loss.
3. Bring draw calls down from 357 to under 150, then test for 30 minutes on a real iPhone and a mid-range Android.
4. Add the manifest, icons, service worker, install hint and landscape screen.
5. Put vibration, sharing, wake lock and orientation behind one small platform file, so Capacitor can slot in later.
6. Try Capacitor on Android first if you want a store listing. Build for Apple only if you accept that rejection is likely.

## Gotchas

1. 30 fps on an iPhone does not mean a slow phone. It may be Low Power Mode.
2. Three.js reports "Context Restored" even though the lighting is gone.
3. Many vibration libraries still advertise iPhone support that stopped in iOS 26.5.
4. Android web views have no Web Share, so sharing that works in Chrome fails inside Capacitor without the plugin.
5. Wake lock in an installed iPhone web app needs iOS 18.4.
6. Installed web apps on iPhone ignore the manifest's portrait setting.
7. Tilt needs a permission request from a tap on iPhone. MDN lists the same call in Chrome for Android from version 152.
8. Capacitor 9 needs Node 24 and Xcode 27, so you need a recent Mac.
9. Capacitor 9 changed safe-area handling, and older tutorials are wrong.
10. Set Android's game category or tablets may ignore the portrait lock.
11. A cached `sw.js` can trap players on an old version.
12. The silent switch mutes the game, and players will report it as a bug.
13. Timers do not ring while the phone is locked.
14. Desktop phone emulation shows none of the heat, memory, mute switch or Low Power Mode problems.
