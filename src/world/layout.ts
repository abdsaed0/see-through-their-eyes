import { smooth, vnoise3 } from '../gen/noise';

// Distances run from the start of the walk toward the sea; world z is minus distance
export const ground = (d: number) => {
  const t = Math.max(-8, Math.min(58, d));
  return -0.02 * t - 1.55 * smooth(4, 54, t) + 0.035 * Math.sin(t * 0.42) + (d > 58 ? 0 : 0);
};
export const groundXZ = (x: number, z: number) => ground(-z) - 0.03 * Math.cos(x * 1.1) + 0.03 + 0.012 * vnoise3(x * 1.3, 0, z * 1.3, 4);
export const SEA_Y = -6.2;
export const STREET_END = 57;

export interface Box { min: [number, number, number]; max: [number, number, number]; c: [number, number, number] }
export const VOL = { x0: -6.4, y0: -0.3, z0: -68, sx: 12.8, sy: 9.3, sz: 74, nx: 40, ny: 31, nz: 186 };

// Where things touch the ground: x, distance, radii, strength
export const RESTS: [number, number, number, number, number][] = [];
export const rest = (x: number, d: number, rx: number, rd = rx, k = 0.7) => { RESTS.push([x, d, rx, rd, k]); };
