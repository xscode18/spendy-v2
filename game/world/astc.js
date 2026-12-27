// Turns pixels into ASTC 4x4 blocks: a quarter of the memory of plain RGBA, half of a two-channel normal map.
// The whole function runs inside a worker (see pack.js) from its own source text, so it may not use anything outside itself.
export function astc() {
  const LIN = new Float32Array(256); for (let i = 0; i < 256; i++) { const v = i / 255; LIN[i] = v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }
  const GAM = new Uint8Array(4097); for (let i = 0; i <= 4096; i++) { const v = i / 4096; GAM[i] = Math.round((v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255); }
  // Values from 0 to 191 are stored as a base-3 digit and six bits. What each one means, and the nearest code for every byte.
  const Q192 = new Uint8Array(256), V192 = new Uint8Array(256), TRITS = new Uint8Array(243);
  { const val = []; for (let d = 0; d < 3; d++) for (let b = 0; b < 64; b++) { const A = b & 1 ? 511 : 0, f = b >> 5, B = ((b >> 1) << 4) | f; let t = d * 5 + B; t ^= A; val[(d << 6) | b] = (A & 128) | (t >> 2); }
    for (let v = 0; v < 256; v++) { let best = 0, e = 999; for (let c = 0; c < 192; c++) { const q = Math.abs(val[c] - v); if (q < e) { e = q; best = c; } } Q192[v] = best; V192[v] = val[best]; }
    for (let T = 0; T < 256; T++) { const b = (i) => (T >> i) & 1; let C, t4, t3, t2, t1, t0; if (((T >> 2) & 7) === 7) { C = (((T >> 5) & 7) << 2) | (T & 3); t4 = t3 = 2; } else { C = T & 31; if (((T >> 5) & 3) === 3) { t4 = 2; t3 = b(7); } else { t4 = b(7); t3 = (T >> 5) & 3; } }
      if ((C & 3) === 3) { t2 = 2; t1 = (C >> 4) & 1; const x = (C >> 3) & 1; t0 = (x << 1) | (((C >> 2) & 1) & (x ^ 1)); } else if (((C >> 2) & 3) === 3) { t2 = 2; t1 = 2; t0 = C & 3; } else { t2 = (C >> 4) & 1; t1 = (C >> 2) & 3; const x = (C >> 1) & 1; t0 = (x << 1) | ((C & 1) & (x ^ 1)); }
      if (t0 < 3 && t1 < 3 && t2 < 3 && t3 < 3) TRITS[t0 + 3 * t1 + 9 * t2 + 27 * t3 + 81 * t4] = T; } }
  const REV = [0, 4, 2, 6, 1, 5, 3, 7], out32 = new Uint32Array(4), W8 = [0, 9, 18, 27, 37, 46, 55, 64].map((v) => v / 64);
  const put = (p, v, n) => { const w = p >>> 5, s = p & 31; out32[w] |= v << s; if (s + n > 32) out32[w + 1] |= v >>> (32 - s); };
  const P = new Float32Array(64), wt = new Uint8Array(16), lo = new Float32Array(4), hi = new Float32Array(4), a0 = new Uint8Array(4), a1 = new Uint8Array(4);
  const byte = (v) => (v < 0 ? 0 : v > 255 ? 255 : (v + 0.5) | 0);
  // One colour block: the line through the pixels that fits best, eight steps along it, then one correction.
  function colour(n) {
    let m0 = 0, m1 = 0, m2 = 0, m3 = 0; for (let i = 0; i < 64; i += 4) { m0 += P[i]; m1 += P[i + 1]; m2 += P[i + 2]; m3 += P[i + 3]; } m0 /= 16; m1 /= 16; m2 /= 16; m3 /= 16;
    let rr = 0, rg = 0, rb = 0, ra = 0, gg = 0, gb = 0, ga = 0, bb = 0, ba = 0, aa = 0; for (let i = 0; i < 64; i += 4) { const r = P[i] - m0, g = P[i + 1] - m1, b = P[i + 2] - m2, a = P[i + 3] - m3; rr += r * r; rg += r * g; rb += r * b; ra += r * a; gg += g * g; gb += g * b; ga += g * a; bb += b * b; ba += b * a; aa += a * a; }
    let x = rr, y = rg, z = rb, w = ra, top = rr; if (gg > top) { top = gg; x = rg; y = gg; z = gb; w = ga; } if (bb > top) { top = bb; x = rb; y = gb; z = bb; w = ba; } if (aa > top) { x = ra; y = ga; z = ba; w = aa; }
    for (let k = 0; k < 3; k++) { const X = rr * x + rg * y + rb * z + ra * w, Y = rg * x + gg * y + gb * z + ga * w, Z = rb * x + gb * y + bb * z + ba * w, A = ra * x + ga * y + ba * z + aa * w, l = 1 / (Math.max(Math.abs(X), Math.abs(Y), Math.abs(Z), Math.abs(A)) || 1); x = X * l; y = Y * l; z = Z * l; w = A * l; }
    const len = Math.sqrt(x * x + y * y + z * z + w * w); if (len > 0) { x /= len; y /= len; z /= len; w /= len; }
    let mn = 1e9, mx = -1e9; for (let i = 0; i < 64; i += 4) { const t = (P[i] - m0) * x + (P[i + 1] - m1) * y + (P[i + 2] - m2) * z + (P[i + 3] - m3) * w; if (t < mn) mn = t; if (t > mx) mx = t; }
    lo[0] = m0 + x * mn; lo[1] = m1 + y * mn; lo[2] = m2 + z * mn; lo[3] = m3 + w * mn; hi[0] = m0 + x * mx; hi[1] = m1 + y * mx; hi[2] = m2 + z * mx; hi[3] = m3 + w * mx;
    for (let pass = 0; ; pass++) {
      for (let c = 0; c < 4; c++) { a0[c] = byte(lo[c]); a1[c] = byte(hi[c]); if (n === 4) { a0[c] = V192[a0[c]]; a1[c] = V192[a1[c]]; } }
      const d0 = a1[0] - a0[0], d1 = a1[1] - a0[1], d2 = a1[2] - a0[2], d3 = n === 4 ? a1[3] - a0[3] : 0, k = 7 / (d0 * d0 + d1 * d1 + d2 * d2 + d3 * d3 || 1); let u2 = 0, v2 = 0, uv = 0;
      let r0 = 0, r1 = 0, r2 = 0, r3 = 0, s0 = 0, s1 = 0, s2 = 0, s3 = 0;
      for (let i = 0, j = 0; i < 64; i += 4, j++) { const t = ((P[i] - a0[0]) * d0 + (P[i + 1] - a0[1]) * d1 + (P[i + 2] - a0[2]) * d2 + (P[i + 3] - a0[3]) * d3) * k, q = t < 0 ? 0 : t > 7 ? 7 : (t + 0.5) | 0; wt[j] = q;
        if (!pass) { const v = W8[q], u = 1 - v; u2 += u * u; v2 += v * v; uv += u * v; r0 += u * P[i]; r1 += u * P[i + 1]; r2 += u * P[i + 2]; r3 += u * P[i + 3]; s0 += v * P[i]; s1 += v * P[i + 1]; s2 += v * P[i + 2]; s3 += v * P[i + 3]; } }
      const det = u2 * v2 - uv * uv; if (pass || det < 0.01) break; const q = 1 / det; lo[0] = (r0 * v2 - s0 * uv) * q; hi[0] = (s0 * u2 - r0 * uv) * q; lo[1] = (r1 * v2 - s1 * uv) * q; hi[1] = (s1 * u2 - r1 * uv) * q; lo[2] = (r2 * v2 - s2 * uv) * q; hi[2] = (s2 * u2 - r2 * uv) * q; lo[3] = (r3 * v2 - s3 * uv) * q; hi[3] = (s3 * u2 - r3 * uv) * q;
    }
    // The format reads the ends the other way round when the first is the brighter one.
    const swap = a1[0] + a1[1] + a1[2] < a0[0] + a0[1] + a0[2], A = swap ? a1 : a0, B = swap ? a0 : a1;
    out32[0] = 0x53 | ((n === 4 ? 12 : 8) << 13); out32[1] = out32[2] = out32[3] = 0;
    if (n === 3) for (let c = 0; c < 3; c++) { put(17 + c * 16, A[c], 8); put(25 + c * 16, B[c], 8); }
    else { let p = 17; for (let b = 0; b < 2; b++) { let T = 0, k3 = 1; const q = []; for (let i = 0; i < 5; i++) { const j = b * 5 + i, c = j < 8 ? Q192[(j & 1 ? B : A)[j >> 1]] : 0; q[i] = c & 63; T += (c >> 6) * k3; k3 *= 3; } T = TRITS[T]; put(p, q[0], 6); put(p + 6, T & 3, 2); put(p + 8, q[1], 6); put(p + 14, (T >> 2) & 3, 2); put(p + 16, q[2], 6); put(p + 22, (T >> 4) & 1, 1); if (!b) { put(p + 23, q[3], 6); put(p + 29, (T >> 5) & 3, 2); put(p + 31, q[4], 6); put(p + 37, T >> 7, 1); } p += 38; } }
    for (let i = 0; i < 16; i++) put(125 - i * 3, REV[swap ? 7 - wt[i] : wt[i]], 3);
  }
  // One normal block: x and y each get their own range and their own four steps. The y ends up in alpha.
  function normal() {
    let x0 = 255, x1 = 0, y0 = 255, y1 = 0; for (let i = 0; i < 64; i += 4) { const x = P[i], y = P[i + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } y1 = Math.max(8, Math.min(y1, 248)); y0 = Math.max(8, Math.min(y0, y1)); // 255 and 0 mean something else to the shader, see shade.js
    out32[0] = 0x442 | (4 << 13); out32[1] = out32[2] = out32[3] = 0; put(17, x0, 8); put(25, x1, 8); put(33, y0, 8); put(41, y1, 8); put(62, 3, 2); const kx = 3 / (x1 - x0 || 1), ky = 3 / (y1 - y0 || 1);
    for (let i = 0, p = 126; i < 64; i += 4) { const a = ((P[i] - x0) * kx + 0.5) | 0, b = Math.min(3, ((P[i + 1] - y0) * ky + 0.5) | 0); put(p, REV[a] >> 1, 2); put(p - 2, REV[b] >> 1, 2); p -= 4; }
  }
  function level(px, w, h, kind) {
    const bw = (w + 3) >> 2, bh = (h + 3) >> 2, o = new Uint32Array(bw * bh * 4); let q = 0;
    for (let by = 0; by < bh; by++) for (let bx = 0; bx < bw; bx++) {
      let k = 0, al = 255; for (let y = 0; y < 4; y++) { const yy = Math.min(h - 1, by * 4 + y) * w; for (let x = 0; x < 4; x++) { const i = (yy + Math.min(w - 1, bx * 4 + x)) * 4; P[k] = px[i]; P[k + 1] = px[i + 1]; P[k + 2] = px[i + 2]; const a = px[i + 3]; P[k + 3] = a; if (a < al) al = a; k += 4; } }
      if (kind === 'n') normal(); else colour(al < 255 ? 4 : 3); o[q] = out32[0]; o[q + 1] = out32[1]; o[q + 2] = out32[2]; o[q + 3] = out32[3]; q += 4;
    } return new Uint8Array(o.buffer);
  }
  function half(px, w, h, srgb) {
    const W = Math.max(1, w >> 1), H = Math.max(1, h >> 1), o = new Uint8Array(W * H * 4);
    for (let y = 0, k = 0; y < H; y++) { const y0 = Math.floor((y * h) / H) * w, y1 = Math.min(h - 1, Math.floor((y * h) / H) + 1) * w; for (let x = 0; x < W; x++, k += 4) { const u = Math.floor((x * w) / W), v = Math.min(w - 1, u + 1), a = (y0 + u) * 4, b = (y0 + v) * 4, c = (y1 + u) * 4, d = (y1 + v) * 4;
      if (srgb) for (let i = 0; i < 3; i++) o[k + i] = GAM[((LIN[px[a + i]] + LIN[px[b + i]] + LIN[px[c + i]] + LIN[px[d + i]]) * 1024 + 0.5) | 0]; else for (let i = 0; i < 3; i++) o[k + i] = (px[a + i] + px[b + i] + px[c + i] + px[d + i] + 2) >> 2; o[k + 3] = (px[a + 3] + px[b + 3] + px[c + 3] + px[d + 3] + 2) >> 2; } }
    return [o, W, H];
  }
  // Every mip level of a picture. `kind`: 'c' colour, 'd' plain data, 'n' normal map.
  function encode(px, w, h, kind, flip) {
    if (flip) { const r = w * 4, t = new Uint8Array(r); for (let y = 0; y < h >> 1; y++) { const a = y * r, b = (h - 1 - y) * r; t.set(px.subarray(a, a + r)); px.copyWithin(a, b, b + r); px.set(t, b); } }
    const mips = []; for (;;) { mips.push({ data: level(px, w, h, kind), width: w, height: h }); if (w === 1 && h === 1) return mips; [px, w, h] = half(px, w, h, kind === 'c'); }
  }
  return encode;
}
