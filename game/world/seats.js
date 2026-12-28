// Who stands where when cups share a tile. Nobody stands so far back that a lip covers the word on the tile behind. Every cup on the board has the same size; it only depends on how many are
// playing. Whoever's turn it is always gets the marked spot, alone. The others stand in an arc along the back edge, half
// on the tread and a little to the right, lip beside lip, so the number and the word stay clear. More than fit side by side are nested in piles,
// like spare cups on a counter, with a small count beside them. A cup keeps its pile until it leaves, so the others only
// move when they have to.
import * as THREE from 'three';
import * as T from '../textures.js';
import { WIN } from '../board.js';
import { V, tilePos } from './common.js';

// The size for this many players, and how far apart two of them have to stand.
export const cupSize = (n) => (n < 5 ? 1.05 : n < 9 ? 0.98 : 0.88); const LIP = 0.63;
const ALONE = [0.35, -0.29], TURN = [0.37, -0.2], CROWD = 0.82, PAIR = 0.9, WAIT = 0.82; // CROWD: three or more on one tile are drawn a little smaller, PAIR: so are two. WAIT: whoever stands beside the player whose turn it is, smaller again
const ACROSS = [1, 0, 2], NEST = 0.16; // NEST: how far a cup stands out of the one it sits in

export function createSeats({ scene, cups, stairs, turn, ctx }) {
  const piles = new Map(); let order = 0;
  const player = () => cups.get(turn()) || cups.values().next().value; // before the first turn it is whoever starts
  const at = (i) => piles.get(i) || piles.set(i, [[], [], []]).get(i);
  function leave(c) { if (c.sat === null) return; const was = c.sat; for (const p of at(was)) { const k = p.indexOf(c); if (k >= 0) p.splice(k, 1); } c.sat = null; c.over = null; c.lvl = c.slot = c.fan = 0; settle(was); }
  // Evens out the piles of one tile. The highest cup of the tallest pile moves, the last to arrive first.
  function settle(i) {
    if (i === null || !piles.has(i)) return; const P = at(i), all = P[0].length + P[1].length + P[2].length, me = player(), own = all > 1 && me && me.sat === i && !me.pass;
    if (own && (P[0].length !== 1 || P[0][0] !== me)) { for (const p of P) { const k = p.indexOf(me); if (k >= 0) p.splice(k, 1); } const rest = P[0]; P[0] = [me]; for (const o of rest) (P[1].length <= P[2].length ? P[1] : P[2]).push(o); }
    const use = own ? [P[1], P[2]] : P;
    for (;;) { let tall = use[0], low = use[0]; for (const p of use) { if (p.length > tall.length || (p.length === tall.length && p.length && p.at(-1).came > tall.at(-1).came)) tall = p; if (p.length < low.length) low = p; } if (tall.length - low.length < 2) break; low.push(tall.pop()); }
    P.forEach((p, slot) => p.forEach((c, lvl) => { c.over = p[lvl + 1] || null; if (c.slot === slot && c.lvl === lvl) return; if (all > 2 || c.lvl !== lvl) { c.mv = 0; c.from.copy(c.root.position); } c.slot = slot; c.lvl = lvl; }));
  }
  // Seats everyone whose tile has changed. Several at once go in from the last to play to the first, so the
  // next to leave is always on top. The front is taken by whoever is playing.
  function update() {
    const me = player(), list = [...cups.values()].reverse().filter((c) => !c.stand && c.sat !== c.tile), crowd = (i) => { let n = 0; for (const c of cups.values()) if (c.tile === i && !c.stand) n++; return n; }; if (list.length > 1 && list.includes(me)) list.sort((a, b) => (b === me) - (a === me));
    for (const c of list) { leave(c); const P = at(c.tile), low = (P[0][0] === me && crowd(c.tile) > 1 ? [P[1], P[2]] : P).reduce((a, p) => (p.length < a.length ? p : a)); c.sat = c.tile; c.came = ++order; c.slot = P.indexOf(low); c.lvl = low.length; c.mv = 1; low.push(c); settle(c.tile); }
  }

  /* ----- how many stand here ----- */
  const badges = Array.from({ length: 4 }, () => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false })); s.visible = false; s.renderOrder = 7; scene.add(s); return s; }), faces = new Map(), face = (n) => faces.get(n) || faces.set(n, T.countTag(n)).get(n), q = V();
  return {
    leave, settle, badges,
    // Writes the resting place into `out` and returns the resting size.
    home(c, out) {
      if (c.sat !== c.tile) update(); const P = at(c.tile), n = P[0].length + P[1].length + P[2].length; tilePos(c.tile, out); out.y += stairs.tiles[c.tile].off; c.fan = 0; c.shared = n > 1;
      const few = n > 2 ? CROWD : n > 1 ? PAIR : 1, size = cupSize(cups.size) * (ctx.snug || 1) * few, gap = LIP * cupSize(cups.size) * (cups.size > 8 ? 0.86 : 1) * few, base = cupSize(cups.size) * (ctx.snug || 1); if (n < 2) { out.x += ALONE[0]; out.z += ALONE[1]; return size; }
      const own = P[0].length === 1 && P[0][0] === player() && !P[0][0].pass; if (own && c.slot === 0) { out.x += TURN[0]; out.z += TURN[1]; return base; } // full size and in front of the others
      const s1 = own ? base * WAIT * (n > 3 ? 0.92 : 1) : n > 2 ? Math.min(size, 0.72) : size;
      let k = 0, m = 0; for (const s of ACROSS) { if (!P[s].length || (own && s === 0)) continue; if (s === c.slot) k = m; m++; } // Beside the player: one gap to the left, then another. By themselves: two or three abreast, from the right end of the tile, so the number shows; the middle one of three comes forward a little if they are too large to stand in one line, but not onto the number. All as far back as the riser lets them.
      const s2 = own ? (s1 / (ctx.snug || 1)) * (cups.size > 8 ? 0.86 : 1) : n > 2 ? Math.min(gap / LIP, 0.72) : gap / LIP, end = 0.72 - 0.25 * s2; let x, z = -0.573 + 0.2 * s2, mid = 0; if (own) { const w = LIP * base * (0.94 * WAIT + 0.06); x = TURN[0] - w * (m - k) - 0.02; } else if (m === 1) x = -0.22; else if (m === 2) { mid = end - gap / 2; x = mid + (k - 0.5) * gap; } else { const w = Math.min(gap, 0.44); mid = end - w; x = mid + (k - 1) * w; if (k === 1) z += Math.min(0.12, Math.sqrt(Math.max(0, gap * gap - w * w))); }
      out.x += x; out.z += z; out.y += c.lvl * NEST * s1; c.fan = own ? 0 : (x - mid) * 0.5; return s1;
    },
    // After a whole table is put back at once, forget who came when.
    reset(i) { if (!piles.has(i)) return; piles.delete(i); for (const o of cups.values()) if (o.sat === i) { o.sat = null; o.over = null; } },
    step(hide, camera) {
      let k = 0; if (!hide) for (const [i, P] of piles) { const n = P[0].length + P[1].length + P[2].length; if (n < 4 || k >= badges.length) continue; let still = 0; for (const p of P) for (const c of p) if (!c.busy) still++; if (still < 4) continue; const b = badges[k++]; if (b.material.map !== face(n)) { b.material.map = face(n); b.material.needsUpdate = true; } tilePos(i, q); b.position.set(q.x + (i === WIN ? 0.6 : -0.6), q.y, q.z + 0.63); /* on Win it hangs on the free side: whoever is up next door has their name on the other */ /* over the gap beside the tile, so no word loses a letter */ b.scale.setScalar(camera.position.distanceTo(b.position) * 0.0208); b.visible = true; }
      for (; k < badges.length; k++) badges[k].visible = false;
    },
  };
}
