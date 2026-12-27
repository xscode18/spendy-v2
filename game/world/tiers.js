// Four quality levels. The first guess comes from the device; main.js then adjusts it from measured frame times.
export const TIERS = {
  ultra: { name: 'Ultra', ratio: 2.5, post: true, msaa: 4, levels: 6, ao: true, dof: true, taps: 16, soft: true, shadow: 3072, seg: 52, leaves: 900, sparks: 1100, confetti: 420, motes: 90, fx: 1 },
  high: { name: 'High', ratio: 2, post: true, msaa: 4, levels: 5, ao: true, dof: true, taps: 11, soft: true, shadow: 2048, seg: 40, leaves: 640, sparks: 900, confetti: 320, motes: 70, fx: 1 },
  medium: { name: 'Medium', ratio: 1.75, post: true, msaa: 2, levels: 4, ao: false, dof: false, taps: 5, soft: false, shadow: 2048, seg: 36, leaves: 420, sparks: 600, confetti: 200, motes: 40, fx: 0.6 },
  low: { name: 'Low', ratio: 1.25, post: false, taps: 3, soft: false, shadow: 1024, seg: 30, leaves: 260, sparks: 380, confetti: 120, motes: 0, fx: 0.4 },
};
export function guessTier(renderer) {
  const gl = renderer.getContext(), e = gl.getExtension('WEBGL_debug_renderer_info'), g = e ? String(gl.getParameter(e.UNMASKED_RENDERER_WEBGL)) : '', mem = navigator.deviceMemory || 4, cores = navigator.hardwareConcurrency || 4;
  if (/swiftshader|llvmpipe|software/i.test(g)) return 'low'; const a = g.match(/Adreno \(TM\) (\d+)/), m = g.match(/Mali-G(\d+)/);
  if (a) return +a[1] >= 730 ? 'high' : +a[1] >= 618 ? 'medium' : 'low'; if (m) return +m[1] >= 710 || +m[1] === 78 ? 'high' : +m[1] >= 68 ? 'medium' : 'low'; if (/Apple/.test(g)) return cores >= 6 || /Mac/.test(navigator.platform) ? 'high' : 'medium'; return mem >= 8 ? 'high' : 'medium';
}
