// Loads the scanned textures in public/tex once and shares them.
import * as THREE from 'three';
import { packFile, packs } from './pack.js';
export const base = () => (typeof window !== 'undefined' && window.SENDY_ASSETS) || '';
const cache = new Map(), pending = new Set(), L = new THREE.TextureLoader(); L.setCrossOrigin(undefined); // our own files: the interface, the scene and the page's early download can then share one request
let limit = 2048, aniso = 8, quick = false; const more = []; let sharp; const sharpened = new Promise((r) => { sharp = r; });
// The largest scans have a half-size copy in tex/s (tools/build-first-textures.py). Levels that need no more use only
// that, and a first visit starts with it, unpacked, so nothing stands between the download and the first picture:
// `sharpen` fetches the full ones and packs the rest once the game is on screen.
const FIRST = new Set('paint paint_n table table_n mosaic mosaic_n oak plaster coping patio cracks'.split(' '));
export function startQuick(v) { quick = v; }
// Only a visitor with nothing saved yet waits for a download: returning ones and the phone apps have every file already.
export const newcomer = () => typeof navigator !== 'undefined' && !navigator.serviceWorker?.controller && !(typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.());
// For pictures used outside the 3D scene: the address to use now, and `then` with the full one when that is better.
export function picture(name, then) { const full = `tex/${name}.webp`; if (!FIRST.has(name) || !newcomer()) return full; sharpened.then(() => { if (limit <= 512 || typeof Image === 'undefined') return; const i = new Image(); i.onload = () => then(full); i.src = base() + full; }); return `tex/s/${name}.webp`; }
// Heavy extras wait on a first load: their files travel once the first surfaces are in, and are only opened when the first
// picture is on screen (`curtain`), because unpacking models would hold that up.
let curtain; const shown = new Promise((r) => { curtain = r; }); export { curtain };
export const turn = (url) => (quick ? Promise.resolve().then(loaded).then(() => { fetch(url).then((r) => r.arrayBuffer()).catch(() => {}); return shown; }) : Promise.resolve());
// The largest scan a quality level keeps. Call before anything loads.
export function setAssetLimit(px, an = 8) { limit = px; aniso = an; }
// Shrinks an image that is larger than `max` on its long side.
export function shrink(img, max) {
  const w = img?.width || 0, h = img?.height || 0, k = max / Math.max(w, h, 1); if (k >= 1 || typeof document === 'undefined') return img;
  const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height); img.close?.(); return c;
}
export function tex(name, { srgb = !/_[nr]$/.test(name), repeat, aniso: an = aniso, clamp } = {}) {
  const key = `${name}|${repeat || ''}`; if (cache.has(key)) return cache.get(key);
  let src = null; for (const t of cache.values()) if (t.name === name) { src = t; break; }
  const t = src ? src.clone() : new THREE.Texture(); t.name = name; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (!clamp) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.min(an, aniso); if (repeat) t.repeat.set(...repeat);
  // Normals need two channels and roughness one. A shader of your own must read a normal map as sNrm(texture2D(map, uv)).
  if (src?.isCompressedTexture) t.isCompressedTexture = true; else if (/_n$/.test(name)) t.format = THREE.RGFormat; else if (/_r$/.test(name)) t.format = THREE.RedFormat;
  if (!src) { const small = FIRST.has(name) && (quick || limit <= 512), p = bring(name, small ? 's/' : '', quick); if ((small && limit > 512) || (quick && packs() && !/_r$/.test(name))) more.push([name, small && limit <= 512 ? 's/' : '']); pending.add(p); p.then(() => pending.delete(p)); } else if (src.source.dataReady === false) t.version++; else if (src.image) t.needsUpdate = true;
  cache.set(key, t); return t;
}
// The usual colour, normal and roughness set for a scanned surface.
export const scan = (name, o) => ({ map: tex(name, o), normalMap: tex(`${name}_n`, o), roughnessMap: tex(`${name}_r`, o) });
// Decoding a picture away from the main thread, the right way up for the graphics chip. An ordinary image is decoded a second
// time while it is sent there. Older Safari ignores the options, so a picture two pixels high is tried first.
let turns; const flips = () => (turns ||= (async () => { try { const c = document.createElement('canvas'); c.width = 1; c.height = 2; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#fff'; g.fillRect(0, 0, 1, 1); const b = await createImageBitmap(await new Promise((r) => c.toBlob(r)), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); g.clearRect(0, 0, 1, 2); g.drawImage(b, 0, 0); return g.getImageData(0, 1, 1, 1).data[3] > 200 && g.getImageData(0, 0, 1, 1).data[3] < 50; } catch { return false; } })());
async function decoded(url) { if (!(await flips())) return null; try { const r = await fetch(url); return r.ok ? await createImageBitmap(await r.blob(), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) : null; } catch { return null; } }
function bring(name, from, plain) {
  const url = `${base()}tex/${from}${name}.webp`, all = () => [...cache.values()].filter((c) => c.name === name);
  return (plain || /_r$/.test(name) ? Promise.resolve(false) : packFile(url, name, all, limit)).then((ok) => ok || (plain ? decoded(url) : null)).then((b) => { if (b && b !== true) { const s = new THREE.Source(shrink(b, limit)); for (const c of all()) { if (c.version) c.dispose(); c.source = s; c.flipY = false; c.needsUpdate = true; } } return b; }).then((ok) => ok || new Promise((r) => L.load(url, async (o) => { try { await o.image.decode?.(); } catch {} const s = new THREE.Source(shrink(o.image, limit)); for (const c of all()) { if (c.version) c.dispose(); c.source = s; c.flipY = true; c.needsUpdate = true; } r(); }, undefined, () => { if (from) { r(bring(name, '')); return; } console.warn(`Texture ${name} did not load`); r(); })));
}
// One after the other, so it never gets in the way of the game.
export async function sharpen() { quick = false; while (more.length) { const [name, from] = more.shift(); if ([...cache.values()].some((c) => c.name === name)) await bring(name, from); } sharp(); }
// A setting that was put away takes its pictures along.
export function discard(t) { for (const [k, v] of cache) if (v === t) cache.delete(k); }
export const loaded = () => Promise.all([...pending]);
export const clearAssets = () => { cache.forEach((t) => t.dispose()); cache.clear(); };
