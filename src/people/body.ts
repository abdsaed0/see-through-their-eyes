import { clamp, lerp, smooth, vnoise3 } from '../gen/noise';
import { axis, cap, chain, ell, len, mesh, smax, smin, type Field } from './sdf';
import { EYE_R, EYE_X, EYE_Z, headField, type SkinMesh } from './elder';
import { dress } from './scarf';
import { N, bend, limb, pipe, sew, table, twist, unit, type Garb, type Panel, type Wt } from './tailor';

export type P3 = [number, number, number];
export type { Garb };
export interface Bone { name: string; parent: number; at: P3; to: P3 }

const fold = (t: number) => { const s = Math.sin(t); return s > 0 ? Math.pow(s, 0.8) : s * 0.7; };
const TAU = 6.28318;

// Open hand: wrist at the origin, fingers up, palm toward +z, thumb toward +x
export function handField(age: number, curl = 0.12): Field {
  const F: { b: P3; l: number; r: number; a: number; c: number }[] = [
    { b: [2.75, 8.6, 0.1], l: 6.7, r: 0.84, a: 0.12, c: 1 }, { b: [0.95, 9.0, 0.15], l: 7.5, r: 0.87, a: 0.02, c: 0.8 },
    { b: [-0.95, 8.7, 0.1], l: 6.9, r: 0.82, a: -0.09, c: 1.1 }, { b: [-2.65, 7.8, 0], l: 5.4, r: 0.7, a: -0.24, c: 1.5 }];
  const seg = F.map((f) => {
    const p: P3[] = [f.b];
    let t = curl * f.c * 0.8;
    for (const k of [0.46, 0.3, 0.24]) { const q = p[p.length - 1], L = f.l * k; p.push([q[0] + Math.sin(f.a) * L * Math.cos(t), q[1] + Math.cos(f.a) * L * Math.cos(t), q[2] + Math.sin(t) * L]); t += curl * f.c * 1.35; }
    return p;
  });
  const th: P3[] = [[1.9, 1.9, 0.7], [4.0, 4.4, 1.5], [5.25, 6.7, 1.75], [5.85, 8.9, 1.6]];
  return (x, y, z) => {
    // Palm
    let d = 1e9;
    F.forEach((f, i) => { d = smin(d, cap(x, y, z * 1.12, [f.b[0] * 0.62, 0.8, 0], [f.b[0], f.b[1] - 0.6, 0.02], 1.2, 1.02 - i * 0.03), 1.1); });
    d = smin(d, ell(x - 1.95, y - 3.3, z - 0.7, 1.35, 2.5, 1.05), 0.9);
    d = smin(d, ell(x + 2.2, y - 3.4, z - 0.5, 1.1, 2.9, 0.95), 0.9);
    d = smax(d, -ell(x + 0.1, y - 4.9, z - 1.9, 1.6, 2.6, 0.85), 1.1);
    d = smin(d, cap(x, y, z * 1.32, [0, 1.2, 0], [0, -5.5, -0.2], 2.45, 1.6), 1.4);
    // Fingers with knuckles
    F.forEach((f, i) => {
      const p = seg[i], r = f.r;
      let g = chain(x, y, z, p, [r * 1.08, r * 0.95, r * 0.84, r * 0.66]);
      for (let k = 1; k < 3; k++) g = smin(g, len(x - p[k][0], y - p[k][1], z - p[k][2] + 0.1) - r * (0.98 - k * 0.07 + age * 0.08), 0.35);
      d = smin(d, g, 0.42);
    });
    d = smin(d, chain(x, y, z, th, [1.15, 0.98, 0.84, 0.66]), 0.8);
    return d + age * (0.03 * vnoise3(x * 2.2, y * 1.6, z * 2, 3) + 0.02 * vnoise3(x * 5, y * 2.4, z * 5, 7));
  };
}

// Creases are painted: palm lines and finger joints
const PALM: P3[][] = [[[2.9, 6.3, 0], [1.5, 5.7, 0], [0.45, 3.9, 0], [0.35, 1.6, 0]], [[2.8, 6.6, 0], [0.6, 5.7, 0], [-2.7, 4.4, 0]], [[-3.3, 6.2, 0], [-0.9, 6.9, 0], [1.5, 8.0, 0]], [[-1.6, 0.3, 0], [1.6, 0.35, 0]]];
const JOINTS = [[2.8, 8.75, 0.12], [3.1, 11.65, 0.12], [3.35, 13.65, 0.12], [0.95, 9.2, 0.02], [1.0, 12.35, 0.02], [1.05, 14.55, 0.02], [-1.0, 8.9, -0.09], [-1.2, 11.8, -0.09], [-1.4, 13.85, -0.09], [-2.75, 8.0, -0.24], [-3.3, 10.15, -0.24], [-3.7, 11.7, -0.24]];
function crease(x: number, y: number) {
  let k = 0;
  for (const l of PALM) k = Math.max(k, smooth(0.24, 0.04, chain(x + 0.08 * vnoise3(x * 2, y * 2, 1, 3), y, 0, l, l.map(() => 0))) * 0.75);
  for (const [jx, jy, a] of JOINTS) if (Math.abs(x - jx) < 0.95) k = Math.max(k, smooth(0.2, 0.03, Math.abs(y - jy + (x - jx) * a)) * 0.7);
  return k;
}

