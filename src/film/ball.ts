import { groundXZ } from '../world/layout';

// One flight for the picture, the boy and the sound: kick, small bounces off the stones, a slowing roll
export const BR = 0.0925, HIT = 668 / 30;
const l = Math.hypot(0.62, 0.785);
export const LINE: [number, number] = [0.62 / l, -0.785 / l], TEE: [number, number] = [-0.6, -28.6];
const HOPS: [number, number, number][] = [[4.7, 0.23, 0], [2.95, 0.095, 0.05], [2.1, 0.036, -0.06], [1.62, 0.011, 0.02]], ROLL = 1.24, SLOW = 0.84, G = 9.81;
// Each hop: start time, length, speed, height, sideways nudge
const legs: { t: number; d: number; v: number; h: number; s: number; side: number; drift: number }[] = [];
let t = 0, s = 0, side = 0;
for (const [v, h, drift] of HOPS) { const d = 2 * Math.sqrt((2 * h) / G); legs.push({ t, d, v, h, s, side, drift }); t += d; s += v * d; side += drift * d * v; }
const rollAt = t, rollFrom = s, rollSide = side, rollFor = ROLL / SLOW;
export const STOP = HIT + rollAt + rollFor, BOUNCES = legs.slice(1).map((q, i) => ({ t: HIT + q.t, h: legs[i].h })), ROLLING = HIT + rollAt;
const travel = (u: number) => { const q = Math.min(u, rollFor); return ROLL * q - (SLOW * q * q) / 2; };
export const reachAt = (time: number) => { const u = time - HIT; if (u <= 0) return 0; const g = legs.find((q) => u < q.t + q.d); return g ? g.s + g.v * (u - g.t) : rollFrom + travel(u - rollAt); };
export const paceAt = (time: number) => Math.max(0, (reachAt(time + 0.01) - reachAt(time - 0.01)) / 0.02);
// x, y, z, rolled angle, squash, and whether the squash is from the foot
export function ballAt(time: number): [number, number, number, number, number, number] {
  const u = time - HIT, far = reachAt(time); let up = 0, off = 0, k = 1, foot = 0;
  if (u > 0) {
    const g = legs.find((q) => u < q.t + q.d);
    if (g) { const f = (u - g.t) / g.d; up = 4 * g.h * f * (1 - f); off = g.side + g.drift * (u - g.t) * g.v; if (g.t > 0 && u - g.t < 0.034) k = 1 - 0.35 * Math.sqrt(g.h); } else {
      const r = far - rollFrom; off = rollSide + 0.05 * Math.sin(r * 1.7) * Math.min(1, r);
      // Joints between the stones give the roll a small rattle that dies away
      up = 0.007 * Math.abs(Math.sin(r * 9.3 + 0.6 * Math.sin(r * 4.1))) * Math.min(1, paceAt(time) / 0.9);
    }
  }
  // The shell gives way under the foot for two frames
  if (u > -0.001 && u < 0.05) { k = u < 0.02 ? 0.85 : 0.95; foot = 1; }
  const x = TEE[0] + LINE[0] * far - LINE[1] * off, z = TEE[1] + LINE[1] * far + LINE[0] * off;
  return [x, groundXZ(x, z) + BR + up, z, far / BR, k, foot];
}
