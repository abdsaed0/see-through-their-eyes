import { clamp, fbm2, rng, smooth, vnoise3 } from '../gen/noise';
import { axis, cap, ell, len, mesh, smax, smin, type Iso } from './sdf';

const opening = (x: number, y: number) => (len(x / (5.25 + 0.2 * Math.sin(y * 0.8 + 0.5)), (y + 2.75) / (x > 0 ? 8.0 : 8.2)) - 1) * 6;

// Wrapped hood with folds that follow the face
export function hoodField(x: number, y: number, z: number) {
  let o = ell(x - 0.15, y - 4.3, z + 1.6, 8.15, 9.0, 10.1);
  o = smin(o, ell(x, y + 3.6, z - 0.2, 7.6, 9.2, 7.7), 2.4);
  o = smin(o, cap(x, y, z, [0, -9.5, -0.8], [0, -15.5, -2.2], 6.9, 8.6), 3.0);
  // Cloth passes in front of the cheeks
  o -= 1.05 * Math.exp(-(((y + 2.6) / 4) ** 2)) * smooth(3.2, 5.2, Math.abs(x)) * smooth(0, 3.5, z);
  const e = opening(x, y), away = smooth(0.0, 2.6, e);
  const n = vnoise3(x * 0.2, y * 0.17, z * 0.2, 41), n2 = vnoise3(x * 0.46, y * 0.4, z * 0.46, 47);
  const low = smooth(6.5, -3, y), side = smooth(3, 6.5, Math.abs(x));
  const ridge = (t: number) => { const s = Math.sin(t); return s > 0 ? Math.pow(s, 0.7) : s * 0.75; };
  // Pleats start at the pin below her jaw and climb around the face, splitting as they go
  const px = x - 2.6, py = y + 10.2, pr = len(px, py, (z - 5) * 0.5), pa = Math.atan2(px, py), near = smooth(17, 5, pr);
  let f = ridge(e * 2.3 + n * 3.4 + y * 0.1 + x * 0.12) * (0.07 + 0.13 * low) + ridge(e * 4.9 + n2 * 2.6 - x * 0.3 + y * 0.16) * (0.055 + 0.05 * low) + n * 0.26 + n2 * 0.1;
  f += near * (ridge(pa * 8.5 + n * 3.6) * 0.17 + ridge(pa * 19 + n2 * 3 + n * 4) * 0.075) * smooth(0, 3, pr);
  // Fine slack across the crown, pulled from ear to ear
  f += smooth(3.5, 8, y) * (0.1 * ridge(z * 1.25 + y * 0.5 + n * 4.2) + 0.05 * ridge(z * 2.7 - x * 0.35 + n2 * 4));
  f *= 1 - 0.35 * side * smooth(-9, -5, y);
  o -= f * (0.12 + 0.88 * away);
  let d = smin(o, Math.max(len(e - 0.12 + 0.1 * n2, o + 0.1) - 0.17, 2.2 - z), 0.16);
  return smax(d, Math.min(-e, z - 1.2), 0.12);
}
// Plain band under the scarf
const bandField = (x: number, y: number, z: number) => {
  const o = ell(x, y - 4.1, z + 1.25, 7.45, 8.25, 9.3) - 0.05 * Math.sin(x * 1.6 + y * 2.5) * smooth(1, 4, Math.abs(x)), e = opening(x, y) + 0.62;
  return smax(smax(o, -(o + 0.35), 0.15), Math.max(-e, 3.2 - y + Math.abs(x) * 0.12, 0.5 - z), 0.25);
};

export interface ClothMesh extends Iso { uv: Float32Array; ao: Float32Array }
export function dress(m: Iso, f: (x: number, y: number, z: number) => number, uvf: (x: number, y: number, z: number) => [number, number]): ClothMesh {
  const n = m.pos.length / 3, uv = new Float32Array(n * 2), ao = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2];
    uv.set(uvf(x, y, z), i * 2);
    let a = 1;
    for (const [h, w] of [[0.5, 0.35], [1.4, 0.3], [3.2, 0.25]]) a -= w * clamp((h - f(x + m.nor[i * 3] * h, y + m.nor[i * 3 + 1] * h, z + m.nor[i * 3 + 2] * h)) / h);
    ao[i] = clamp(a, 0.1, 1);
  }
  return { ...m, uv, ao };
}

