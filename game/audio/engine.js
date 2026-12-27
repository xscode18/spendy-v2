// The mixer and the bandleader. Works the same on a live or an offline context, which is how it is tested.
//   music notes -> layer -> deck -> card filter -> tape -> glue -> ducking -> music volume -+
//   effects ------------------------------------------------------> effects volume -------+-> limiter -> out
import { rng, clamp } from './dsp.js';
import { VOICES, isDrum, root } from './voices.js';
import { SONGS } from './songs.js';
import { arrange, barSeconds, STEPS, BARS } from './arrange.js';
import { CUES } from './foley.js';
import { PLACES } from './ambience.js';
import { createBank, fxKeys, placeKeys, songKeys } from './bank.js';

export const LAYERS = ['drums', 'bass', 'chords', 'lead', 'sparkle', 'pulse'];
const SHARED = { drone: 0.16, heart: 0.85, brass: 0.17, timp: 0.4, crash: 0.24, glock: 0.13, clap: 0.22 };
const REST = { finger: 0.05, upright: 0.06, sawbass: 0.03, chop: 0.05, steel: 0.09, nylon: 0.12, surf: 0.12, ep: 0.09, organ: 0.08, pad: 0.3, felt: 0.12, glide: 0.09, brass: 0.12, drone: 0.25 };
const KICKS = new Set(['kick', 'dustkick', 'boxlo', 'softkick', 'heart', 'timp']);
const FANFARE_BPM = 112, HOLD = 2.4, OPEN = 19000;
const LOUD = { can: [0.45, 0.5], boost: [0.6, 0.4], cheers: [0.6, 0.35], alarm: [0.45, 1.6], win: [0.3, 0.2], riser: [0.6, 0.9], land: [0.8, 0.12] };
// Volume sliders are calibrated so the shipped defaults (0.6 and 0.9) play at the mixed level.
export const musicGain = (v) => (v <= 0 ? 0 : (clamp(v) / 0.6) ** 1.25);
export const fxGain = (v) => (v <= 0 ? 0 : (clamp(v) / 0.9) ** 1.4);

