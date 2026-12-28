// Keeps textures small on the GPU. Scans, painted canvases and model textures are turned into ASTC blocks on the
// device, in background workers: one byte a pixel instead of four, with nothing extra to download. Every phone from
// about 2015 on can read them. Where a browser cannot, or has no workers, textures simply stay as they were.
import * as THREE from 'three';
import { astc } from './astc.js';

let on = false, gl = null; const crew = [];
export const packs = () => on;
// What runs inside a worker. Like astc() it is sent as source text and may not use anything outside itself.
function serve(encode) {
  let c = null, g = null; const linear = [];
  // Bilinear, only ever used for less than a halving.
  function resize(px, w, h, W, H) { const o = new Uint8Array(W * H * 4); for (let y = 0, k = 0; y < H; y++) { const v = Math.max(0, ((y + 0.5) * h) / H - 0.5), y0 = v | 0, y1 = Math.min(h - 1, y0 + 1), fy = v - y0; for (let x = 0; x < W; x++) { const u = Math.max(0, ((x + 0.5) * w) / W - 0.5), x0 = u | 0, x1 = Math.min(w - 1, x0 + 1), fx = u - x0, a = (y0 * w + x0) * 4, b = (y0 * w + x1) * 4, d = (y1 * w + x0) * 4, e = (y1 * w + x1) * 4; for (let i = 0; i < 4; i++) o[k++] = (px[a + i] * (1 - fx) + px[b + i] * fx) * (1 - fy) + (px[d + i] * (1 - fx) + px[e + i] * fx) * fy + 0.5; } } return o; }
  // Running-sum box blur, wrapping at the edges, and a height picture turned into a normal map: the same sums as textures.js.
  function blurred(a, w, h, r) { const b = new Float32Array(a.length), o = new Float32Array(a.length), n = r * 2 + 1;
    for (let y = 0; y < h; y++) { let s = 0; for (let i = -r; i <= r; i++) s += a[y * w + ((i + w) % w)]; for (let x = 0; x < w; x++) { b[y * w + x] = s / n; s += a[y * w + ((x + r + 1) % w)] - a[y * w + ((x - r + w) % w)]; } }
    for (let x = 0; x < w; x++) { let s = 0; for (let i = -r; i <= r; i++) s += b[((i + h) % h) * w + x]; for (let y = 0; y < h; y++) { o[y * w + x] = s / n; s += b[((y + r + 1) % h) * w + x] - b[((y - r + h) % h) * w + x]; } } return o; }
  function bump(src, w, h, { strength, soft }) { let a = new Float32Array(w * h); for (let i = 0; i < a.length; i++) a[i] = src[i * 4] / 255; if (soft) { const m = new Float32Array(a.length); for (const r of soft) { const q = r ? blurred(a, w, h, r) : a; for (let i = 0; i < m.length; i++) m[i] += q[i] / soft.length; } a = m; }
    const d = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) { const r0 = y * w, u = ((y + h - 1) % h) * w, v = ((y + 1) % h) * w; for (let x = 0; x < w; x++) { const dx = (a[r0 + (x ? x - 1 : w - 1)] - a[r0 + (x < w - 1 ? x + 1 : 0)]) * strength, dy = (a[v + x] - a[u + x]) * strength, l = 1 / Math.sqrt(dx * dx + dy * dy + 1), i = (r0 + x) * 4; d[i] = (dx * l * 0.5 + 0.5) * 255; d[i + 1] = (dy * l * 0.5 + 0.5) * 255; } } return d; }
  async function run({ kind, flip, max, img, blob, raw, w, h, height, plain, zip }) {
    if (zip) return new Response(new Blob(zip).stream().pipeThrough(new CompressionStream('deflate-raw'))).blob();
    if (blob) img = await createImageBitmap(blob, { colorSpaceConversion: 'none' });
    let px = raw && new Uint8Array(raw); if (height) px = bump(px, w, h, height); if (plain) { const o = new Uint8Array(w * h * 2); for (let i = 0; i < o.length; i += 2) { o[i] = px[i * 2]; o[i + 1] = px[i * 2 + 1]; } return [{ data: o, width: w, height: h }]; } const W0 = img ? img.width : w, H0 = img ? img.height : h, k = Math.min(1, max / Math.max(W0, H0)), W = Math.max(1, Math.round(W0 * k)), H = Math.max(1, Math.round(H0 * k));
    if (img) { c ||= new OffscreenCanvas(1, 1); c.width = W; c.height = H; g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, W, H); img.close(); px = new Uint8Array(g.getImageData(0, 0, W, H).data.buffer); c.width = c.height = 1; }
    else if (k < 1) px = resize(px, w, h, W, H);
    return encode(px, W, H, kind, flip);
  }
  // One at a time, in order, so memory stays flat.
  let last = Promise.resolve(); self.onmessage = (e) => { last = last.then(() => run(e.data)).then((mips) => self.postMessage({ id: e.data.id, mips }, Array.isArray(mips) ? mips.map((m) => m.data.buffer) : []), (x) => self.postMessage({ id: e.data.id, error: String(x) })); };
}
function hire() {
  const w = new Worker(URL.createObjectURL(new Blob([`(${serve})((${astc})())`], { type: 'text/javascript' }))); w.jobs = 0;
  w.onmessage = ({ data }) => { const j = sent.get(data.id); sent.delete(data.id); w.jobs--; if (data.error) console.warn('Texture was not packed:', data.error); if (j) finish(j, data.mips || null); next(); };
  w.onerror = (e) => { e.preventDefault?.(); on = false; for (const j of [...sent.values(), ...queue]) finish(j, null); sent.clear(); queue.length = 0; }; crew.push(w);
}
// Call once, before anything loads.
export function setupPack(renderer) {
  gl = renderer.getContext(); on = false; if (typeof Worker === 'undefined' || typeof OffscreenCanvas === 'undefined' || typeof createImageBitmap === 'undefined' || !renderer.extensions.has('WEBGL_compressed_texture_astc')) return;
  try { if (!crew.length) for (let i = 0; i < ((navigator.hardwareConcurrency || 2) > 2 ? 2 : 1); i++) hire(); on = true; } catch {}
}
// Jobs wait here. What a surface cannot be drawn without goes first; the rest only saves memory. A picture is
// copied when its turn comes, never all of them at once.
const queue = [], sent = new Map(), open = new Set(); let ids = 0, calm = false;
// While the first picture is being put together only what it needs is packed.
export function holdPacking(v) { calm = v; if (!v) next(); }
function finish(j, mips) { open.delete(j); j.done(mips); }
function next() {
  for (;;) { const w = crew.find((q) => q.jobs < 1) || crew.find((q) => q.jobs < 2); if (!w || !queue.length) return; const k = queue.findIndex((q) => q.need); if (k < 0 && calm) return; const j = queue.splice(Math.max(0, k), 1)[0], id = ++ids; w.jobs++; sent.set(id, j);
    Promise.resolve().then(j.make).then((m) => { if (!m) { sent.delete(id); w.jobs--; finish(j, null); next(); return; } const { give = [], ...job } = m; w.postMessage({ max: 4096, flip: true, ...job, id }, give); }).catch((e) => { warn(e); if (sent.delete(id)) { w.jobs--; finish(j, null); next(); } }); }
}
function ask(need, make) { return new Promise((done) => { if (!on) { done(null); return; } const j = { need, make, done: null, end: null }; j.end = new Promise((r) => { j.done = (m) => { done(m); r(); }; }); open.add(j); queue.push(j); next(); }); }
// Resolves when nothing is being packed, or with `need` when nothing is that a surface cannot be drawn without.
export async function packed(need = false) { for (;;) { const l = [...open].filter((j) => j.need || !need); if (!l.length) return; await Promise.all(l.map((j) => j.end)); } }

