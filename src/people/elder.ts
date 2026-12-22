import { clamp, fbm3, lerp, rng, smooth, vnoise3, worley2 } from '../gen/noise';
import { hoodField } from './scarf';
import { axis, cap, chain, ell, len, mesh, recompute, smax, smin } from './sdf';

// Centimetres, origin between the eyes, face toward +z
export const EYE_X = 3.15, EYE_Z = 6.95, EYE_R = 1.2;
const almond = (u: number) => Math.pow(Math.max(0, 1 - u * u), 0.72);
export const lidTop = (x: number) => { const u = (x - EYE_X + 0.1) / 1.5; return 0.47 * almond(clamp(u, -1, 1)) - 0.02 - 0.05 * u; };
export const lidLow = (x: number) => { const u = (x - EYE_X + 0.1) / 1.5; return -0.34 * almond(clamp(u, -1, 1)) - 0.02 - 0.05 * u; };

export function headField(X: number, y: number, z: number, age = 1) {
  // Slight asymmetry, as in any real face
  X += 0.05 * Math.sin(y * 0.5 + 1) * smooth(2, 7, z);
  const s = X > 0 ? 1 : -1, x = Math.abs(X);
  y += s * 0.035 * smooth(0.5, 3, x);
  let d = ell(x, y - 4.0, z + 1.2, 7.2, 8.0, 9.0);
  d = smin(d, ell(x, y + 1.6, z - 1.9, 6.05, 8.2, 6.7), 2.4);
  d = smin(d, ell(x, y + 6.7, z - 2.7, 4.7, 4.1, 5.3), 2.4);
  d = smin(d, cap(x, y, z, [0, -9, -1], [0, -18, -2.6], 4.6, 5.0), 2.0);
  if (d > 4 || d < -4.5) return d;
  d = smin(d, ell(x, y + 9.45, z - 6.75, 1.6, 1.3, 1.45), 1.7);
  // Brow, sockets, cheekbones
  d = smin(d, cap(x, y, z, [0.9, 1.95, 7.6], [3.9, 2.05, 6.1], 0.72, 0.6), 1.6);
  d = smax(d, -ell(x - 3.25, y - 0.15, z - 9.3, 2.0, 1.25, 1.75), 1.1);
  d = smin(d, ell(x - 3.95, y + 2.55, z - 5.2, 1.6, 1.25, 1.9), 2.0);
  d = smin(d, ell(x - 3.1, y + 3.7, z - 6.35, 1.8, 1.75, 1.75), 1.6);
  d = smax(d, -ell(x - 6.3, y + 6.2, z - 6.2, 1.2, 1.8, 1.5), 2.2);
  // Soft jowl beside the chin
  if (age > 0) d = smin(d, ell(x - 3.0, y + 8.0, z - 5.0, 1.25, 1.35, 1.6), 1.8);
  // Muzzle
  d = smin(d, ell(x, y + 6.7, z - 6.1, 2.9, 2.35, 2.75), 1.5);
  // Nose
  let n = cap(x, y, z, [0, 1.5, 7.6], [0, -2.5, 9.2], 0.5, 0.68);
  n = smin(n, len(x, (y + 3.4) * 1.08, z - 9.4) - 0.96, 0.7);
  n = smin(n, ell(x - 1.32, y + 3.75, z - 8.75, 0.82, 0.78, 0.98), 0.42);
  n = smin(n, cap(x, y, z, [0, -4.05, 9.5], [0, -4.6, 8.6], 0.4, 0.45), 0.4);
  d = smin(d, n, 0.75);
  d = smax(d, -ell(x - 0.72, y + 4.5, z - 9.1, 0.4, 0.42, 0.62), 0.22);
  d = smax(d, -cap(x, y, z, [2.1, -3.2, 8.5], [2.28, -3.95, 8.35], 0.04, 0.1), 0.5);
  // Lips
  const up = chain(x, y, z, [[0, -6.28, 8.82], [0.75, -6.1, 8.75], [1.7, -6.42, 8.2], [2.55, -6.86, 7.35]], [0.36, 0.4, 0.3, 0.12]);
  const lo = chain(x, y, z, [[0, -7.42, 8.66], [1.1, -7.32, 8.42], [2.0, -7.08, 7.85], [2.6, -6.88, 7.3]], [0.5, 0.46, 0.3, 0.12]);
  d = smin(d, up, 0.42); d = smin(d, lo, 0.45);
  d = smax(d, -chain(x, y, z, [[0, -6.86, 9.35], [0.8, -6.8, 9.2], [1.7, -6.82, 8.7], [2.7, -6.93, 7.75]], [0.11, 0.1, 0.09, 0.07]), 0.26);
  d = smax(d, -cap(x, y, z, [0, -4.9, 9.05], [0, -5.75, 9.35], 0.2, 0.26), 0.5);
  d = smax(d, -ell(x, y + 8.5, z - 9.0, 1.9, 0.42, 0.75), 0.9);
  d = smax(d, -(len(x - 2.95, y + 6.98, z - 7.65) - 0.26), 0.5);
  // Age folds
  d = smax(d, -chain(x, y, z, [[1.98, -3.7, 8.55], [2.55, -4.8, 8.45], [3.25, -6.1, 7.85], [3.65, -7.4, 6.95]], [0.06, 0.1, 0.09, 0.02].map((v) => v * age)), 0.1 + 0.8 * age);
  d = smax(d, -chain(x, y, z, [[3.0, -7.3, 7.65], [3.15, -8.3, 7.1], [3.0, -9.3, 6.75]], [0.02, 0.07, 0.02]), 0.55 * age + 0.01);
  // Lids over the eyeball
  const ex = x - EYE_X, er = len(ex, y, z - EYE_Z);
  d = smin(d, chain(x, y, z, [[1.95, -0.95, 7.75], [3.1, -1.42, 7.95], [4.5, -1.0, 7.1]], [0.22, 0.42, 0.22]), 0.55);
  d = smin(d, er - 1.4, 0.42);
  d = smin(d, chain(x, y, z, [[2.0, 1.08, 7.75], [3.3, 1.2, 7.9], [4.75, 0.42, 6.75]], [0.16, 0.36, 0.26]), 0.42);
  d = smax(d, -chain(x, y, z, [[1.85, 0.42, 8.3], [2.5, 0.78, 8.42], [3.4, 0.83, 8.4], [4.5, 0.36, 7.6]], [0.03, 0.07, 0.07, 0.03]), 0.2);
  const u = Math.max(lidLow(x) - y, y - lidTop(x), Math.abs(ex + 0.1) - 1.5) * 0.82;
  d = smax(d, -Math.max(u, EYE_Z - z), 0.09);
  d = Math.max(d, EYE_R + 0.03 - er);
  // Broad unevenness of old skin
  return d + 0.035 * vnoise3(X * 0.9, y * 0.9, z * 0.9, 3) + 0.014 * vnoise3(X * 2.4, y * 2.4, z * 2.4, 5);
}

