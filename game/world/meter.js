// Watches real frame times and keeps the game smooth: a little less resolution first, then the next quality
// level down. When the phone has kept up for a while it carefully takes one step back up.
//
// The hard part is telling a slow phone from a slow display. An iPhone in Low Power Mode shows a frame every
// 33 ms although it is idle; a phone that needs 18 ms for a picture does the same, because it just misses every
// second refresh. Fewer pixels often change nothing you can measure in either case. So the meter asks directly:
// for about a dozen frames it draws nothing at all (`world.rest`), while nobody is moving. If frames now come
// faster, our picture was the limit. If not, the display is, and the picture is left alone.
import { ORDER, TIERS, offersUltra, remember } from './tiers.js';

const SMOOTH = 18.3, SETTLE = 12, REST = 10, FIRST_UP = 10, NEXT_UP = 15, BACK_UP = 120, LONGEST = 1200;
export function createMeter(world, prefs = {}, _save) {
  const gaps = new Float64Array(60); let n = 0, sum = 0, work = 0, skip = SETTLE, long = 0;
  let cap = 0, again = 0, wait = 90, ours = false, bad = 0, probe = null, trial = null, stuck = 0, steps = null, eager = false, good = 0, need = FIRST_UP, fails = 0; const past = []; // `past`: what the picture was before each step down
  const note = (why) => { m.log.push([why, world.tier, Math.round(world.ratio * 100) / 100]); if (m.log.length > 40) m.log.shift(); };
  const clear = (k = SETTLE) => { n = 0; sum = work = 0; skip = k; };
  const apply = (tier, ratio) => { if (tier !== world.tier) world.setTier(tier); if (Math.abs(world.ratio - ratio) > 0.01) world.setRatio(ratio); clear(); bad = good = 0; };
  const floor = () => (world.tier === 'low' ? 1 : 1.35);
  function down(why, mean) {
    const i = ORDER.indexOf(world.tier), was = [world.tier, world.ratio]; if (mean > 120 && i > 0) apply('low', TIERS.low.ratio);
    else if (world.ratio > floor() + 0.05 && !(mean > 45 && i > 0)) apply(world.tier, Math.max(floor(), world.ratio - 0.25)); else if (i > 0) apply(ORDER[i - 1], TIERS[ORDER[i - 1]].ratio); else return false;
    past.push(was); need = BACK_UP * 2 ** Math.min(fails, 3); remember(world.tier); note(why); return true;
  }
  // A known answer: `rate` is how fast frames come when nothing is drawn.
  function told(mean, rate, ms) {
    if (rate > 20) { cap = rate; again = wait; wait = Math.min(LONGEST, wait * 2); } if (rate > 20 ? mean < rate + 3 : rate > mean * 0.94) { ours = false; if (ms > mean * 0.6) { stuck = ms; note('our own script is slow'); } else { cap ||= mean; note('display is capped'); } return; }
    ours = true; if (ms > mean * 0.6) steps = { mean, ms, n: 0, from: past.length }; down('the picture is slow', mean);
  }
  function ask(mean, ms) {
    probe = { mean, ms, tier: world.tier, ratio: world.ratio, rest: typeof world.rest === 'function' }; bad = 0;
    // Without a way to rest, the cheapest picture there is stands in for it.
    if (probe.rest) { world.rest(true); clear(3); } else apply('low', 1);
  }
  function judge(mean, p90, ms, secs, calm) {
    const gpu = world.gpuMs, slow = mean > SMOOTH || p90 > 40, busy = ms > mean * 0.6 && !(gpu > ms); if (cap && mean < cap - 6) cap = 0; if (stuck && (ms < stuck * 0.6 || !slow)) stuck = 0;
    if (cap && (again -= secs) <= 0 && !probe) { again = 1e9; if (slow && calm) { ask(mean, ms); return; } again = 5; }
    if (trial) { if (slow && !(cap && Math.abs(mean - cap) < 3)) { const q = trial; trial = null; if (q.up) past.push(q.up); apply(q.tier, q.ratio); fails++; need = BACK_UP * 2 * 2 ** Math.min(fails, 3); remember(world.tier); note('too much, back down'); return; } if (++trial.ok > 5) { trial = null; need = NEXT_UP; good = 0; remember(world.tier); note('kept'); } return; }
    if (slow && !(cap && Math.abs(mean - cap) < 3) && !stuck) {
      good = 0; if (!ours && ++bad < 2) return;
      // Two steps that bring nothing mean the work is not in the picture: put it back and leave it.
      if (steps) { if (ms < steps.ms * 0.94 || mean < steps.mean * 0.92) steps = { mean, ms, n: 0, from: past.length }; else if (++steps.n >= 2) { const q = past[steps.from - 1] || past[0]; past.length = Math.max(0, steps.from - 1); steps = null; ours = false; if (q) apply(...q); stuck = ms; remember(world.tier); note('our own script is slow'); return; } }
      if (ours) { down('still slow', mean); return; }
      if (!busy && gpu > 0 && gpu < 9) { cap = mean; again = wait; bad = 0; note('display is capped'); return; }       // A chip that needs all of the frame is slow, but the display may be held at 30 as well, and then going down until 60 is
      // reached would never end. So one step is taken at once, and the question is asked before a second.
      if (gpu > mean * 0.8 && !cap && !eager) { eager = true; down('the chip is slow', mean); return; }
      if (busy && typeof world.rest !== 'function') { steps ||= { mean, ms, n: 0, from: past.length + 1 }; down('work is slow', mean); return; }
      if (calm) ask(mean, ms); return;
    }
    bad = 0; if (slow) { good = 0; return; } ours = eager = false; steps = null; if (cap || p90 > 24 || ms > 8) return; good += secs; if (good < need) return;
    // Room to spare: first back the way we came, then one level above the guess. Ultra only when the chip timer proves it.
    const i = ORDER.indexOf(world.tier), up = past.length ? past[past.length - 1] : i < 2 || (i === 2 && gpu > 0 && gpu < 5 && offersUltra()) ? [ORDER[i + 1], TIERS[ORDER[i + 1]].ratio] : null; if (!up || gpu > (past.length ? 12 : 7)) return;
    trial = { tier: world.tier, ratio: world.ratio, ok: 0, up: past.pop() }; apply(...up); note('room to spare');
  }
  const m = { fps: 0, work: 0, log: [], get capped() { return cap > 0; }, get asking() { return !!probe; },
    // Stops a question that is under way, because something starts to move.
    cancel() { if (probe?.rest) { world.rest(false); probe = null; clear(); } },
    // gap: time since the last frame, ms: time our own code took in it, calm: nothing is moving that would be seen to stop.
    frame(gap, ms, calm = true) {
      if (gap > 2000 || (gap > 250 && ++long < 3)) { m.cancel(); clear(); return; } if (gap <= 250) long = 0; if (skip > 0) { skip--; return; }
      gaps[n++] = gap; sum += gap; work += ms; if (n < (probe?.rest ? REST : 60) && !(sum > 1000 && n >= 4 && !probe?.rest)) return;
      const s = gaps.slice(0, n).sort(), odd = n > 20 ? 2 : 0; let t = 0; for (let i = 0; i < n - odd; i++) t += s[i]; const mean = t / (n - odd), p90 = s[Math.floor(n * 0.9)], mid = s[n >> 1], avg = work / n, secs = sum / 1000; n = 0; sum = work = 0;
      if (probe) { const q = probe; probe = null; if (q.rest) { world.rest(false); clear(); } else { const f = past.length; apply(q.tier, q.ratio); past.length = f; } if (!prefs.tier) told(q.mean, mid, q.ms); return; }
      m.fps = 1000 / mean; m.work = avg; if (prefs.tier) { trial = null; return; } judge(mean, p90, avg, secs, calm);
    } };
  return m;
}