export function hand(age: number, curl: number, tone: P3, step = 0.2): SkinMesh {
  const f = handField(age, curl), m = mesh(f, axis(-5.2, 7.2, step), axis(-8.5, 17.4, step * 1.15), axis(-3.4, 6.5, step), 0.05, 1.5), n = m.pos.length / 3, col = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2], nz = m.nor[i * 3 + 2];
    const palm = smooth(-0.2, 0.55, nz) * smooth(-2, 1.5, y), tip = smooth(11, 15, y), mot = 1 + 0.12 * vnoise3(x, y, z, 9) + 0.06 * vnoise3(x * 4, y * 4, z * 4, 4);
    let ao = 1;
    for (const [h, w] of [[0.3, 0.35], [0.8, 0.3], [2, 0.2]]) ao -= w * clamp((h - f(x + m.nor[i * 3] * h, y + m.nor[i * 3 + 1] * h, z + nz * h)) / h);
    // Palms and fingertips are paler
    const pale: P3 = [lerp(tone[0], 0.5, 0.55), lerp(tone[1], 0.29, 0.55), lerp(tone[2], 0.19, 0.55)];
    for (let c = 0; c < 3; c++) col[i * 4 + c] = Math.sqrt(clamp(lerp(tone[c], pale[c], Math.max(palm * 0.9, tip * 0.4)) * mot * (1 - 0.55 * crease(x, y) * smooth(0.1, 0.5, nz)))) * 255;
    col[i * 4 + 3] = clamp(ao, 0.15, 1) * 255;
  }
  return { ...m, col };
}



// Turn a hand so the fingers follow `dir` and the palm faces `palm`
function place(m: SkinMesh, dir: P3, palm: P3, k: number, left: boolean): SkinMesh {
  const y = unit(dir), d = palm[0] * y[0] + palm[1] * y[1] + palm[2] * y[2], z = unit([palm[0] - y[0] * d, palm[1] - y[1] * d, palm[2] - y[2] * d]);
  const x: P3 = [y[1] * z[2] - y[2] * z[1], y[2] * z[0] - y[0] * z[2], y[0] * z[1] - y[1] * z[0]], s = left ? -1 : 1;
  for (let i = 0; i < m.pos.length; i += 3) for (const [a, q] of [[m.pos, k], [m.nor, 1]] as [Float32Array, number][]) { const p = a[i] * s * q, r = a[i + 1] * q, t = a[i + 2] * q; a[i] = x[0] * p + y[0] * r + z[0] * t; a[i + 1] = x[1] * p + y[1] * r + z[1] * t; a[i + 2] = x[2] * p + y[2] * r + z[2] * t; }
  if (left) for (let i = 0; i < m.idx.length; i += 3) [m.idx[i], m.idx[i + 1]] = [m.idx[i + 1], m.idx[i]];
  return m;
}

// ---- Grandmother: centimetres, feet at y = 0, facing +z, her right side at -x
export const ELDER_BONES: Bone[] = [
  { name: 'hips', parent: -1, at: [0, 0, 0], to: [0, 92, 0] }, { name: 'chest', parent: 0, at: [0, 95, 0], to: [0, 126, 0] },
  { name: 'armR', parent: 1, at: [-13.6, 123, -0.5], to: [-24.5, 103, 2.5] }, { name: 'foreR', parent: 2, at: [-24.5, 103, 2.5], to: [-30.5, 125.5, 8.5] },
  { name: 'armL', parent: 1, at: [13.6, 123, -0.5], to: [19.5, 100.5, -2.5] }, { name: 'foreL', parent: 4, at: [19.5, 100.5, -2.5], to: [6.5, 92.5, 14.5] },
];
export const ELDER_HEAD: P3 = [0, 143, 5.5];

interface Sleeve { bones: [number, number]; pts: P3[]; r: number[][]; dye: Panel['dye']; seed: number; inner: number; knit?: number; amp?: number; hem?: number; cuff?: number; end?: number; nv?: number }
// Set-in sleeve: rounds over the shoulder joint and gathers at the elbow
function sleeve(o: Sleeve): Panel {
  const l = limb(o.pts, [0, 0, 1], 0.06), R = table(o.r), amp = o.amp ?? 1, end = o.end ?? 1, cuff = o.cuff ?? 0;
  return {
    nu: 44, nv: o.nv ?? 64, size: [34, l.length * end], hem1: o.hem ?? 0.5, knit: o.knit, dye: o.dye,
    at: (u, v) => { const t = v * end, [r] = R(t); return l.at(u, t, r * 0.97, r); },
    fold: (u, v) => { const t = v * end, cm = (t - l.joint) * l.length, c = (1 - t) * l.length, k = cuff ? smooth(0, 1.5, c - cuff) : 1; return amp * k * smooth(0.02, 0.12, t) * (bend(u, cm, o.inner, o.seed, 1.15, 7.5) + twist(u, cm, o.seed, 0.42)) + (cuff && c < cuff ? 0.12 * Math.sin(u * TAU * 26) : 0) + (cuff ? 0.75 * Math.exp(-(((c - cuff - 1.6) / 1.5) ** 2)) : 0); },
    ao: (_, v) => 0.45 + 0.55 * smooth(0.0, 0.2, v * end), wt: (_, v) => { const k = smooth(l.joint - 0.09, l.joint + 0.09, v * end); return [[o.bones[0], 1 - k], [o.bones[1], k]]; },
  };
}

