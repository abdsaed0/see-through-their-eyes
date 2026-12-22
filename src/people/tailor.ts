import { clamp, smooth, vnoise3 } from '../gen/noise';
import type { P3 } from './body';

export interface Garb { pos: Float32Array; nor: Float32Array; uv: Float32Array; ao: Float32Array; idx: Uint32Array; dye: Uint8Array; bi: Uint8Array; bw: Float32Array }
export type Wt = [bone: number, weight: number][];
// A piece of cloth or skin wrapped around the body; u goes round, v runs along
export interface Panel {
  nu: number; nv: number; open?: boolean;
  at: (u: number, v: number) => P3; fold?: (u: number, v: number, p: P3) => number;
  dye: P3 | ((u: number, v: number, p: P3) => P3); knit?: number | ((u: number, v: number) => number);
  ao?: (u: number, v: number, p: P3) => number; wt: (u: number, v: number, p: P3) => Wt; size: [number, number]; hem0?: number; hem1?: number; edge?: number;
}
const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: P3): P3 => { const l = Math.sqrt(dot(a, a)) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const mad = (a: P3, b: P3, k: number): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

// Broad ridge, tight valley: how cloth stacks
export const pipe = (t: number) => 1.5 * Math.pow(Math.abs(Math.sin(t)), 0.62) - 1.05;
export const N = (x: number, y: number, z: number, s: number, k = 81) => vnoise3(x * s, y * s, z * s, k);

export function sew(panels: Panel[]): Garb {
  const pos: number[] = [], nor: number[] = [], uv: number[] = [], ao: number[] = [], idx: number[] = [], dye: number[] = [], bi: number[] = [], bw: number[] = [];
  for (const q of panels) {
    const { nu, nv } = q, W = nu + 1, grid = (f: (i: number, j: number) => P3) => { const o: P3[] = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) o.push(f(i, j)); return o; };
    const P = grid((i, j) => q.at(i / nu, j / nv)), I = (i: number, j: number) => j * W + i;
    const normals = (S: P3[]) => grid((i, j) => {
      const l = i > 0 ? i - 1 : q.open ? 0 : nu - 1, r = i < nu ? i + 1 : q.open ? nu : 1;
      return unit(cross(sub(S[I(r, j)], S[I(l, j)]), sub(S[I(i, Math.min(nv, j + 1))], S[I(i, Math.max(0, j - 1))])));
    });
    let nb = normals(P), sg = 0;
    for (let j = 0; j <= nv; j++) { const c: P3 = [0, 0, 0]; for (let i = 0; i < nu; i++) for (let k = 0; k < 3; k++) c[k] += P[I(i, j)][k] / nu; for (let i = 0; i < nu; i += 3) sg += dot(nb[I(i, j)], sub(P[I(i, j)], c)); }
    sg = sg < 0 ? -1 : 1;
    const F = q.fold ? P.map((p, k) => q.fold!((k % W) / nu, Math.floor(k / W) / nv, p)) : new Array(P.length).fill(0);
    const D = P.map((p, k) => mad(p, nb[k], sg * F[k]));
    nb = normals(D);
    const base = pos.length / 3;
    const put = (p: P3, n: P3, u: number, v: number, a: number, s: P3) => {
      pos.push(...p); nor.push(...n); uv.push(u * q.size[0], v * q.size[1]); ao.push(clamp(a, 0.08, 1));
      const c = typeof q.dye === 'function' ? q.dye(u, v, s) : q.dye, kn = typeof q.knit === 'function' ? q.knit(u, v) : q.knit ?? 0;
      dye.push(...c.map((x) => Math.sqrt(clamp(x)) * 255), 255 * (1 - kn));
      const w = q.wt(u, v, s).slice(0, 4), t = w.reduce((m, x) => m + x[1], 0) || 1;
      for (let k = 0; k < 4; k++) { bi.push(w[k]?.[0] ?? 0); bw.push((w[k]?.[1] ?? 0) / t); }
      return pos.length / 3 - 1;
    };
    const quad = (a: number, b: number, c: number, d: number) => (sg > 0 ? idx.push(a, b, c, a, c, d) : idx.push(a, c, b, a, d, c));
    const AO = (i: number, j: number) => {
      const g = (a: number, b: number) => F[I(q.open ? Math.max(0, Math.min(nu, a)) : (a + nu) % nu, Math.max(0, Math.min(nv, b)))];
      // Valleys gather shade
      const sunk = (g(i - 2, j) + g(i + 2, j) + g(i, j - 2) + g(i, j + 2)) / 4 - g(i, j);
      return (1 - 0.9 * clamp(sunk)) * (q.ao ? q.ao(i / nu, j / nv, P[I(i, j)]) : 1);
    };
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const k = I(i, j), n = nb[k]; put(D[k], [n[0] * sg, n[1] * sg, n[2] * sg], i / nu, j / nv, AO(i, j), P[k]); }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) quad(base + I(i, j), base + I(i + 1, j), base + I(i + 1, j + 1), base + I(i, j + 1));
    // Turned edges give the cloth thickness
    const turn = (list: [number, number][], inn: (i: number, j: number) => P3, t: number, flip: boolean) => {
      let prev: number[] = [];
      list.forEach(([i, j], s) => {
        const k = I(i, j), n = nb[k].map((x) => x * sg) as P3, d = inn(i, j), u = i / nu, v = j / nv, a = AO(i, j);
        const row = [put(D[k], unit(mad(n, d, -0.7)), u, v, a, P[k]), put(mad(mad(D[k], n, -t * 0.5), d, -t * 0.35), [-d[0], -d[1], -d[2]], u, v, a * 0.8, P[k]), put(mad(D[k], n, -t), [-n[0], -n[1], -n[2]], u, v, a * 0.5, P[k]), put(mad(mad(D[k], n, -t), d, 3), [-n[0], -n[1], -n[2]], u, v, 0.12, P[k])];
        if (s) for (let m = 0; m < 3; m++) flip ? quad(row[m], prev[m], prev[m + 1], row[m + 1]) : quad(prev[m], row[m], row[m + 1], prev[m + 1]);
        prev = row;
      });
    };
    const along = (i: number, a: number, b: number) => unit(sub(D[I(i, b)], D[I(i, a)])), row = (j: number) => Array.from({ length: W }, (_, i) => [i, j] as [number, number]), colm = (i: number) => Array.from({ length: nv + 1 }, (_, j) => [i, j] as [number, number]);
    if (q.hem0) turn(row(0), (i) => along(i, 0, 1), q.hem0, true);
    if (q.hem1) turn(row(nv), (i) => along(i, nv, nv - 1), q.hem1, false);
    if (q.open && q.edge) { turn(colm(0), (_, j) => unit(sub(D[I(1, j)], D[I(0, j)])), q.edge, false); turn(colm(nu), (_, j) => unit(sub(D[I(nu - 1, j)], D[I(nu, j)])), q.edge, true); }
  }
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), uv: new Float32Array(uv), ao: new Float32Array(ao), idx: new Uint32Array(idx), dye: Uint8Array.from(dye), bi: Uint8Array.from(bi), bw: new Float32Array(bw) };
}

