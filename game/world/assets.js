// Loads the scanned textures in public/tex once and shares them.
import * as THREE from 'three';
export const base = () => (typeof window !== 'undefined' && window.SENDY_ASSETS) || '';
const cache = new Map(), pending = new Set(), L = new THREE.TextureLoader();
export function tex(name, { srgb = !/_[nr]$/.test(name), repeat, aniso = 8, clamp } = {}) {
  const key = `${name}|${repeat || ''}`; if (cache.has(key)) return cache.get(key);
  const src = [...cache.values()].find((t) => t.name === name), t = src ? src.clone() : new THREE.Texture(); t.name = name; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; if (!clamp) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (repeat) t.repeat.set(...repeat);
  if (!src) { const p = new Promise((r) => L.load(`${base()}tex/${name}.webp`, (o) => { for (const c of cache.values()) if (c.name === name) { c.image = o.image; c.source = o.source; c.needsUpdate = true; } r(); }, undefined, () => { console.warn(`Texture ${name} did not load`); r(); })); pending.add(p); p.then(() => pending.delete(p)); } else if (src.image) t.needsUpdate = true;
  cache.set(key, t); return t;
}
// The usual colour, normal and roughness set for a scanned surface.
export const scan = (name, o) => ({ map: tex(name, o), normalMap: tex(`${name}_n`, o), roughnessMap: tex(`${name}_r`, o) });
export const loaded = () => Promise.all([...pending]);
export const clearAssets = () => { cache.forEach((t) => t.dispose()); cache.clear(); };
