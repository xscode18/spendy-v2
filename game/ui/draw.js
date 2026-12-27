// Little drawings used on buttons and labels: party cups in any style, dice, and a picture of each setting.
import { mix } from './dom.js';
import { pale } from '../features/catalog.js';
let n = 0;
const star = (x, y, r, k = 0.42) => { let d = ''; for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * k : r; d += `${i ? 'L' : 'M'}${(x + Math.cos(a) * q).toFixed(1)} ${(y + Math.sin(a) * q).toFixed(1)}`; } return `${d}Z`; };
const CREAM = '#f6ecd8', INK = '#131f4a', GOLD = '#f3b52e';

const PATTERN = {
  none: () => '',
  stripes: () => `<path d="M14 26h5l2 52h-4zM25 26h5l.6 52h-4zM36 26h5l-1.6 52h-4zM47 26h5l-4 52h-4z" fill="${CREAM}"/>`,
  stars: () => `<path d="${[[19, 38, 5], [45, 38, 5], [32, 72, 4.5], [21, 60, 4], [44, 60, 4], [32, 33, 3.5]].map((a) => star(...a)).join('')}" fill="${CREAM}"/>`,
  dots: () => `<g fill="${CREAM}">${[[17, 36], [27, 36], [37, 36], [47, 36], [22, 45], [42, 45], [18, 54], [46, 54], [22, 63], [42, 63], [20, 72], [29, 72], [38, 72]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.6"/>`).join('')}</g>`,
  checker: () => { let d = ''; for (let y = 0; y < 7; y++) for (let x = 0; x < 6; x++) if ((x + y) % 2) d += `M${11 + x * 7.2} ${31 + y * 7.2}h7.2v7.2h-7.2z`; return `<path d="${d}" fill="${CREAM}" opacity=".9"/>`; },
  flames: () => `<path d="M10 82V62c3 1 4-6 6-13 2 6 4 8 6 6 2-3 2-10 5-15 2 8 5 14 8 13 3-2 2-9 5-13 2 7 4 12 6 10 2-3 2-6 4-8 2 8 4 14 6 15v25z" fill="${GOLD}"/><path d="M10 82V72c4 1 5-6 7-9 2 5 5 6 7 1 2 5 5 7 8 1 3 6 6 5 8 0 3 5 5 6 8 0 2 5 4 6 6 5v12z" fill="#fff1c4"/>`,
  camo: (c) => `<g><path d="M8 30c8-3 14 0 13 6s-8 5-13 9zM30 26c9 1 16 3 13 9s-12 1-14-3zM40 46c8-4 14-2 14 4s-10 6-14 3zM18 52c6-3 12 0 11 6s-12 8-15 2zM34 66c6-4 14 0 11 6s-13 5-13 0z" fill="${mix(c, -0.42)}"/><path d="M24 40c5-3 11 0 9 5s-10 4-11 0zM12 66c5-3 11 1 10 6s-9 4-11 1zM44 58c4-2 8 0 7 4s-7 3-8 0z" fill="${mix(c, 0.42)}"/></g>`,
  splatter: () => `<g fill="${CREAM}"><path d="M20 40c3-6 8-5 10-1s8 1 8 6-7 4-8 9-6 5-8 0-6-6-2-14z"/><circle cx="43" cy="37" r="2.4"/><circle cx="17" cy="60" r="2"/><circle cx="41" cy="61" r="4"/><circle cx="46" cy="54" r="1.5"/><circle cx="31" cy="70" r="2.2"/><circle cx="22" cy="68" r="1.3"/></g>`,
  waves: () => `<g fill="none" stroke="${CREAM}" stroke-width="3.4">${[38, 49, 60, 71].map((y) => `<path d="M8 ${y}q4-6 8 0t8 0 8 0 8 0 8 0 8 0"/>`).join('')}</g>`,
};
const STICKER = {
  none: () => '',
  bolt: () => `<path d="M35 40L24 57h7l-3 13 13-18h-7.5z" fill="${GOLD}" stroke="${INK}" stroke-width="1.8"/>`,
  heart: () => '<path d="M32 69C19 59 21 47 27.5 47c2.5 0 4 2 4.5 3.5.5-1.5 2-3.5 4.5-3.5C43 47 45 59 32 69z" fill="#e8304a" stroke="#fff4e2" stroke-width="2"/>',
  smile: () => `<circle cx="32" cy="56" r="11.5" fill="${GOLD}" stroke="${INK}" stroke-width="1.8"/><path d="M25.5 58.5c2 6 11 6 13 0" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/><path d="M28.5 51v3M35.5 51v3" stroke="${INK}" stroke-width="2.6" stroke-linecap="round"/>`,
  eight: () => `<circle cx="32" cy="56" r="11.5" fill="#14141c" stroke="#fff4e2" stroke-width="1.5"/><circle cx="32" cy="55" r="6" fill="#fff4e2"/><text x="32" y="58.6" font-size="10" text-anchor="middle" font-family="Alfa Slab One,serif" fill="#14141c">8</text>`,
  flame: () => `<path d="M32 40c1 7 10 10 10 18.5S37 71 32 71s-10-4-10-12c0-4 2-6 4-8 0 3 1 4 3 4 2-4 1-9 3-15z" fill="#ff7a1f" stroke="#fff4e2" stroke-width="1.6"/><path d="M32 56c1 4 4 5 4 8.5S34 69 32 69s-4-1-4-4.5 3-5 4-8.5z" fill="#ffd76a"/>`,
  hello: () => `<rect x="19" y="45" width="26" height="21" rx="2.5" fill="#fff4e2"/><path d="M19 47.5a2.5 2.5 0 0 1 2.5-2.5h21a2.5 2.5 0 0 1 2.5 2.5V53H19z" fill="#d5142e"/><path d="M23 61c2-4 3 2 5-1s3 2 5 0 3-2 7 0" fill="none" stroke="${INK}" stroke-width="1.7" stroke-linecap="round"/>`,
};
const LID = {
  none: () => '',
  flat: () => '<path d="M10 22.5h44l1.5 5.5h-47z" fill="#e9eef3"/><path d="M14 19.5h36l2 3.5H12z" fill="#fbf7ef"/><path d="M8.5 28h47" stroke="#8d97ab" stroke-width="1.2"/>',
  dome: () => '<path d="M12 25C12 10 22 7 32 7s20 3 20 18z" fill="#dceaf4" opacity=".62"/><path d="M17 21c1-7 5-9 9-10" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/><path d="M9 24h46l.8 4.5H8.2z" fill="#eef3f7"/>',
};
const STRAW = {
  none: () => '',
  bendy: () => '<path d="M35 34L39 9.5 51 4" fill="none" stroke="#fff4e2" stroke-width="4.6" stroke-linejoin="round"/><path d="M36.5 26l1.2-7M39 12l4-3M46 7.5l4-2" stroke="#d5142e" stroke-width="4.6"/>',
  crazy: () => '<path d="M36 34V21c0-4 8-3 8-7s-9-4-9-8 7-4 13-3" fill="none" stroke="#0f8f8a" stroke-width="4.2" stroke-linecap="round"/><path d="M36 34V21c0-4 8-3 8-7s-9-4-9-8 7-4 13-3" fill="none" stroke="#7ff0dc" stroke-width="1.5" stroke-linecap="round"/>',
  umbrella: () => `<path d="M38 34L44 8" stroke="#a5703a" stroke-width="2.2"/><path d="M29 11C34 1 53 1 60 15c-3-2-5-2-8 0-3-3-5-3-8-1-3-3-6-3-7-2-3-2-5-2-8-1z" fill="#e83e6c"/><path d="M44 14C43 8 44 5 45.5 3.8 49 5 52 9 52 15c-3-3-5-3-8-1z" fill="#ffd76a"/>`,
};
const HAT = {
  none: () => '',
  party: () => `<path d="M32 1l11 24H21z" fill="#1b46c9"/><path d="M28 9.7l9.5 3.3 2 4.5L24 15.8zM22.8 21.3L42 22.5l1 2.5H21z" fill="${GOLD}"/><circle cx="32" cy="3" r="3.6" fill="#fff4e2"/>`,
  cowboy: () => '<path d="M20 19c0-12 5-15 8-12 2 2 6 2 8 0 3-3 8 0 8 12z" fill="#a5682f"/><path d="M4 16c8 5 14 4.5 28 4.5S52 21 60 16c-2 9-12 10.5-28 10.5S6 25 4 16z" fill="#8a5122"/><path d="M20 16.5h24V20H20z" fill="#4a2810"/>',
  cap: () => '<path d="M15 25c0-13 8-18 17-18s17 5 17 18z" fill="#d5142e"/><path d="M15 21.5C8 21 3 22.5 2 26.5h20z" fill="#8f0a1c"/><path d="M26 25c0-5 12-5 12 0z" fill="#0b1a47"/><circle cx="32" cy="7" r="1.9" fill="#fff4e2"/>',
  crown: () => `<path d="M14 26L11 8l10 8L32 4l11 12 10-8-3 18z" fill="${GOLD}" stroke="#a86f10" stroke-width="1.4" stroke-linejoin="round"/><circle cx="32" cy="20.5" r="2.5" fill="#d5142e"/><circle cx="22" cy="21.5" r="1.8" fill="#1b46c9"/><circle cx="42" cy="21.5" r="1.8" fill="#1b46c9"/>`,
  shades: () => '<path d="M9 34h46v4c-1 1-2 1-3 1 0 6-3 8-8 8s-8-3-9-7h-6c-1 4-4 7-9 7s-8-2-8-8c-1 0-2 0-3-1z" fill="#14141c"/><path d="M17 37l6 6M40 37l6 6" stroke="#6f7fae" stroke-width="2.2" stroke-linecap="round"/>',
};
const TRAIL = {
  none: () => '',
  sparks: () => `<path d="${star(12, 70, 7, 0.3)}${star(26, 82, 4.5, 0.3)}${star(8, 50, 4, 0.3)}" fill="#ffd76a"/>`,
  bubbles: () => '<g fill="rgba(190,232,255,.35)" stroke="#d7f1ff" stroke-width="1.6"><circle cx="12" cy="68" r="6.5"/><circle cx="25" cy="81" r="4"/><circle cx="7" cy="50" r="3.6"/></g>',
  confetti: () => '<path d="M5 60l6 2-2 5-6-2z" fill="#ff5c72"/><path d="M15 74l6-3 2 5-6 3z" fill="#6ea2ff"/><path d="M4 77l5-1 1 5-5 1z" fill="#ffd76a"/><path d="M12 48l5 1-1 5-5-1z" fill="#58d69a"/><path d="M27 82l5-2 2 4-5 2z" fill="#fff4e2"/>',
  smoke: () => '<g fill="#e9e3d6"><circle cx="8" cy="78" r="7" opacity=".45"/><circle cx="18" cy="82" r="6" opacity=".7"/><circle cx="6" cy="62" r="5.5" opacity=".4"/><circle cx="16" cy="71" r="7" opacity=".65"/></g>',
};
const turn = (id, at, stops) => { const [a, b, c, d] = at.split(' '); return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${a}" y1="${b}" x2="${c}" y2="${d}">${stops.map(([o, k, q]) => `<stop offset="${o}" stop-color="${k}" stop-opacity="${q}"/>`).join('')}</linearGradient>`; };
// A cup in someone's colour and style. `letter` is left off when there is a sticker to show.
export function cup(color, style = {}, letter = '', cls = '') {
  const s = style || {}, id = `cu${n++}`, dark = mix(color, -0.66), pick = (set, k) => (set[s[k]] || set.none)(color), crowned = s.hat && s.hat !== 'none' && s.hat !== 'shades', trail = s.trail && s.trail !== 'none';
  const body = 'M11 27a21 3.6 0 0 0 42 0l-5.4 51.4q-.2 1.9-2.3 2.4-13.3 2.6-26.6 0-2.1-.5-2.3-2.4z', topped = s.lid === 'dome' || s.lid === 'flat', size = letter.length > 1 ? 17 : 23;
  // Round, not faceted: the light turns along each slanted side, and the lip is a rolled ring with the drink inside it.
  const art = `${topped ? '' : `<ellipse cx="32" cy="26.4" rx="23" ry="3.9" fill="${mix(color, 0.42)}"/><ellipse cx="32" cy="26.7" rx="20.6" ry="2.9" fill="#cdb893"/><ellipse cx="32" cy="27.5" rx="19.4" ry="2.2" fill="#e8a13a"/><path d="M16 26.9q7-1.6 15-1.6" fill="none" stroke="#fff3d0" stroke-width=".9" stroke-linecap="round" opacity=".8"/>`}${s.straw && s.straw !== 'none' ? pick(STRAW, 'straw') : ''}<path d="${body}" fill="${color}"/><g clip-path="url(#${id})">${pick(PATTERN, 'pattern')}<path d="M8 24h48v60H8z" fill="url(#${id}l)"/><path d="M8 24h48v60H8z" fill="url(#${id}r)"/><path d="M8 24h48v60H8z" fill="url(#${id}v)"/><g fill="none"><path d="M8 34.6q24 4.4 48 0M8 73.6q24 4.4 48 0" stroke="#0a0620" stroke-width="1.2" opacity=".3"/><path d="M8 35.9q24 4.4 48 0M8 74.9q24 4.4 48 0" stroke="#fff" stroke-width="1" opacity=".36"/></g></g>`
    + `${s.sticker && s.sticker !== 'none' ? pick(STICKER, 'sticker') : letter ? `<text x="32" y="${53 + size * 0.36}" font-size="${size}" text-anchor="middle" font-family="Alfa Slab One,Rockwell,serif" fill="${pale(color) ? INK : '#fff6e6'}" stroke="${pale(color) ? '#fff6e6' : mix(color, -0.55)}" stroke-width="3.5" paint-order="stroke" stroke-linejoin="round">${letter.replace(/[<>&]/g, '')}</text>` : ''}`
    + `<path d="M9 26.4a23 3.9 0 0 0 46 0q.7 0 .5 1.5l-.2 1.2q-23.3 7.6-46.6 0l-.2-1.2q-.2-1.5.5-1.5z" fill="${mix(color, 0.14)}"/><path d="M8.7 29.1q23.3 7.6 46.6 0l.2-1.2q-23.5 7.2-47 0z" fill="${mix(color, -0.45)}" opacity=".6"/><path d="M11.5 28.1q9 2.9 20 3" fill="none" stroke="#fff" stroke-width="1.5" opacity=".75" stroke-linecap="round"/>${pick(LID, 'lid')}${pick(HAT, 'hat')}`;
  return `<svg class="cup ${cls}" viewBox="${crowned || s.lid === 'dome' || (s.straw && s.straw !== 'none') || trail ? '0 0 64 85' : '0 12 64 73'}" aria-hidden="true" focusable="false"><defs><clipPath id="${id}"><path d="${body}"/></clipPath>${turn(`${id}l`, '11 28 32 25.8', [[0, dark, 0.6], [0.14, dark, 0.15], [0.24, '#fff', 0.12], [0.4, '#fff', 0.5], [0.58, '#fff', 0.14], [1, '#fff', 0]])}${turn(`${id}r`, '53 28 25 25', [[0, dark, 0.85], [0.16, dark, 0.6], [0.5, dark, 0.2], [1, dark, 0]])}${turn(`${id}v`, '32 30 32 82', [[0, dark, 0.4], [0.14, dark, 0], [0.6, dark, 0], [1, dark, 0.4]])}</defs>${trail ? `${pick(TRAIL, 'trail')}<g transform="translate(18 -2) rotate(14 32 60) scale(.8)">${art}</g>` : art}</svg>`;
}

