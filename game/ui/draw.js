// Little drawings used on buttons and labels: party cups in any style, dice, and a painted view of each setting.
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
// A cup in someone's colour and style. `letter` is left off when there is a sticker to show.
export function cup(color, style = {}, letter = '', cls = '') {
  const s = style || {}, id = `cu${n++}`, pick = (set, k) => (set[s[k]] || set.none)(color), crowned = s.hat && s.hat !== 'none' && s.hat !== 'shades', trail = s.trail && s.trail !== 'none';
  const body = 'M11.5 28h41l-5 51.5q-.3 2.5-3 2.5h-25q-2.7 0-3-2.5z', size = letter.length > 1 ? 17 : 23;
  const art = `${s.straw && s.straw !== 'none' ? pick(STRAW, 'straw') : ''}${s.lid === 'dome' || s.lid === 'flat' ? '' : `<ellipse cx="32" cy="27" rx="21.5" ry="4.2" fill="${mix(color, 0.25)}"/><ellipse cx="32" cy="27.5" rx="18.5" ry="2.8" fill="#e8a13a"/>`}<path d="${body}" fill="${color}"/><g clip-path="url(#${id})">${pick(PATTERN, 'pattern')}<path d="M10 28h11l3 54H12z" fill="#fff" opacity=".2"/><path d="M42 28h14v54H39z" fill="#0a0620" opacity=".24"/><path d="M8 34.5h48M8 74.5h48" stroke="#0a0620" stroke-width="1.3" opacity=".28"/><path d="M8 36h48M8 76h48" stroke="#fff" stroke-width="1.1" opacity=".34"/></g>`
    + `${s.sticker && s.sticker !== 'none' ? pick(STICKER, 'sticker') : letter ? `<text x="32" y="${53 + size * 0.36}" font-size="${size}" text-anchor="middle" font-family="Alfa Slab One,Rockwell,serif" fill="${pale(color) ? INK : '#fff6e6'}" stroke="${pale(color) ? '#fff6e6' : mix(color, -0.55)}" stroke-width="3.5" paint-order="stroke" stroke-linejoin="round">${letter.replace(/[<>&]/g, '')}</text>` : ''}`
    + `<path d="M9.5 25.5h45q1.5 0 1.2 1.5l-.4 2q-.2 1.2-1.6 1.2H10.3q-1.4 0-1.6-1.2l-.4-2q-.3-1.5 1.2-1.5z" fill="${mix(color, 0.16)}"/><path d="M10 27h26" stroke="#fff" stroke-width="1.3" opacity=".6" stroke-linecap="round"/>${pick(LID, 'lid')}${pick(HAT, 'hat')}`;
  return `<svg class="cup ${cls}" viewBox="${crowned || s.lid === 'dome' || (s.straw && s.straw !== 'none') || trail ? '0 0 64 85' : '0 12 64 73'}" aria-hidden="true" focusable="false"><defs><clipPath id="${id}"><path d="${body}"/></clipPath></defs>${trail ? `${pick(TRAIL, 'trail')}<g transform="translate(18 -2) rotate(14 32 60) scale(.8)">${art}</g>` : art}</svg>`;
}

const DIE = { classic: ['#fbf1de', '#e2d2b4', '#c2ae8c', '#d5142e', '#1b46c9'], cherry: ['#e5394f', '#b8152b', '#840a1b', '#fff1dc', '#fff1dc'], midnight: ['#31407f', '#17225a', '#0b1238', '#ffd76a', '#ffd76a'], gold: ['#ffdf8a', '#e2a62c', '#a56f12', '#3a2204', '#3a2204'] };
export function die(kind) {
  const [a, b, c, p, q] = DIE[kind] || DIE.classic, pip = (x, y, rx, ry, f) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}"/>`;
  return `<svg class="die" viewBox="0 0 64 64" aria-hidden="true" focusable="false"><g stroke-linejoin="round" stroke-width="3.5"><path d="M32 6L56 17 32 29 8 17z" fill="${a}" stroke="${a}"/><path d="M8 20l22.5 11.5V58L10 46.5z" fill="${b}" stroke="${b}"/><path d="M56 20L33.5 31.5V58L54 46.5z" fill="${c}" stroke="${c}"/></g>${pip(32, 17.5, 5.6, 3, p)}${pip(14, 28, 2.2, 3, q)}${pip(25, 48.5, 2.2, 3, q)}${pip(19.5, 38, 2.2, 3, q)}${pip(39, 36, 2.2, 3, q)}${pip(50, 30.5, 2.2, 3, q)}${pip(39, 49.5, 2.2, 3, q)}${pip(50, 43.5, 2.2, 3, q)}</svg>`;
}

