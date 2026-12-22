import { clamp, fbm2, rng, smooth } from '../gen/noise';

const len = Math.hypot;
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
