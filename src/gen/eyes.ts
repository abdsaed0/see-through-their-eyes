import { clamp, fbm2, rng, smooth, vnoise3 } from './noise';

export const EYE = 768;
// Painted once, in gaze space:
// R dense blots, G deeper soft blots, B strands, A patchy blur
export function makeFloaters() {
  const n = EYE, R = new Float32Array(n * n), G = new Float32Array(n * n), B = new Float32Array(n * n), r = rng(4242);
  const blot = (buf: Float32Array, cx: number, cy: number, rad: number, soft: number, amp: number) => {
    const s = r() * 90, x0 = Math.floor((cx - rad * 2) * n), x1 = Math.ceil((cx + rad * 2) * n), y0 = Math.floor((cy - rad * 2) * n), y1 = Math.ceil((cy + rad * 2) * n);
    const el = r.range(0.6, 1), an = r() * 3.14, ca = Math.cos(an), sa = Math.sin(an);
    for (let y = Math.max(0, y0); y < Math.min(n, y1); y++) for (let x = Math.max(0, x0); x < Math.min(n, x1); x++) {
      const dx = x / n - cx, dy = y / n - cy, u = (dx * ca + dy * sa) / rad, v = (-dx * sa + dy * ca) / (rad * el);
      const a = Math.atan2(v, u), d = Math.hypot(u, v);
      const edge = 1 + 0.42 * vnoise3(Math.cos(a) * 1.1 + s, Math.sin(a) * 1.1, 1) + 0.09 * vnoise3(Math.cos(a) * 3 + s, Math.sin(a) * 3, 3);
      const k = smooth(edge, edge * (1 - soft), d) * amp * (0.82 + 0.18 * vnoise3(u * 3, v * 3 + s, 8));
      const i = y * n + x;
      buf[i] = 1 - (1 - buf[i]) * (1 - k);
    }
  };
  for (let i = 0; i < 13; i++) blot(R, r.range(0.14, 0.86), r.range(0.2, 0.8), r.range(0.016, 0.052), r.range(0.55, 0.85), r.range(0.85, 1));
  for (let i = 0; i < 26; i++) blot(R, r.range(0.05, 0.95), r.range(0.08, 0.92), r.range(0.004, 0.012), 0.6, r.range(0.5, 0.9));
  for (let i = 0; i < 9; i++) blot(G, r.range(0.05, 0.95), r.range(0.1, 0.9), r.range(0.05, 0.1), 0.95, r.range(0.45, 0.8));
  // Wandering strands, some with small knots
  for (let i = 0; i < 13; i++) {
    let x = r.range(0.08, 0.92), y = r.range(0.08, 0.92), a = r() * 6.28, w = r.range(0.0011, 0.0024), turn = r.jit(0.03);
    const len = Math.floor(r.range(120, 330)), amp = r.range(0.4, 0.85);
    for (let k = 0; k < len; k++) {
      turn = clamp(turn + r.jit(0.012), -0.055, 0.055);
      a += turn; x += Math.cos(a) * 0.0013; y += Math.sin(a) * 0.0013;
      const env = Math.sin((k / len) * Math.PI) ** 0.5, ww = w * (0.6 + 0.6 * env) * (1 + 0.5 * vnoise3(k * 0.05, i, 2)), px = Math.ceil(ww * n * 2.6);
      const cx = Math.floor(x * n), cy = Math.floor(y * n);
      for (let j = -px; j <= px; j++) for (let l = -px; l <= px; l++) {
        const xx = cx + l, yy = cy + j;
        if (xx < 0 || yy < 0 || xx >= n || yy >= n) continue;
        const d = Math.hypot(xx / n - x, yy / n - y) / ww;
        B[yy * n + xx] = Math.max(B[yy * n + xx], smooth(1.7, 0.2, d) * amp * env);
      }
    }
  }
  const out = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, u = x / n, v = y / n;
    out[i * 4] = R[i] * 255; out[i * 4 + 1] = G[i] * 255; out[i * 4 + 2] = B[i] * 255;
    out[i * 4 + 3] = smooth(-0.05, 0.42, fbm2(u * 3.2, v * 3.2, 64, 4, 71)) * 255;
  }
  return out;
}

// Glaucoma: R missing areas around the centre, G softer surround. B/A bend lines for the macular scene
export function makeField() {
  const n = 512, out = new Uint8Array(n * n * 4);
  // x, y, radius x, radius y, angle; an upper arc and a lower nasal patch, as in arcuate loss
  const spots = [[0.3, 0.36, 0.13, 0.085, -0.5], [0.2, 0.5, 0.085, 0.1, 0.1], [0.42, 0.23, 0.11, 0.06, -0.15], [0.612, 0.584, 0.036, 0.022, -0.12], [0.662, 0.578, 0.034, 0.02, 0.12], [0.64, 0.615, 0.058, 0.018, 0.16], [0.706, 0.622, 0.036, 0.014, 0.3], [0.83, 0.3, 0.06, 0.08, 0.2], [0.1, 0.26, 0.1, 0.12, 0.3]];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, i = (y * n + x) * 4;
        // Low on the right the edge is ragged, with bays and tongues
    const low = smooth(0.5, 0.56, v) * smooth(0.47, 0.53, u), wx = (0.06 - 0.04 * low) * fbm2(u * 4, v * 4, 64, 2, 11), wy = (0.06 - 0.04 * low) * fbm2(u * 4, v * 4, 64, 2, 23), rx1 = low * 0.03 * fbm2(u * 13, v * 17, 64, 3, 81), ry1 = low * 0.02 * fbm2(u * 13, v * 17, 64, 3, 97);
    let f = 0;
    for (const [cx, cy, rx, ry, a] of spots) {
      const dx = u + wx + rx1 - cx, dy = v + wy + ry1 - cy, c = Math.cos(a), s = Math.sin(a);
      const d = ((dx * c + dy * s) / rx) ** 2 + ((-dx * s + dy * c) / ry) ** 2;
      f += Math.exp(-d * 1.05);
    }
    out[i] = smooth(0.1, 1.12, f) * 255;
    out[i + 1] = smooth(0.015, 0.45, f) * 255;
    out[i + 2] = clamp(0.5 + 0.9 * fbm2(u * 7, v * 7, 64, 3, 51)) * 255;
    out[i + 3] = clamp(0.5 + 0.9 * fbm2(u * 7, v * 7, 64, 3, 67)) * 255;
  }
  return out;
}