// A phone has one memory for everything, so the blocks are let go of once the graphics chip has them. `again` gets them
// back if they are ever needed a second time (the browser took the graphics away): a scan is fetched and packed again,
// something we painted is kept squeezed, about a third of its size.
const HOLD = 2500, sizes = (mips) => mips.map((m) => m.data.byteLength), canZip = typeof CompressionStream !== 'undefined' && typeof Response !== 'undefined';
function letGo(s) {
  s.hold = 0; if (!s.dataReady) return; const empty = () => { for (const m of s.mips) m.data = null; s.dataReady = false; }; if (s.again) { empty(); return; } if (!canZip || !on) return;
  const n = sizes(s.mips); ask(false, () => ({ zip: s.mips.map((m) => m.data) })).then((b) => { if (!(b instanceof Blob) || !s.dataReady) return; s.again = async () => { const a = await new Response(b.stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer(); let o = 0; return n.map((l) => ({ data: new Uint8Array(a, (o += l) - l, l) })); }; empty(); });
}
// A phone may take the graphics away at any moment; everything is made again when they are back, so that is no fault.
const warn = (e) => { if (!e?.lost) console.warn(e); };
function heal(s) { return (s.healing ||= s.again().then((mips) => { if (mips) { s.mips.forEach((m, i) => { m.data = mips[i].data; }); s.dataReady = true; } }).catch(warn).finally(() => { s.healing = null; })); }
// three calls this after every upload. Without blocks it has only made room, so they are fetched and sent after it.
function uploaded(t) { const s = t.source; if (!s.mips) return; if (s.dataReady) s.hold ||= setTimeout(letGo, HOLD, s); else heal(s).then(() => { if (s.dataReady) t.needsUpdate = true; }); }
// Gets every picture in `list` ready to be uploaded again.
export const revive = (list) => Promise.all([...list].map((t) => (t.source.mips && !t.source.dataReady ? heal(t.source).then(() => { t.needsUpdate = true; }) : null)));

// Swaps the picture of every texture in `list` (they share one picture) for its packed version.
function fill(list, mips, again = null) {
  const s = new THREE.Source({ width: mips[0].width, height: mips[0].height }); s.mips = mips; s.again = again; for (const t of list) { t.onUpdate = uploaded; if (t.version) t.dispose(); t.isCompressedTexture = true; t.isDataTexture = false; t.source = s; t.mipmaps = mips; t.format = THREE.RGBA_ASTC_4x4_Format; t.type = THREE.UnsignedByteType; t.internalFormat = null; t.generateMipmaps = false; t.flipY = false; t.needsUpdate = true; }
}
// The exact pixels of a picture with see-through parts. A canvas would lose the colour where it is clear. Reading them at once
// would wait until the graphics chip has finished everything it was given, so they are fetched when it passes a mark.
async function pixels(img, w, h) {
  let lost = false; const cv = gl.canvas, off = () => { lost = true; }; cv.addEventListener('webglcontextlost', off, { once: true });
  const tx = gl.createTexture(), fb = gl.createFramebuffer(), old = gl.getParameter(gl.FRAMEBUFFER_BINDING), was = gl.getParameter(gl.TEXTURE_BINDING_2D), flip = gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL), pre = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL), px = new Uint8Array(w * h * 4);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.bindTexture(gl.TEXTURE_2D, tx); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tx, 0); const pb = gl.createBuffer(); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pb); gl.bufferData(gl.PIXEL_PACK_BUFFER, px.byteLength, gl.STREAM_READ); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, 0); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, old); gl.bindTexture(gl.TEXTURE_2D, was); gl.deleteTexture(tx); gl.deleteFramebuffer(fb); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flip); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, pre);
  const mark = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); for (const t = performance.now(); mark && !lost && !gl.isContextLost() && gl.getSyncParameter(mark, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() - t < 8000;) await new Promise((r) => setTimeout(r, 12));
  cv.removeEventListener('webglcontextlost', off); /* the mark and the picture went with them, even if the graphics are back by now */ if (lost || gl.isContextLost()) throw Object.assign(new Error('the graphics were taken away'), { lost: true }); gl.deleteSync(mark); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pb); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.deleteBuffer(pb); return px;
}
const kindOf = (name) => (/_n$/.test(name) ? 'n' : 'c');
// A scan straight from its file. Resolves to false if it has to be loaded the ordinary way.
export async function packFile(url, name, list, max) {
  if (!on) return false; try {
    const r = await fetch(url); if (!r.ok) return false; const blob = await r.blob(), head = new Uint8Array(await blob.slice(0, 32).arrayBuffer()), clear = head[15] === 88 && head[20] & 16; let mips;
    const make = async () => { const again = await fetch(url); if (!again.ok) return null; const b = await again.blob(); if (!clear) return ask(true, () => ({ kind: kindOf(name), max, blob: b })); const img = await createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), px = await pixels(img, img.width, img.height), w = img.width, h = img.height; img.close(); return ask(true, () => ({ kind: kindOf(name), max, raw: px.buffer, w, h, give: [px.buffer] })); };
    if (clear) { const img = await createImageBitmap(blob, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), px = await pixels(img, img.width, img.height), w = img.width, h = img.height; img.close(); mips = await ask(true, () => ({ kind: kindOf(name), max, raw: px.buffer, w, h, give: [px.buffer] })); }
    else mips = await ask(true, () => ({ kind: kindOf(name), max, blob }));
    if (!mips) return false; fill(list(), mips, make); return true;
  } catch (e) { warn(e); return false; }
}
// A height canvas becomes a finished normal map without holding up the game. Until it arrives the surface is flat.
// `plain` returns two exact channels instead of packed blocks.
export function packHeight(t, c, strength, soft, plain = false) {
  const w = c.width, h = c.height, px = c.getContext('2d').getImageData(0, 0, w, h).data; let gone = false; t.addEventListener('dispose', () => { gone = true; });
  return ask(true, () => ({ kind: 'n', raw: px.buffer, w, h, plain, height: { strength, soft }, give: [px.buffer] })).then((mips) => { if (mips && !gone) { if (plain) { t.isDataTexture = true; t.source = new THREE.Source(mips[0]); t.format = THREE.RGFormat; t.unpackAlignment = 1; t.needsUpdate = true; } else fill([t], mips); } return !!mips || gone; });
}
// A texture already in use: a canvas or a model's picture. `normal` says it is one, `max` its largest size.
const busy = new WeakMap(), SMALL = 160;
export function pack(t, { kind = t.colorSpace === THREE.SRGBColorSpace ? 'c' : 'd', max = 4096, clear = false } = {}) {
  const s = t.source, img = t.userData.full || s.data; if (!on || t.isCompressedTexture || t.isDataTexture || t.isRenderTargetTexture || t.isVideoTexture || !img?.width || t.userData.live || Math.max(img.width, img.height) < SMALL || t.format === THREE.RedFormat) return null;
  if (busy.has(s)) { busy.get(s).list.add(t); return busy.get(s).run; } const list = new Set([t]); let gone = false, v = 0; const bye = () => { gone = true; }; t.addEventListener('dispose', bye);
  const run = ask(false, async () => { if (gone) return null; v = t.version; const job = { kind, max, flip: t.flipY }; if (clear) { const px = await pixels(img, img.width, img.height); return { ...job, raw: px.buffer, w: img.width, h: img.height, give: [px.buffer] }; } const b = await createImageBitmap(img); return { ...job, img: b, give: [b] }; })
    .then((mips) => { busy.delete(s); t.removeEventListener('dispose', bye); const full = t.userData.full; t.userData.full = null; if (!mips && !gone) { t.userData.live = true; if (full) { t.dispose(); t.source = new THREE.Source(full); t.needsUpdate = true; } } if (!mips || gone || t.source !== s) return; if (t.version !== v) { t.userData.live = true; return; } fill(list, mips); img.close?.(); });
  busy.set(s, { list, run }); return run;
}
// When a whole table of cups appears at once, their prints would all be sent unpacked in one go. Seen from the board view, half
// the width is plenty for the moment until the packed one is there.
export function brief(t) {
  const c = t.image; if (!on || !c?.width || busy.has(t.source)) return; const s = document.createElement('canvas'), g = s.getContext('2d'); if (!g) return; s.width = c.width >> 1; s.height = c.height >> 1; g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, s.width, s.height); t.userData.full = c; t.source = new THREE.Source(s); t.needsUpdate = true; pack(t);
}
