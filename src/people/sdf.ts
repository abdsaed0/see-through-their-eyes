export const len = (a: number, b: number, c = 0) => Math.sqrt(a * a + b * b + c * c);
export const smin = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a: number, b: number, k: number) => -smin(-a, -b, k);
export const ell = (x: number, y: number, z: number, a: number, b: number, c: number) => {
  const k0 = len(x / a, y / b, z / c), k1 = len(x / (a * a), y / (b * b), z / (c * c));
  return k1 < 1e-6 ? -Math.min(a, b, c) : (k0 * (k0 - 1)) / k1;
};
// Capsule with a radius at each end
export function cap(x: number, y: number, z: number, a: number[], b: number[], ra: number, rb = ra) {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = Math.max(0, Math.min(1, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
  return len(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t);
}
export function chain(x: number, y: number, z: number, p: number[][], r: number[]) {
  let d = 1e9;
  for (let i = 0; i < p.length - 1; i++) d = Math.min(d, cap(x, y, z, p[i], p[i + 1], r[i], r[i + 1]));
  return d;
}

export type Field = (x: number, y: number, z: number) => number;
export interface Iso { pos: Float32Array; nor: Float32Array; idx: Uint32Array }

// Axis samples whose spacing tightens inside chosen bands
export function axis(lo: number, hi: number, coarse: number, bands: [number, number, number][] = []) {
  const out = [lo];
  while (out[out.length - 1] < hi) {
    const p = out[out.length - 1];
    let s = coarse;
    for (const [a, b, f] of bands) {
      const d = p < a ? a - p : p > b ? p - b : 0;
      s = Math.min(s, f + d * 0.22);
    }
    out.push(p + s);
  }
  return Float64Array.from(out);
}

// Surface nets over a stretched grid, evaluated only near the surface
export function mesh(f: Field, X: Float64Array, Y: Float64Array, Z: Float64Array, eps = 0.03, lip = 1.25): Iso {
  const nx = X.length, ny = Y.length, nz = Z.length, B = 4, big = 1e6;
  const v = new Float32Array(nx * ny * nz).fill(big), at = (i: number, j: number, k: number) => (k * ny + j) * nx + i;
  const act: number[] = [];
  for (let k = 0; k < nz - 1; k += B) for (let j = 0; j < ny - 1; j += B) for (let i = 0; i < nx - 1; i += B) {
    const i1 = Math.min(i + B, nx - 1), j1 = Math.min(j + B, ny - 1), k1 = Math.min(k + B, nz - 1);
    const hx = (X[i1] - X[i]) / 2, hy = (Y[j1] - Y[j]) / 2, hz = (Z[k1] - Z[k]) / 2;
    if (Math.abs(f(X[i] + hx, Y[j] + hy, Z[k] + hz)) > len(hx, hy, hz) * lip) continue;
    act.push(i, j, k);
    for (let c = k; c <= k1; c++) for (let b = j; b <= j1; b++) for (let a = i; a <= i1; a++) { const q = at(a, b, c); if (v[q] === big) v[q] = f(X[a], Y[b], Z[c]); }
  }
  const id = new Map<number, number>(), pos: number[] = [], idx: number[] = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const g = new Float64Array(8);
  for (let n = 0; n < act.length; n += 3) for (let k = act[n + 2]; k < Math.min(act[n + 2] + B, nz - 1); k++) for (let j = act[n + 1]; j < Math.min(act[n + 1] + B, ny - 1); j++) for (let i = act[n]; i < Math.min(act[n] + B, nx - 1); i++) {
    let m = 0;
    for (let c = 0; c < 8; c++) { g[c] = v[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))]; if (g[c] < 0) m |= 1 << c; }
    if (!m || m === 255) continue;
    let sx = 0, sy = 0, sz = 0, w = 0;
    for (const [a, b] of E) {
      if (g[a] < 0 === g[b] < 0) continue;
      const t = g[a] / (g[a] - g[b]);
      sx += (a & 1) + ((b & 1) - (a & 1)) * t; sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t; w++;
    }
    id.set(at(i, j, k), pos.length / 3);
    pos.push(X[i] + (X[i + 1] - X[i]) * (sx / w), Y[j] + (Y[j + 1] - Y[j]) * (sy / w), Z[k] + (Z[k + 1] - Z[k]) * (sz / w));
  }
  const quad = (a?: number, b?: number, c?: number, d?: number) => { if (a !== undefined && b !== undefined && c !== undefined && d !== undefined) idx.push(a, b, c, a, c, d); };
  for (const key of id.keys()) {
    const i = key % nx, j = Math.floor(key / nx) % ny, k = Math.floor(key / (nx * ny)), o = v[key] < 0, G = (a: number, b: number, c: number) => id.get(at(a, b, c));
    if (i < nx - 1 && j && k && v[at(i + 1, j, k)] !== big && v[at(i + 1, j, k)] < 0 !== o) o ? quad(G(i, j - 1, k - 1), G(i, j, k - 1), G(i, j, k), G(i, j - 1, k)) : quad(G(i, j - 1, k), G(i, j, k), G(i, j, k - 1), G(i, j - 1, k - 1));
    if (j < ny - 1 && i && k && v[at(i, j + 1, k)] !== big && v[at(i, j + 1, k)] < 0 !== o) o ? quad(G(i - 1, j, k - 1), G(i - 1, j, k), G(i, j, k), G(i, j, k - 1)) : quad(G(i, j, k - 1), G(i, j, k), G(i - 1, j, k), G(i - 1, j, k - 1));
    if (k < nz - 1 && i && j && v[at(i, j, k + 1)] !== big && v[at(i, j, k + 1)] < 0 !== o) o ? quad(G(i - 1, j - 1, k), G(i, j - 1, k), G(i, j, k), G(i - 1, j, k)) : quad(G(i - 1, j, k), G(i, j, k), G(i, j - 1, k), G(i - 1, j - 1, k));
  }
  const n = pos.length / 3, nor = new Float32Array(n * 3), P = new Float32Array(pos);
  for (let i = 0; i < n; i++) {
    let x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], gx = 0, gy = 0, gz = 0;
    for (let it = 0; it < 2; it++) {
      const a = f(x + eps, y - eps, z - eps), b = f(x - eps, y - eps, z + eps), c = f(x - eps, y + eps, z - eps), d = f(x + eps, y + eps, z + eps);
      gx = (a - b - c + d) / 2; gy = (-a - b + c + d) / 2; gz = (-a + b - c + d) / 2;
      const l = len(gx, gy, gz) || 1;
      gx /= l; gy /= l; gz /= l;
      if (it) break;
      const e = Math.max(-0.12, Math.min(0.12, f(x, y, z) / Math.max(0.5, l / (2 * eps)))) * 0.8;
      x -= gx * e; y -= gy * e; z -= gz * e;
    }
    P[i * 3] = x; P[i * 3 + 1] = y; P[i * 3 + 2] = z;
    nor[i * 3] = gx; nor[i * 3 + 1] = gy; nor[i * 3 + 2] = gz;
  }
  return { pos: P, nor, idx: new Uint32Array(idx) };
}

// Area-weighted normals after a deformation
export function recompute(pos: Float32Array, idx: Uint32Array) {
  const n = new Float32Array(pos.length);
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t] * 3, b = idx[t + 1] * 3, c = idx[t + 2] * 3;
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
    for (const i of [a, b, c]) { n[i] += x; n[i + 1] += y; n[i + 2] += z; }
  }
  for (let i = 0; i < n.length; i += 3) { const l = len(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
  return n;
}
