// Only runs inside the iPhone and Android apps. Importing a plugin puts it on window.Capacitor.Plugins, which is
// where the game looks for Haptics, Share and Filesystem.
type Cap = { isNativePlatform?: () => boolean; getPlatform?: () => string };
const cap = () => (typeof window === 'undefined' ? undefined : (window as unknown as { Capacitor?: Cap }).Capacitor);
export const native = () => !!cap()?.isNativePlatform?.();

export async function prepareNative() {
  document.documentElement.classList.add('native');
  const { KeepAwake, StatusBar, Style, SplashScreen, App } = await import('./plugins');
  // The loading screen in the page looks like the native one, so swap as soon as it has been drawn.
  requestAnimationFrame(() => requestAnimationFrame(() => { SplashScreen.hide({ fadeOutDuration: 150 }).catch(() => {}); }));
  StatusBar.setStyle({ style: Style.Dark }).catch(() => {});
  // The game asks the browser to keep the screen on during play. Here that request goes to the phone itself.
  const request = async () => { await KeepAwake.keepAwake(); return { released: false, release: () => KeepAwake.allowSleep() }; };
  try { Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } }); } catch { /* keep the browser's own */ }
  // Android's back button closes whatever is open, then puts the app away. The game stays where it was.
  if (cap()?.getPlatform?.() === 'android') {
    App.addListener('backButton', () => {
      const open = document.querySelector('.s-sheet, .s-photo');
      if (open) (open.contains(document.activeElement) ? document.activeElement! : open).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      else App.minimizeApp().catch(() => {});
    }).catch(() => {});
  }
}
