// Runs the real game/main.js and game/ui.js in jsdom, with the 3D world swapped for a recorder.
import { JSDOM } from 'jsdom';
import { vi } from 'vitest';

export const calls = [];
export function fakeWorld() {
  const t = { ratio: 1, renderer: {}, cardRect: () => ({ x: 0, y: 0, w: 200, h: 300 }), pickTile: () => -1 };
  return new Proxy(t, { get: (o, k) => (k === 'then' ? undefined : k in o ? o[k] : (...a) => { calls.push([k, ...a]); return Promise.resolve(); }) });
}
export const dice = [];
export function installDom() {
  const dom = new JSDOM('<!doctype html><div id="app"></div>', { url: 'http://localhost/', pretendToBeVisual: true }), w = dom.window;
  w.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  w.HTMLCanvasElement.prototype.getContext = () => null;
  for (const k of ['document', 'localStorage', 'HTMLElement', 'Event', 'Node', 'KeyboardEvent', 'AbortController', 'AbortSignal']) vi.stubGlobal(k, w[k]);
  vi.stubGlobal('window', w); vi.stubGlobal('navigator', w.navigator); vi.stubGlobal('matchMedia', w.matchMedia);
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('requestAnimationFrame', (f) => setTimeout(() => f(0), 0)); vi.stubGlobal('cancelAnimationFrame', clearTimeout);
  vi.stubGlobal('innerWidth', 390); vi.stubGlobal('innerHeight', 844);
  vi.stubGlobal('addEventListener', w.addEventListener.bind(w)); vi.stubGlobal('removeEventListener', w.removeEventListener.bind(w));
  Object.defineProperty(w.document, 'fonts', { value: { load: async () => [], ready: Promise.resolve() } });
  // Queue exact rolls with dice.push(n); an empty queue rolls for real.
  const real = globalThis.crypto; vi.stubGlobal('crypto', { randomUUID: () => real.randomUUID(), getRandomValues: (a) => { if (dice.length && a instanceof Uint32Array) { a[0] = dice.shift() - 1; return a; } return real.getRandomValues(a); } });
  return w;
}
const turn = () => new Promise((r) => setImmediate(r));
export async function boot({ save, players } = {}) {
  calls.length = 0; dice.length = 0; const w = installDom(); if (save) w.localStorage.setItem('sendy_v3', JSON.stringify(save));
  const { mount } = await import('../game/main.js'), root = w.document.getElementById('app'), g = await mount(root, { manual: true, players });
  const d = {
    w, g, root, $: (s) => root.querySelector(s), $$: (s) => [...root.querySelectorAll(s)], text: (s) => root.querySelector(s)?.textContent || '',
    async run(n = 6, dt = 1) { for (let i = 0; i < n; i++) { g.step(dt); await turn(); } },
    async until(f, max = 400) { for (let i = 0; i < max; i++) { if (f()) return true; await d.run(1, 0.5); } throw new Error(`Stuck. Phase ${g.phase}. Dock: ${d.text('.s-dock')}`); },
    btn: (re) => d.$$('button').find((b) => re.test(b.textContent) || re.test(b.getAttribute('aria-label') || '')),
    async press(re) { const b = d.btn(re); if (!b) throw new Error(`No button ${re} in: ${d.text('.s-dock')}`); b.click(); await d.run(2, 0.1); },
    // To the end of the game: when the others are asked, they finish it.
    async end() { await d.until(() => d.asked() || d.over()); if (d.asked()) await d.press(/^Finish game$/); await d.until(d.over); },
    asked: () => !!d.$('.s-ask'), canRoll: () => !!d.$('.s-turn'), card: () => (d.$('#sendy-go') ? d.text('.s-sr') : null), over: () => !!d.$('.s-win'),
    async resume() { await d.press(/^Continue last game/); }, saved: () => JSON.parse(w.localStorage.getItem('sendy_v3')),
    done() { if (d.gone) return; d.gone = true; g.dispose(); vi.unstubAllGlobals(); },
  };
  return d;
}
const COL = ['#e3203b', '#2468f2', '#14a05a', '#f5a800', '#7c3aed', '#ff6b1a', '#e83e9c', '#0aa3a3', '#0c1f5c', '#8bbf1f', '#8a4b22', '#4fb4f5', '#a3123f', '#5b6b8c', '#c77dff', '#1d6b4a'];
// A save exactly as the original version wrote it.
export function oldSave(pos, o = {}) {
  return { v: 3, mode: 'full', turn: 0, round: 1, pending: false, timers: [], rules: [], players: pos.map((p, i) => ({ id: `p${i}`, name: `Player${i}`, tag: String.fromCharCode(65 + i), pos: p, color: COL[i], rolls: 3 })), ...o };
}
