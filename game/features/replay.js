// Plays the winning move again in slow motion. It only moves things on screen: the game's state is never touched.
import { path } from '../board.js';
import { V, rng, clamp, lerp, smooth } from '../world/common.js';

// The throw is simulated in full before the die leaves the hand, so the same random numbers give the same throw.
// The number rolled is decided earlier, by the browser's secure generator, and is not affected by this.
export function seeded(seed, f) { const real = Math.random; Math.random = rng(seed); try { return f(); } finally { Math.random = real; } }

// Puts a cup on a tile at once, including where it believes it is heading.
export const seat = (world, id, tile) => (world.crew?.place || world.moveTo)(id, tile);

export function createReplay({ world, clock, ui, layout }) {
  let stop = null; const F = { p: V(), t: V() }, at = V(), cup = (id) => world.cups?.get?.(id);
  function place(id, tile, stand = null) {
    seat(world, id, tile); const c = cup(id); if (!c) return; c.stand = stand; c.sq = c.sv = c.wx = c.wz = c.wvx = c.wvz = 0; const [p, s] = world.crew.goal(c); c.root.position.copy(p); c.root.scale.setScalar(s); c.root.rotation.set(0, 0, 0); c.pivot.rotation.set(0, 0, 0); c.lp.copy(p); c.pv.set(0, 0, 0);
  }
  // Puts the win scene back the way celebrate() left it.
  function restore(players, winner) {
    clock.clear(); world.halt(); world.cam?.setFree?.(null); world.mark(-1); world.target(-1); world.tag(null); world.progress(players); const top = world.hero?.podium?.() || null;
    for (const p of players) place(p.id, p.pos, p === winner ? top : null); world.crew?.crowd?.(winner.id, true);
    for (const p of players) { const c = cup(p.id); if (c) { c.party = p !== winner; c.tagOn = p === winner ? 1 : 0; } }
    world.fx?.party?.(1e9); world.fx?.show?.(1); if (top && world.fx?.spot) { world.fx.spot(top, 1, 0.8); world.sky?.dim?.(0.72); } layout(); world.look('win', winner.id, 0.9); world.snap(); clock.rate = 1; ui.cinema?.(false);
  }
  async function script(last, players, winner, calm) {
    const steps = path(last.from, last.n), free = !calm && world.cam?.setFree, die = world.die?.group?.position, me = cup(last.id); let shot = 'die', t0 = 0, now = 0, turn = -0.5, jump = false;
    world.halt(); world.calmDown(); world.setSafe(64, 72); for (const p of players) place(p.id, p === winner ? last.from : p.pos); world.progress(players.map((p) => (p === winner ? { ...p, pos: last.from } : p))); world.mark(last.from); world.tag(null); if (me) me.tagP = 0;
    if (free && die && me) {
      F.p.set(1.9, 1.7, 11.4); F.t.set(0, 2.4, 5); world.look('dice', null, 0.3); world.cam.setFree(F); world.snap();
      // One long-running job steers the camera. It ends when the clock is cleared.
      clock.tween(1e4, (_, k) => {
        const was = now; now = k * 1e4; const s = now - t0; if (shot !== 'die' && shot !== 'result') turn += (now - was) * 0.42;
        // A phone held upright sees a narrow slice, so every shot keeps its distance and stays centred.
        if (shot === 'die') { at.set(clamp(die.x, -2.6, 2.6) * 0.94, Math.max(0.5, die.y * 0.82), clamp(die.z, 1.6, 5.6)); F.t.lerp(at, 0.3); F.p.set(at.x * 0.5 + 1.9 - s * 0.7, 1.7 + s * 0.45, 11.4 - s * 0.7); }
        else if (shot === 'result') { F.t.lerp(at.set(die.x, die.y + 0.45, die.z), 0.25); F.p.set(die.x * 0.9 + 0.5 - s * 0.3, die.y + 4.7, die.z + 6.3 - s * 0.3); }
        else { const c = me.root.position, z = shot === 'last' ? smooth(0, 0.7, s) : 0, a = Math.min(turn, 0.5), d = lerp(6.9, 5.5, z); at.set(c.x, c.y + 0.6, c.z); F.t.copy(at); F.p.set(c.x * 0.86 + Math.sin(a) * d, c.y + lerp(2.5, 1.25, z), c.z + Math.cos(a) * d); }
        if (jump) { jump = false; world.snap(); }
      });
    } else { world.look('dice', null, 0.3); world.snap(); }
    const cut = (s, hard) => { shot = s; t0 = now; jump = !!hard; }; clock.rate = calm ? 0.7 : 0.45; await clock.wait(0.12);
    const thrown = seeded(last.seed, () => world.roll(last.n, last.aim)); if (free) { while (!world.dieSettled) await clock.wait(0.05); cut('result'); } await thrown;
    world.clearDie(); world.mark(-1); world.target(steps[steps.length - 1]); world.look('cup', last.id, free ? 0.13 : 0.34); cut('hop', free); await clock.wait(0.16);
    for (let i = 0; i < steps.length; i++) { const end = i === steps.length - 1; if (end) { if (free) world.look('close', last.id, 0.14); cut('last'); clock.rate = calm ? 0.6 : 0.24; } await world.hop(last.id, steps[i], i, { last: end }); }
    world.target(-1); world.glow(steps[steps.length - 1], 1); if (me) { world.fx?.puff?.(me.root.position, 40, '#ffd36a', 5, 0.45, 2); world.fx?.party?.(2); } clock.rate = calm ? 0.8 : 0.4; await clock.wait(0.5);
  }
  return {
    get on() { return !!stop; }, stage: restore, skip() { stop?.(); },
    async play(last, players, winner, calm) {
      if (stop) return; const ended = new Promise((r) => { stop = r; }); let cancelled = false; this.cancel = () => { cancelled = true; stop?.(); }; ui.cinema?.(true);
      try { await Promise.race([script(last, players, winner, calm), ended]); } finally { stop = null; if (!cancelled) restore(players, winner); else { world.cam?.setFree?.(null); ui.cinema?.(false); } }
      return !cancelled;
    }, cancel() {},
  };
}