export function elderBody() {
  const n1 = (p: P3) => N(p[0], p[1], p[2], 0.07, 61), B = ELDER_BONES;
  const low = (y: number): Wt => { const k = smooth(88, 104, y); return [[0, 1 - k], [1, k]]; };
  const SK = table([[3, 23.5, 21.5, 0], [30, 21.8, 19.5, 0], [60, 19.6, 17.2, 0], [80, 17.8, 15.4, 0], [92, 16.6, 13.8, 0], [100, 14.6, 11.6, 0], [112, 14.8, 11, 0.5], [122, 13.5, 10, 1.5], [129, 8.5, 7.6, 3]]);
  const dark = (p: P3): P3 => { const k = 1 + 0.16 * n1(p); return [0.036 * k, 0.046 * k, 0.078 * k]; };
  const skirt: Panel = {
    nu: 120, nv: 60, size: [120, 126], hem0: 0.6, dye: (_, v, p) => (v < 0.022 ? (dark(p).map((c) => c * 0.8) as P3) : dark(p)),
    at: (u, v) => { const y = 3.2 + v * 125, [a, b, c] = SK(y), t = u * TAU; return [Math.sin(t) * a, y + (v === 0 ? 0.6 * Math.sin(t * 3 + 1) : 0), Math.cos(t) * b + c]; },
    // Gathers start at the waist and widen as they fall
    fold: (u, v, p) => { const y = p[1], t = u * TAU, h = smooth(100, 40, y); return pipe(t * 8 + 2.6 * vnoise3(Math.cos(t) * 1.6, y * 0.012, Math.sin(t) * 1.6, 3)) * (0.18 + 1.5 * h) * smooth(104, 92, y) + pipe(t * 17 + 3 * vnoise3(Math.cos(t) * 3, y * 0.02, Math.sin(t) * 3, 4)) * 0.4 * smooth(101, 90, y) * smooth(30, 80, y); },
    ao: (_, v) => 0.5 + 0.5 * smooth(0, 0.12, v), wt: (_, __, p) => low(p[1]),
  };
  const CG = table([[73, 21.2, 17.2, 0], [78, 21, 16.9, 0], [90, 19.2, 15.1, 0], [101, 17.2, 13.1, 0], [112, 17.0, 12.6, 0.4], [120, 16.6, 11.8, 1], [124.5, 14.8, 10.6, 1.6], [128.5, 11, 9, 2.4], [132, 7.8, 7.8, 3.4]]);
  const wool = (p: P3, k = 1): P3 => { const q = k * (1 + 0.1 * N(p[0], p[1], p[2], 0.3, 62)); return [0.092 * q, 0.118 * q, 0.092 * q]; };
  const gap = (y: number) => (3.0 + 2.2 * smooth(116, 76, y)) / 16;
  const cardigan: Panel = {
    nu: 110, nv: 64, open: true, size: [104, 59], hem0: 1.0, edge: 0.9, knit: (u, v) => (v < 0.09 ? 0.9 : 1), dye: (u, v, p) => wool(p, u < 0.022 || u > 0.978 ? 0.86 : v < 0.09 ? 0.92 : 1),
    at: (u, v) => { const y = 73 + v * 59, [a, b, c] = CG(y), g = gap(y), t = g + u * (TAU - 2 * g); return [Math.sin(t) * a, y + 0.7 * Math.sin(t * 2 + 0.6) * (1 - v), Math.cos(t) * b + c]; },
    fold: (u, v, p) => {
      const [x, y, z] = p, t = u * TAU, band = Math.min(u, 1 - u) < 0.024 ? 0.35 : 0, rib = v < 0.09 ? 0.14 * Math.sin(u * TAU * 34) - 0.3 : 0;
      let f = pipe(t * 6 + 2.4 * vnoise3(Math.cos(t) * 1.3, y * 0.025, Math.sin(t) * 1.3, 11)) * 0.62 * smooth(118, 96, y) * smooth(74, 82, y);
      for (const s of [-1, 1]) { const dx = Math.abs(x - s * 15.5) + Math.abs(z) * 0.4, dy = y - 116, r = len(dx, dy); f += pipe(Math.atan2(dy, dx + 0.01) * 5 + s) * 0.75 * Math.exp(-r / 8); }
      return f + band + rib + 0.5 * Math.exp(-(((v - 0.115) / 0.03) ** 2));
    },
    ao: (u, v, p) => (0.62 + 0.38 * smooth(16, 12, Math.abs(p[0]) * smooth(98, 112, p[1]))) * (0.7 + 0.3 * smooth(0, 0.1, v)), wt: (_, __, p) => low(p[1]),
  };
  const wrist = (b: number): P3 => { const a = B[b].at, c = B[b].to; return [lerp(a[0], c[0], 0.97), lerp(a[1], c[1], 0.97), lerp(a[2], c[2], 0.97)]; };
  const arm = (b: number, inner: number, seed: number) => sleeve({ bones: [b, b + 1], pts: [B[b].at, B[b].to, wrist(b + 1)], r: [[-0.02, 0.4], [0.03, 2.4], [0.1, 4.2], [0.25, 5.5], [0.45, 5.7], [0.6, 5.9], [0.8, 5.0], [0.9, 4.6], [1, 3.9]], dye: (_, v, p) => wool(p, v > 0.9 ? 0.92 : 1), seed, inner, knit: 1, cuff: 4.6, hem: 0.7 });
  const shoes = [-1, 1].map((s) => shoe([s * 7.2, 0, 3], 0, 24, 4.3, [0.045, 0.03, 0.022]));
  const buttons = [82, 90, 98].map((y): Panel => { const g = gap(y) - 0.075, [a, b, c] = CG(y), o: P3 = [-Math.sin(g) * a - 1.2, y, Math.cos(g) * b + c + 1.0]; return { nu: 12, nv: 3, size: [3, 1], dye: [0.12, 0.075, 0.04], at: (u, v) => { const r = [0.85, 0.8, 0.55, 0.01][Math.round(v * 3)], t = u * TAU; return [o[0] + Math.cos(t) * r, o[1] + Math.sin(t) * r, o[2] + [0, 0.22, 0.3, 0.2][Math.round(v * 3)]]; }, wt: () => low(y) }; });
  const body = sew([skirt, cardigan, arm(2, 0.12, 1.3), arm(4, 0.05, 4.1), ...shoes, ...buttons]);

  // Shawl end of the scarf: thin cotton that lies on the shoulders, then hangs
  const base: Field = (x, y, z) => smin(ell(x, y - 114.5, z - 0.2, 21.6, 15, 15), cap(x, y, z, [0, 137, 3.6], [0, 121, 1], 7.4, 13.8), 7);
  const HEM = (t: number) => { const x = Math.sin(t) * 21, z = Math.cos(t); return 104.5 + 1.6 * vnoise3(Math.sin(t) * 1.7, 2, z * 1.7, 61) - 14.5 * Math.exp(-(((x - 4) / 8.5) ** 2)) * smooth(0, 0.5, z) + 0.45 * Math.sin(t * 11 + Math.sin(t * 3) * 2); };
  const NU = 260, NV = 84, drape: P3[][] = [], arc: number[] = [];
  for (let i = 0; i <= NU; i++) {
    const t = Math.PI + (i / NU) * TAU, s = Math.sin(t), c = Math.cos(t), hem = HEM(t), line: P3[] = []; let R = 0;
    for (let y = 134.5; y > hem - 0.3; y -= 0.3) { let a = 2, b = 30; for (let k = 0; k < 15; k++) { const m = (a + b) / 2; base(s * m, y, c * m) < 0 ? (a = m) : (b = m); } R = Math.max(R, a - 1.7 * smooth(130.5, 134, y)); line.push([s * R, y, c * R]); }
    // Even steps along the cloth, so the print never stretches
    const L = [0]; for (let k = 1; k < line.length; k++) L.push(L[k - 1] + len(line[k][0] - line[k - 1][0], line[k][1] - line[k - 1][1], line[k][2] - line[k - 1][2]));
    const T = L[L.length - 1]; arc.push(T);
    let k = 0; drape.push(Array.from({ length: NV + 1 }, (_, j) => { const q = (j / NV) * T; while (k < L.length - 2 && L[k + 1] < q) k++; const f = (q - L[k]) / (L[k + 1] - L[k]); return [0, 1, 2].map((e) => lerp(line[k][e], line[k + 1][e], f)) as P3; }));
  }
  const shawl: Panel = {
    nu: NU, nv: NV, open: true, size: [84, 42], hem1: 0.28, dye: [1, 1, 1],
    at: (u, v) => drape[Math.round(u * NU)][Math.round(v * NV)],
    fold: (u, v, [x, y, z]) => {
      // Pleats leave the pin below her jaw, split and soften as they spread
      const px = x - 3.2, py = y - 131, r = len(px, py, (z - 9) * 0.6), a = Math.atan2(px, -py), front = smooth(-5, 6, z), w = vnoise3(x * 0.07, y * 0.06, z * 0.07, 61), w2 = vnoise3(x * 0.17, y * 0.12, z * 0.17, 63), t = u * TAU;
      const one = pipe(a * 6.2 + w * 3.4 + r * 0.03) * 0.72 * smooth(1, 13, r) * smooth(44, 20, r), two = pipe(a * 13.5 + w * 4.4 + w2 * 1.3 - r * 0.02) * 0.4 * smooth(0, 6, r) * smooth(34, 12, r), fine = pipe(a * 27 + w * 6 + w2 * 3) * 0.13 * smooth(1, 5, r) * smooth(20, 8, r);
      // Where it hangs free, soft upright folds
      const hang = smooth(119, 107, y) * (pipe(t * 11 + w * 3.2) * 0.5 + pipe(t * 23 + w2 * 3 + y * 0.03) * 0.2), slack = pipe(y * 0.42 + a * 1.4 + w * 4.5) * 0.2 * smooth(4, 15, Math.abs(px)) * smooth(112, 122, y), back = (1 - front) * pipe(y * 0.5 + w * 4) * 0.35;
      return (one + two + fine) * front + hang + slack + back + w * 0.5 + 0.55;
    },
    ao: (_, v) => 0.35 + 0.65 * smooth(0.02, 0.2, v), wt: () => [[1, 1]],
  };
  // Tuck the shoulders safely under the shawl
  const BP = body.pos as Float32Array;
  for (let i = 0; i < BP.length; i += 3) {
    const x = BP[i], y = BP[i + 1], z = BP[i + 2], k = smooth(114, 121, y), e = ell(x, y - 114.5, z - 0.2, 21.4, 15, 14.8);
    // The raised forearm is already clear of it
    let fore = 0; for (let j = 0; j < 4; j++) if (body.bi[i / 3 * 4 + j] === 3) fore += body.bw[i / 3 * 4 + j];
    if (k > 0 && y < 136 && fore < 0.02) { const q = clamp((e + 5.5) / 5) * 0.24 * k; BP[i] -= x * q; BP[i + 2] -= z * q; BP[i + 1] -= 1.6 * q * 4 * smooth(118, 126, y); }
  }
  const sh = sew([shawl]);
  for (let i = 0; i < sh.uv.length; i += 2) sh.uv[i + 1] = -sh.uv[i + 1] * (arc[Math.round((sh.uv[i] / 84) * NU)] ?? 42) / 42;
  return { body, shawl: sh, left: place(hand(1, 0.3, [0.225, 0.11, 0.063], 0.24), [-0.75, -0.42, 0.5], [0.2, -0.75, -0.6], 0.97, true) };
}

