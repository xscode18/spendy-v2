// Watches real frame times and keeps the game smooth: first a little less resolution, then the next
// quality level down. If a phone turns out to be faster than guessed, it moves up one level, once.
//
// The hard part is a display that is itself capped, such as an iPhone in Low Power Mode: every frame takes
// 33 ms although the phone is idle. From the outside that looks the same as a phone too slow for 60. So a
// steady slow rate with little work is never blamed on quality straight away: the meter lowers the
// resolution for a moment, and if the rate does not change the display is the limit, and it is put back.
import { ORDER, TIERS, remember } from './tiers.js';

const N = 60, SETTLE = 12;
export function createMeter(world, prefs = {}, _save) {
  const gaps = new Float64Array(N), sorted = new Float64Array(N); let n = 0, skip = SETTLE, work = 0, bad = 0, good = 0, cap = 0, probe = null, lowered = false, raised = false, trial = null;
  const note = (why) => { m.log.push([why, world.tier, Math.round(world.ratio * 100) / 100]); if (m.log.length > 40) m.log.shift(); };
  const apply = (tier, ratio) => { if (tier !== world.tier) world.setTier(tier); if (Math.abs(world.ratio - ratio) > 0.01) world.setRatio(ratio); skip = SETTLE; bad = good = 0; };
  const floor = () => (world.tier === 'low' ? 1 : 1.35);
  function down(why) {
    if (world.ratio > floor() + 0.05) apply(world.tier, Math.max(floor(), world.ratio - 0.25)); else { const i = ORDER.indexOf(world.tier); if (i <= 0) return; apply(ORDER[i - 1], TIERS[ORDER[i - 1]].ratio); }
    lowered = true; remember(world.tier); note(why);
  }
  function judge(mid, p90, ms) {
    const steady = p90 - sorted[6] < mid * 0.22, gpu = world.gpuMs, busy = ms > mid * 0.6 || gpu > mid * 0.8;
    // The answer to an earlier question: did fewer pixels help?
    if (probe) { const q = probe; probe = null; if (mid > q.mid * 0.88) { cap = mid; apply(q.tier, q.ratio); note('display is capped'); } else { lowered = true; remember(world.tier); note('fewer pixels helped'); } return; }
    if (trial) { if (mid > 20.5 && !(cap && Math.abs(mid - cap) < 3)) { const q = trial; trial = null; apply(q.tier, q.ratio); lowered = true; remember(world.tier); note('too much, back down'); return; } if (++trial.ok > 5) { trial = null; remember(world.tier); note('kept'); } }
    const slow = mid > 20.5 || (mid > 17.5 && p90 > 34), capped = slow && cap && Math.abs(mid - cap) < 3 && !busy;
    if (cap && mid < cap - 6) cap = 0;
    if (slow && !capped) {
      good = 0; if (++bad < 2) return; if (steady && !busy) {
        // A chip timer settles it without touching the picture.
        if (gpu > 0 && gpu < mid * 0.55) { cap = mid; bad = 0; note('display is capped'); return; }
        probe = { mid, tier: world.tier, ratio: world.ratio }; const lo = Math.max(1, world.ratio * 0.72); if (lo < world.ratio - 0.05) { apply(world.tier, lo); return; } probe = null;
      }
      down(busy ? 'work is slow' : 'frames are slow'); return;
    }
    bad = 0; if (slow || lowered || raised || cap) return; good++; const i = ORDER.indexOf(world.tier), room = ms < 5 && (gpu > 0 ? gpu < 7 : ms < 3.5);
    // About ten calm seconds with room to spare. Ultra is only entered when the chip timer proves it.
    if (room && good >= 10 && i < 2 + (gpu > 0 && gpu < 5 ? 1 : 0)) { raised = true; trial = { tier: world.tier, ratio: world.ratio, ok: 0 }; apply(ORDER[i + 1], TIERS[ORDER[i + 1]].ratio); note('room to spare'); }
  }
  const m = { fps: 0, work: 0, log: [], get capped() { return cap > 0; },
    // gap: time since the last frame, ms: time our own code took in it.
    frame(gap, ms) {
      if (gap > 250) { n = 0; work = 0; skip = SETTLE; return; } if (skip > 0) { skip--; return; }
      gaps[n] = gap; work += ms; if (++n < N) return; sorted.set(gaps); sorted.sort(); const mid = sorted[N >> 1], p90 = sorted[Math.floor(N * 0.9)], avg = work / N; n = 0; work = 0; m.fps = 1000 / mid; m.work = avg; if (prefs.tier) { probe = trial = null; return; } judge(mid, p90, avg);
    } };
  return m;
}
