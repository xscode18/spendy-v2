// Shared lists that the menus show and the 3D world builds. Ids are saved on the device, so never rename one.
export const THEMES = [
  { id: 'pool', name: 'The Empty Pool', note: 'Golden hour at the bottom of a drained pool.' },
  { id: 'rooftop', name: 'Rooftop', note: 'City lights, string bulbs, warm night air.' },
  { id: 'beach', name: 'Bonfire', note: 'Fire on one side, dark sea on the other.' },
  { id: 'cabin', name: 'Snowed In', note: 'A cabin porch while the snow comes down.' },
];
export const COLORS = ['#e3203b', '#2468f2', '#14a05a', '#f5a800', '#7c3aed', '#ff6b1a', '#e83e9c', '#0aa3a3', '#0c1f5c', '#8bbf1f', '#8a4b22', '#4fb4f5', '#a3123f', '#5b6b8c', '#c77dff', '#1d6b4a'];
// Light cup colours carry a navy letter, all others a cream one. Cups, tokens and drawings share this rule,
// so a player looks the same everywhere.
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const light = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => lin((parseInt(hex.slice(i, i + 2), 16) || 0) / 255)); return r * 0.2126 + g * 0.7152 + b * 0.0722; };
export const pale = (hex) => light(hex) > 0.3;
// The middle of a small dot, where a cream letter has to be read at 14 px: the cup's own colour, only as much
// darker as that takes (6.4 to 1 on the flat colour, so the shine on top cannot bring it under 4.5). The rim keeps the true colour.
export const deep = (hex) => { let c = hex; if (!pale(hex)) for (let k = 1; light(c) > 0.103 && k > 0.3; k -= 0.02) c = `#${[1, 3, 5].map((i) => Math.round((parseInt(hex.slice(i, i + 2), 16) || 0) * k).toString(16).padStart(2, '0')).join('')}`; return c; };
// A shotgun can is blue, unless that would lose it beside the player's own blue cup.
export const canColor = (hex) => (['#2468f2', '#0c1f5c', '#5b6b8c', '#4fb4f5'].includes(hex) ? '#d5142e' : '#1b46c9');
export const STYLE = {
  pattern: [['none', 'Plain'], ['stripes', 'Stripes'], ['stars', 'Stars'], ['dots', 'Dots'], ['checker', 'Checker'], ['flames', 'Flames'], ['camo', 'Camo'], ['splatter', 'Splatter'], ['waves', 'Waves']],
  lid: [['none', 'No lid'], ['flat', 'Flat lid'], ['dome', 'Dome lid']],
  straw: [['none', 'No straw'], ['bendy', 'Bendy'], ['crazy', 'Crazy straw'], ['umbrella', 'Umbrella']],
  hat: [['none', 'No hat'], ['party', 'Party hat'], ['cowboy', 'Cowboy'], ['cap', 'Backwards cap'], ['crown', 'Crown'], ['shades', 'Shades']],
  sticker: [['none', 'No sticker'], ['bolt', 'Bolt'], ['heart', 'Heart'], ['smile', 'Smile'], ['eight', '8 ball'], ['flame', 'Flame'], ['hello', 'Name tag']],
  trail: [['none', 'No trail'], ['sparks', 'Sparks'], ['bubbles', 'Bubbles'], ['confetti', 'Confetti'], ['smoke', 'Smoke']],
};
export const PLAIN = { pattern: 'none', lid: 'none', straw: 'none', hat: 'none', sticker: 'none', trail: 'none' };
export const DICE = [['classic', 'Classic'], ['cherry', 'Cherry'], ['midnight', 'Midnight'], ['gold', 'Gold']];
export const AWARDS = [
  { id: 'sips', title: 'Bottomless', note: 'Most sips' }, { id: 'lucky', title: 'Hot hand', note: 'Luckiest roller' }, { id: 'back', title: 'Slip and slide', note: 'Most sent back' },
  { id: 'dares', title: 'No shame', note: 'Most dares done' }, { id: 'comeback', title: 'Back from the dead', note: 'Biggest comeback' },
];
// Only told in the rundown, not on the shared picture.
export const MORE = [
  { id: 'big', title: 'Can crusher', note: 'Most shotguns' }, { id: 'chugs', title: 'Long pour', note: 'Most chugs' }, { id: 'cups', title: 'Bottoms up', note: 'Most cups finished' },
  { id: 'sixes', title: 'Six magnet', note: 'Most sixes' }, { id: 'bounces', title: 'So close', note: 'Most bounces off Win' }, { id: 'cold', title: 'Cold hand', note: 'Unluckiest roller' },
  { id: 'rules', title: 'Lawmaker', note: 'Most rules made' }, { id: 'skips', title: 'Knows their limit', note: 'Most cards skipped' },
];