function shoe(o: P3, bone: number, L: number, w: number, c: P3): Panel {
  return {
    nu: 20, nv: 16, size: [20, L], dye: (_, __, p) => (p[1] < 1.5 ? [c[0] * 0.45, c[1] * 0.45, c[2] * 0.45] : c), wt: () => [[bone, 1]], ao: (_, __, p) => 0.45 + 0.55 * smooth(0.5, 4, p[1]),
    at: (u, v) => { const k = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(v * 2 - 1), 3.2)), 0.55), t = u * TAU, h = lerp(7.2, 3.4, smooth(0.25, 0.75, v)) * k, r = w * k * (0.88 + 0.16 * Math.sin(v * 5)); return [o[0] + Math.sin(t) * r, o[1] + Math.max(0.35, 2.4 + Math.cos(t) * (Math.cos(t) > 0 ? h : 2.6)), o[2] + (v - 0.28) * L]; },
  };
}

export function plainHead(scale: number, step: number, age: number, tone: P3, hair?: Field, hairDye: P3 = [0.02, 0.016, 0.013]): SkinMesh {
  const f: Field = (x, y, z) => { const d = Math.min(headField(x, y, z, age), len(Math.abs(x) - EYE_X, y, z - EYE_Z) - EYE_R); return hair ? Math.min(d, hair(x, y, z)) : d; };
  const m = mesh(f, axis(-9.5, 9.5, step), axis(-17, 14.5, step), axis(-12.5, 11.6, step), 0.08, 1.6), n = m.pos.length / 3, col = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2], ax = Math.abs(x);
    let ao = 1;
    for (const [h, w] of [[0.8, 0.35], [2.4, 0.35]]) ao -= w * clamp((h - f(x + m.nor[i * 3] * h, y + m.nor[i * 3 + 1] * h, z + m.nor[i * 3 + 2] * h)) / h);
    const isHair = hair && hair(x, y, z) < headField(x, y, z, age), onEye = len(ax - EYE_X, y, z - EYE_Z) < EYE_R + 0.06 && z > EYE_Z + 0.5, iris = smooth(0.66, 0.5, len(ax - EYE_X - 0.05, y + 0.12)), eye = z > 5 ? 0.35 * Math.exp(-(((ax - 3.15) / 1.6) ** 2) - (y / 0.9) ** 2) : 0;
    const brow = z > 4 ? Math.exp(-(((ax - 3.1) / 1.7) ** 2) - ((y - 2.0) / 0.38) ** 2) : 0, lip = z > 6 ? Math.exp(-((ax / 2.2) ** 2) - ((y + 6.9) / 0.75) ** 2) : 0;
    const v = 1 + 0.12 * vnoise3(x * 0.8, y * 0.8, z * 0.8, 3), hv = 0.8 + 0.5 * vnoise3(x * 3, y * 3, z * 3, 2);
    for (let c = 0; c < 3; c++) {
      let k = isHair ? hairDye[c] * hv : tone[c] * v;
      if (!isHair) { k = lerp(k, [0.02, 0.012, 0.01][c], Math.max(eye * 0.8, brow * 0.75)); k = lerp(k, [0.2, 0.07, 0.055][c], lip * 0.5); if (onEye) k = lerp([0.34, 0.29, 0.24][c], 0.012, iris); }
      col[i * 4 + c] = Math.sqrt(clamp(k)) * 255;
    }
    col[i * 4 + 3] = clamp(ao, 0.15, 1) * 255;
  }
  for (let i = 0; i < m.pos.length; i++) m.pos[i] *= scale;
  return { ...m, col };
}