// Smooth interpolation through rows of numbers keyed by the first column
export function table(rows: number[][]) {
  return (y: number) => {
    const n = rows.length;
    let i = 0;
    while (i < n - 2 && y > rows[i + 1][0]) i++;
    const t = clamp((y - rows[i][0]) / (rows[i + 1][0] - rows[i][0])), g = (k: number) => rows[Math.max(0, Math.min(n - 1, k))];
    return rows[0].slice(1).map((_, c) => { const a = g(i - 1)[c + 1], b = g(i)[c + 1], d = g(i + 1)[c + 1], e = g(i + 2)[c + 1]; return b + 0.5 * t * (d - a + t * (2 * a - 5 * b + 4 * d - e + t * (3 * (b - d) + e - a))); });
  };
}

// Round limb along a bent line; u = 0 faces `front`
export function limb(pts: P3[], front: P3, soft = 0.07) {
  const L = pts.slice(1).map((p, i) => Math.sqrt(dot(sub(p, pts[i]), sub(p, pts[i])))), T = L.reduce((a, b) => a + b, 0), joint = pts.length > 2 ? L[0] / T : 0.5;
  const raw = (t: number): P3 => { let s = t * T, i = 0; while (i < L.length - 1 && s > L[i]) { s -= L[i]; i++; } return mad(pts[i], unit(sub(pts[i + 1], pts[i])), s); };
  const c = (t: number): P3 => { const a = raw(t - soft), b = raw(t), d = raw(t + soft); return [0, 1, 2].map((k) => a[k] * 0.25 + b[k] * 0.5 + d[k] * 0.25) as P3; };
  const frame = (t: number) => { const e = 0.012, tan = unit(sub(c(t + e), c(t - e))), z = unit(mad(front, tan, -dot(front, tan))); return { c: c(t), tan, z, x: cross(tan, z) }; };
  const at = (u: number, t: number, rx: number, rz = rx): P3 => { const f = frame(t), a = u * 6.28318; return mad(mad(f.c, f.z, Math.cos(a) * rz), f.x, Math.sin(a) * rx); };
  return { at, frame, joint, length: T };
}

// Creases bunch on the inside of a bend and fan out from it
export const bend = (u: number, cm: number, inner: number, seed: number, amp: number, reach = 8) => {
  const a = (u - inner) * 6.28318, inn = 0.5 + 0.5 * Math.cos(a), g = Math.exp(-((cm / reach) ** 2));
  return amp * g * (0.18 + 0.82 * inn) * pipe(cm * 0.62 * (0.55 + 0.45 * inn) + Math.sin(a) * 0.9 + seed + 1.6 * vnoise3(Math.cos(a) + seed, Math.sin(a), cm * 0.12, 5));
};
// Long soft folds twisting down a sleeve or trouser leg
export const twist = (u: number, cm: number, seed: number, amp: number) => { const a = u * 6.28318; return amp * pipe(a * 1.0 + cm * 0.15 + seed + 2.2 * vnoise3(Math.cos(a) * 0.7 + seed, Math.sin(a) * 0.7, cm * 0.05, 7)) * (0.6 + 0.6 * vnoise3(cm * 0.06, seed, a * 0.3, 8)); };
export { smooth };