const DIE = { classic: ['#fbf1de', '#e2d2b4', '#c2ae8c', '#d5142e', '#1b46c9'], cherry: ['#e5394f', '#b8152b', '#840a1b', '#fff1dc', '#fff1dc'], midnight: ['#31407f', '#17225a', '#0b1238', '#ffd76a', '#ffd76a'], gold: ['#ffdf8a', '#e2a62c', '#a56f12', '#3a2204', '#3a2204'] };
export function die(kind) {
  const [a, b, c, p, q] = DIE[kind] || DIE.classic, pip = (x, y, rx, ry, f) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}"/>`;
  return `<svg class="die" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><g stroke-linejoin="round" stroke-width="3.5"><path d="M32 6L56 17 32 29 8 17z" fill="${a}" stroke="${a}"/><path d="M8 20l22.5 11.5V58L10 46.5z" fill="${b}" stroke="${b}"/><path d="M56 20L33.5 31.5V58L54 46.5z" fill="${c}" stroke="${c}"/></g>${pip(32, 17.5, 5.6, 3, p)}${pip(14, 28, 2.2, 3, q)}${pip(25, 48.5, 2.2, 3, q)}${pip(19.5, 38, 2.2, 3, q)}${pip(39, 36, 2.2, 3, q)}${pip(50, 30.5, 2.2, 3, q)}${pip(39, 49.5, 2.2, 3, q)}${pip(50, 43.5, 2.2, 3, q)}</svg>`;
}

// A photograph of each setting, taken in the game itself (public/tex/spot_*.webp).
export const view = (id) => `<img class="view" src="${(typeof window !== 'undefined' && window.SENDY_ASSETS) || ''}tex/spot_${id}.webp" alt="" width="360" height="288" decoding="async" draggable="false">`;