type Reach = Partial<Record<'elbowR' | 'wristR' | 'elbowL' | 'wristL', P3>>;
// Joints of an adult 170 tall, seven and a half heads; children keep larger heads and shorter legs
const human = (h: number, o: Reach = {}, slim = 1): Bone[] => {
  const k = h / 170, y = (v: number) => v * k, S = 16.2 * k * slim, H = 8.6 * k;
  const eR = o.elbowR ?? [-S - 3.2 * k, y(108), -2 * k], eL = o.elbowL ?? [S + 3.2 * k, y(108), -2 * k];
  return [
    { name: 'hips', parent: -1, at: [0, y(92), 0], to: [0, y(100), 0] }, { name: 'chest', parent: 0, at: [0, y(103), 0], to: [0, y(140), 0] },
    { name: 'armR', parent: 1, at: [-S, y(137.5), 0], to: eR }, { name: 'foreR', parent: 2, at: eR, to: o.wristR ?? [eR[0] + 0.5 * k, eR[1] - 24.5 * k, eR[2] + 7 * k] },
    { name: 'armL', parent: 1, at: [S, y(137.5), 0], to: eL }, { name: 'foreL', parent: 4, at: eL, to: o.wristL ?? [eL[0] - 0.5 * k, eL[1] - 24.5 * k, eL[2] + 7 * k] },
    { name: 'legR', parent: 0, at: [-H, y(88), 0], to: [-H * 1.02, y(48), 1.5 * k] }, { name: 'shinR', parent: 6, at: [-H * 1.02, y(48), 1.5 * k], to: [-H * 1.05, y(8), -1.5 * k] },
    { name: 'legL', parent: 0, at: [H, y(88), 0], to: [H * 1.02, y(48), 1.5 * k] }, { name: 'shinL', parent: 8, at: [H * 1.02, y(48), 1.5 * k], to: [H * 1.05, y(8), -1.5 * k] },
    { name: 'footR', parent: 7, at: [-H * 1.05, y(8), -1.5 * k], to: [-H * 1.05, 0, 14 * k] }, { name: 'footL', parent: 9, at: [H * 1.05, y(8), -1.5 * k], to: [H * 1.05, 0, 14 * k] },
  ];
};

export type Kind = 'seller' | 'child' | 'walkerA' | 'walkerC';
interface Look { h: number; reach?: Reach; slim?: number; girth?: number; top: P3; low: P3; tone: P3; sleeve: number; legs: 'long' | 'short' | 'dress'; stripe?: P3; shoe: P3; hem?: number; detail: number; apron?: P3; collar?: boolean; handR?: [P3, P3, number]; handL?: [P3, P3, number] }

