// The texture packer (game/world/astc.js) writes raw GPU blocks. This reads them back the way a graphics chip does.
import { expect, test } from 'vitest';
import { astc } from '../game/world/astc.js';

const encode = astc(), bits = (b, p, n) => { let v = 0; for (let i = 0; i < n; i++) v |= ((b[(p + i) >> 3] >> ((p + i) & 7)) & 1) << i; return v; };
const top = (b, p, n) => { let v = 0; for (let i = 0; i < n; i++) v |= bits(b, 127 - p - i, 1) << i; return v; }; // weights are stored from the end, backwards
const W8 = [0, 9, 18, 27, 37, 46, 55, 64], W4 = [0, 21, 43, 64], mix = (a, b, w) => Math.round((a * (64 - w) + b * w) / 64);
function colour(b) { expect(bits(b, 0, 11)).toBe(0x53); expect(bits(b, 13, 4)).toBe(8); const e = [0, 1, 2, 3, 4, 5].map((i) => bits(b, 17 + i * 8, 8)); expect(e[1] + e[3] + e[5]).toBeGreaterThanOrEqual(e[0] + e[2] + e[4]); return Array.from({ length: 16 }, (_, i) => { const w = W8[top(b, i * 3, 3)]; return [mix(e[0], e[1], w), mix(e[2], e[3], w), mix(e[4], e[5], w)]; }); }
const picture = (w, h, f) => { const p = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) p.set(f(x, y), (y * w + x) * 4); return p; };

test('a colour ramp comes back within a step or two, either way round', () => {
  for (const flip of [false, true]) { const f = (x, y) => [40 + y * 40, 200 - y * 30, 90 + y * 10, 255], out = colour(encode(picture(4, 4, f), 4, 4, 'd', flip)[0].data); out.forEach((c, i) => { const y = i >> 2, want = f(0, flip ? 3 - y : y); c.forEach((v, k) => expect(Math.abs(v - want[k])).toBeLessThan(10)); }); }
});
test('a flat colour is exact', () => { for (const c of colour(encode(picture(4, 4, () => [200, 23, 44, 255]), 4, 4, 'c', false)[0].data)) expect(c).toEqual([200, 23, 44]); });
test('a normal map keeps x and y apart, y in alpha', () => {
  const f = (x, y) => [60 + x * 40, 220 - y * 40, 0, 255], b = encode(picture(4, 4, f), 4, 4, 'n', false)[0].data; expect(bits(b, 0, 11)).toBe(0x442); expect(bits(b, 13, 4)).toBe(4); expect(bits(b, 62, 2)).toBe(3); const e = [0, 1, 2, 3].map((i) => bits(b, 17 + i * 8, 8));
  for (let i = 0; i < 16; i++) { const [x, y] = f(i & 3, i >> 2); expect(Math.abs(mix(e[0], e[1], W4[top(b, i * 4, 2)]) - x)).toBeLessThan(3); expect(Math.abs(mix(e[2], e[3], W4[top(b, i * 4 + 2, 2)]) - y)).toBeLessThan(3); }
});
test('every mip level is there, also for odd sizes and see-through pictures', () => {
  const m = encode(picture(37, 18, (x) => [x * 6, 90, 20, x < 18 ? 0 : 255]), 37, 18, 'c', true); expect(m.map((l) => [l.width, l.height])).toEqual([[37, 18], [18, 9], [9, 4], [4, 2], [2, 1], [1, 1]]); for (const l of m) expect(l.data.length).toBe(Math.ceil(l.width / 4) * Math.ceil(l.height / 4) * 16);
});
