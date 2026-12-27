// Shared lists that the menus show and the 3D world builds. Ids are saved on the device, so never rename one.
export const THEMES = [
  { id: 'pool', name: 'The Empty Pool', note: 'Golden hour at the bottom of a drained pool.' },
  { id: 'rooftop', name: 'Rooftop', note: 'City lights, string bulbs, warm night air.' },
  { id: 'beach', name: 'Bonfire', note: 'Fire on one side, dark sea on the other.' },
  { id: 'cabin', name: 'Snowed In', note: 'A cabin porch while the snow comes down.' },
];
export const COLORS = ['#e3203b', '#2468f2', '#14a05a', '#f5a800', '#7c3aed', '#ff6b1a', '#e83e9c', '#0aa3a3', '#0c1f5c', '#8bbf1f', '#8a4b22', '#4fb4f5', '#a3123f', '#5b6b8c', '#c77dff', '#1d6b4a'];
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
