// Four quality levels. The first guess comes from the device; meter.js then adjusts it from measured frame times.
//   ratio   pixels per CSS pixel      msaa    samples in the HDR target     levels  bloom sizes
//   taps    shadow samples on edges   soft    shadows widen with distance   shadow  shadow map size
//   near    pixels a cup needs before it is drawn in full detail (150 if not given)
//   lite    fewer sides on everything, no shadows from small things, lighter models
//   scan    largest scanned texture   props   largest model texture         the rest are object counts
export const TIERS = {
  ultra: { name: 'Ultra', ratio: 2.25, post: true, msaa: 4, levels: 6, ao: true, dof: true, taps: 22, soft: true, shadow: 2048, scan: 2048, props: 1024, aniso: 12, seg: 52, leaves: 900, sparks: 1100, confetti: 420, motes: 90, fx: 1 },
  high: { name: 'High', ratio: 2, post: true, msaa: 2, levels: 5, ao: true, dof: true, taps: 16, soft: true, shadow: 1536, scan: 1024, props: 512, aniso: 8, seg: 40, leaves: 640, sparks: 900, confetti: 320, motes: 70, fx: 1 },
  medium: { name: 'Medium', ratio: 1.75, post: true, msaa: 2, levels: 4, ao: false, dof: false, taps: 9, soft: false, shadow: 1536, scan: 768, props: 512, aniso: 4, seg: 36, leaves: 420, sparks: 600, confetti: 200, motes: 40, fx: 0.6 },
  low: { name: 'Low', ratio: 1.25, post: false, msaa: 2, levels: 0, ao: false, dof: false, taps: 5, soft: false, shadow: 1024, scan: 512, props: 256, lite: true, near: 200, aniso: 4, seg: 30, leaves: 260, sparks: 380, confetti: 120, motes: 0, fx: 0.4 },
};
export const ORDER = ['low', 'medium', 'high', 'ultra'];
const KEY = 'sendy_auto', WEEK = 6048e5;
// What the meter settled on last time is a better guess than any table. It expires, so one hot evening
// does not hold a phone back for good.
export function recall() { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && TIERS[v.tier] && Date.now() - v.at < WEEK ? v.tier : null; } catch { return null; } }
export function remember(tier) { try { localStorage.setItem(KEY, JSON.stringify({ tier, at: Date.now() })); } catch {} }
// Safari says '4 cores' on every iPhone and only ever calls the chip 'Apple GPU', so the screen has to tell them
// apart. These sizes stopped with the A13 or earlier (or are the small SE); every other one is an A14 or newer.
const OLDER = new Set(['320x568', '375x667', '414x736', '375x812', '414x896']);
export function rate(gpu, { mem = 4, cores = 4, mac = false, iphone = '' } = {}) {
  if (/swiftshader|llvmpipe|software/i.test(gpu)) return 'low';
  const a = gpu.match(/Adreno \(TM\) (\d+)/), m = gpu.match(/Mali-G(\d+)/), im = /Immortalis/.test(gpu), x = gpu.match(/Xclipse (\d+)/);
  if (a) return +a[1] >= 730 ? 'high' : +a[1] >= 618 ? 'medium' : 'low'; if (im) return 'high'; if (m) return +m[1] >= 710 || +m[1] === 78 ? 'high' : +m[1] >= 610 || (+m[1] >= 68 && +m[1] < 100) ? 'medium' : 'low';
  if (x) return +x[1] >= 900 ? 'high' : 'medium'; if (/PowerVR/.test(gpu)) return 'low'; if (/Apple/.test(gpu)) return cores >= 6 || mac || (iphone && !OLDER.has(iphone)) ? 'high' : 'medium'; return mem >= 8 ? 'high' : 'medium';
}
// Ultra needs about 50 MB more graphics memory than High, so it is only offered where there is plenty: never on a phone whose
// chip would not start on High, nor on one that says it has less than 8 GB.
export function offersUltra() { try { return (navigator.deviceMemory || 8) >= 8 && chip() === 'high'; } catch { return false; } }
export const guessTier = () => recall() || chip();
// Asks a throwaway context which graphics chip this is, before the real one is created.
let known = null;
function chip() {
  if (known) return known; let gpu = ''; try { const gl = document.createElement('canvas').getContext('webgl2'), e = gl.getExtension('WEBGL_debug_renderer_info'); gpu = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch {}
  return known = rate(gpu, { mem: navigator.deviceMemory || 4, cores: navigator.hardwareConcurrency || 4, mac: /Mac/.test(navigator.platform), iphone: /iPhone/.test(navigator.userAgent || '') && typeof screen !== 'undefined' ? `${Math.min(screen.width, screen.height)}x${Math.max(screen.width, screen.height)}` : '' });
}
