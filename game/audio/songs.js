// Four original tunes, 32 bars each: verse, answer, chorus, breather. Melodies are [step, note, length]
// in sixteenths, one list per bar. Drum rows are 16 steps, digits are how hard to hit.
const N = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const midi = (s) => { const m = /^([A-G])([#b]?)(\d)$/.exec(s); return 12 * (+m[3] + 1) + N[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); };
const tune = (t) => t.trim().split('|').map((b) => b.trim().split(/\s+/).filter(Boolean).map((w) => { const [s, n, l] = w.split(':'); return [+s, midi(n), +l]; }));
const chords = (t) => t.trim().split(/[\s|]+/);
const K = { maj7: [4, 7, 11], maj9: [4, 7, 11, 14], m7: [3, 7, 10], m9: [3, 7, 10, 14], 7: [4, 7, 10], 9: [4, 10, 14], 13: [4, 10, 14, 21], m6: [3, 7, 9], add9: [0, 4, 7, 14], sus: [5, 7, 10], '9sus': [5, 10, 14], sus4: [0, 5, 7], '': [0, 4, 7], m: [0, 3, 7] };
export function chord(s) { const m = /^([A-G])([#b]?)(.*)$/.exec(s), k = K[m[3]]; if (!k) throw new Error(`Unknown chord ${s}`); return { name: s, root: (N[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12) % 12, tones: k, third: k.find((x) => x === 3 || x === 4 || x === 5), minor: k.includes(3) }; }

export const SONGS = {
  pool: { // laid-back surf soul in A
    bpm: 94, swing: [1, 0.14], tonic: 69, bass: 'finger', keys: 'chop', wash: 'organ', lead: 'surf', spark: 'vibes', range: [56, 64], gain: 0.98, reverb: 1,
    form: chords('Amaj7 F#m7 Bm7 E9 Amaj7 C#m7 Dmaj7 E9sus | Amaj7 F#m7 Bm7 E9 Amaj7 C#m7 Dmaj7 Dm6 | Dmaj7 C#m7 Bm7 Amaj7 Dmaj7 C#m7 B9 E9sus | F#m7 Dmaj7 Amaj7 E9 F#m7 Dmaj7 Bm7 E9'),
    tune: tune(`0:C#5:3 3:E5:3 6:F#5:6 12:E5:4 | 0:C#5:8 10:B4:2 12:A4:4 | 0:B4:3 3:D5:3 6:F#5:6 12:E5:4 | 0:B4:10 | 0:C#5:3 3:E5:3 6:A5:6 12:G#5:4 | 0:E5:8 10:F#5:2 12:E5:4 | 0:F#5:3 3:E5:3 6:D5:4 10:C#5:2 12:A4:4 | 0:B4:6 8:B4:6
      | 8:C#5:2 10:E5:2 12:A5:4 | 0:F#5:6 6:E5:2 8:C#5:6 | 8:B4:2 10:D5:2 12:F#5:4 | 0:E5:6 6:D5:2 8:B4:6 | 8:C#5:2 10:E5:2 12:A5:4 | 0:G#5:6 6:E5:2 8:C#5:6 | 0:D5:3 3:F#5:3 6:A5:6 | 0:A5:4 4:F5:4 8:D5:8
      | 0:F#5:6 6:A5:2 8:F#5:7 | 0:E5:6 6:G#5:2 8:E5:7 | 0:D5:4 4:E5:2 6:F#5:4 10:E5:2 12:D5:4 | 0:C#5:12 | 0:F#5:6 6:A5:2 8:F#5:7 | 0:E5:6 6:G#5:2 8:B5:7 | 0:A5:4 4:F#5:4 8:D#5:4 12:F#5:4 | 0:E5:12
      | 8:C#5:2 10:E5:2 12:F#5:4 | 0:F#5:8 | 8:C#5:2 10:B4:2 12:A4:4 | 0:B4:8 | 8:C#5:2 10:E5:2 12:F#5:4 | 0:A5:8 | 0:F#5:4 4:E5:4 8:D5:4 12:B4:4 | 0:B4:4 4:D5:4 8:E5:7`),
    bassline: [['0R4 6R2 8F4 14n2'], ['0R3 6R2 8F3 11R1 12O2 14n2'], ['0R2 3R1 4O2 6F2 8R2 10T2 12F2 14n2'], ['0R2 2R1 4O2 6F2 8R2 10T2 11R1 12F2 14n2']],
    comp: [['4:3:6', '12:3:7'], ['4:2:7', '11:1:4', '12:3:7'], ['2:1:3', '4:2:7', '7:1:4', '12:2:8', '15:1:3']], washHold: 15,
    kit: [
      { kick: '7.......6.......', rim: '....5.......6...', hat: '4...4...4...4...' },
      { kick: '8.....3.7.......', rim: '....6.......6...', hat: '5.3.5.3.5.3.5.3.', tamb: '........3.......' },
      { kick: '8.....4.7.4.....', snare: '....6.......7...', ghost: '.......2.2.....2', hat: '6.4.6.4.6.4.6.4.', tamb: '....4.......5...' },
      { kick: '9..4..5.8.5.....', snare: '....7.......8...', ghost: '.......3.3.....3', hat: '6.5.6.5.6.5.6...', ohat: '..............4.', tamb: '3.4.6.4.3.4.6.4.' },
    ], fill: { tomhi: '........66......', tom: '..........66..7.', snare: '............65.6' }, hit: 'crash',
    level: { kick: 0.86, rim: 0.36, hat: 0.15, tamb: 0.15, snare: 0.46, ghost: 0.16, ohat: 0.14, tomhi: 0.4, tom: 0.46, crash: 0.22, finger: 0.3, chop: 0.3, organ: 0.085, surf: 0.34, vibes: 0.24 },
    pan: { hat: 0.28, tamb: -0.35, rim: -0.1, ohat: 0.28, chop: -0.32, organ: 0.25, surf: 0.14, vibes: 0.42, tomhi: 0.25, tom: -0.25 }, send: { chop: 0.2, organ: 0.3, surf: 0.5, vibes: 0.5, snare: 0.2, rim: 0.3, tamb: 0.2, crash: 0.3 },
  },
  rooftop: { // nocturnal lo-fi funk around D
    bpm: 84, swing: [1, 0.24], tonic: 62, bass: 'sawbass', keys: 'ep', wash: 'pad', lead: 'glide', spark: 'kalimba', range: [54, 63], gain: 1, reverb: 1.1, pump: 0.3,
    form: chords('Em9 A13 Dmaj9 Bm9 Em9 A13 Dmaj9 Dmaj9 | Em9 F#m7 Gmaj9 A13 Em9 F#m7 Gmaj9 A9sus | Gmaj9 F#m7 Em9 Dmaj9 Gmaj9 F#m7 Em9 A13 | Bm9 Gmaj9 Em9 A13 Bm9 Gmaj9 Em9 A9sus'),
    tune: tune(`2:B4:2 4:D5:2 6:E5:7 | 0:F#5:4 6:E5:2 8:C#5:6 | 2:A4:2 4:D5:2 6:E5:2 8:F#5:7 | 0:D5:8 | 2:B4:2 4:D5:2 6:G5:7 | 0:F#5:4 6:E5:2 8:B4:6 | 0:A4:12 |
      | 8:G5:2 10:F#5:2 12:D5:4 | 0:E5:8 | 8:D5:2 10:E5:2 12:F#5:4 | 0:E5:8 | 8:G5:2 10:F#5:2 12:G5:4 | 0:A5:6 6:F#5:5 | 0:D5:4 4:E5:2 6:F#5:7 | 0:D5:4 4:E5:8
      | 0:B5:6 6:A5:2 8:F#5:7 | 0:A5:6 6:F#5:2 8:E5:7 | 0:G5:6 6:F#5:2 8:D5:7 | 0:F#5:4 4:E5:2 6:D5:8 | 0:B5:6 6:A5:2 8:F#5:7 | 0:A5:6 6:B5:2 8:C#6:7 | 0:B5:4 4:G5:4 8:F#5:4 12:D5:4 | 0:E5:6 8:F#5:6
      | | 10:B4:2 12:D5:4 | 0:E5:4 6:D5:2 8:B4:6 | | | 10:D5:2 12:F#5:4 | 0:G5:4 6:F#5:2 8:D5:6 | 0:B4:4 4:D5:4 8:E5:7`),
    bassline: [['0R5 10F3 14n2'], ['0R3 3R1 7O1 8R3 14n2'], ['0R2 3R1 6O1 7S1 8R2 10F2 13R1 14n2'], ['0R2 2R1 3O1 6O1 7S1 8R2 10F1 11S1 12O2 14n2']],
    comp: [['0:9:6'], ['0:6:7', '10:5:5'], ['0:5:7', '7:2:5', '10:4:6'], ['0:3:7', '3:2:4', '7:2:6', '10:4:7']], washHold: 16,
    kit: [
      { dustkick: '8.........6.....', dustsnare: '....5.......5...', hat: '3.3.3.3.3.3.3.3.' },
      { dustkick: '8......4..7.....', dustsnare: '....6.......6...', hat: '4.3.4.3.4.3.4.32', shaker: '..2...2...2...2.' },
      { dustkick: '8..4...5..7.....', dustsnare: '....7.......7...', ghost: '.......2.2....2.', hat: '5.354.355.354.35', shaker: '3.4.3.4.3.4.3.4.' },
      { dustkick: '9..5...5..8..4..', dustsnare: '....8.......8...', clap: '....4.......5...', ghost: '.......3.3....3.', hat: '5353535353535.53', ohat: '..............4.', shaker: '34543454' + '34543454' },
    ], fill: { dustkick: '..........6.....', dustsnare: '..........5.6.77', tomhi: '........6.......' }, hit: 'crash',
    level: { dustkick: 0.8, dustsnare: 0.47, hat: 0.18, shaker: 0.16, ghost: 0.14, clap: 0.22, ohat: 0.12, tomhi: 0.34, crash: 0.18, sawbass: 0.33, ep: 0.22, pad: 0.1, glide: 0.24, kalimba: 0.25 },
    pan: { hat: 0.22, shaker: -0.4, ohat: 0.22, ep: -0.12, pad: 0.2, glide: 0.08, kalimba: 0.45, clap: -0.15, tomhi: 0.2 }, send: { ep: 0.32, pad: 0.4, glide: 0.42, kalimba: 0.55, dustsnare: 0.16, clap: 0.3, ghost: 0.2, crash: 0.3 },
  },
  beach: { // campfire strum in G with hand drums
    bpm: 102, swing: [1, 0.1], tonic: 67, bass: 'upright', keys: 'steel', wash: null, lead: 'nylon', spark: 'marimba', range: [50, 59], gain: 1.2, reverb: 0.8,
    form: chords('G Em7 Cadd9 D G Bm7 Cadd9 D | G D Em7 Cadd9 G D Cadd9 Dsus4 | Am7 D G Em7 Am7 Cmaj7 Dsus4 D | Cadd9 G Am7 Em7 Cadd9 G Dsus4 D'),
    tune: tune(`0:B4:2 2:D5:2 4:G5:5 10:F#5:2 12:D5:4 | 0:E5:6 6:D5:2 8:B4:7 | 0:C5:2 2:D5:2 4:E5:5 10:D5:2 12:G4:4 | 0:A4:12 | 0:B4:2 2:D5:2 4:G5:5 10:A5:2 12:G5:4 | 0:F#5:6 6:D5:2 8:B4:7 | 0:E5:4 4:D5:2 6:C5:4 10:D5:2 12:E5:4 | 0:D5:4 4:A4:8
      | 8:D5:2 10:B4:2 12:D5:4 | 0:A4:8 | 8:G5:2 10:F#5:2 12:E5:4 | 0:D5:8 | 8:D5:2 10:G5:2 12:B5:4 | 0:F#5:8 | 0:E5:4 4:G5:4 8:D5:7 | 0:A4:4 4:D5:8
      | 0:C5:3 3:E5:3 6:A5:6 12:G5:4 | 0:F#5:8 8:D5:4 12:E5:4 | 0:D5:3 3:B4:3 6:G4:6 12:B4:4 | 0:B4:10 | 0:C5:3 3:E5:3 6:A5:6 12:G5:4 | 0:G5:4 4:E5:4 8:B5:7 | 0:A5:6 6:G5:2 8:G5:4 12:E5:4 | 0:F#5:4 4:D5:8
      | 0:E5:6 6:D5:2 8:G5:7 | 0:D5:6 6:B4:2 8:D5:7 | 0:C5:6 6:B4:2 8:A4:7 | 0:G4:6 6:A4:2 8:B4:7 | 0:E5:6 6:G5:2 8:C6:7 | 0:B5:6 6:A5:2 8:G5:7 | 0:A5:4 4:G5:4 8:D5:7 | 0:D5:4 4:F#5:4 8:A5:7`),
    bassline: [['0R6 8F6'], ['0R5 6F2 8R4 14n2'], ['0R4 6F2 8R3 11F1 12O2 14n2'], ['0R3 3R1 6F2 8R3 10F1 12O2 14n2']],
    comp: [['0:6:6:d', '6:2:4:u', '8:6:6:d'], ['0:4:7:d', '4:2:5:d', '6:2:4:u', '10:2:4:u', '12:3:6:d'], ['0:3:8:d', '4:2:6:d', '6:2:5:u', '8:2:4:d', '10:2:6:u', '12:2:7:d', '14:2:5:u']], washHold: 0,
    kit: [
      { boxlo: '7.......5.......', conga: '......4.......4.', shaker: '3.4.3.4.3.4.3.4.' },
      { boxlo: '8.....4.6.......', boxhi: '....5.......5...', conga: '......4...3...5.', congalo: '..........4.....', shaker: '3.5.3.5.3.5.3.5.' },
      { boxlo: '8.....5.7..4....', boxhi: '....6.......6..3', slap: '....4.......4...', conga: '..3...5...5...55', congalo: '..........5..4..', shaker: '4354435443544354' },
      { boxlo: '9..4..5.8..5....', boxhi: '....7.......7..4', slap: '..4.6..4..4.6...', conga: '..4...5...5...65', congalo: '.......4..6..5..', shaker: '4465446544654465', clap: '....4.......5...' },
    ], fill: { conga: '........6.55....', congalo: '............66.6', slap: '..............6.' }, hit: null,
    level: { boxlo: 0.76, boxhi: 0.36, conga: 0.36, congalo: 0.4, slap: 0.26, shaker: 0.17, clap: 0.2, upright: 0.46, steel: 0.28, nylon: 0.47, marimba: 0.34 },
    pan: { conga: 0.38, congalo: 0.3, slap: 0.42, shaker: -0.42, steel: -0.24, nylon: 0.12, marimba: 0.4, clap: -0.2 }, send: { steel: 0.16, nylon: 0.32, marimba: 0.38, conga: 0.18, congalo: 0.18, slap: 0.22, boxhi: 0.12, clap: 0.3, shaker: 0.08 },
  },
  cabin: { // slow swing in F by the stove
    bpm: 90, swing: [2, 0.26], tonic: 65, bass: 'upright', keys: 'felt', wash: null, lead: 'celesta', spark: 'glock', range: [52, 61], gain: 1.22, reverb: 1,
    form: chords('Fmaj7 Gm7 Am7 Bbmaj7 Fmaj7 Dm7 Gm7 C9 | Fmaj7 A7 Dm7 Bbmaj7 Fmaj7 G9 C9sus C9 | Bbmaj7 Bbm6 Am7 Dm7 Gm7 C9 Fmaj7 Fmaj7 | Dm7 Am7 Bbmaj7 Fmaj7 Gm7 Dm7 Bbm6 C9sus'),
    tune: tune(`0:C5:6 6:A4:2 8:C5:4 12:F5:4 | 0:D5:6 6:Bb4:2 8:D5:4 12:G5:4 | 0:E5:6 6:C5:2 8:E5:4 12:A5:4 | 0:F5:8 8:D5:7 | 0:C5:6 6:A4:2 8:C5:4 12:F5:4 | 0:A5:8 8:F5:4 12:D5:4 | 0:G5:6 6:F5:2 8:D5:4 12:Bb4:4 | 0:E5:4 4:D5:4 8:C5:7
      | 8:A4:4 12:C5:4 | 0:C#5:8 8:E5:7 | 0:F5:6 6:E5:2 8:D5:7 | 0:D5:4 4:F5:4 8:A5:7 | 0:A5:6 6:G5:2 8:F5:7 | 0:B4:8 8:D5:7 | 0:F5:8 8:G5:7 | 0:E5:12
      | 0:D5:4 4:F5:4 8:A5:7 | 0:Db5:4 4:F5:4 8:G5:7 | 0:G5:4 4:E5:4 8:C5:7 | 0:F5:4 4:D5:4 8:A4:7 | 0:Bb4:4 4:D5:4 8:F5:7 | 0:E5:4 4:D5:4 8:Bb4:7 | 0:A4:12 |
      | | 0:E5:4 4:C5:4 8:A4:7 | | 0:C5:4 4:A4:4 8:F4:8 | 0:D5:8 8:Bb4:7 | 0:A4:8 8:D5:7 | 0:F5:8 8:Db5:7 | 0:C5:4 4:D5:4 8:F5:7`),
    bassline: [['0R7 8F6'], ['0R6 8F5 14n2'], ['0R4 4T4 8F4 12n4'], ['0R4 4T4 8F2 10T2 12F2 14n2']],
    comp: [['0:12:5'], ['0:6:6', '6:8:5'], ['0:3:6', '6:5:6', '12:3:5'], ['0:3:6', '4:2:5', '6:4:7', '12:2:5', '14:2:6']], washHold: 0,
    kit: [
      { softkick: '5...............', swish: '4.......4.......', hat: '....3.......3...' },
      { softkick: '6.......4.......', swish: '4.......4.......', brush: '....4.......5...', ride: '3.......3.......' },
      { softkick: '6.......5.....3.', swish: '4.......4.......', brush: '....5.3.....6..3', ride: '4...4.3.4...4.3.', snap: '....4.......5...' },
      { softkick: '7.....3.6.....4.', swish: '4.......4.......', brush: '....6.4...3.7..4', ride: '5...5.4.5...5.4.', snap: '....5.......6...', sleigh: '4...4...4...4...' },
    ], fill: { brush: '........5.5.6.6.', tom: '............4.5.' }, hit: null,
    level: { softkick: 0.62, swish: 0.23, brush: 0.4, ride: 0.17, hat: 0.14, snap: 0.24, sleigh: 0.14, tom: 0.3, upright: 0.48, felt: 0.28, celesta: 0.3, glock: 0.17 },
    pan: { swish: -0.2, brush: -0.12, ride: 0.35, hat: 0.3, snap: 0.2, sleigh: -0.42, felt: -0.15, celesta: 0.18, glock: 0.4 }, send: { felt: 0.26, celesta: 0.42, glock: 0.5, snap: 0.45, brush: 0.18, swish: 0.12, sleigh: 0.3, ride: 0.2, upright: 0.06 },
  },
};
