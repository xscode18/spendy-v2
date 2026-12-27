// Photo mode: walk around the table with one finger, pinch to zoom, two fingers to move.
import { V, clamp, groundAt } from '../world/common.js';

export function createPhoto({ world, ui, root }) {
  let off = null; const F = { p: V(), t: V() }, o = { yaw: 0, pitch: 0.4, dist: 8 }, right = V(), up = V(), ptr = new Map(); let gap = 0, mx = 0, my = 0;
  // The camera stays in front of the board, above whatever is underneath it, and inside the built part of the scene.
  function aim() {
    o.yaw = clamp(o.yaw, -1.15, 1.15); o.pitch = clamp(o.pitch, 0.03, 1.35); o.dist = clamp(o.dist, 2.4, 24); F.t.set(clamp(F.t.x, -3.4, 3.4), clamp(F.t.y, 0.1, 7), clamp(F.t.z, -12, 7.5));
    const c = Math.cos(o.pitch) * o.dist; F.p.set(clamp(F.t.x + Math.sin(o.yaw) * c, -9, 9), F.t.y + Math.sin(o.pitch) * o.dist, clamp(F.t.z + Math.cos(o.yaw) * c, -8, 26)); F.p.y = Math.max(F.p.y, 0.45, groundAt(F.p.x, F.p.z) + 0.6);
  }
  function spread() { const [a, b] = ptr.values(); gap = Math.hypot(a.x - b.x, a.y - b.y); mx = (a.x + b.x) / 2; my = (a.y + b.y) / 2; }
  function pan(dx, dy) { const k = o.dist * 0.0016; right.set(Math.cos(o.yaw), 0, -Math.sin(o.yaw)); up.set(-Math.sin(o.yaw) * Math.sin(o.pitch), Math.cos(o.pitch), -Math.cos(o.yaw) * Math.sin(o.pitch)); F.t.addScaledVector(right, -dx * k).addScaledVector(up, dy * k); }
  return {
    get on() { return !!off; }, view: o,
    open({ onShot, onClose }) {
      if (off) return; off = new AbortController(); const sig = { signal: off.signal }, cam = world.cam?.cam; ptr.clear();
      if (cam?.p) { F.t.copy(cam.t); const d = F.p.copy(cam.p).sub(cam.t); o.dist = d.length() || 8; o.yaw = Math.atan2(d.x, d.z); o.pitch = Math.asin(clamp(d.y / o.dist, -1, 1)); cam.time = 0.16; } aim(); world.cam?.setFree?.(F);
      root.addEventListener('pointerdown', (e) => { if (e.target.closest?.('button,a,input') || ptr.size > 1) return; ptr.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (ptr.size === 2) spread(); }, sig);
      root.addEventListener('pointermove', (e) => {
        const q = ptr.get(e.pointerId); if (!q) return; const dx = e.clientX - q.x, dy = e.clientY - q.y; q.x = e.clientX; q.y = e.clientY;
        if (ptr.size === 1) { o.yaw -= dx * 0.006; o.pitch += dy * 0.005; } else { const g = gap, x = mx, y = my; spread(); if (g > 0 && gap > 0) o.dist *= g / gap; pan(mx - x, my - y); } aim();
      }, sig);
      const up1 = (e) => { ptr.delete(e.pointerId); }; root.addEventListener('pointerup', up1, sig); root.addEventListener('pointercancel', up1, sig); root.addEventListener('pointerleave', up1, sig);
      root.addEventListener('wheel', (e) => { o.dist *= 1 + clamp(e.deltaY, -80, 80) * 0.0016; aim(); }, { ...sig, passive: true });
      addEventListener('keydown', (e) => { if (e.key === 'Escape') onClose(); }, sig); ui.photo?.({ onShot, onClose });
    },
    close() { if (!off) return false; off.abort(); off = null; ptr.clear(); world.cam?.setFree?.(null); ui.closePhoto?.(); return true; },
  };
}