/* ----- a gouache postcard of each setting ----- */
const bulbs = (y, sag, k = 9) => { let o = `<path d="M-4 ${y}Q60 ${y + sag * 2} 124 ${y - 2}" fill="none" stroke="#1a1020" stroke-width="1"/>`; for (let i = 1; i < k; i++) { const t = i / k, x = -4 + 128 * t, yy = y * (1 - t) ** 2 + 2 * t * (1 - t) * (y + sag * 2) + (y - 2) * t * t; o += `<circle cx="${x.toFixed(1)}" cy="${(yy + 2.5).toFixed(1)}" r="4.6" fill="#ffd27a" opacity=".28"/><circle cx="${x.toFixed(1)}" cy="${(yy + 2.5).toFixed(1)}" r="1.8" fill="#fff0c4"/>`; } return o; };
const table = (top, side, leg) => `<path d="M34 70h52l9 9H25z" fill="${top}"/><path d="M25 79h70v4H25z" fill="${side}"/><path d="M29 83h4v13h-4zM87 83h4v13h-4z" fill="${leg}"/><path d="M41 63.5h8l-1.2 9h-5.6z" fill="#d5142e"/><path d="M41 63.5h8l-.3 2h-7.4z" fill="#fff1dc"/><path d="M55 65h7l-1 8.5h-5z" fill="#2458e0"/><path d="M55 65h7l-.2 1.7h-6.6z" fill="#fff1dc"/><path d="M69 63.5h8l-1.2 9h-5.6z" fill="#f0a80c"/><path d="M69 63.5h8l-.3 2h-7.4z" fill="#fff1dc"/>`;
const VIEW = {
  pool: () => `<path d="M0 0h120v34H0z" fill="#f5a45c"/><path d="M0 0h120v13Q60 24 0 12z" fill="#e8706a"/><circle cx="24" cy="24" r="9" fill="#ffe3a0"/><path d="M62 27c4-9 12-8 14-3 5-7 14-5 15 1 6-5 15-3 17 3h12v8H56z" fill="#5d4a3c"/><path d="M0 31h120v5H0z" fill="#e6d3b0"/><path d="M0 36h120v2H0z" fill="#9c8462"/><path d="M0 38h120v36H0z" fill="#3f9fb4"/><path d="M0 38h120v7H0z" fill="#173f8c"/><path d="${Array.from({ length: 12 }, (_, i) => `M${i * 10 + (i % 2) * 2} 39.5h5v4h-5z`).join('')}" fill="#e9f2ea"/><path d="M0 45h120v4Q70 55 0 50z" fill="#2c7d97"/><path d="M0 74q60-7 120 0v22H0z" fill="#66b9c0"/><path d="M8 82q14-4 30 0-14 5-30 0zM84 90q12-3 26 0-12 3-26 0z" fill="#3c8fa5"/><path d="M98 26v40M109 26v40M98 48h11M98 56h11M98 64h11M98 27q0-6-5-6M109 27q0-6-5-6" fill="none" stroke="#eee6d6" stroke-width="2.2"/><text x="22" y="65" font-size="12" font-family="Alfa Slab One,serif" fill="#e9f2ea" opacity=".85">5 FT</text>${table('#c4823f', '#7c4519', '#4a270e')}`,
  rooftop: () => `<path d="M0 0h120v96H0z" fill="#17224f"/><path d="M0 34h120v34H0z" fill="#4b3f86"/><path d="M0 48h120v20H0z" fill="#a4577f"/><path d="M0 40h12V28h12v14h8V20h14v22h7V32h13v8h8V16h5v-6h3v6h6v26h9V30h13v12h10v28H0z" fill="#10183c"/><path d="${[[15, 32], [19, 36], [35, 25], [40, 29], [35, 34], [57, 36], [62, 40], [77, 21], [82, 26], [77, 32], [101, 35], [106, 39], [40, 40], [82, 38]].map(([x, y]) => `M${x} ${y}h2.2v2.6h-2.2z`).join('')}" fill="#ffd27a"/><path d="M96 40l3-6h14l3 6zM98 40h16v13H98zM99 53h2v10h-2zM111 53h2v10h-2z" fill="#2c1f34"/><path d="M0 60h120v10H0z" fill="#6d3f36"/><path d="M0 58h120v3H0z" fill="#b98f74"/><path d="M0 70h120v26H0z" fill="#3a2c3c"/><path d="M0 78h120M0 86h120" stroke="#251a2a" stroke-width="1.2"/>${bulbs(16, 13)}${table('#c08044', '#6e3f1c', '#1f1522')}`,
  beach: () => `<path d="M0 0h120v44H0z" fill="#25306e"/><path d="M0 20h120v24H0z" fill="#6b4684"/><path d="M0 33h120v11H0z" fill="#e0705a"/><path d="M0 43h120v21H0z" fill="#1c3f63"/><path d="M12 48h22M44 52h30M20 57h18M84 49h20" stroke="#e58b6c" stroke-width="1.3" opacity=".8"/><path d="M0 61q30-4 60 0t60-1v36H0z" fill="#bfd3e6"/><path d="M0 64q30-4 60 0t60-1v33H0z" fill="#8c6650"/><path d="M120 63v33H52q8-26 68-33z" fill="#d9a56c"/><circle cx="103" cy="66" r="24" fill="#ffa24a" opacity=".3"/><circle cx="103" cy="68" r="14" fill="#ffc46a" opacity=".4"/><path d="M103 46c2 9 10 11 10 20s-5 10-10 10-10-2-10-9 5-6 5-11c2 1 2 3 3 4 2-4 1-9 2-14z" fill="#ff7a26"/><path d="M103 59c1 5 5 6 5 11s-2 6-5 6-5-1-5-6 4-6 5-11z" fill="#ffe2a0"/><path d="M90 78l26-5M90 73l26 6" stroke="#4a2f22" stroke-width="3.4" stroke-linecap="round"/><g fill="#fff0d0"><circle cx="18" cy="9" r=".9"/><circle cx="42" cy="14" r=".7"/><circle cx="66" cy="7" r="1"/><circle cx="92" cy="12" r=".7"/><circle cx="108" cy="6" r=".9"/></g>${table('#cf8a4a', '#7a4720', '#3d2316')}`,
  cabin: () => `<path d="M0 0h120v96H0z" fill="#1d2c5a"/><path d="M0 26h120v32H0z" fill="#3d4f86"/><path d="M0 52l22-20 16 13 20-22 24 24 16-13 22 18v14H0z" fill="#8c9cc4"/><path d="M58 23l7 8-5 1-3 4-6-4zM22 32l5 5-6 1-4-1z" fill="#eef2f8"/><path d="${[[8, 60, 12], [24, 62, 9], [104, 62, 11], [116, 60, 9]].map(([x, y, r]) => `M${x} ${y - r * 2.6}l${r * 0.6} ${r}h-${r * 0.3}l${r * 0.5} ${r}h-${r * 0.3}l${r * 0.5} ${r}h-${r * 2}l${r * 0.5}-${r}h-${r * 0.3}l${r * 0.5}-${r}h-${r * 0.3}z`).join('')}" fill="#1c3a44"/><path d="M56 44h42v28H56z" fill="#6e4126"/><path d="M56 51h42M56 58h42M56 65h42" stroke="#4b2a17" stroke-width="1.4"/><path d="M50 47L77 27l27 20-3 3-24-17-24 17z" fill="#f1f4f8"/><circle cx="68" cy="58" r="13" fill="#ffc062" opacity=".3"/><path d="M62 52h12v12H62z" fill="#ffd98a"/><path d="M68 52v12M62 58h12" stroke="#6e4126" stroke-width="1.4"/><path d="M82 53h9v19h-9z" fill="#8c1526"/><path d="M0 70q30-6 60 0t60-1v27H0z" fill="#dfe7f2"/><path d="M0 80q40-6 70 1t50-2v17H0z" fill="#b8c5de"/><g fill="#fff">${[[10, 12], [28, 20], [46, 8], [66, 15], [86, 9], [104, 18], [116, 30], [14, 40], [40, 34], [92, 36], [54, 60], [30, 74], [108, 78], [8, 88], [74, 90]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 1.1 : 1.7}"/>`).join('')}</g>${table('#b87a40', '#6a3c1b', '#34201a')}`,
};
export const view = (id) => `<svg class="view" viewBox="0 0 120 96" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">${(VIEW[id] || VIEW.pool)()}</svg>`;