export function createEngine(ctx, bank = createBank(), { sync = false } = {}) {
  const r = rng(90210), G = (v = 1) => { const g = ctx.createGain(); g.gain.value = v; return g; }, wire = (...n) => { for (let i = 1; i < n.length; i++) n[i - 1].connect(n[i]); return n[0]; };
  const bq = (type, f, q = 0.7) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const comp = (t, k, ratio, a, rel) => { const c = ctx.createDynamicsCompressor(); c.threshold.value = t; c.knee.value = k; c.ratio.value = ratio; c.attack.value = a; c.release.value = rel; return c; };
  const shape = (f) => { const n = 4097, c = new Float32Array(n), s = ctx.createWaveShaper(); for (let i = 0; i < n; i++) c[i] = f(i / (n - 1) * 2 - 1); s.curve = c; return s; };
  const to = (p, v, tc, at = ctx.currentTime) => { p.cancelScheduledValues(at); p.setTargetAtTime(v, at, tc); };

  // ---- output: rumble filter, limiter, then a ceiling nothing can pass
  const master = G(0), limiter = comp(-7, 4, 20, 0.002, 0.12), trim = G(0.95), ceiling = shape((x) => { const a = Math.abs(x), k = 0.62, m = 0.84; return Math.sign(x) * (a < k ? a : k + (m - k) * Math.tanh((a - k) / (m - k))); });
  wire(master, bq('highpass', 30), limiter, trim, ceiling, ctx.destination);
  const musicVol = G(1), fxVol = G(1), fxIn = G(1), side = G(1), duck = G(1), lid = bq('lowpass', OPEN, 0.5), musicIn = G(1), tape = shape((x) => Math.tanh(1.5 * x + 0.06) / 1.5 - 0.0399);
  wire(musicIn, lid, G(1.1), tape, bq('highpass', 34), comp(-20, 12, 2.4, 0.012, 0.18), G(0.43), duck, side, musicVol, master); wire(fxIn, fxVol, master);
  const conv = (k, soon) => { const c = ctx.createConvolver(), id = `ir/${k}/${ctx.sampleRate}`; c.normalize = false; if (soon) c.buffer = bank.get(id); else bank.want([id], () => { c.buffer = bank.get(id); }); return c; };
  const rooms = [[0.12, G(0.5)], [0.22, G(1)], [0.4, G(1.7)]]; const room = conv('room', true), roomOut = G(0.42); for (const [, g] of rooms) g.connect(room); wire(room, roomOut, fxIn);
  const plateIn = G(1), plate = conv('plate', sync); wire(plateIn, bq('highpass', 220), plate, G(0.62), musicIn);

  // ---- voices
  const live = new Set(); let peak = 0;
  function voice(buf, when, { gain = 1, rate = 1, lp = 0, pan = 0, out, sends, dur = 0, rest = 0.1, tag = '' }) {
    if (!buf) return null; const s = ctx.createBufferSource(), g = G(gain), used = [s, g]; s.buffer = buf; s.playbackRate.value = rate; let head = s;
    if (lp && lp < 16000) { const f = bq('lowpass', lp, 0.5); s.connect(f); head = f; used.push(f); } head.connect(g); let tail = g;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); tail = p; used.push(p); }
    tail.connect(out); if (sends) tail.connect(sends);
    const full = buf.duration / rate; s.start(when); let end = when + full; if (dur && dur < full) { g.gain.setTargetAtTime(0, when + dur, rest); end = Math.min(end, when + dur + rest * 7); s.stop(end); }
    const v = { s, g, end, tag, when }; live.add(v); peak = Math.max(peak, live.size); s.onended = () => { for (const n of used) n.disconnect(); live.delete(v); }; return v;
  }
  const choke = (v, at, tc = 0.02) => { try { v.g.gain.cancelScheduledValues(at); v.g.gain.setTargetAtTime(0, at, tc); v.s.stop(at + tc * 8); v.end = at + tc * 8; } catch { /* already over */ } };

  // ---- one deck per theme, so two can cross over
  function createDeck(id) {
    const S = SONGS[id], out = G(0), pump = G(1), amb = G(0), lay = {}, chan = new Map(), loops = [], spots = PLACES[id].spots.map((s) => ({ s, at: 0 })); out.connect(musicIn); pump.connect(out); amb.connect(fxVol);
    for (const l of [...LAYERS, 'fan']) { const dry = G(l === 'pulse' ? 0 : 1), wet = G(l === 'pulse' ? 0 : 1); if (l === 'fan') { dry.connect(fxIn); wet.connect(rooms[2][1]); } else { dry.connect(l === 'chords' || l === 'sparkle' ? pump : out); wet.connect(plateIn); } lay[l] = { dry, wet }; }
    const channel = (i, l) => { const k = `${i}.${l}`; let c = chan.get(k); if (c) return c; const inp = G(1), pan = ctx.createStereoPanner ? ctx.createStereoPanner() : G(1), send = G((S.send[i] ?? (l === 'fan' ? 0.5 : l === 'pulse' ? 0.12 : 0.05)) * S.reverb); if (pan.pan) pan.pan.value = S.pan[i] ?? (i === 'glock' ? 0.3 : 0); wire(inp, pan, lay[l].dry); wire(pan, send, lay[l].wet); chan.set(k, (c = inp)); return c; };
    let hatOpen = null;
    const deck = {
      id, S, lay, out, ready: false, kicks: new Float64Array(16).fill(-9), ki: 0,
      note(n, t) {
        const V = VOICES[n.i], drum = isDrum(n.i), rt = drum ? 0 : root(n.i, n.m), v = clamp(n.v, 0, 1.1), lvl = (S.level[n.i] ?? SHARED[n.i] ?? 0.2) * (n.l === 'fan' ? 1.7 : 1);
        if (live.size > 84 && (n.l === 'sparkle' || v < 0.45)) return;
        if (n.i === 'hat' && hatOpen) { choke(hatOpen, t, 0.012); hatOpen = null; }
        const x = voice(bank.get(`v/${drum ? n.i : `${n.i}:${rt}`}`), t, { gain: lvl * v ** 1.35, rate: drum ? r.in(0.985, 1.015) : 2 ** ((n.m - rt) / 12 + r.in(-0.002, 0.002)), lp: V.lp ? V.lp * (0.3 + 0.8 * v) : 0, out: channel(n.i, n.l), dur: n.d ? n.d * n.step : 0, rest: REST[n.i] || 0.35, tag: n.l });
        if (n.i === 'ohat') hatOpen = x;
        if (KICKS.has(n.i)) { deck.kicks[deck.ki++ & 15] = t; if (S.pump && n.l === 'drums' && v > 0.5) { pump.gain.setTargetAtTime(1 - S.pump, t, 0.012); pump.gain.setTargetAtTime(1, t + 0.07, 0.11); } }
      },
      layers(pulse, at, tc) { for (const l of LAYERS) { const v = (l === 'pulse') === pulse ? 1 : 0; to(lay[l].dry.gain, v, tc, at); to(lay[l].wet.gain, v, tc, at); } },
      place(now) { if (loops.length || !deck.scenery) return; PLACES[id].loops.forEach(([, g], i) => { const s = ctx.createBufferSource(), k = G(g); s.buffer = bank.get(`a/${id}/${i}`); s.loop = true; wire(s, k, amb); s.start(now, r() * s.buffer.duration); loops.push(s, k); }); for (const x of spots) x.at = now + r.in(x.s[1] * 0.3, x.s[1]); to(amb.gain, 0.7, 1.1, now); },
      wander(now) { if (loops.length) for (const x of spots) if (x.at <= now) { x.at = now + r.in(x.s[1], x.s[2]); voice(bank.get(`s/${x.s[0]}`), now + 0.02, { gain: x.s[3] * r.in(0.6, 1), rate: r.in(0.92, 1.08), pan: r.in(-0.85, 0.85), out: amb, sends: rooms[1][1], tag: 'spot' }); } },
      fade(at, tc) { to(out.gain, 0, tc, at); to(amb.gain, 0, tc * 3, at); }, show(at, tc) { to(out.gain, S.gain, tc, at); },
      end() { for (const l of loops) { l.stop?.(); l.disconnect(); } loops.length = 0; for (const n of [out, pump, amb]) n.disconnect(); for (const l in lay) { lay[l].dry.disconnect(); lay[l].wet.disconnect(); } },
    };
    return deck;
  }

  // ---- transport: a queue for the current bar, refilled at each bar line
  const mood = { theme: 'pool', tension: 0, scene: 'lobby' }; let deck = null, next = null, old = null, playing = false, musicOn = true, shown = 'play', holdAt = 0, paidAt = -99;
  const T = { bar: 0, cycle: 0, at: 0, len: 2, step: 0.15, q: [], i: 0, scene: 'play', first: true };
  const scene = () => (mood.scene === 'win' ? (paidAt > holdAt - 12 && T.scene === 'win' ? 'win' : 'suspense') : mood.scene === 'suspense' ? 'suspense' : mood.scene === 'lobby' ? 'lobby' : 'play');
  function openBar(at) {
    if (next && next.ready) swapDeck(at); const want = scene(); if (want !== T.scene) { if (T.scene === 'suspense') deck.layers(false, Math.max(ctx.currentTime, at - 0.03), 0.03); else if (want === 'suspense') deck.layers(true, at, 0.09); if (T.scene === 'win') { T.bar = 0; T.cycle = 0; T.first = true; } T.scene = want; }
    const win = want === 'win', ten = win ? 1 : mood.tension; T.at = at; T.len = win && T.bar === 0 ? 240 / FANFARE_BPM : barSeconds(deck.id, ten); T.step = T.len / STEPS; T.q = arrange(deck.id, T.bar, { scene: want, tension: ten, cycle: T.cycle, first: T.first && want === 'play' && ten > 0.5 }); T.i = 0; T.first = false;
  }
  const stepBar = () => { T.bar++; if (T.scene !== 'win' && T.bar >= BARS) { T.bar = 0; T.cycle++; } if (T.scene === 'win' && T.bar >= 17 + BARS) T.bar = 17; };
  function swapDeck(at) { old?.end(); old = deck; next.show(at, 0.05); if (old) { old.fade(at, 0.12); old.dies = at + 2.5; } deck = next; next = null; T.bar = 0; T.cycle = 0; T.first = true; if (T.scene === 'suspense') deck.layers(true, at, 0.01); deck.place(at); }
  function start(at) { deck.show(at, 0.35); T.scene = scene(); if (T.scene === 'suspense') deck.layers(true, at, 0.05); T.bar = 0; openBar(at); playing = true; deck.place(at); }
  // Leave the groove on the next beat instead of waiting for the bar line: tension should not be late.
  function breakOff() {
    if (!playing || T.scene === 'suspense' || T.scene === 'win') return; const now = ctx.currentTime, beat = Math.max(0, Math.ceil((now + 0.06 - T.at) / (T.step * 4))); if (beat >= 4) return;
    const at = T.at + beat * T.step * 4; T.scene = 'suspense'; deck.layers(true, at, 0.09); T.q = arrange(deck.id, T.bar, { scene: 'suspense' }).map((n) => (n.i === 'drone' ? { ...n, t: beat * 4, d: n.d - beat * 4 } : n)).filter((n) => n.t >= beat * 4 - 0.01).sort((a, b) => a.t - b.t); T.i = 0;
  }
  function payoff() {
    const now = ctx.currentTime + 0.03, d = deck || (deck = createDeck(mood.theme)); paidAt = ctx.currentTime;
    if (!playing) { arrange(d.id, 0, { scene: 'win', tension: 1 }).forEach((n) => { if (n.l === 'fan') { n.step = 240 / FANFARE_BPM / STEPS; d.note(n, now + n.t * n.step); } }); return; }
    for (const v of live) if (v.tag && v.tag !== 'spot' && v.tag !== 'fx') choke(v, now, 0.025);
    d.layers(false, now, 0.02); holdAt = ctx.currentTime; mood.scene = 'win'; T.scene = 'win'; T.bar = 0; T.cycle = 0; openBar(now); to(duck.gain, 1, 0.05); to(lid.frequency, OPEN, 0.05);
  }
  // Schedules everything due before now + ahead. A late call skips what was missed and stays on the grid.
  function pump(ahead = 0.3) {
    const now = ctx.currentTime; if (old && now > old.dies) { old.end(); old = null; if (!next) trimBank(deck.id); }
    if (!playing) return; if (mood.scene === 'win' && T.scene !== 'win' && now - holdAt > HOLD) payoff();
    let guard = 0; while (guard++ < 4000) {
      if (T.i >= T.q.length) { const end = T.at + T.len; if (end > now + ahead) break; stepBar(); if (end + T.len < now) { T.at = end; T.q = []; T.i = 0; continue; } openBar(end); continue; }
      const n = T.q[T.i], at = T.at + n.t * T.step + n.o; if (at > now + ahead) break; T.i++;
      if (at < now - 0.03 || (!musicOn && n.l !== 'fan')) continue; n.step = T.step; deck.note(n, Math.max(now, at));
    }
    deck.wander(now);
  }
  function music(m = {}) {
    const was = mood.scene, now = ctx.currentTime; if (m.theme && SONGS[m.theme]) mood.theme = m.theme; if (m.tension != null) mood.tension = clamp(+m.tension || 0); if (m.scene) mood.scene = m.scene;
    if (!playing && !deck?.loading) load(mood.theme, true); else if (mood.theme !== (next || deck).id) load(mood.theme);
    if (mood.scene !== was) {
      const card = mood.scene === 'card'; to(duck.gain, card ? 0.52 : 1, card ? 0.09 : 0.25); to(lid.frequency, card ? 1050 : OPEN, card ? 0.1 : 0.22);
      if (mood.scene === 'win') { if (now - paidAt > 12) holdAt = now; else holdAt = paidAt; }
      if (scene() === 'suspense') breakOff();
    }
  }
  const takes = (id) => [...songKeys(id).first, ...songKeys(id).late, ...placeKeys(id)], trimBank = (...ids) => bank.keep([...fxKeys(), ...ids.flatMap(takes)]);
  function load(id, begin) {
    const keys = songKeys(id), place = placeKeys(id), d = begin ? (deck && deck.id === id ? deck : createDeck(id)) : createDeck(id); if (begin) { if (deck && deck !== d) deck.end(); deck = d; } else { next?.end(); next = d; } d.loading = true;
    trimBank(id, ...(deck && deck.id !== id ? [deck.id] : []));
    bank.want(keys.first, () => { d.ready = true; d.loading = false; if (d === deck && !playing && !dead) start(ctx.currentTime + 0.08); }); bank.want(place, () => { d.scenery = true; if (d === deck && playing && !dead) d.place(ctx.currentTime); }); bank.want(keys.late);
  }

  // ---- effects
  function fx(name, ...args) {
    if (name === 'win') { dip('win'); payoff(); return; } const list = CUES[name]?.(r, ...args); if (!list) return; const now = ctx.currentTime, key = SONGS[mood.theme].tonic, base = key > 65 ? key - 12 : key; dip(name);
    for (const x of list) {
      let k = `f/${x.s}`, rate = (x.r || 1) * r.in(0.975, 1.025); if (x.v) { let m = base + 12 + x.m; const top = x.v === 'glock' ? 97 : 85; while (m > top) m -= 12; if (x.v === 'glock') while (m < 83) m += 12; const rt = root(x.v, m); k = `v/${x.v}:${rt}`; rate = 2 ** ((m - rt) / 12); }
      if (live.size > 100) { if (x.g < 0.3) continue; for (const v of live) if (v.tag === 'fx') { choke(v, now, 0.01); break; } }
      const w = x.w ?? 0.12; voice(bank.get(k), now + (x.t || 0), { gain: x.g * (x.v ? 0.43 : 1) * r.in(0.86, 1.06), rate, lp: x.lp || 0, pan: x.p || 0, out: fxIn, sends: w < 0.08 ? null : rooms.find(([t]) => w <= t + 0.001)?.[1] || rooms[2][1], tag: 'fx' });
    }
  }
  function dip(name) { const d = LOUD[name]; if (!d) return; const t = ctx.currentTime; side.gain.cancelScheduledValues(t); side.gain.setTargetAtTime(d[0], t, 0.02); side.gain.setTargetAtTime(1, t + d[1], 0.25); }

  let dead = false;
  return {
    ctx, bank, mood, live, pump, music, fx, T,
    levels({ music: m, fx: f }) { if (m != null) { to(musicVol.gain, musicGain(m), 0.04); musicOn = m > 0; } if (f != null) to(fxVol.gain, fxGain(f), 0.04); },
    fade(v, tc = 0.03) { to(master.gain, v, tc); },
    // 0..1, jumps with each kick and falls away. Allows for the time sound takes to leave the phone.
    beat() { if (!deck || !playing) return 0; const t = ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0); let d = 9; for (let i = 0; i < 16; i++) { const x = t - deck.kicks[i]; if (x >= 0 && x < d) d = x; } return d > 1 ? 0 : Math.exp(-d / 0.13); },
    warm() { bank.want(fxKeys()); }, preload(id) { const k = songKeys(id); bank.all([...fxKeys(), ...k.first, ...k.late, ...placeKeys(id)]); },
    begin(id, m) { mood.theme = id; Object.assign(mood, m); deck = createDeck(id); deck.ready = deck.scenery = true; start(0.02); }, scheduleSwap(id) { next = createDeck(id); next.ready = next.scenery = true; mood.theme = id; },
    solo(l) { for (const k of LAYERS) if (k !== l) { deck.lay[k].dry.disconnect(); deck.lay[k].wet.disconnect(); } }, mute(k) { (k === 'music' ? musicIn : fxIn).disconnect(); },
    stats: () => ({ live: live.size, peak, bytes: bank.bytes(), pending: bank.pending, bar: T.bar, scene: T.scene, playing, theme: deck?.id }),
    dispose() { dead = true; playing = false; for (const v of live) { try { v.s.stop(); } catch { /* over */ } } deck?.end(); next?.end(); old?.end(); master.disconnect(); },
  };
}