const g3 = (x: number, y: number, z: number, cx: number, cy: number, cz: number, r: number) => Math.exp(-(((x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2) / (r * r)));

// How each point moves in a closed-mouth smile that lifts cheeks and lower lids
function smileMove(X: number, y: number, z: number): [number, number, number] {
  const s = X > 0 ? 1 : -1, x = Math.abs(X), front = smooth(2.5, 5.5, z);
  let dx = 0, dy = 0, dz = 0;
  const add = (w: number, a: number, b: number, c: number) => { dx += w * a; dy += w * b; dz += w * c; };
  add(g3(x, y, z, 2.65, -6.9, 7.5, 1.45), 0.66, 0.86, -0.4);
  add(Math.exp(-(((y + 6.9) / 1.3) ** 2)) * smooth(0.0, 2.4, x) * smooth(4.2, 2.6, x), 0.22, 0.04, -0.1);
  add(g3(x, y, z, 0, -6.9, 8.9, 1.3), 0, -0.16, -0.2);
  add(g3(x, y, z, 3.75, -3.7, 7.0, 1.9), 0.04, 0.9, 0.56);
  add(g3(x, y, z, 4.7, -2.0, 6.2, 1.5), 0, 0.24, 0.1);
  add(g3(x, y, z, 3.15, -1.0, 7.9, 1.0), 0, 0.23, 0.08);
  add(g3(x, y, z, 1.5, -3.9, 8.8, 0.8), 0.13, 0.09, 0);
  add(g3(x, y, z, 4.8, 0.9, 6.7, 1.2), 0, -0.13, 0);
  add(g3(x, y, z, 3.4, -8.4, 6.4, 1.6), 0.22, 0.24, 0);
  return [dx * s * front, dy * front, dz * front];
}
function blinkMove(X: number, y: number, z: number): [number, number, number] {
  const x = Math.abs(X), ex = x - EYE_X, r = len(y, z - EYE_Z);
  if (len(ex, y, z - EYE_Z) > 1.75 || z < EYE_Z || r < 0.4) return [0, 0, 0];
  const a = Math.atan2(y, z - EYE_Z), at = Math.atan2(lidTop(x), Math.sqrt(Math.max(0.2, 1.9 - ex * ex))), al = Math.atan2(lidLow(x), Math.sqrt(Math.max(0.2, 1.9 - ex * ex)));
  if (a < (at + al) / 2) return [0, 0.05 * g3(x, y, z, 3.1, -0.5, 8.3, 0.6), 0];
  const k = (at - al) * 0.97 * smooth(0.72, at, a), q = a - k;
  return [0, r * (Math.sin(q) - Math.sin(a)), r * (Math.cos(q) - Math.cos(a)) + 0.04 * smooth(0, 0.3, k)];
}

export const FACE_N = 1024, FACE_W = 16, FACE_Y0 = -12.6, FACE_H = 19;
export type Stroke = { p: [number, number][]; w: number; d: number; smile?: number };

function wrinkles(): Stroke[] {
  const r = rng(808), out: Stroke[] = [];
  const both = (p: [number, number][], w: number, d: number, sm = 0) => { for (const s of [1, -1]) out.push({ p: p.map(([x, y]) => [s * (x + r.jit(0.07)), y + r.jit(0.07)]), w: w * r.range(0.85, 1.15), d: d * r.range(0.75, 1.2), smile: sm }); };
  for (let i = 0; i < 5; i++) {
    const y = 2.95 + i * 0.66, a = r.range(3.2, 4.6), b = r.range(3.2, 4.6), ph = r() * 6;
    out.push({ p: Array.from({ length: 11 }, (_, k) => { const x = -a + ((a + b) * k) / 10; return [x, y + 0.16 * Math.sin(x * 0.75 + ph) - 0.018 * x * x + r.jit(0.04)] as [number, number]; }), w: 0.085, d: 0.38 });
  }
  for (let i = 0; i < 9; i++) { const a = 0.8 - i * 0.2, l = r.range(1.0, 2.0); both([[4.85, 0.02 + a * 0.32], [4.85 + l * 0.5 * Math.cos(a), a * 0.3 + l * 0.5 * Math.sin(a)], [4.85 + l * Math.cos(a), a * 0.34 + l * Math.sin(a) - 0.1]], 0.06, 0.36, 2.1); }
  for (let i = 0; i < 6; i++) both([[1.95 + i * 0.03, -0.72 - i * 0.2], [2.7, -1.0 - i * 0.24], [3.6, -1.02 - i * 0.24], [4.6, -0.66 - i * 0.17]], 0.05, 0.3 - i * 0.02, 0.9);
  for (let i = 0; i < 3; i++) both([[2.2, 0.95 + i * 0.17], [3.3, 1.12 + i * 0.16], [4.5, 0.62 + i * 0.2]], 0.045, 0.22);
  both([[2.05, -3.75], [2.6, -4.8], [3.3, -6.1], [3.7, -7.4]], 0.2, 0.4, 0.25);
  for (let i = 0; i < 5; i++) both([[3.15 + i * 0.5, -4.6 - i * 0.12], [3.85 + i * 0.5, -5.9], [4.2 + i * 0.42, -7.5 - i * 0.1]], 0.07, 0.24, 0.9);
  both([[3.0, -7.25], [3.2, -8.3], [3.05, -9.5]], 0.13, 0.16);
  for (let i = 0; i < 15; i++) { const x = -2.1 + i * 0.3 + r.jit(0.08); out.push({ p: [[x * 1.12, -5.15 + r.jit(0.2)], [x * 1.03, -5.7], [x, -6.25]], w: 0.05, d: r.range(0.18, 0.42) }); }
  for (let i = 0; i < 12; i++) { const x = -1.7 + i * 0.31 + r.jit(0.08); out.push({ p: [[x, -7.2], [x * 1.05, -7.75], [x * 1.1, -8.05]], w: 0.045, d: r.range(0.12, 0.3) }); }
  both([[0.1, 0.65], [0.5, 0.5]], 0.05, 0.3, 0.6); both([[0.1, 0.25], [0.62, 0.1]], 0.05, 0.26, 0.6); both([[0.55, -0.4], [0.95, -1.1]], 0.05, 0.12, 1.2);
  for (let i = 0; i < 80; i++) { const x = r.range(1.6, 6.4), y = r.range(-9, -1.4), a = r.range(-1.9, -0.9) + (x - 4) * 0.12, l = r.range(0.4, 1.1); both([[x, y], [x + Math.cos(a) * l * 0.5 + 0.05, y + Math.sin(a) * l * 0.5], [x + Math.cos(a) * l, y + Math.sin(a) * l]], 0.035, 0.1, 0.4); }
  return out;
}

// Fine skin relief and colour, projected from the front
export function faceMaps() {
  const n = FACE_N, H = new Float32Array(n * n), S = new Float32Array(n * n), px = n / FACE_W, py = n / FACE_H;
  const put = (st: Stroke) => {
    // Catmull-Rom through the points
    const P = st.p, q = (i: number) => P[Math.max(0, Math.min(P.length - 1, i))];
    for (let i = 0; i < P.length - 1; i++) {
      const L = len(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1]), N = Math.ceil(L * px * 0.8);
      for (let k = 0; k < N; k++) {
        const t = k / N, a = q(i - 1), b = q(i), c = q(i + 1), d = q(i + 2);
        const f = (j: 0 | 1) => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t);
        const T = (i + t) / (P.length - 1), env = Math.pow(Math.sin(Math.min(1, Math.max(0.02, T)) * Math.PI), 0.55) * (0.75 + 0.4 * vnoise3(T * 7, st.w * 99, P[0][0], 2));
        const wob = 0.03 * vnoise3(T * 12, P[0][0] * 3, P[0][1], 9), X = f(0) + wob, Y = f(1) + wob, w = st.w * (0.7 + 0.5 * env), R = w * 3;
        const x0 = Math.floor((X - R + FACE_W / 2) * px), x1 = Math.ceil((X + R + FACE_W / 2) * px), y0 = Math.floor((Y - R - FACE_Y0) * py), y1 = Math.ceil((Y + R - FACE_Y0) * py);
        for (let y = Math.max(0, y0); y <= Math.min(n - 1, y1); y++) for (let x = Math.max(0, x0); x <= Math.min(n - 1, x1); x++) {
          const e = len(x / px - FACE_W / 2 - X, y / py + FACE_Y0 - Y) / w;
          const g = -Math.exp(-e * e * 1.6) + 0.28 * Math.exp(-((e - 1.7) ** 2) * 1.8), o = y * n + x, z = g * st.d * env * st.w * 0.8;
          if (z < 0 ? z < H[o] : H[o] >= 0 && z > H[o]) H[o] = z;
          if (st.smile) { const zs = z * st.smile; if (zs < 0 ? zs < S[o] : S[o] >= 0 && zs > S[o]) S[o] = zs; }
        }
      }
    }
  };
  wrinkles().forEach(put);
  const out = new Uint8Array(n * n * 4), col = new Uint8Array(n * n * 4), sm = new Uint8Array(n * n * 4), M = new Float32Array(n * n);
  const r = rng(31), spots = [...Array.from({ length: 70 }, () => ({ x: r.jit(6.2), y: r.range(-9.5, 5), s: r.range(0.025, 0.075), a: r.range(0.2, 0.6) })), ...Array.from({ length: 15 }, () => ({ x: (r() < 0.5 ? -1 : 1) * r.range(2.2, 5.6), y: r.pick([r.range(-5, -1.6), r.range(2.6, 4.6)]), s: r.range(0.13, 0.3), a: r.range(0.16, 0.34) }))];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const X = i / px - FACE_W / 2, Y = j / py + FACE_Y0, o = j * n + i;
    const w1 = worley2(X * 13 + Y * 2, Y * 11, 9999, 5), nose = Math.exp(-((X / 2.2) ** 2 + ((Y + 3.2) / 2.2) ** 2));
    const warp = fbm3(X * 1.2, Y * 1.2, 3, 2, 4) * 2.2;
    const hatch = vnoise3(X * 9 + warp * 3, Y * 2.6 - X * 2, 1, 12) * 0.5 + vnoise3(X * 3 + Y * 5, Y * 8 + warp * 3, 2, 13) * 0.5;
    // Open pores: small pits, wider and deeper around the nose, none on the lids
    const po = worley2(X * 10.5 + warp * 0.4, Y * 10.5 - warp * 0.3, 9999, 17), pq = worley2(X * 19, Y * 18 + X, 9999, 29), oily = Math.min(1, nose * 1.1 + Math.exp(-(((Math.abs(X) - 2.9) / 1.5) ** 2) - ((Y + 3.2) / 1.6) ** 2) * 0.85 + 0.5 * Math.exp(-((X / 3) ** 2) - ((Y - 3.4) / 1.4) ** 2) + 0.4 * Math.exp(-((X / 2) ** 2) - ((Y + 9.2) / 1.2) ** 2));
    const pore = smooth(0.34, 0.06, po[0]) * smooth(0.25, 0.6, po[2] + oily * 0.35) * (0.35 + oily), tiny = smooth(0.4, 0.1, pq[0]) * (0.4 + 0.4 * oily);
    M[o] = H[o] + 0.0042 * (w1[1] - w1[0]) * (1 + 0.6 * nose) + 0.0062 * hatch * smooth(0.5, 2.5, Math.abs(X)) + 0.0045 * vnoise3(X * 22, Y * 22, 4, 14) - 0.0085 * pore - 0.0035 * tiny;
    const ax = Math.abs(X), eye = Math.exp(-(((ax - 3.15) / 1.9) ** 2) - ((Y + 0.25) / 1.45) ** 2), cheek = Math.exp(-(((ax - 3.9) / 1.9) ** 2) - ((Y + 3.5) / 1.8) ** 2);
    const lipE = Math.min(((ax / 2.75) ** 2 + ((Y + 6.92) / 0.98) ** 2) * (1 + 0.1 * vnoise3(X * 4, Y * 4, 7)), 9), lip = smooth(1.1, 0.68, lipE), rimL = Math.exp(-(((lipE - 1.0) / 0.2) ** 2));
    const mott = fbm3(X * 1.1, Y * 1.1, 8, 4, 21), fine = vnoise3(X * 7, Y * 7, 3, 23);
    let R = 0.24, G = 0.127, B = 0.077;
    const mel = fbm3(X * 0.75 + 9, Y * 0.75, 5, 4, 33), hem = fbm3(X * 1.7, Y * 1.7 + 4, 2, 4, 37), grit = vnoise3(X * 15, Y * 15, 6, 39);
    const k = 1 + mott * 0.3 + mel * 0.34 + fine * 0.075 + grit * 0.05;
    R *= k; G *= k * (1 + mel * 0.1 - hem * 0.2); B *= k * (1 + mel * 0.18 - hem * 0.22); R *= 1 + hem * 0.07;
    const mix = (cr: number, cg: number, cb: number, t: number) => { R = lerp(R, cr, t); G = lerp(G, cg, t); B = lerp(B, cb, t); };
    mix(0.31, 0.112, 0.07, clamp(cheek * (0.42 + hem * 0.55) + nose * (0.32 + hem * 0.4)));
    // Thread veins beside the nose
    mix(0.27, 0.07, 0.055, smooth(0.075, 0.02, Math.abs(vnoise3(X * 3.2 + fine * 0.3, Y * 3.2, 9, 41))) * (cheek * 0.34 + nose * 0.2) * smooth(-0.1, 0.3, hem));
    mix(0.15, 0.068, 0.043, eye * 0.55);
    mix(0.33, 0.178, 0.105, 0.35 * Math.exp(-((X / 3.4) ** 2) - ((Y - 3.4) / 1.6) ** 2));
    mix(0.25, 0.085, 0.066, lip * 0.7); mix(0.14, 0.062, 0.042, rimL * 0.3);
    for (const s of spots) { const e = len(X - s.x, Y - s.y); if (e < s.s * 2) mix(0.075, 0.034, 0.022, s.a * smooth(s.s * 1.35, s.s * 0.45, e * (1 + 0.3 * fine + 0.2 * grit))); }
    // Soft shade where the brows root
    { const t = (ax - 1.3) / 3.6, by = browLine(clamp(t)); if (t > -0.1 && t < 1.1) mix(0.085, 0.048, 0.034, 0.42 * smooth(-0.06, 0.14, t) * smooth(1.05, 0.7, t) * smooth(0.36, 0.06, Math.abs(Y - by)) * (0.75 + 0.5 * fine)); }
    mix(0.11, 0.05, 0.034, pore * 0.3 + tiny * 0.08);
    const cav = clamp(-H[o] * 9);
    mix(0.12, 0.048, 0.03, cav * 0.55);
    const q = o * 4;
    col[q] = Math.sqrt(clamp(R)) * 255; col[q + 1] = Math.sqrt(clamp(G)) * 255; col[q + 2] = Math.sqrt(clamp(B)) * 255;
    // Oilier nose and forehead, moist lips, dry cheeks
    col[q + 3] = clamp(0.56 - nose * 0.07 - 0.035 * Math.exp(-((X / 3) ** 2) - ((Y - 3.5) / 1.5) ** 2) - lip * 0.1 + cav * 0.2 + fine * 0.05 + grit * 0.05 + pore * 0.22 + tiny * 0.08 + mott * 0.08) * 255;
  }
  const diff = (F: Float32Array, D: Uint8Array, base: Float32Array) => {
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const o = j * n + i, dx = (F[j * n + Math.min(n - 1, i + 1)] - F[j * n + Math.max(0, i - 1)]) * px * 0.5, dy = (F[Math.min(n - 1, j + 1) * n + i] - F[Math.max(0, j - 1) * n + i]) * py * 0.5;
      D[o * 4] = clamp(0.5 + dx * 0.5) * 255; D[o * 4 + 1] = clamp(0.5 + dy * 0.5) * 255; D[o * 4 + 2] = clamp(1 + base[o] * 8) * 255; D[o * 4 + 3] = 255;
    }
  };
  diff(M, out, H); diff(S, sm, S);
  return { relief: out, smile: sm, color: col };
}

