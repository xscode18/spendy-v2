// Board layout, card text and rules data. No 3D or DOM in here.
export const COLS = 5, ROWS = 7, COUNT = 35, WIN = 34, MAX_PLAYERS = 16;

// Same 35-tile order as the first Sendy. The four tiles that used to do nothing
// (3, 5, 23, 31) are now boost, rule, swap and social.
export const TILES = [
  'start', 'safe', 'sip3', 'boost', 'sip5',
  'rule', 'sip2', 'sip3', 'dare', 'sip10',
  'snap', 'sip3', 'back5', 'tiktok', 'safe',
  'sip3', 'sip10', 'snap', 'sip3', 'sip5',
  'chug', 'sip3', 'sip2', 'swap', 'shotgun',
  'sip5', 'chug', 'tiktok', 'sip5', 'safe',
  'sip3', 'social', 'finish', 'finish', 'win',
];

export const MODES = {
  full: { name: 'Full send', note: 'The original rules, nothing held back.' },
  easy: { name: 'Easy night', note: 'About half the drinking. No shotguns.' },
  dry: { name: 'No booze', note: 'Pop, juice or water. Push-ups for shotguns.' },
};

const SIPS = { full: { sip2: 2, sip3: 3, sip5: 5, sip10: 10 }, easy: { sip2: 1, sip3: 2, sip5: 3, sip10: 5 } };
SIPS.dry = SIPS.full;
export const chugSeconds = (mode) => (mode === 'easy' ? 5 : 10);

// What is printed on a tile.
export function face(type, mode) {
  const s = SIPS[mode][type];
  if (s) return { num: String(s), word: s === 1 ? 'SIP' : 'SIPS', look: s >= 5 || type === 'sip5' || type === 'sip10' ? 'red' : 'blue' };
  if (type === 'shotgun' && mode === 'easy') return { num: '5', word: 'SIPS', look: 'red' };
  return {
    start: { icon: 'star', word: 'START', look: 'blue' },
    safe: { icon: 'shield', word: 'SAFE', look: 'white' },
    boost: { icon: 'boost', word: '+3', look: 'navy' },
    rule: { icon: 'crown', word: 'RULE', look: 'white' },
    dare: { icon: 'target', word: 'DARE', look: 'whitered' },
    snap: { icon: 'camera', word: 'SNAP', look: 'navy' },
    back5: { icon: 'back', word: 'BACK 5', look: 'whitered' },
    tiktok: { icon: 'play', word: 'TIKTOK', look: 'navy' },
    chug: { icon: 'tilt', word: 'CHUG', look: 'whitered' },
    swap: { icon: 'swap', word: 'SWAP', look: 'white' },
    shotgun: mode === 'dry' ? { num: '10', word: 'PUSH-UPS', look: 'red' } : { icon: 'burst', word: 'SHOTGUN', look: 'red' },
    social: { icon: 'cheers', word: 'SOCIAL', look: 'navy' },
    finish: { icon: 'empty', word: 'FINISH', look: 'stripe' },
    win: { icon: 'trophy', word: 'WIN', look: 'gold' },
    water: { icon: 'drop', word: 'WATER', look: 'blue' },
  }[type];
}

// What the card says. `name` is the player who landed.
export function card(type, mode) {
  const s = SIPS[mode][type];
  if (s) return { title: `${s} ${s === 1 ? 'sip' : 'sips'}`, text: { sip2: 'A light one. You got off easy.', sip3: 'Nice and steady. No rush.', sip5: 'Now we’re talking. Pace yourself.', sip10: 'Count them out loud. The table is listening.' }[type], go: 'Done' };
  switch (type) {
    case 'start': return { title: 'Back at start', text: 'Right back where you began. No drink, just shame.', go: 'Fine' };
    case 'safe': return { title: 'Safe', text: 'Nothing happens. Sit back and watch.', go: 'Next player' };
    case 'boost': return { title: 'Boost', text: 'Jump ahead 3 spaces, then do whatever you land on.', go: 'Send it' };
    case 'back5': return { title: 'Back 5', text: 'Slide back 5 spaces, then do whatever you land on.', go: 'Ugh, go' };
    case 'rule': return { title: 'Make a rule', text: 'Your rule lasts all game. Anyone who breaks it takes a sip.', go: 'Rule is set' };
    case 'dare': return { title: 'Dare', text: 'Everyone else picks a dare for you.', go: 'Did it' };
    case 'snap': return { title: 'Snap', text: 'The group posts anything they want on your Snapchat story. It stays up 10 minutes.', go: 'Start 10:00', timer: 10 };
    case 'tiktok': return { title: 'TikTok', text: 'The group picks a TikTok for you to make. You have an hour to post it.', go: 'Start 60:00', timer: 60 };
    case 'chug': { const n = chugSeconds(mode); return { title: 'Chug', text: `Drink for ${n} seconds straight. Tap Stop any time.`, go: `Start ${n} seconds`, chug: n }; }
    case 'swap': return { title: 'Swap', text: 'Trade places with anyone on the board, or stay put.', go: 'Stay put' };
    case 'shotgun':
      if (mode === 'easy') return { title: '5 sips', text: 'It used to be a shotgun. You got off easy.', go: 'Done' };
      if (mode === 'dry') return { title: '10 push-ups', text: 'Drop and give the table ten.', go: 'Done' };
      return { title: 'Shotgun', text: 'Grab a fresh can and shotgun it.', go: 'Crushed it' };
    case 'social': return { title: 'Social', text: 'Cups up. Everyone takes a sip together.', go: 'Cheers' };
    case 'finish': return mode === 'easy' ? { title: 'Almost there', text: 'Take 5 sips. In a full game this would be the whole cup.', go: 'Done' } : { title: 'Finish it', text: 'Finish whatever is left in your cup.', go: 'Empty' };
    case 'water': return { title: 'Water round', text: 'Everyone drinks some water. No one sits this one out.', go: 'Back to it' };
    default: return { title: 'Sendy', text: '', go: 'Next' };
  }
}

export const DARES = [
  'Let the group pick your next profile picture. It stays up until tomorrow.',
  'Call a friend and sing them happy birthday, no explanation.',
  'Do your best impression of someone in this room until they guess who.',
  'Talk in an accent until your next turn.',
  'Show the group the last 5 photos in your camera roll.',
  'Give a 30-second motivational speech about your shoes.',
  'Let the person on your left send one text from your phone.',
  'Do your best runway walk across the room and back.',
  'Trade one piece of clothing with someone until your next turn.',
  'Narrate everything that happens like a sports commentator until your next turn.',
  'Hold a plank while everyone sings one chorus of a song they pick.',
  'Tell the most embarrassing story you are willing to admit.',
  'Dance with no music for 20 seconds.',
  'Let the group choose the next 3 songs from your worst playlist.',
];
export const RULES = [
  'No first names.', 'No pointing.', 'No saying "drink", "drank" or "drunk".', 'Left hand only for cups.',
  'No swearing.', 'Compliment someone before you roll.', 'No phones unless it is your turn.', 'Answer every question with a question.',
];

// Steps a player takes for a roll, including bouncing back off the last tile.
export function path(from, roll) {
  const out = [];
  let p = from, d = 1;
  for (let i = 0; i < roll; i++) {
    if (p === WIN) d = -1;
    p += d;
    out.push(p);
  }
  return out;
}
export function rollDie() {
  const a = new Uint32Array(1);
  do crypto.getRandomValues(a); while (a[0] >= 4294967292);
  return (a[0] % 6) + 1;
}