function figure(o: Look) {
  const k = o.h / 170, B = human(o.h, o.reach, o.slim), g = (o.girth ?? 1) * k, d = o.detail, n = (v: number) => Math.max(8, Math.round(v * d));
  const mid = (y: number): Wt => { const q = smooth(94 * k, 110 * k, y); return [[0, 1 - q], [1, q]]; };
  const vary = (c: P3, p: P3, a = 0.12): P3 => { const q = 1 + a * N(p[0], p[1], p[2], 0.12 / k, 62); return [c[0] * q, c[1] * q, c[2] * q]; };
  const lowY = (o.hem ?? 80) * k, topY = 145 * k, S = B[2].at[0];
  // Trunk outline: hips, waist, ribs, then shoulders sloping into the neck
  const TR = table([[70, 18.6, 13.4, 0], [84, 18.2, 13, 0], [94, 17.4, 12.3, 0], [104, 16.2, 11.4, 0], [116, 16.8, 11.8, 0.3], [127, 17.7, 11.9, 0.2], [133.5, 17.9, 10.7, -0.3], [137.5, 16.4, 9.4, -0.6], [140.5, 12.8, 8.2, -0.7], [143, 9, 7.2, -0.4], [145.5, 7.1, 6.8, 0]]);
  const parts: Panel[] = [], flesh: Panel[] = [];
  const armpit = (p: P3) => { let f = 0; for (const s of [-1, 1]) { const dx = Math.abs(p[0] - s * Math.abs(S)) / k + Math.abs(p[2]) * 0.35 / k, dy = p[1] / k - 128, r = len(dx, dy); f += pipe(Math.atan2(dy, dx + 0.01) * 5.5 + s * 1.3) * 0.8 * Math.exp(-r / 8.5); } return f; };
  parts.push({
    nu: n(96), nv: n(60), size: [104 * k, topY - lowY], hem0: 0.4, dye: (u, v, p) => (o.stripe && Math.sin(p[1] * 0.95 / k) > 0.45 ? vary(o.stripe, p) : vary(o.top, p)),
    at: (u, v) => { const y = lerp(lowY, topY, v), [a, b, c] = TR(y / k), t = u * TAU, s = Math.sin(t), q = Math.cos(t); return [Math.sign(s) * Math.pow(Math.abs(s), 0.93) * a * g, y + 0.8 * k * Math.sin(t * 2 + 1) * (1 - v), Math.sign(q) * Math.pow(Math.abs(q), 0.93) * b * g + c * k]; },
    fold: (u, v, p) => { const t = u * TAU, y = p[1] / k; return k * (armpit(p) + pipe(t * 5 + 2.4 * vnoise3(Math.cos(t) * 1.4, y * 0.03, Math.sin(t) * 1.4, 13)) * 0.7 * smooth(126, 100, y) + pipe(y * 0.3 + Math.cos(t * 2) * 1.6 + 2 * vnoise3(Math.cos(t), y * 0.05, Math.sin(t), 14)) * 0.55 * Math.exp(-(((y - 103) / 9) ** 2)) + pipe(p[0] / k * 0.22 + y * 0.06) * 0.3 * smooth(-2, -8, p[2] / k) * smooth(138, 128, y)); },
    ao: (_, v, p) => 0.55 + 0.45 * smooth(Math.abs(S) * 1.12, Math.abs(S) * 0.72, Math.abs(p[0]) * smooth(98 * k, 116 * k, p[1])), wt: (_, __, p) => mid(p[1]),
  });
  if (o.collar) parts.push({ nu: 40, nv: 5, open: true, size: [44 * k, 5], hem1: 0.35, edge: 0.3, dye: (_, __, p) => vary(o.top, p), at: (u, v) => { const t = 0.35 + u * (TAU - 0.7), r = (7.3 + (v > 0.55 ? (v - 0.55) * 3.4 : 0)) * k, up = v < 0.55 ? v * 7 : (1.1 - v) * 7; return [Math.sin(t) * r, (143 + up - 1.6 * Math.cos(t)) * k, Math.cos(t) * r * 0.98]; }, wt: () => [[1, 1]] });
  for (const [b, s] of [[2, -1], [4, 1]]) {
    const e = B[b + 1].to, f = B[b + 1].at, wr: P3 = [lerp(f[0], e[0], 0.98), lerp(f[1], e[1], 0.98), lerp(f[2], e[2], 0.98)];
    parts.push(sleeve({ bones: [b, b + 1], pts: [B[b].at, B[b].to, wr], r: [[-0.02, 0.3], [0.025, 3.7], [0.08, 5.0], [0.18, 5.6], [0.32, 5.7], [0.5, 5.6], [0.7, 5.2], [0.9, 4.5], [1, 4.2]].map(([t, r]) => [t, r * k * (o.sleeve < 0.5 ? 1.06 : 1)]), dye: (_, v, p) => (o.stripe && Math.sin(v * 40) > 0.45 ? vary(o.stripe, p) : vary(o.top, p, v > 0.955 ? 0 : 0.12)), seed: s * 1.7 + 3, inner: 0.02, amp: k, end: o.sleeve, hem: 0.45, nv: n(60) }));
    const l = limb([B[b].at, B[b].to, e], [0, 0, 1], 0.045), R = table([[0, 5.2], [0.25, 4.7], [0.48, 4.0], [0.58, 4.3], [0.72, 3.8], [0.88, 2.75], [1.03, 2.55]]);
    if (o.sleeve < 0.95) flesh.push({ nu: n(24), nv: n(34), size: [24, l.length], dye: o.tone, at: (u, v) => { const t = o.sleeve * 0.7 + v * (1.03 - o.sleeve * 0.7), [r] = R(t); return l.at(u, t, r * k * (t > 0.8 ? 1.12 : 1), r * k); }, ao: (_, v) => 0.5 + 0.5 * smooth(0, 0.35, v), wt: (_, v) => { const q = smooth(l.joint - 0.06, l.joint + 0.06, o.sleeve * 0.7 + v * (1.03 - o.sleeve * 0.7)); return [[b, 1 - q], [b + 1, q]]; } });
  }
  flesh.push({ nu: n(26), nv: 10, size: [30, 16], dye: o.tone, at: (u, v) => { const t = u * TAU, r = [7.4, 6.2, 5.7, 5.6][Math.min(3, Math.floor(v * 3.99))] * k * (o.h < 140 ? 0.82 : 1); return [Math.sin(t) * r, (138 + v * 15) * k, Math.cos(t) * r + (0.4 + v * 2.2) * k]; }, ao: () => 0.6, wt: () => [[1, 1]] });
  if (o.legs === 'dress') {
    const SK = table([[5, 23, 21], [35, 21, 18.5], [70, 18.6, 15.6], [92, 17, 13], [106, 15.4, 11.4]]);
    parts.push({ nu: n(110), nv: n(50), size: [120, 100 * k], hem0: 0.5, dye: (_, __, p) => vary(o.low, p), at: (u, v) => { const y = 5 + v * 101, [a, b] = SK(y), t = u * TAU; return [Math.sin(t) * a * k, y * k, Math.cos(t) * b * k]; }, fold: (u, _, p) => { const t = u * TAU, y = p[1] / k; return k * pipe(t * 7 + 2.6 * vnoise3(Math.cos(t) * 1.5, y * 0.013, Math.sin(t) * 1.5, 15)) * (0.2 + 1.5 * smooth(98, 40, y)); }, wt: () => [[0, 1]] });
  } else {
    // Seat and legs, hidden under the shirt hem where they meet
    parts.push({ nu: n(48), nv: 14, size: [100 * k, 30 * k], dye: (_, __, p) => vary(o.low, p), at: (u, v) => { const y = lerp(74, 104, v), t = u * TAU, r = Math.pow(smooth(-0.12, 0.3, v), 0.5); return [Math.sin(t) * 15.2 * g * r, y * k, Math.cos(t) * 10.4 * g * r - 0.4 * k]; }, wt: () => [[0, 1]] });
    for (const b of [6, 8]) {
      const s = o.legs === 'short', end = s ? 0.5 : 0.985, l = limb([B[b].at, B[b].to, B[b + 1].to], [0, 0, 1], 0.05), W = table(s ? [[0, 9.4], [0.2, 9.3], [0.38, 9.4], [0.5, 9.9]] : [[0, 9.2], [0.2, 8.7], [0.45, 7.4], [0.55, 7.3], [0.75, 7.2], [1, 7.6]]);
      const tz = (t: number) => (t > 0.94 ? 1.3 * (t - 0.94) / 0.06 : 0);
      parts.push({ nu: n(40), nv: n(s ? 34 : 60), size: [52 * k, l.length * end], hem1: 0.5, dye: (_, v, p) => vary(o.low, p, 0.16), at: (u, v) => { const t = v * end, [r] = W(t); return l.at(u, t, r * k * 0.95, (r + (s ? 0 : tz(t))) * k); }, fold: (u, v) => { const t = v * end, cm = (t - l.joint) * l.length / k; return k * smooth(0, 0.1, t) * (bend(u, cm, 0.5, b, s ? 0.4 : 0.9, 9) + twist(u, cm, b * 1.7, s ? 0.7 : 0.55) + (s ? 0 : bend(u, cm - 33, 0.02, b + 2, 0.8, 7)) + pipe(u * TAU * 2 + b) * 0.35); }, ao: (u, v) => 0.6 + 0.4 * smooth(0, 0.3, v), wt: (_, v) => { const q = smooth(l.joint - 0.07, l.joint + 0.07, v * end), hp = smooth(0.12, 0, v * end) * 0.6; return [[b, (1 - q) * (1 - hp)], [b + 1, q], [0, hp]]; } });
      if (s) {
        // Knee cap, calf at the back, narrow ankle
        const R = table([[0.3, 6.8], [0.42, 5.7], [0.5, 5.1], [0.56, 4.6], [0.68, 5.1], [0.82, 3.9], [0.94, 2.9], [1.02, 3.1]]), Z = table([[0.3, 0], [0.42, 0.2], [0.5, 0.9], [0.56, 0], [0.68, -1.5], [0.82, -0.8], [0.94, 0], [1.02, 0]]);
        flesh.push({ nu: n(28), nv: n(44), size: [28, 50 * k], dye: (u, v, p) => vary(o.tone, p, 0.08), at: (u, v) => { const t = 0.3 + v * 0.71, [r] = R(t), p = l.at(u, t, r * k * 0.94, r * k); p[2] += Z(t)[0] * k; return p; }, ao: (_, v) => 0.4 + 0.6 * smooth(0.22, 0.45, v), wt: (_, v) => { const q = smooth(l.joint - 0.05, l.joint + 0.05, 0.3 + v * 0.71); return [[b, 1 - q], [b + 1, q]]; } });
      }
    }
  }
  for (const b of [7, 9]) { const t = B[b].to; parts.push(shoe([t[0], 0, t[2] + 1.2 * k], o.legs === 'dress' ? 0 : b === 7 ? 10 : 11, 27 * k, 4.7 * k, o.shoe)); }
  if (o.apron) {
    const A = o.apron;
    parts.push({ nu: 60, nv: 50, open: true, size: [44, 76], hem0: 0.4, hem1: 0.4, edge: 0.4, dye: (_, v, p) => vary(A, p, v > 0.97 || v < 0.02 ? 0 : 0.14), at: (u, v) => { const y = lerp(56, 131, v), [a, b, c] = TR(y), w = lerp(1.5, 0.62, smooth(98, 126, y)), t = (u - 0.5) * 2 * w; return [Math.sin(t) * (a * g + 1.4), y, Math.cos(t) * (b * g + 1.5) + c + 0.4 * smooth(100, 70, y) * 3]; }, fold: (u, v, p) => 0.5 * smooth(104, 84, p[1]) * pipe(u * 13 + N(p[0], p[1], p[2], 0.05) * 3) + 0.5 * pipe(p[1] * 0.35 + Math.abs(u - 0.5) * 7) * Math.exp(-(((p[1] - 103) / 6) ** 2)), wt: (_, __, p) => mid(p[1]) });
    for (const s of [-1, 1]) parts.push({ nu: 8, nv: 14, open: true, size: [3, 30], edge: 0.3, dye: A, at: (u, v) => { const t = v * 2.2, z = Math.cos(t) * 10.5 + 1, y = 130 + Math.sin(t) * 14.5; return [s * (7.8 + (u - 0.5) * 3.2), Math.min(143.6, y), z]; }, wt: () => [[1, 1]] });
  }
  const hands = ([['handR', 3, false], ['handL', 5, true]] as const).map(([q, b, left]) => { const w = B[b].to, f = B[b].at, [dir, palm, curl] = o[q] ?? [[w[0] - f[0], w[1] - f[1] - 6 * k, w[2] - f[2]] as P3, [left ? -1 : 1, 0, -0.25] as P3, 0.42]; return place(hand(0, curl, o.tone, d > 0.8 ? 0.36 : 0.6), dir, palm, k * (o.h < 140 ? 0.94 : 1.03), left); });
  return { bones: B, cloth: sew(parts), skin: sew(flesh), hands };
}