export function elderScarf() {
  const X = axis(-12, 12, 0.27, [[-5.8, -4.6, 0.15], [4.6, 5.8, 0.15]]), Y = axis(-15.2, 14.2, 0.28, [[4.4, 6.2, 0.15], [-11.8, -10.2, 0.16]]), Z = axis(-12.4, 9.8, 0.34, [[3.5, 9.2, 0.19]]);
  // Unwrap around the head so the print follows the cloth
  const wrap = (x: number, y: number, z: number): [number, number] => {
    const a = Math.atan2(x, z + 1), el = y > 4 ? Math.atan2(y - 4, len(x, z + 1.6)) : 0;
    return [a * 8.4 * Math.cos(el), (y > 4 ? 4 + el * 9.6 : y) + 0.6 * vnoise3(x * 0.2, y * 0.2, z * 0.2, 5)];
  };
  const hood = dress(mesh(hoodField, X, Y, Z, 0.08, 1.7), hoodField, wrap);
  const band = dress(mesh(bandField, axis(-8, 8, 0.2), axis(2.6, 7.5, 0.16), axis(0, 9.6, 0.2), 0.06, 1.7), bandField, (x, y) => [x, y]);
  return { hood, band };
}

// Block-printed cotton: sprigs, dots and leaves, each stamp slightly off
export function printPattern() {
  const n = 1024, out = new Uint8Array(n * n * 4), r = rng(515), N = 5;
  const cell = Array.from({ length: N * N * 2 }, () => ({ dx: r.jit(0.035), dy: r.jit(0.035), a: r.jit(0.2), ink: r.range(0.75, 1), s: r.range(0.92, 1.06) }));
  const ground = [0.235, 0.026, 0.022], cream = [0.47, 0.36, 0.23], gold = [0.43, 0.2, 0.035], leaf = [0.05, 0.1, 0.13];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = (x / n) * N, v = (y / n) * N;
    let c = ground.slice();
    const lay = (k: number[], t: number) => { for (let i = 0; i < 3; i++) c[i] += (k[i] - c[i]) * t; };
    const w = fbm2(u * 6, v * 6, N * 6, 3, 3);
    // Fine tone-on-tone vines fill the ground
    const vine = Math.abs(Math.sin((u + 0.35 * Math.sin(v * 6.283) + 0.12 * Math.sin(v * 18.85)) * 6.283 * 2)), sprig = len(((u * 4 + Math.floor(v * 4) * 0.5) % 1) - 0.5, ((v * 4) % 1) - 0.5);
    lay([0.12, 0.014, 0.016], smooth(0.16, 0.05, vine) * 0.7);
    lay([0.36, 0.09, 0.045], smooth(0.13, 0.08, sprig) * 0.75);
    for (let L = 0; L < 2; L++) {
      const U = u + L * 0.5, V = v + L * 0.5, iu = Math.floor(U), iv = Math.floor(V), q = cell[L * N * N + (iv % N) * N + (iu % N)];
      const bx = (U - iu - 0.5 + q.dx) / q.s, by = (V - iv - 0.5 + q.dy) / q.s, tw = ((iu * 7 + iv * 3) % 4) * 0.4 + q.a, px = bx * Math.cos(tw) - by * Math.sin(tw), py = bx * Math.sin(tw) + by * Math.cos(tw), R = len(px, py), A = Math.atan2(py, px) + q.a, ink = q.ink * smooth(-0.75, -0.1, w + 0.1);
      const e = (a: number, b: number) => smooth(0.014, -0.006, a - b + w * 0.012);
      if (!L) {
        lay(leaf, ink * e(R, 0.3 * Math.pow(Math.abs(Math.cos(A * 2 + 0.78)), 3) + 0.02) * 0.92);
        lay(cream, ink * e(R, 0.115 + 0.055 * Math.cos(A * 5)));
        lay(gold, ink * e(R, 0.055)); lay(ground, ink * e(Math.abs(R - 0.075), 0.007) * 0.8);
      } else {
        lay(gold, ink * e(R, 0.062)); lay(cream, ink * e(Math.abs(R - 0.1), 0.011));
        lay(cream, ink * e(len(Math.abs(px) - 0.17, py), 0.02)); lay(cream, ink * e(len(px, Math.abs(py) - 0.17), 0.02));
      }
    }
    const k = 1 + w * 0.14, o = (y * n + x) * 4;
    for (let i = 0; i < 3; i++) out[o + i] = Math.sqrt(clamp(c[i] * k)) * 255;
    out[o + 3] = 255;
  }
  return out;
}
