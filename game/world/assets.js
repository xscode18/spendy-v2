// Loads the scanned textures in public/tex once and shares them.
import * as THREE from 'three';
export const base = () => (typeof window !== 'undefined' && window.SENDY_ASSETS) || '';
const cache = new Map(), pending = new Set(), L = new THREE.TextureLoader();
let limit = 2048, aniso = 8;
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
  // Normals need two channels and roughness one (shade.js reads them that way).
  if (/_n$/.test(name)) t.format = THREE.RGFormat; else if (/_r$/.test(name)) t.format = THREE.RedFormat;
  if (!src) { const p = new Promise((r) => L.load(`${base()}tex/${name}.webp`, (o) => { t.source.data = shrink(o.image, limit); for (const c of cache.values()) if (c.name === name) { c.source = t.source; c.needsUpdate = true; } r(); }, undefined, () => { console.warn(`Texture ${name} did not load`); r(); })); pending.add(p); p.then(() => pending.delete(p)); } else if (src.image) t.needsUpdate = true;
  cache.set(key, t); return t;
}
// The usual colour, normal and roughness set for a scanned surface.
export const scan = (name, o) => ({ map: tex(name, o), normalMap: tex(`${name}_n`, o), roughnessMap: tex(`${name}_r`, o) });
export const loaded = () => Promise.all([...pending]);
export const clearAssets = () => { cache.forEach((t) => t.dispose()); cache.clear(); };
