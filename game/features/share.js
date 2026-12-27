// Pictures to send around: the winner card and photo mode shots. Both start from a real render of the scene.
import { Matrix4 } from 'three';
import { C, SANS, SLAB, fit, make, round, star } from '../textures.js';
import { base } from '../world/assets.js';
import { pale } from './catalog.js';
import { SHELF_Y, SHELF_Z, V, rng } from '../world/common.js';

// Renders the scene at an exact size, piece by piece (world.picture), and copies it before the browser can show or clear it.
// `pose` may move the camera; everything is put back in the same task, so nothing flickers on screen.
export function grab(world, w, h, back, pose) {
  const [c, g] = make(w, h); if (!g || !world.renderer?.domElement || !world.picture) return null; const k = Math.min(devicePixelRatio || 1, world.ratio), tags = [], shift = world.cam.shift;
  world.cam.setShift(0, true); world.cam.size(w / k, h / k); world.crew.ground?.(); const undo = pose?.(); if (!undo) world.step(0, 0); for (const q of world.cups.values()) if (q.tag.visible) { q.tag.visible = false; tags.push(q.tag); }
  world.picture(w, h, g); for (const t of tags) t.visible = true; if (undo) undo(); back(); world.cam.setShift(shift, true); if (undo) world.step(0, 0); world.render(); return c;
}
// What the winner picture has to hold: every letter whole, and the winner with room for a hat, wherever they stand.
export function heroFrame(letters, top) {
  const z = SHELF_Z, x0 = Math.min(...letters.map((l) => l.home.x - l.w / 2)), x1 = Math.max(...letters.map((l) => l.home.x + l.w / 2)), a = Math.min(x0, top.x - 0.95) - 0.12, b = Math.max(x1, top.x + 0.95) + 0.12;
  return [V(a, SHELF_Y - 0.5, z + 0.4), V(b, SHELF_Y - 0.5, z + 0.4), V(a, top.y, z), V(b, top.y, z), V(top.x - 0.95, top.y + 2.9, top.z), V(top.x + 0.95, top.y + 2.9, top.z)];
}
export const HERO = { pitch: 0.11, yaw: -0.22, side: 0.97, align: -0.22 }; // a little from the left, so the winner stands clear of the giant cup
function heroPose(world) {
  const m = world.cam.cam, was = [m.p, m.t, m.vp, m.vt].map((v) => v.clone()), y = SHELF_Y, z = SHELF_Z; world.setSafe(26, 60);
  world.cam.setFree(world.cam.fit(heroFrame(world.hero.letters, world.hero.podium()), HERO.pitch, HERO.yaw, HERO.side, HERO.align)); world.snap(); world.step(0, 0);
  for (const q of world.cups.values()) q.tag.visible = false;
  // A ball in mid-air right in front of the lens would hide the winner.
  const P = world.fx.pong, near = P.items.map((b, i) => [b, i]).filter(([b]) => b.on && b.p.z > z + 0.2 && b.p.y > y - 1), keep = near.map(([, i]) => { const k = new Matrix4(); P.m.getMatrixAt(i, k); return k; }), none = new Matrix4().makeScale(0, 0, 0); near.forEach(([, i]) => P.m.setMatrixAt(i, none)); P.m.instanceMatrix.needsUpdate = true;
  return () => { near.forEach(([, i], j) => P.m.setMatrixAt(i, keep[j])); P.m.instanceMatrix.needsUpdate = true; world.cam.setFree(null); [m.p, m.t, m.vp, m.vt].forEach((v, i) => v.copy(was[i])); };
}
const image = (n) => new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = `${base()}tex/${n}.webp`; });
const blobOf = (c, type = 'image/png', q) => new Promise((r) => c.toBlob(r, type, q));

