// Starts the real game with anything already in storage, and can stop, refresh or remove people at any step.
import { vi } from 'vitest';
import { calls, dice, installDom } from './driver.js';
const turn = () => new Promise((r) => setImmediate(r));
export async function launch(store = {}, opts = {}) {
  calls.length = 0; dice.length = 0; const w = installDom(); for (const [k, v] of Object.entries(store)) if (v != null) w.localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  vi.stubGlobal('sessionStorage', w.sessionStorage); const errors = vi.spyOn(console, 'error').mockImplementation(() => {}), { mount } = await import('../game/main.js'), root = w.document.getElementById('app'), g = await mount(root, { manual: true, ...opts });
  const d = {
    w, g, root, errors, $: (s) => root.querySelector(s), $$: (s) => [...root.querySelectorAll(s)], text: (s) => root.querySelector(s)?.textContent || '',
    async run(n = 6, dt = 0.5) { for (let i = 0; i < n; i++) { g.step(dt); await turn(); } },
    async until(f, max = 400) { for (let i = 0; i < max; i++) { if (f()) return; await d.run(1); } throw new Error(`Stuck. Phase ${g.phase}. Turn ${g.S.turn}. Dock: ${d.text('.s-dock')}`); },
    btn: (re) => d.$$('button').find((b) => re.test(b.textContent) || re.test(b.getAttribute('aria-label') || '')),
    async press(re) { const b = d.btn(re); if (!b) throw new Error(`No button ${re} in: ${d.text('.s-dock')}`); b.click(); await d.run(1, 0.02); },
    // To the end of the game: when the others are asked, they finish it.
    async end() { await d.until(() => d.asked() || d.over()); if (d.asked()) await d.press(/^Finish game$/); await d.until(d.over); },
    asked: () => !!d.$('.s-ask'), canRoll: () => !!d.$('.s-turn'), card: () => (d.$('#sendy-go') ? d.text('.s-sr') : null), over: () => !!d.$('.s-win'), ready: () => d.canRoll() || !!d.card() || d.over() || d.asked(),
    act() { (d.asked() ? d.btn(/^Keep going$/) : d.canRoll() ? d.btn(/^Roll$/) : d.$('#sendy-go'))?.click(); },
    get: (k) => JSON.parse(w.localStorage.getItem(k)), raw: (k) => w.localStorage.getItem(k),
    async resume() { await d.press(/^Continue last game/); },
    async finish(max = 6000) { for (let i = 0; i < max && !d.over(); i++) { await d.until(d.ready); if (!d.over()) { d.act(); await d.run(1); } } if (!d.over()) throw new Error('never ended'); },
    done() { if (d.gone) return; d.gone = true; g.dispose(); errors.mockRestore(); vi.unstubAllGlobals(); },
  };
  return d;
}
// Gives the stand-in animations a real length, so a test can stop in the middle of one.
export function slow(g, t = 0.25) { for (const k of ['roll', 'hop', 'hideCard', 'drink', 'swap', 'launch', 'slideBack', 'cheers', 'bounce', 'celebrate']) g.world[k] = (...a) => { calls.push([k, ...a]); return g.clock.wait(t); }; }
// A drawing surface that accepts everything and draws nothing, so shapes can be built without a browser.
export const blankContext = () => new Proxy({}, { get: (t, k) => (k in t ? t[k] : k === 'measureText' ? () => ({ width: 40 }) : /^create.*Gradient$/.test(String(k)) ? () => ({ addColorStop() {} }) : () => {}), set: (t, k, v) => { t[k] = v; return true; } });
