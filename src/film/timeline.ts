import { clamp, lerp, smooth } from '../gen/noise';
import type { Cond } from '../render/post';
import { ground } from '../world/layout';

export type P3 = [number, number, number];
export const FILM = 60, CUT = 30;
export const GRAN = { x: -1.72, d: 55.2, ry: 1.08, h: 1.43 };

// Smooth curve through keys without overshoot
function curve(keys: [number, number][]) {
  const n = keys.length, m = keys.map((_, i) => {
    if (!i || i === n - 1) return 0;
    const a = (keys[i][1] - keys[i - 1][1]) / (keys[i][0] - keys[i - 1][0]), b = (keys[i + 1][1] - keys[i][1]) / (keys[i + 1][0] - keys[i][0]);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (t: number) => {
    if (t <= keys[0][0]) return keys[0][1];
    if (t >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0;
    while (t > keys[i + 1][0]) i++;
    const h = keys[i + 1][0] - keys[i][0], u = (t - keys[i][0]) / h, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * keys[i][1] + (u3 - 2 * u2 + u) * h * m[i] + (3 * u2 - 2 * u3) * keys[i + 1][1] + (u3 - u2) * h * m[i + 1];
  };
}

export const walked = curve([[-1, 0.4], [0, 1.4], [3, 4.4], [7, 8.7], [10, 11.9], [13, 15.0], [15.4, 16.8], [17.2, 17.4], [19.6, 18.0], [21.2, 19.5], [23.5, 21.3], [26.5, 23.6], [29, 26.6], [32, 31.0], [35, 35.6], [38.5, 41.0], [42, 46.6], [44, 49.9], [46, 51.7], [48, 52.35], [50, 52.75], [54, 53.7], [57.5, 54.08], [60, 54.1]]);
const across = curve([[0, 0.25], [6, 0.35], [12, 0.2], [16, -0.08], [19.5, 0.0], [23, 0.3], [28, 0.25], [34, 0.1], [40, 0.25], [44, 0.4], [46.5, 0.36], [50, -0.05], [54, -0.6], [57.5, -0.83], [60, -0.84]]);
const STRIDE = 0.68;

// Where the eyes rest, in street coordinates [x, height above the local ground, distance]
const look: [number, P3][] = [
  [0, [0.1, 1.55, 62]], [2.6, [-0.5, 1.45, 56]], [4.0, [-1.9, 2.75, 12.5]], [5.3, [-1.7, 2.6, 15.5]], [6.6, [-0.3, 1.5, 56]], [8.4, [0.9, 2.2, 24]], [10.2, [-0.6, 1.5, 48]], [11.8, [-0.5, 1.4, 36]],
  [13.6, [-1.35, 1.0, 19.3]], [16.0, [-1.5, 0.96, 19.4]], [18.0, [-1.5, 0.98, 19.6]], [19.8, [-1.5, 1.05, 20.0]], [21.4, [-0.35, 1.0, 29.5]], [24.5, [0.0, 0.95, 30]], [26.6, [0.1, 1.0, 31]], [28.6, [-0.1, 1.3, 40]],
  [30.2, [-0.9, 1.7, 42]], [32.2, [0.8, 1.8, 46]], [34.2, [-0.1, 1.9, 50]], [37.0, [6.4, 5.5, 56]], [39.8, [8.0, 7.2, 66]], [41.4, [3.4, 3.0, 66]], [43.2, [GRAN.x + 0.05, 1.3, GRAN.d]], [48, [GRAN.x - 0.02, 1.32, GRAN.d]], [56.5, [GRAN.x + 0.07, 1.3, GRAN.d]], [60, [GRAN.x + 0.07, 1.3, GRAN.d]],
];
// Upright screens are narrow, so the eyes follow the ball a little, and keep her whole at the end
const follow = curve([[16.6, 0], [18.2, -0.1], [20.2, -0.11], [21.6, 0], [22.35, 0], [22.75, 0.026], [23, 0.049], [23.3, 0.057], [23.7, 0.061], [24.2, 0.064], [24.8, 0.068], [25.6, 0.069], [26.4, 0.077], [27, 0.094], [27.4, 0.106], [27.8, 0.118], [28.6, 0.083], [30.2, 0], [50.6, 0], [55.5, -0.105], [60, -0.112]]);
const ease = (u: number) => u * u * u * (u * (u * 6 - 15) + 10);

export interface Cam { p: P3; yaw: number; pitch: number; roll: number }
const speed = (t: number) => (walked(t + 0.05) - walked(t - 0.05)) / 0.1;

export function camera(t: number, calm = false, tall = false): Cam {
  const d = walked(t), ph = (d / STRIDE) * Math.PI, v = calm ? 0 : clamp(speed(t) / 1.1), x0 = across(t);
  const bob = (Math.abs(Math.sin(ph)) - 0.6) * 0.022 * v, sway = Math.sin(ph) * 0.011 * v;
  const n = calm ? 0 : 1, p: P3 = [x0 + sway + n * 0.004 * Math.sin(t * 0.9), ground(d) + 1.6 - 0.05 * smooth(50, 56, t) + bob + n * 0.0025 * Math.sin(t * 1.7), -d];
  if (tall && t > 13 && t < 22) { const k = smooth(13.5, 16, t) * smooth(21.6, 19.6, t); p[0] += 0.3 * k; p[2] += 0.05 * k; }
  let i = 0;
  while (i < look.length - 2 && t > look[i + 1][0]) i++;
  const ang = (q: P3): [number, number] => { const a = q[0] - x0, b = ground(q[2]) + q[1] - (ground(d) + 1.6), c = q[2] - d; return [Math.atan2(a, c), Math.atan2(b, Math.hypot(a, c))]; };
  const A = ang(look[i][1]), B = ang(look[i + 1][1]), u = ease(clamp((t - look[i][0]) / (look[i + 1][0] - look[i][0])));
  return {
    p, yaw: (tall ? follow(t) : 0) + lerp(A[0], B[0], u) + n * (0.0028 * Math.sin(t * 1.13 + 1) + 0.0016 * Math.sin(t * 2.7)) + 0.0022 * Math.sin(ph) * v,
    pitch: lerp(A[1], B[1], u) + n * 0.0022 * Math.sin(t * 1.37) - 0.0022 * Math.abs(Math.sin(ph)) * v, roll: (0.0032 * Math.sin(ph) + 0.0018 * Math.sin(t * 0.6)) * (calm ? 0 : 1),
  };
}
// The eyes lose the ball, search, then glance down as it rolls out: [right, down] from the middle of the picture
const down = curve([[23.55, 0], [24.3, 0.085], [25.2, 0.1], [26.8, 0.1], [28.2, 0.14], [29.6, 0.14], [31, 0]]), over = curve([[23.55, 0], [24.3, -0.03], [29.6, -0.03], [31, 0]]), aside = curve([[25.6, 0], [27.1, -0.07], [29.6, -0.07], [31, 0]]);
export const gazeAt = (t: number, tall = false): [number, number] => [0.5 + (tall ? over(t) + aside(t) : (over(t) * 9) / 16), 0.5 + down(t) * (tall ? 9 / 16 : 1)];
// How far floaters trail behind the gaze
export function gazeLag(t: number, calm: boolean): [number, number] {
  let y = 0, p = 0, w = 0;
  for (let i = 1; i <= 9; i++) { const c = camera(Math.max(0, t - i * 0.085), calm), k = Math.exp(-i * 0.26); y += c.yaw * k; p += c.pitch * k; w += k; }
  const c = camera(t, calm);
  return [clamp((c.yaw - y / w) * 1.5, -0.22, 0.22), clamp((c.pitch - p / w) * -1.5, -0.2, 0.2)];
}

export const steps = (() => {
  const out: number[] = [];
  let last = Math.floor(walked(0) / STRIDE);
  for (let t = 0; t < FILM; t += 0.01) { const k = Math.floor(walked(t) / STRIDE); if (k > last && speed(t) > 0.16) out.push(t); last = k; }
  return out;
})();

type Win = [number, number, number, number];
const win = (t: number, [a, b, c, d]: Win) => ease(clamp((t - a) / (b - a))) * ease(clamp((d - t) / (d - c)));
const FILM_W: Record<Cond, Win> = { myopia: [6.4, 8.8, 12.0, 13.9], colour: [14.7, 16.9, 20.0, 21.9], glaucoma: [21.2, 22.7, 27.9, 29.6], retina: [28.5, 30.6, 33.9, 35.7], cataract: [34.7, 37.6, 40.6, 42.9], macula: [41.7, 43.9, 50.0, 53.4] };
const CUT_W: Record<Cond, Win> = { myopia: [98, 99, 99, 99.5], colour: [1.1, 2.7, 4.5, 5.2], glaucoma: [4.6, 5.5, 8.5, 9.2], retina: [8.6, 9.5, 12.5, 13.2], cataract: [12.5, 13.6, 16.4, 17.3], macula: [16.85, 17.45, 21.6, 23.8] };
// The picture settles a little earlier than the sound here, so the kick is seen in full
const CUT_SEEN: Record<Cond, Win> = { ...CUT_W, colour: [1.0, 2.3, 3.5, 4.2], glaucoma: [4.8, 5.6, 8.5, 9.2] };
export const CAPTIONS: Record<Cond, [string, string]> = {
  myopia: ['Short sight', 'Near stays sharp. The distance melts away.'],
  colour: ['Colour blindness', 'Red and green apples look the same.'],
  glaucoma: ['Glaucoma', 'Parts of the world go missing.'],
  retina: ['Diabetic retinopathy', 'Dark spots drift wherever you look.'],
  cataract: ['Cataract', 'Light scatters into a pale yellow fog.'],
  macula: ['Macular degeneration', 'You can see everything but her face.'],
};
const CAP_F: Record<Cond, [number, number]> = { myopia: [7.4, 12.9], colour: [15.2, 20.9], glaucoma: [22.0, 28.6], retina: [29.4, 34.9], cataract: [36.0, 41.9], macula: [42.9, 50.6] };
const CAP_C: Record<Cond, [number, number]> = { myopia: [98, 99], colour: [0.8, 4.2], glaucoma: [5.1, 8.9], retina: [9.2, 12.9], cataract: [13.2, 16.9], macula: [17.2, 22.0] };

// Short cut: cut start, film start
export const SEGS: [number, number][] = [[0, 16.0], [5, 22.0], [9, 30.2], [13, 37.2], [17, 44.6], [22, 50.6]];
export const VIEW = SEGS.map(([c, f], i): [number, number] => (i === 1 ? [c - 0.6, f - 0.6] : [c, f]));
const JOIN = 0.75;
// Two shots of the short cut would end mid-turn, so there the gaze settles first
const REST = [19.8, 0, 0, 39.9, 0, 0];
export const rest = (t: number, seg: number) => { const L = REST[seg]; return L && t > L - 0.8 ? L - 0.8 * Math.exp((L - 0.8 - t) / 0.8) : t; };
export interface Shot { t: number; weights: Record<Cond, number>; dissolve: number; joinAt: number; prev: number; cap: Cond | null; capK: number; end: number; seg: number }
export function shot(time: number, cut: boolean, heard = false): Shot {
  const w = {} as Record<Cond, number>, W = cut ? (heard ? CUT_W : CUT_SEEN) : FILM_W, S = heard ? SEGS : VIEW, C = cut ? CAP_C : CAP_F;
  let cap: Cond | null = null, capK = 0;
  for (const k of Object.keys(W) as Cond[]) {
    w[k] = win(time, W[k]);
    const [a, b] = C[k], q = smooth(a, a + 0.8, time) * smooth(b, b - 0.7, time);
    if (q > capK) { capK = q; cap = k; }
  }
  let t = time, dissolve = 0, prev = time, joinAt = -1, seg = -1;
  if (cut) {
    let i = S.length - 1;
    while (time < S[i][0]) i--;
    t = S[i][1] + time - S[i][0]; seg = i;
    if (i && time - S[i][0] < JOIN) { joinAt = S[i][0]; dissolve = (1 - (time - joinAt) / JOIN) ** 1.5; prev = S[i - 1][1] + joinAt - S[i - 1][0]; }
  }
  const E = cut ? 25 : FILM;
  return { t: Math.min(t, 60), weights: w, dissolve, joinAt, prev, cap, capK, end: smooth(E, E + 1.6, time), seg };
}
export const EXPLORE: Record<Cond, { cam: number; act?: [number, number] }> = { myopia: { cam: 9.6, act: [1.2, 17] }, colour: { cam: 17.6, act: [12, 21.9] }, glaucoma: { cam: 23.4, act: [22.05, 27.4] }, retina: { cam: 32.4, act: [28.4, 38.6] }, cataract: { cam: 36.6, act: [30.8, 41] }, macula: { cam: 47.4 } };
export const HOME: { cam: number; act: [number, number] } = { cam: 0, act: [0, 14] };
export { ease, lerp };