const W = 1080, H = 1920;
function speckle(g, x, y, w, h, seed, n = 900, k = 1) { const R = rng(seed); for (let i = 0; i < n; i++) { g.fillStyle = R() > 0.45 ? `rgba(90,60,40,${R() * 0.13 * k})` : `rgba(255,255,255,${R() * 0.3 * k})`; const s = 0.6 + R() * 1.9; g.fillRect(x + R() * w, y + R() * h, s * (R() > 0.85 ? 5 : 1), s); } }
function stock(g, x, y, w, h, r, seed) { g.save(); g.shadowColor = 'rgba(8,6,20,.55)'; g.shadowBlur = 26; g.shadowOffsetY = 12; g.fillStyle = '#f3ead9'; round(g, x, y, w, h, r); g.fill(); g.restore(); g.save(); round(g, x, y, w, h, r); g.clip(); const k = g.createLinearGradient(x, y, x + w * 0.3, y + h); k.addColorStop(0, 'rgba(255,255,255,.35)'); k.addColorStop(1, 'rgba(150,110,70,.16)'); g.fillStyle = k; g.fillRect(x, y, w, h); speckle(g, x, y, w, h, seed, Math.round((w * h) / 260)); g.restore(); }
function tape(g, x, y, w, h, rot, seed) { const R = rng(seed); g.save(); g.translate(x, y); g.rotate(rot); g.shadowColor = 'rgba(10,8,20,.35)'; g.shadowBlur = 8; g.shadowOffsetY = 3; g.fillStyle = 'rgba(232,212,160,.86)'; g.beginPath(); const n = 9; for (let i = 0; i <= n; i++) g.lineTo(-w / 2 + (i % 2 ? 7 : 0) + R() * 3, -h / 2 + (h * i) / n); for (let i = n; i >= 0; i--) g.lineTo(w / 2 - (i % 2 ? 7 : 0) - R() * 3, -h / 2 + (h * i) / n); g.closePath(); g.fill(); g.shadowColor = 'transparent'; g.clip(); for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${R() > 0.5 ? '255,250,225' : '120,90,40'},${R() * 0.12})`; g.fillRect(-w / 2 + R() * w, -h / 2, 1 + R() * 5, h); } g.restore(); }
// Wood type with depth, like the letters on the table.
function shout(g, s, x, y, size, face, side, deep) { g.save(); g.font = `${size}px ${SLAB}`; g.textAlign = 'center'; g.lineJoin = 'round'; g.shadowColor = 'rgba(6,6,22,.55)'; g.shadowBlur = 24; g.shadowOffsetY = 14; g.fillStyle = g.strokeStyle = side; g.lineWidth = size * 0.1; g.strokeText(s, x, y + deep); g.shadowColor = 'transparent'; for (let i = deep; i >= 0; i -= 1.5) { g.strokeText(s, x, y + i); } g.lineWidth = size * 0.035; g.strokeStyle = 'rgba(255,255,255,.28)'; g.strokeText(s, x, y - 1.5); g.fillStyle = face; g.fillText(s, x, y); g.restore(); }
function chip(g, p, x, y, r) { g.save(); g.shadowColor = 'rgba(10,8,20,.4)'; g.shadowBlur = 8; g.shadowOffsetY = 4; g.fillStyle = '#fffaf0'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.restore(); g.fillStyle = p.color; g.beginPath(); g.arc(x, y, r - 5, 0, 7); g.fill(); const k = g.createLinearGradient(0, y - r, 0, y + r); k.addColorStop(0, 'rgba(255,255,255,.35)'); k.addColorStop(0.5, 'rgba(255,255,255,0)'); k.addColorStop(1, 'rgba(0,0,30,.28)'); g.fillStyle = k; g.fill(); g.strokeStyle = 'rgba(0,0,30,.18)'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, r - 11, 0, 7); g.stroke(); g.fillStyle = pale(p.color) ? '#0b1a47' : '#fffaf0'; g.textAlign = 'center'; g.font = `${(p.tag || '').length > 1 ? r * 0.72 : r * 0.98}px ${SLAB}`; g.fillText(p.tag || '?', x, y + r * 0.34); }

// Up to six tickets: awards first, then the places behind the winner.
export function tickets({ winner, order, awards }) {
  const out = awards.slice(0, 5).map((a) => ({ p: a.player, top: a.title, a: a.player.name, b: a.value })), word = ['', 'Second place', 'Third place', 'Fourth place', 'Fifth place', 'Sixth place'];
  order.filter((p) => p !== winner).forEach((p, i) => { if (out.length < 6 && word[i + 1]) out.push({ p, top: word[i + 1], a: p.name, b: p.done ? `${p.rolls} ${p.rolls === 1 ? 'roll' : 'rolls'}` : `${34 - p.pos} ${34 - p.pos === 1 ? 'tile' : 'tiles'} away` }); }); return out;
}
// Painted in a few pieces, so the button that was pressed can move meanwhile.
const breath = () => new Promise((r) => setTimeout(r, 0));
export async function winnerCard(world, over, back) {
  const shot = grab(world, 940, 1130, back, () => heroPose(world)); if (!shot) return null; await breath(); const [c, g] = make(W, H), [wood, paint] = await Promise.all([image('table'), image('paint')]); try { await document.fonts.load(`700 30px Barlow`); } catch {}
  // The table itself is the background, lit from the left like the scene.
  g.fillStyle = '#5a3a22'; g.fillRect(0, 0, W, H); if (wood) { const s = 1180; for (let y = 0; y < H; y += s) g.drawImage(wood, -40, y, s, s); } g.globalCompositeOperation = 'multiply'; g.fillStyle = '#8f7f94'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
  let k = g.createRadialGradient(180, 200, 80, W / 2, H / 2, 1250); k.addColorStop(0, 'rgba(255,190,110,.34)'); k.addColorStop(0.5, 'rgba(255,150,90,.03)'); k.addColorStop(1, 'rgba(8,8,40,.66)'); g.fillStyle = k; g.fillRect(0, 0, W, H);
  // The print, taped down.
  g.save(); g.translate(W / 2, 650); g.rotate(-0.021); stock(g, -490, -585, 980, 1170, 5, 7); g.drawImage(shot, -462, -557, 924, 1111); g.lineWidth = 2; g.strokeStyle = 'rgba(30,20,20,.35)'; g.strokeRect(-462, -557, 924, 1111); k = g.createLinearGradient(-462, -557, 300, 500); k.addColorStop(0, 'rgba(255,255,255,.16)'); k.addColorStop(0.32, 'rgba(255,255,255,.02)'); k.addColorStop(0.33, 'rgba(255,255,255,0)'); g.fillStyle = k; g.fillRect(-462, -557, 924, 1111); g.restore();
  await breath(); tape(g, 112, 104, 210, 58, -0.72, 3); tape(g, W - 104, 88, 210, 58, 0.66, 4);
  // Name and the line everyone wants to post.
  const name = over.winner.name.toUpperCase(), [, m] = make(4), size = fit(m, name, 900, 200); shout(g, name, W / 2, 1150, size, '#fff5e0', '#a80f24', 20);
  g.save(); g.translate(W / 2, 1252); g.rotate(0.012); g.shadowColor = 'rgba(8,6,20,.5)'; g.shadowBlur = 18; g.shadowOffsetY = 9; g.fillStyle = C.blue; g.beginPath(); g.moveTo(-262, -50); g.lineTo(262, -50); g.lineTo(236, 0); g.lineTo(262, 50); g.lineTo(-262, 50); g.lineTo(-236, 0); g.closePath(); g.fill(); g.shadowColor = 'transparent'; g.clip(); if (paint) { g.globalAlpha = 0.28; g.globalCompositeOperation = 'soft-light'; g.drawImage(paint, -262, -60, 524, 524); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; } k = g.createLinearGradient(0, -50, 0, 50); k.addColorStop(0, 'rgba(255,255,255,.2)'); k.addColorStop(1, 'rgba(0,0,30,.3)'); g.fillStyle = k; g.fillRect(-262, -50, 524, 100); g.fillStyle = '#fff5e0'; g.textAlign = 'center'; g.font = `62px ${SLAB}`; g.fillText('SENT IT', 0, 22); g.fillStyle = C.gold; for (const x of [-196, 196]) { star(g, x, 1, 20); g.fill(); } g.restore();
  await breath(); const list = tickets(over), rows = Math.ceil(list.length / 2), th = 142, gap = 18, tw = 478, y0 = 1330 + (3 - rows) * 40;
  list.forEach((t, i) => { const lone = i === list.length - 1 && list.length % 2, x = lone ? (W - tw) / 2 : 50 + (i % 2) * (tw + 24), y = y0 + Math.floor(i / 2) * (th + gap), R = rng(i * 7 + 2); g.save(); g.translate(x + tw / 2, y + th / 2); g.rotate((R() - 0.5) * 0.022); stock(g, -tw / 2, -th / 2, tw, th, 14, i + 20); g.strokeStyle = 'rgba(200,23,44,.8)'; g.lineWidth = 3; round(g, -tw / 2 + 9, -th / 2 + 9, tw - 18, th - 18, 8); g.stroke(); chip(g, t.p, -tw / 2 + 74, 0, 46); g.textAlign = 'left'; g.fillStyle = '#131f4a'; const tx = -tw / 2 + 136, room = tw - 158; fit(g, t.top, room, 35); g.fillText(t.top, tx, -8); g.fillStyle = '#5a4634'; g.font = `600 29px ${SANS}`; const b = `  ${t.b}`, wb = g.measureText(b).width; g.font = `700 29px ${SANS}`; let n = t.a; while (n.length > 1 && g.measureText(n).width > room - wb) n = n.slice(0, -1); if (n !== t.a) n = `${n.slice(0, -1).trim()}…`; g.fillStyle = '#c8172c'; g.fillText(n, tx, 36); const wn = g.measureText(n).width; g.fillStyle = '#5a4634'; g.font = `600 29px ${SANS}`; g.fillText(b, tx + wn, 36); g.restore(); });
  g.textAlign = 'center'; g.fillStyle = '#fff1d6'; g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = 8; g.font = `46px ${SLAB}`; g.fillText('SENDY', W / 2, 1874); g.font = `600 28px ${SANS}`; g.globalAlpha = 0.86; g.textAlign = 'right'; g.fillText(`${over.count} players`, W / 2 - 122, 1871); g.textAlign = 'left'; g.fillText(`${over.rounds} ${over.rounds === 1 ? 'round' : 'rounds'}`, W / 2 + 122, 1871); g.globalAlpha = 1; g.shadowColor = 'transparent';
  await breath(); const R = rng(5); for (let i = 0; i < 2600; i++) { g.fillStyle = R() > 0.5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.05)'; g.fillRect(R() * W, R() * H, 2, 2); } return blobOf(c);
}
export async function photo(world, w, h, back) {
  const W2 = world.tier === 'low' ? 1080 : 1440, c = grab(world, W2, Math.round(Math.min(2.3, h / w) * W2), back); if (!c) return null; const g = c.getContext('2d'), y = c.height - 46; g.textAlign = 'right'; g.font = `52px ${SLAB}`; g.lineJoin = 'round'; g.lineWidth = 12; g.strokeStyle = 'rgba(11,26,71,.75)'; g.strokeText('SENDY', W2 - 46, y); g.fillStyle = '#fff5e0'; g.fillText('SENDY', W2 - 46, y); return blobOf(c, 'image/jpeg', 0.93);
}

// Hands a picture to the phone's share sheet, or saves it when there is none. Says which one happened.
export async function send(blob, name) {
  if (!blob) return 'failed'; const native = window.Capacitor?.isNativePlatform?.() && window.Capacitor.Plugins;
  if (native?.Share && native.Filesystem) { try { const data = await new Promise((r, x) => { const f = new FileReader(); f.onload = () => r(String(f.result).split(',')[1]); f.onerror = x; f.readAsDataURL(blob); }), { uri } = await native.Filesystem.writeFile({ path: name, data, directory: 'CACHE' }); await native.Share.share({ title: 'Sendy', files: [uri] }); return 'shared'; } catch (e) { return /cancel/i.test(e?.message || '') ? 'cancelled' : 'failed'; } }
  const file = typeof File === 'function' ? new File([blob], name, { type: blob.type }) : null;
  if (file && navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: 'Sendy' }); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; } }
  try { const url = URL.createObjectURL(blob), a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 30000); return 'saved'; } catch { return 'failed'; }
}
