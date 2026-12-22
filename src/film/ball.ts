import { groundXZ } from '../world/layout';
import { DRIBBLE } from './dribble';
import { juggled, mul, spun } from './juggle';

// One flight for the picture, the boy and the sound: kick, small bounces off the stones, a slowing roll
export const BR = 0.0925, HIT = 668 / 30;
const l = Math.hypot(0.62, 0.785);
export const LINE: [number, number] = [0.62 / l, -0.785 / l], TEE: [number, number] = [-0.6, -28.6];
const HOPS: [number, number, number][] = [[5.2, 0.1, 0], [3.7, 0.032, 0.02], [2.85, 0.009, -0.03]], ROLL = 2.35, G = 9.81;
// Each hop: start time, length, speed, height, sideways nudge
const legs: { t: number; d: number; v: number; h: number; s: number; side: number; drift: number }[] = [];
let t = 0, s = 0, side = 0;
for (const [v, h, drift] of HOPS) { const d = 2 * Math.sqrt((2 * h) / G); legs.push({ t, d, v, h, s, side, drift }); t += d; s += v * d; side += drift * d * v; }
const rollAt = t, rollFrom = s, rollSide = side;
// The stones slow the roll while the street, falling to the sea and to its middle, bends it: x, z, distance rolled
const RUNS: [number, number, number][] = [[0, 0, 0]], TICK = 1 / 120;
{ let vx = LINE[0] * ROLL, vz = LINE[1] * ROLL, [x, z, d] = RUNS[0]; for (let v = ROLL; v > 0.05 && RUNS.length < 480; v = Math.hypot(vx, vz)) { const drag = (0.22 / v + 0.55) * TICK; vx += -vx * drag - 0.34 * TICK; vz += -vz * drag - 0.24 * TICK; x += vx * TICK; z += vz * TICK; d += Math.hypot(vx, vz) * TICK; RUNS.push([x, z, d]); } }
const rollFor = (RUNS.length - 1) * TICK, run = (u: number, k: number) => { const f = Math.max(0, Math.min(RUNS.length - 1.001, u / TICK)), i = Math.floor(f); return RUNS[i][k] + (RUNS[i + 1][k] - RUNS[i][k]) * (f - i); };
export const STOP = HIT + rollAt + rollFor, BOUNCES = legs.slice(1).map((q, i) => ({ t: HIT + q.t, h: legs[i].h })), ROLLING = HIT + rollAt;
const travel = (u: number) => run(u, 2);
export const reachAt = (time: number) => { const u = time - HIT; if (u <= 0) return 0; const g = legs.find((q) => u < q.t + q.d); return g ? g.s + g.v * (u - g.t) : rollFrom + travel(u - rollAt); };
export const paceAt = (time: number) => Math.max(0, (reachAt(time + 0.01) - reachAt(time - 0.01)) / 0.02);
// x, y, z, rolled angle, squash, and whether the squash is from the foot
export function ballAt(time: number): [number, number, number, number, number, number] {
  if (time < HIT) { const { p } = juggled(time); return [p[0], p[1], p[2], 0, 1, 0]; }
  const D = dribbled(time); if (D) return [D[0], D[1], D[2], 0, 1, 0];
  const u = time - HIT, far = reachAt(time), rolled = Math.max(0, u - rollAt); let up = 0, off = 0, k = 1, foot = 0;
  if (u > 0) {
    const g = legs.find((q) => u < q.t + q.d);
    if (g) { const f = (u - g.t) / g.d; up = 4 * g.h * f * (1 - f); off = g.side + g.drift * (u - g.t) * g.v; if (g.t > 0 && u - g.t < 0.034) k = 1 - 0.35 * Math.sqrt(g.h); } else {
      const r = far - rollFrom; off = rollSide + 0.03 * Math.sin(r * 1.7) * Math.min(1, r);
      // Joints between the stones give the roll a small rattle that dies away
      up = 0.007 * Math.abs(Math.sin(r * 9.3 + 0.6 * Math.sin(r * 4.1))) * Math.min(1, paceAt(time) / 0.9);
    }
  }
  // The shell gives way under the foot for two frames
  if (u > -0.001 && u < 0.05) { k = u < 0.02 ? 0.92 : 0.97; foot = 1; }
  const s1 = Math.min(far, rollFrom), x = TEE[0] + LINE[0] * s1 - LINE[1] * off + (rolled ? run(rolled, 0) : 0), z = TEE[1] + LINE[1] * s1 + LINE[0] * off + (rolled ? run(rolled, 1) : 0);
  return [x, groundXZ(x, z) + BR + up, z, far / BR, k, foot];
}
// After the kick he catches it and takes it along: touches [time, x, z, held until], each roll slowed by the same stones
const TAKE = DRIBBLE as [number, number, number, number][], DRAG = 0.62;
function dribbled(time: number): [number, number, number, number] | null {
  if (!TAKE.length || time < TAKE[0][0]) return null;
  let i = TAKE.length - 1; while (time < TAKE[i][0]) i--;
  const [a, x0, z0, free] = TAKE[i], n = TAKE[i + 1]; let k = 0, way = 0; if (n) { const T = n[0] - free, u = Math.max(0, time - free), D = Math.hypot(n[1] - x0, n[2] - z0), v = D / T + (DRAG * T) / 2; way = v * u - (DRAG * u * u) / 2; k = D ? way / D : 0; } void a;
  const x = n ? x0 + (n[1] - x0) * k : x0, z = n ? z0 + (n[2] - z0) * k : z0;
  return [x, groundXZ(x, z) + BR + 0.006 * Math.abs(Math.sin(way * 9.3 + i)) * Math.min(1, way * 4), z, way / BR];
}
const line = (h: [number, number]): [number, number, number] => [-h[1], 0, h[0]], away = (q: number[], h: [number, number], a: number) => mul(spun(line(h), -a), q);
// How the ball is turned, from the first touch to the last
export function ballTurn(time: number): number[] {
  if (time < HIT) return juggled(time).q;
  let q = juggled(HIT).q; const F = TAKE[0]?.[0] ?? Infinity; q = away(q, LINE, Math.min(reachAt(time), rollFrom) / BR); { const e = Math.min(time, F) - ROLLING, n = Math.ceil(e / 0.1); for (let i = 0; i < n; i++) { const a = i * 0.1, b = Math.min(e, a + 0.1), dx = run(b, 0) - run(a, 0), dz = run(b, 1) - run(a, 1), m = Math.hypot(dx, dz); if (m > 1e-6) q = away(q, [dx / m, dz / m], m / BR); } } if (time < F) return q;
  for (let i = 0; i < TAKE.length - 1 && time > TAKE[i][0]; i++) { const [, x, z] = TAKE[i], n = TAKE[i + 1], D = Math.hypot(n[1] - x, n[2] - z), h: [number, number] = D ? [(n[1] - x) / D, (n[2] - z) / D] : [1, 0]; q = away(q, h, dribbled(Math.min(time, n[0] - 1e-4))![3]); }
  return q;
}