export interface SkinMesh { pos: Float32Array; nor: Float32Array; idx: Uint32Array; col: Uint8Array; smile?: Float32Array; smileN?: Float32Array; blink?: Float32Array }

export function elderHead(): SkinMesh {
  const X = axis(-7.6, 7.6, 0.42, [[-5.2, -1.4, 0.095], [1.4, 5.2, 0.095], [-1.4, 1.4, 0.13]]);
  const Y = axis(-15, 6.8, 0.42, [[-1.6, 1.5, 0.075], [-8.2, -5.8, 0.1], [-5.0, -3.0, 0.12]]);
  const Z = axis(-1.0, 11.2, 0.5, [[6.4, 10.8, 0.11]]);
  const m = mesh(headField, X, Y, Z, 0.035), n = m.pos.length / 3;
  const smile = new Float32Array(n * 3), blink = new Float32Array(n * 3), moved = new Float32Array(n * 3), col = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const p = [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]] as const, a = smileMove(...p), b = blinkMove(...p);
    for (let c = 0; c < 3; c++) { smile[i * 3 + c] = a[c]; blink[i * 3 + c] = b[c]; moved[i * 3 + c] = p[c] + a[c]; }
    // Occlusion from the field itself
    let ao = 1;
    for (const [h, w] of [[0.25, 0.35], [0.7, 0.3], [1.6, 0.22]]) ao -= w * clamp((h - headField(p[0] + m.nor[i * 3] * h, p[1] + m.nor[i * 3 + 1] * h, p[2] + m.nor[i * 3 + 2] * h)) / h);
    // The scarf shades the skin it touches
    if (p[2] > 0) { const hd = Math.max(0, hoodField(p[0], p[1], p[2])); ao *= 0.3 + 0.7 * smooth(0, 1.15, hd); }
    // Wet inner rim of the lids
    const er = len(Math.abs(p[0]) - EYE_X, p[1], p[2] - EYE_Z), rim = er < 1.37 && p[2] > EYE_Z ? smooth(1.37, 1.27, er) : 0;
    col.set([255, 255 * (1 - rim), 255, clamp(ao, 0.12, 1) * 255], i * 4);
  }
  const n0 = recompute(m.pos, m.idx), n1 = recompute(moved, m.idx), smileN = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) smileN[i] = n1[i] - n0[i];
  return { ...m, col, smile, smileN, blink };
}