export function person(kind: Kind) {
  const cropped: Field = (x, y, z) => Math.max(ell(x, y - 4.4, z + 1.7, 7.7, 8.2, 9.3), -(y - 2.5 + (z < 1.5 ? 8 : 0)));
  if (kind === 'seller') {
    // Bends to the crates: one hand settles fruit, the other weighs an apple
    const f = figure({ h: 172, girth: 1.03, reach: { elbowR: [-21.5, 113, 11], wristR: [-13, 101, 33], elbowL: [22, 112, 4], wristL: [12, 116, 27] }, top: [0.42, 0.39, 0.33], low: [0.07, 0.065, 0.06], tone: [0.2, 0.098, 0.055], sleeve: 0.66, legs: 'long', shoe: [0.04, 0.03, 0.025], apron: [0.085, 0.11, 0.105], detail: 1, collar: true, handR: [[0.25, -0.5, 0.85], [0.1, -0.85, -0.5], 0.4], handL: [[-0.35, 0.1, 0.95], [-0.1, 0.95, 0.1], 0.55] });
    const beard: Field = (x, y, z) => { const d = headField(x, y, z, 0.35) - 0.4 - 0.12 * vnoise3(x * 3, y * 3, z * 3, 4); return Math.max(d, y + 4.4 - Math.abs(x) * 0.42 + (z > 6 ? 0.5 * Math.max(0, 2.2 - Math.abs(x)) : 0), -(len(x / 2.5, (y + 6.9) / 0.85) - 1), -13 - y); };
    return { ...f, head: plainHead(1, 0.37, 0.35, [0.21, 0.104, 0.06], (x, y, z) => Math.min(cropped(x, y, z), beard(x, y, z)), [0.13, 0.12, 0.11]), headAt: [0, 160, 3.4] as P3 };
  }
  if (kind === 'child') {
    const f = figure({ h: 126, slim: 0.86, girth: 0.82, top: [0.5, 0.33, 0.085], stripe: [0.52, 0.47, 0.38], low: [0.05, 0.08, 0.14], tone: [0.2, 0.098, 0.055], sleeve: 0.33, legs: 'short', shoe: [0.3, 0.28, 0.25], detail: 0.9 });
    const curls: Field = (x, y, z) => { const n = 0.55 * vnoise3(x * 1.1, y * 1.1, z * 1.1, 6) + 0.3 * vnoise3(x * 2.4, y * 2.4, z * 2.4, 7); return Math.max(ell(x, y - 4.7, z + 1.8, 8.2, 8.6, 9.3) - n, -(y - 3.6 + (z < 2 ? 9.5 : 0) * smooth(2.4, -1, z)) - n); };
    return { ...f, head: plainHead(0.9, 0.38, 0, [0.22, 0.108, 0.061], curls), headAt: [0, 115.8, 1.6] as P3 };
  }
  if (kind === 'walkerA') return { ...figure({ h: 174, top: [0.36, 0.35, 0.32], low: [0.075, 0.08, 0.095], tone: [0.2, 0.1, 0.06], sleeve: 0.99, legs: 'long', shoe: [0.05, 0.035, 0.025], detail: 0.85, collar: true }), head: plainHead(1, 0.45, 0.2, [0.2, 0.1, 0.058], (x, y, z) => cropped(x, y, z) + 0.2 - 0.45 * vnoise3(x * 0.9, y * 0.9, z * 0.9, 8) - 0.2 * vnoise3(x * 2.2, y * 2.2, z * 2.2, 9), [0.03, 0.025, 0.02]), headAt: [0, 162, 1.5] as P3 };
  const veil: Field = (x, y, z) => { const d = smin(ell(x, y - 4, z + 1.4, 8.3, 9.1, 10.1), smin(cap(x, y, z, [0, -8, -1], [0, -15, -2.4], 6.8, 9), ell(x, y + 21, z + 2, 15, 8.5, 10), 6), 3) - 0.35 * fold(y * 0.7 + 2 * vnoise3(x * 0.2, y * 0.2, z * 0.2, 3)) * smooth(-4, -10, y); return Math.max(d, -Math.max(len(x / 5.6, (y + 2.6) / 7.8) * 6 - 6, 1 - z), -26 + 2 * vnoise3(x * 0.2, 0, z * 0.2, 5) - y); };
  return { ...figure({ h: 163, slim: 0.88, girth: 0.92, top: [0.3, 0.27, 0.2], low: [0.13, 0.17, 0.2], tone: [0.2, 0.1, 0.06], sleeve: 0.99, legs: 'dress', shoe: [0.05, 0.035, 0.025], detail: 0.5 }), head: plainHead(1, 0.6, 0.2, [0.2, 0.1, 0.058], veil, [0.36, 0.12, 0.08]), headAt: [0, 151.5, 1.5] as P3 };
}
