// Textures in blocks of 4 by 4 dots, half a byte per dot and channel. Phones read EAC, computers RGTC
export type Code = 'eac' | 'rgtc' | 'raw';
export interface Level { data: Uint8Array<ArrayBuffer>; width: number; height: number }

// Steps around a base value: even ones, ones for a few far-off dots, and wide ones
const STEPS = [[9, -2, -5, -8, -10, 1, 4, 7, 9], [13, -1, -2, -3, -10, 0, 1, 2, 9], [3, -2, -4, -6, -13, 1, 3, 5, 12], [15, -3, -5, -7, -9, 2, 4, 6, 8]].map(([id, ...m]) => {
  const lo = Math.min(...m), hi = Math.max(...m), near = new Uint8Array(128);
  for (let i = 0; i < 128; i++) { const v = (i - 64) / 4; let b = 0; for (let k = 1; k < 8; k++) if (Math.abs(m[k] - v) < Math.abs(m[b] - v)) b = k; near[i] = b; }
  return { id, m: Int32Array.from(m), lo, hi, near };
});
const v = new Float64Array(16), pick = new Uint8Array(16), best = new Uint8Array(16);

function eac(out: Uint8Array, at: number) {
  let lo = 1e9, hi = -1e9; for (let i = 0; i < 16; i++) { const t = (v[i] = v[i] * 1.00343 - 0.5); if (t < lo) lo = t; if (t > hi) hi = t; }
  let err = 1e18, base = 0, mult = 1, id = 9;
  for (const s of STEPS) {
    const k = Math.max(1, Math.min(15, Math.round((hi - lo) / (s.hi - s.lo)))), b = Math.max(0, Math.min(255, Math.round((lo + hi - k * (s.lo + s.hi)) / 2))), q = 4 / k; let e = 0;
    for (let i = 0; i < 16; i++) { const d = v[i] - b, n = s.near[Math.max(0, Math.min(127, (d * q + 64.5) | 0))], r = d - s.m[n] * k; pick[i] = n; e += r * r; }
    if (e < err) { err = e; base = b; mult = k; id = s.id; best.set(pick); if (e < 1.4) break; }
  }
  out[at] = base; out[at + 1] = (mult << 4) | id;
  // The dots run down the columns
  for (let h = 0; h < 2; h++) { let b = 0; for (let x = h * 2; x < h * 2 + 2; x++) for (let y = 0; y < 4; y++) b = (b << 3) | best[y * 4 + x]; out[at + 2 + h * 3] = b >> 16; out[at + 3 + h * 3] = b >> 8; out[at + 4 + h * 3] = b; }
}
function rgtc(out: Uint8Array, at: number) {
  let lo = 255, hi = 0; for (let i = 0; i < 16; i++) { if (v[i] < lo) lo = v[i]; if (v[i] > hi) hi = v[i]; }
  out[at] = hi; out[at + 1] = lo; const k = hi > lo ? 7 / (hi - lo) : 0;
  for (let h = 0; h < 2; h++) { let b = 0; for (let i = 7; i >= 0; i--) { const n = Math.round((hi - v[h * 8 + i]) * k); b = (b << 3) | (n === 0 ? 0 : n === 7 ? 1 : n + 1); } out[at + 2 + h * 3] = b; out[at + 3 + h * 3] = b >> 8; out[at + 4 + h * 3] = b >> 16; }
}
function blocks(d: Uint8Array, w: number, h: number, n: number, code: Code) {
  const W = (w + 3) >> 2, H = (h + 3) >> 2, out = new Uint8Array(W * H * n * 8), one = code === 'eac' ? eac : rgtc; let at = 0;
  for (let Y = 0; Y < H; Y++) for (let X = 0; X < W; X++) for (let c = 0; c < n; c++, at += 8) {
    for (let y = 0; y < 4; y++) { const r = Math.min(h - 1, Y * 4 + y) * w; for (let x = 0; x < 4; x++) v[y * 4 + x] = d[(r + Math.min(w - 1, X * 4 + x)) * n + c]; }
    one(out, at);
  }
  return out;
}
// Half the size. Brightness is averaged as light, everything else as it is
export function halve(d: Uint8Array, w: number, h: number, n: number, light: boolean) {
  const W = Math.max(1, w >> 1), H = Math.max(1, h >> 1), out = new Uint8Array(W * H * n), sx = w > 1 ? n : 0, sy = h > 1 ? w * n : 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) for (let c = 0; c < n; c++) {
    const i = (y * (h > 1 ? 2 : 1) * w + x * (w > 1 ? 2 : 1)) * n + c, a = d[i], b = d[i + sx], e = d[i + sy], f = d[i + sx + sy];
    out[(y * W + x) * n + c] = light ? Math.sqrt((a * a + b * b + e * e + f * f) / 4) + 0.5 : (a + b + e + f + 2) >> 2;
  }
  return out;
}
export function levels(d: Uint8Array<ArrayBuffer>, w: number, h: number, n: number, code: Code, light = false): Level[] {
  const out: Level[] = [];
  for (;;) { out.push({ data: code === 'raw' ? d : blocks(d, w, h, n, code), width: w, height: h }); if (w === 1 && h === 1) return out; d = halve(d, w, h, n, light); w = Math.max(1, w >> 1); h = Math.max(1, h >> 1); }
}