// Height of the brow from its inner end to its tail
const browLine = (t: number) => 1.98 + 0.42 * Math.sin(Math.min(1, t * 1.15) * 2.3) - 0.6 * t * t;
// Hair strands: brows, lashes, a little grey at the hairline
export function elderHair(): SkinMesh {
  const r = rng(66), pos: number[] = [], nor: number[] = [], idx: number[] = [], col: number[] = [], sm: number[] = [], bl: number[] = [];
  const surf = (x: number, y: number) => { let z = 11.5; for (let i = 0; i < 60; i++) { const d = headField(x, y, z); if (d < 0.004) break; z -= Math.max(0.01, d * 0.7); } return z; };
  const strand = (pts: number[][], w: number, c: number[], lid = false) => {
    const b = pos.length / 3, anchor = pts[0] as [number, number, number], s = smileMove(...anchor), k = lid ? blinkMove(anchor[0], anchor[1] + 0.03, anchor[2]) : [0, 0, 0];
    pts.forEach((p, i) => {
      const t = i / (pts.length - 1), a = pts[Math.min(i + 1, pts.length - 1)], q = pts[Math.max(0, i - 1)], dx = a[0] - q[0], dy = a[1] - q[1], l = len(dx, dy) || 1, ww = w * (1 - t * 0.85);
      for (const sd of [-1, 1]) { pos.push(p[0] - (dy / l) * ww * sd, p[1] + (dx / l) * ww * sd, p[2]); nor.push(0, 0.35, 0.94); col.push(...c, 255); sm.push(...s); bl.push(...k); }
      if (i) { const o = b + i * 2; idx.push(o - 2, o - 1, o, o - 1, o + 1, o); }
    });
  };
  // Dark, faded and white hairs grow together
  const brow = () => { const q = r(), k = q < 0.6 ? r.range(0.022, 0.05) : q < 0.86 ? r.range(0.08, 0.16) : r.range(0.26, 0.42), w = q < 0.6 ? 0.55 : 0.8; return [255 * Math.sqrt(k), 255 * Math.sqrt(k * (0.72 + 0.2 * w)), 255 * Math.sqrt(k * (0.5 + 0.38 * w))]; };
  for (const s of [-1, 1]) for (let i = 0; i < 520; i++) {
    // Thin at both ends, fullest a third of the way out
    const t = clamp(0.5 * (r() + r()) * 1.15 - 0.09 + r.jit(0.12)), off = r.jit(1), x = 1.3 + t * 3.65, thick = 0.27 * smooth(-0.1, 0.22, t) * smooth(1.25, 0.45, t) + 0.05, y = browLine(t) - 0.08 + off * thick;
    // Upright at the nose, then sweeping out; upper and lower hairs lean together
    const a = lerp(1.35, -0.32, Math.pow(Math.min(1, t * 1.5), 0.7)) - off * 0.42 * smooth(0.1, 0.35, t) + r.jit(0.2) + (r() < 0.06 ? r.jit(0.9) : 0), l = r.range(0.32, 0.68) * (1 - t * 0.3), c = r.range(0.1, 0.6), p: number[][] = [];
    for (let k = 0; k < 4; k++) { const u = k / 3, xx = x + Math.cos(a - u * c) * l * u, yy = y + Math.sin(a - u * c) * l * u; p.push([s * xx, yy, surf(s * xx, yy) + 0.008 + 0.055 * Math.sin(u * 2.5)]); }
    strand(p, r.range(0.0075, 0.012), brow());
  }
  for (const s of [-1, 1]) for (const top of [true, false]) for (let i = 0; i < (top ? 34 : 20); i++) {
    const x = EYE_X - 1.2 + 2.45 * ((i + r()) / (top ? 34 : 20)), y = top ? lidTop(x) : lidLow(x), z = EYE_Z + Math.sqrt(Math.max(0, 1.37 ** 2 - y * y - (x - EYE_X) ** 2)), l = (top ? 0.36 : 0.18) * r.range(0.6, 1.1), out = (x - EYE_X) * 0.28 + r.jit(0.12);
    strand([0, 1, 2, 3].map((k) => { const u = k / 3; return [s * (x + out * u * l * 2), y + (top ? -0.05 * Math.sin(u * 3) + u * u * l * 0.75 : -u * l * 0.7), z + u * l * 0.85]; }), 0.011, [48, 38, 34], top);
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint32Array(idx), col: Uint8Array.from(col), smile: new Float32Array(sm), smileN: new Float32Array(sm.length), blink: new Float32Array(bl) };
}

