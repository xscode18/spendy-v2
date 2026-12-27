// Watches real frame times and steps resolution, then tier, down when the device cannot keep up.
export function createMeter(world, prefs, save) {
  let n = 0, work = 0, gaps = [], bad = 0, good = 0; const ORDER = ['low', 'medium', 'high', 'ultra'];
  const m = { fps: 0, work: 0, log: [],
    frame(gap, ms) {
      gaps.push(gap); work += ms; if (++n < 60) return; gaps.sort((a, b) => a - b); const mid = gaps[30], p90 = gaps[54], avg = work / n; m.fps = 1000 / mid; m.work = avg; gaps = []; n = 0; work = 0;
      // A steady 30 with little work per frame is a capped display, not a slow phone.
      const capped = mid > 31 && mid < 35.5 && p90 < 37 && avg < 12, slow = !capped && mid > 21.5; bad = slow ? bad + 1 : 0; good = !slow ? good + 1 : 0; if (bad < 2 || prefs.tier) return; bad = 0;
      const floor = world.tier === 'low' ? 1 : 1.35; if (world.ratio > floor + 0.05) world.setRatio(Math.max(floor, world.ratio - 0.3)); else { const i = ORDER.indexOf(world.tier); if (i > 0) world.setTier(ORDER[i - 1]); } m.log.push([world.tier, world.ratio]); } };
  return m;
}
