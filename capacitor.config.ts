import type { CapacitorConfig } from '@capacitor/cli';

// The phone apps show the finished website from out/, packed inside the app. Nothing is loaded from the internet.
const config: CapacitorConfig = {
  appId: 'app.sendy.party', // Must be yours and final before the first store upload. See docs/BUILD.md.
  appName: 'Sendy',
  webDir: 'out',
  backgroundColor: '#122257',
  loggingBehavior: 'debug',
  ios: { contentInset: 'never', scrollEnabled: false, allowsLinkPreview: false, preferredContentMode: 'mobile' },
  android: { minWebViewVersion: 111 },
  plugins: {
    // The page takes over as soon as its own loading screen is drawn (app/native.ts). Four seconds is the safety net.
    SplashScreen: { launchShowDuration: 4000, launchAutoHide: true, launchFadeOutDuration: 150, backgroundColor: '#122257', androidScaleType: 'CENTER_CROP', showSpinner: false },
    // Light text over the game, which draws behind the bar and keeps clear of it with safe-area insets.
    StatusBar: { style: 'DARK', overlaysWebView: true },
  },
};
export default config;