// Tear line along the lower lid
export function tearLine(): SkinMesh {
  const pos: number[] = [], nor: number[] = [], idx: number[] = [], sm: number[] = [];
  for (const s of [-1, 1]) {
    const b = pos.length / 3, N = 22;
    for (let i = 0; i <= N; i++) {
      const x = EYE_X - 1.5 + (2.8 * i) / N, y = lidLow(x) + 0.015, z = EYE_Z + Math.sqrt(Math.max(0, 1.25 ** 2 - y * y - (x - EYE_X) ** 2));
      for (let k = 0; k < 4; k++) { const a = (k / 3) * 2.4 - 0.5; pos.push(s * x, y + Math.sin(a) * 0.035, z + Math.cos(a) * 0.04); nor.push(0, Math.sin(a), Math.cos(a)); sm.push(...smileMove(s * x, y - 0.1, z + 0.1)); }
      if (i) for (let k = 0; k < 3; k++) { const o = b + i * 4 + k; s > 0 ? idx.push(o - 4, o, o - 3, o, o + 1, o - 3) : idx.push(o - 4, o - 3, o, o, o - 3, o + 1); }
    }
  }
  const n = pos.length / 3;
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), idx: new Uint32Array(idx), col: new Uint8Array(n * 4).fill(255), smile: new Float32Array(sm), smileN: new Float32Array(n * 3), blink: new Float32Array(n * 3) };
}
