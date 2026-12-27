// Every buzz in the game, for Android browsers (milliseconds on, off, on...) and for the native app
// (Capacitor Haptics). They are told apart by rhythm, not only by strength.
export const PATTERNS = { tap: 8, turn: [8, 60, 12], hop: 10, hard: 16, land: 18, card: 12, result: 20, six: [15, 50, 15, 50, 30], one: 30, boost: 25, back: [25, 50, 15], swap: [15, 60, 20], cheers: [15, 50, 25], can: [20, 60, 50], bounce: [20, 50, 12], win: [30, 60, 30, 60, 90], alarm: [80, 60, 80], heart: [12, 110, 18] };
// Native steps: [delay ms, L | M | H for an impact, S W E for success, warning, error, T for a selection tick].
export const NATIVE = { tap: [[0, 'L']], turn: [[0, 'L'], [70, 'M']], hop: [[0, 'L']], hard: [[0, 'H']], land: [[0, 'M']], card: [[0, 'L']], result: [[0, 'M']], six: [[0, 'M'], [90, 'S']], one: [[0, 'M'], [140, 'L']], boost: [[0, 'H'], [90, 'M']], back: [[0, 'M'], [80, 'W']], swap: [[0, 'M'], [60, 'M']], cheers: [[0, 'M'], [60, 'L']], can: [[0, 'H'], [80, 'M'], [170, 'M']], bounce: [[0, 'M'], [70, 'W']], win: [[0, 'H'], [150, 'S'], [420, 'H']], alarm: [[0, 'W'], [420, 'W'], [840, 'W']], heart: [[0, 'L'], [120, 'M']] };
const STYLE = { L: 'LIGHT', M: 'MEDIUM', H: 'HEAVY' }, NOTE = { S: 'SUCCESS', W: 'WARNING', E: 'ERROR' };

// A web phone motor has no volume, so a weaker setting means shorter pulses with the same rhythm.
export function scaled(p, level) {
  if (!(level > 0)) return null; const k = 0.4 + 0.75 * Math.min(1, level), on = (v) => Math.max(5, Math.round(v * k));
  return Array.isArray(p) ? p.map((v, i) => (i % 2 ? v : on(v))) : on(p);
}
// On native, a weaker setting steps every impact down one weight and a strong one steps it up.
export function weight(s, level) { const l = 'LMH', i = l.indexOf(s); if (i < 0) return level < 0.35 ? 'T' : s; const j = i + (level < 0.35 ? -1 : level > 0.95 ? 1 : 0); return j < 0 ? 'T' : l[Math.min(2, j)]; }
const quiet = (p) => p?.catch?.(() => {});
export function createHaptics() {
  let level = 0.8, last = -1e9;
  function native(H, name, p) {
    const steps = NATIVE[name] || (Array.isArray(p) ? p : [p]).reduce((o, v, i, a) => { if (i % 2 === 0) o.push([a.slice(0, i).reduce((x, y) => x + y, 0), v > 40 ? 'H' : v > 14 ? 'M' : 'L']); return o; }, []);
    for (const [t, s] of steps) { const w = weight(s, level), go = () => { try { quiet(w === 'T' ? H.selectionChanged?.() : STYLE[w] ? H.impact({ style: STYLE[w] }) : H.notification({ type: NOTE[w] })); } catch { /* the plugin may be missing a call */ } }; if (t) setTimeout(go, t); else go(); }
  }
  return {
    get level() { return level; }, set level(v) { level = v === true ? 0.8 : v === false ? 0 : Math.min(1, Math.max(0, +v || 0)); },
    buzz(name) {
      if (!(level > 0) || typeof window === 'undefined') return false; const p = PATTERNS[name] ?? name; if (typeof p !== 'number' && !Array.isArray(p)) return false;
      const H = window.Capacitor?.Plugins?.Haptics, now = typeof performance === 'undefined' ? 0 : performance.now(), small = !Array.isArray(p) && p < 14;
      if (small && now - last < 28) return false; last = now; if (H) { native(H, name, p); return true; }
      // Browsers print a warning when a page buzzes before it was ever touched.
      const nav = typeof navigator === 'undefined' ? null : navigator; if (!nav?.vibrate || nav.userActivation?.hasBeenActive === false) return false;
      try { return nav.vibrate(scaled(p, level)); } catch { return false; }
    },
  };
}
