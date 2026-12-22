import { groundXZ } from '../world/layout';

// The boy's ball before the kick: every flight under real gravity, every contact a place and a time
export type Side = 'R' | 'L';
export interface Touch { t: number; s: Side; k: 'foot' | 'knee' | 'sole' | 'flick'; p: V3; h: number; until?: number }
type V3 = [number, number, number];
interface Seg { a: number; b: number; p: V3; q: V3; v?: V3; w?: V3; axis: V3; rate: number; from: number[] }
const G = 9.81, R = 0.0925, TEE = [-0.6, -28.6], PSI = Math.atan2(0.62, -0.785);
export const TOUCHES: Touch[] = [], THUDS: { t: number; h: number }[] = [];
const segs: Seg[] = [], floor = (x: number, z: number) => groundXZ(x, z) + R;
export const ahead = (h: number): [number, number] => [Math.sin(h), Math.cos(h)];
let t = -0.34, p: V3 = [0, 0, 0], turn = [0, 0, 0, 1];
export const mul = (a: number[], b: number[]) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
export const spun = (x: V3, a: number) => { const s = Math.sin(a / 2); return [x[0] * s, x[1] * s, x[2] * s, Math.cos(a / 2)]; };
const push = (b: number, q: V3, axis: V3, rate: number, v?: V3, w?: V3) => { segs.push({ a: t, b, p, q, axis, rate, v, w, from: turn }); turn = mul(spun(axis, rate * (b - t)), turn); t = b; p = q; };
const fly = (b: number, q: V3, h: number, rate: number) => { const [x, z] = ahead(h); push(b, q, [-z, 0, x], rate); };
// Along the ground it rolls exactly as far as it travels
const roll = (b: number, x: number, z: number, v: [number, number], w: [number, number]) => { const q: V3 = [x, floor(x, z), z], dx = x - p[0], dz = z - p[2], l = Math.hypot(dx, dz), m = l || 1; push(b, q, l ? [dz / m, 0, -dx / m] : [1, 0, 0], l / R / Math.max(1e-3, b - t), [v[0], 0, v[1]], [w[0], 0, w[1]]); };
const spot = (A: number[], h: number, s: Side, up: number, out = 0.45, side = 0.065): V3 => { const [x, z] = ahead(h), k = s === 'R' ? 1 : -1, X = TEE[0] + A[0] + x * out - z * side * k, Z = TEE[1] + A[1] + z * out + x * side * k; return [X, floor(X, Z) + up, Z]; };
const touch = (b: number, s: Side, A: number[], h: number, up: number, k: 'foot' | 'knee' = 'foot', rate = 5, out?: number) => { const q = spot(A, h, s, up, out); fly(b, q, h, rate); TOUCHES.push({ t: b, s, k, p: q, h }); };
// A bad touch: it drops, bounces lower and lower, and rolls until a sole stops it
function lose(first: number, stop: number, x: number, z: number, h: number, s: Side, hold: number) {
  const T = [first], K = [1]; while (T.at(-1)! * 0.6 > 0.11) { T.push(T.at(-1)! * 0.6); K.push(K.at(-1)! * 0.8); }
  const left = stop - t - T.reduce((a, b) => a + b, 0), k1 = K.at(-1)! * 0.85, way = T.reduce((a, b, i) => a + b * K[i], 0) + left * k1 * 0.72, X = TEE[0] + x, Z = TEE[1] + z, vx = (X - p[0]) / way, vz = (Z - p[2]) / way, hh = Math.atan2(vx, vz);
  T.forEach((d, i) => { const nx = p[0] + vx * K[i] * d, nz = p[2] + vz * K[i] * d, v = Math.hypot(vx, vz) * K[i]; fly(t + d, [nx, floor(nx, nz), nz], hh, i ? v / R : 3); THUDS.push({ t, h: (G * d * d) / 8 }); });
  roll(stop, X, Z, [vx * k1, vz * k1], [vx * k1 * 0.44, vz * k1 * 0.44]); TOUCHES.push({ t: stop, s, k: 'sole', p, h, until: stop + hold }); roll(stop + hold, X, Z, [0, 0], [0, 0]);
}
// Sole drags it back, toes slip under and lift it
function lift(s: Side, h: number, back: number, drag: number, slip: number, up: number, next: number, A: number[], nh: number, ns: Side, high: number) {
  const [x, z] = ahead(h), X = p[0] - x * back, Z = p[2] - z * back; TOUCHES.at(-1)!.until = t + drag; roll(t + drag, X, Z, [0, 0], [-x * back * 0.9, -z * back * 0.9]); const [x1, z1] = [X - x * 0.03, Z - z * 0.03]; roll(t + slip, x1, z1, [-x * back * 0.9, -z * back * 0.9], [0, 0]);
  const to = spot(A, nh, ns, high), y = p[1] + 0.13, T = next - t - up, vy = (to[1] - y) / T + (G * T) / 2, v: V3 = [(to[0] - p[0]) / (T + up * 0.5), vy, (to[2] - p[2]) / (T + up * 0.5)], q: V3 = [p[0] + v[0] * up * 0.5, y, p[2] + v[2] * up * 0.5];
  TOUCHES.push({ t: t, s, k: 'flick', p, h, until: t + up }); push(t + up, q, [-z, 0, x], 4, [0, 0, 0], v);
}
// Kept low, between knee and chest. The take: four to seven touches at a time, then it gets away from him
const A1 = [-1.0, 1.6], A2 = [-0.82, 1.62], A3 = [-0.58, 1.4], A4 = [-0.32, 1.23];
p = spot(A1, 0.9, 'R', 0.3); TOUCHES.push({ t, s: 'R', k: 'foot', p, h: 0.9 });
touch(0.23, 'L', A1, 0.9, 0.31, 'foot', 6); touch(0.79, 'R', A1, 0.95, 0.27, 'foot', 4); touch(1.36, 'L', A1, 1.0, 0.31, 'foot', 7); touch(1.92, 'R', A1, 1.0, 0.29, 'foot', 5, 0.49);
lose(0.56, 3.3, -0.38, 1.72, 1.25, 'R', 0.2); lift('R', 1.3, 0.12, 0.3, 0.22, 0.13, 4.55, A2, 1.4, 'L', 0.3);
touch(4.55, 'L', A2, 1.4, 0.3, 'foot', 3); touch(5.07, 'R', A2, 1.4, 0.32, 'foot', 6); touch(5.54, 'L', A2, 1.42, 0.54, 'knee', 3, 0.36); touch(6.02, 'R', A2, 1.45, 0.28, 'foot', 5); touch(6.48, 'L', A2, 1.47, 0.31, 'foot', 6); touch(6.95, 'R', A2, 1.5, 0.27, 'foot', 8, 0.51);
// Dropped once, saved on the bounce
{ const [x, z] = ahead(1.55), X = TEE[0] + A2[0] + x * 0.62, Z = TEE[1] + A2[1] + z * 0.62; fly(7.44, [X, floor(X, Z), Z], 1.55, 4); THUDS.push({ t, h: 0.3 }); }
touch(7.8, 'L', A3, 1.6, 0.22, 'foot', 7, 0.53); touch(8.35, 'R', A3, 1.65, 0.31, 'foot', 4); touch(8.86, 'L', A3, 1.7, 0.28, 'foot', 6); touch(9.32, 'R', A3, 1.7, 0.32, 'foot', 5); touch(9.79, 'L', A3, 1.72, 0.55, 'knee', 3, 0.36); touch(10.27, 'R', A3, 1.72, 0.29, 'foot', 5); touch(10.76, 'L', A3, 1.72, 0.27, 'foot', 8, 0.49);
lose(0.52, 12.25, 0.08, 1.02, 2.05, 'R', 0.26); lift('R', 2.1, 0.07, 0.32, 0.24, 0.13, 13.66, A4, 2.1, 'L', 0.3);
touch(13.66, 'L', A4, 2.1, 0.3, 'foot', 3); touch(14.13, 'R', A4, 2.15, 0.32, 'foot', 6); touch(14.62, 'L', A4, 2.2, 0.27, 'foot', 4); touch(15.17, 'R', A4, 2.2, 0.31, 'foot', 6); touch(15.63, 'L', A4, 2.25, 0.31, 'foot', 5); touch(16.1, 'R', A4, 2.3, 0.55, 'knee', 3, 0.36); touch(16.58, 'L', A4, 2.35, 0.29, 'foot', 5); touch(17.06, 'R', A4, 2.4, 0.28, 'foot', 7, 0.50);
lose(0.55, 18.62, 0, 0, PSI, 'R', 0.42);
export const READY = t;
// Turned so that the marks lie as they always have when the foot strikes
const TILT = (() => { const [a, b, c] = [0.25, 0.15, 0.35], s = Math.sin, k = Math.cos; return [s(a) * k(b) * k(c) + k(a) * s(b) * s(c), k(a) * s(b) * k(c) - s(a) * k(b) * s(c), k(a) * k(b) * s(c) + s(a) * s(b) * k(c), k(a) * k(b) * k(c) - s(a) * s(b) * s(c)]; })();
const FIX = mul([-turn[0], -turn[1], -turn[2], turn[3]], TILT);
export function juggled(time: number): { p: V3; q: number[] } {
  const g = segs.find((x) => time < x.b) ?? segs.at(-1)!, d = g.b - g.a, u = Math.max(0, Math.min(1, (time - g.a) / d)), out: V3 = [0, 0, 0];
  if (g.v && g.w) { const u2 = u * u, u3 = u2 * u; for (let i = 0; i < 3; i++) out[i] = g.p[i] * (2 * u3 - 3 * u2 + 1) + g.v[i] * d * (u3 - 2 * u2 + u) + g.q[i] * (3 * u2 - 2 * u3) + g.w[i] * d * (u3 - u2); if (!g.w[1] && !g.v[1]) out[1] = floor(out[0], out[2]); } else { out[0] = g.p[0] + (g.q[0] - g.p[0]) * u; out[2] = g.p[2] + (g.q[2] - g.p[2]) * u; out[1] = g.p[1] + (g.q[1] - g.p[1]) * u + 0.5 * G * d * d * u * (1 - u); }
  return { p: out, q: mul(mul(spun(g.axis, g.rate * d * u), g.from), FIX) };
}
