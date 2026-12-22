import { ground, VOL, type Box } from '../world/layout';
import { sampleSky, SUN, type V3 } from './sky';

const LAMP = 0.62, S = 0.16, X0 = -8, Y0 = 0, Z0 = -72, NX = 100, NY = 62, NZ = 500;

// Ambient light plus two bounces of sun, stored as colour and dominant direction
export function bakeVolume(boxes: Box[], sky: Float32Array, sunE: V3, k0: number, k1: number) {
  const occ = new Uint8Array(NX * NY * NZ), pal: V3[] = [[0, 0, 0], [0.3, 0.27, 0.23]];
  const gy = Array.from({ length: NZ }, (_, k) => ground(-(Z0 + (k + 0.5) * S)));
  for (const b of boxes) {
    if (b.c[0] >= 0) pal.push(b.c);
    const id = b.c[0] < 0 ? 0 : pal.length - 1;
    const ka = Math.max(0, Math.floor((b.min[2] - Z0) / S)), kb = Math.min(NZ - 1, Math.ceil((b.max[2] - Z0) / S) - 1);
    const i0 = Math.max(0, Math.floor((b.min[0] - X0) / S)), i1 = Math.min(NX - 1, Math.ceil((b.max[0] - X0) / S) - 1);
    for (let k = ka; k <= kb; k++) {
      const j0 = Math.max(0, Math.floor((b.min[1] - gy[k] - Y0) / S)), j1 = Math.min(NY - 1, Math.ceil((b.max[1] - gy[k] - Y0) / S) - 1);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) occ[(k * NY + j) * NX + i] = id;
    }
  }
  const at = (x: number, y: number, z: number) => {
    const k = Math.floor((z - Z0) / S);
    if (k < 0 || k >= NZ) return y < -3.4 ? 1 : 0;
    const yr = y - gy[k];
    if (yr < 0) return 1;
    const i = Math.floor((x - X0) / S), j = Math.floor(yr / S);
    return i < 0 || i >= NX || j >= NY ? 0 : occ[(k * NY + j) * NX + i];
  };
  // This slice of the street plus a margin for light arriving from its neighbours
  const { nx, ny } = VOL, pad = 9, z0 = Math.max(0, k0 - pad), nz = Math.min(VOL.nz, k1 + pad) - z0, n = nx * ny * nz;
  const px = (i: number) => VOL.x0 + ((i + 0.5) / nx) * VOL.sx;
  const pz = (k: number) => VOL.z0 + ((k + z0 + 0.5) / VOL.nz) * VOL.sz;
  const gyP = Array.from({ length: nz }, (_, k) => ground(-pz(k)));
  const py = (j: number, k: number) => VOL.y0 + ((j + 0.5) / ny) * VOL.sy + gyP[k];

  const solid = new Uint8Array(n), lit = new Uint8Array(n);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const id = (k * ny + j) * nx + i, x = px(i), y = py(j, k), z = pz(k);
    if (at(x, y, z)) { solid[id] = 1; continue; }
    let hit = 0;
    for (let t = 0.2; t < 24 && !hit; t += 0.16 + t * 0.02) hit = at(x + SUN[0] * t, y + SUN[1] * t, z + SUN[2] * t);
    lit[id] = hit ? 0 : 1;
  }
  const cell = (x: number, y: number, z: number) => {
    const i = Math.floor(((x - VOL.x0) / VOL.sx) * nx), k = Math.floor(((z - VOL.z0) / VOL.sz) * VOL.nz) - z0;
    if (i < 0 || i >= nx || k < 0 || k >= nz) return -1;
    const j = Math.floor(((y - gyP[k] - VOL.y0) / VOL.sy) * ny);
    return j < 0 || j >= ny ? -1 : (k * ny + j) * nx + i;
  };

  const R = 40, dirs: V3[] = [], skyL: V3[] = [];
  for (let i = 0; i < R; i++) {
    const y = 1 - (2 * (i + 0.5)) / R, r = Math.sqrt(1 - y * y), a = i * 2.39996;
    dirs.push([Math.cos(a) * r, y, Math.sin(a) * r]);
    skyL.push(sampleSky(sky, dirs[i]));
  }
  let A = new Float32Array(n * 4), B = new Float32Array(n * 4);
  // Hits are found once, then lit twice
  const hitId = new Int32Array(n * R).fill(-2), hitPal = new Uint8Array(n * R);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const id = (k * ny + j) * nx + i;
    if (solid[id]) continue;
    const x = px(i), y = py(j, k), z = pz(k);
    for (let r = 0; r < R; r++) {
      const d = dirs[r];
      let ox = x, oy = y, oz = z;
      for (let t = 0.16; t < 16; t += 0.15 + t * 0.05) {
        const qx = x + d[0] * t, qy = y + d[1] * t, qz = z + d[2] * t, o = at(qx, qy, qz);
        if (o) { hitPal[id * R + r] = o; hitId[id * R + r] = cell(ox, oy, oz); break; }
        ox = qx; oy = qy; oz = qz;
      }
    }
  }
  for (let pass = 0; pass < 3; pass++) {
    const A2 = new Float32Array(n * 4), B2 = new Float32Array(n * 4);
    for (let id = 0; id < n; id++) {
      if (solid[id]) continue;
      let r0 = 0, g0 = 0, b0 = 0, vis = 0, dx = 0, dy = 0, dz = 0;
      for (let r = 0; r < R; r++) {
        const h = hitPal[id * R + r], d = dirs[r];
        let L0: number, L1: number, L2: number;
        if (!h) { [L0, L1, L2] = skyL[r]; vis++; } else {
          const c = pal[h], q = hitId[id * R + r];
          const s = q >= 0 && lit[q] ? 0.19 : 0;
          L0 = c[0] * (sunE[0] * s + (q >= 0 ? A[q * 4] : 0.2));
          L1 = c[1] * (sunE[1] * s + (q >= 0 ? A[q * 4 + 1] : 0.2));
          L2 = c[2] * (sunE[2] * s + (q >= 0 ? A[q * 4 + 2] : 0.2));
        }
        r0 += L0; g0 += L1; b0 += L2;
        const l = L0 * 0.3 + L1 * 0.55 + L2 * 0.15;
        dx += l * d[0]; dy += l * d[1]; dz += l * d[2];
      }
      const l = r0 * 0.3 + g0 * 0.55 + b0 * 0.15 + 1e-5;
      A2.set([r0 / R, g0 / R, b0 / R, vis / R], id * 4);
      B2.set([dx / l, dy / l, dz / l, lit[id]], id * 4);
    }
    // Fill probes inside walls from their open neighbours to stop dark leaks
    let src = solid.slice();
    for (let it = 0; it < 2; it++) {
      const left = src.slice();
      for (let k = 1; k < nz - 1; k++) for (let j = 0; j < ny; j++) for (let i = 1; i < nx - 1; i++) {
        const id = (k * ny + j) * nx + i;
        if (!src[id]) continue;
        let w = 0;
        const a = [0, 0, 0, 0], b = [0, 0, 0, 0];
        for (const o of [-1, 1, -nx, nx, -nx * ny, nx * ny]) {
          const q = id + o;
          if (q < 0 || q >= n || src[q]) continue;
          w++;
          for (let c = 0; c < 4; c++) { a[c] += A2[q * 4 + c]; b[c] += B2[q * 4 + c]; }
        }
        if (w) { left[id] = 0; for (let c = 0; c < 4; c++) { A2[id * 4 + c] = a[c] / w; B2[id * 4 + c] = b[c] / w; } }
      }
      src = left;
    }
    A = A2; B = B2;
  }
  // A low lamp in every shop, so rooms are dim but never black
  for (const b of boxes) if (b.c[0] < 0) {
    const L = [(b.min[0] + b.max[0]) / 2, b.max[1] - 0.75, (b.min[2] + b.max[2]) / 2];
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = px(i), y = py(j, k), z = pz(k); if (x < b.min[0] - 0.1 || x > b.max[0] + 0.1 || y < b.min[1] || y > b.max[1] + 0.1 || z < b.min[2] - 0.1 || z > b.max[2] + 0.1) continue;
      const id = ((k * ny + j) * nx + i) * 4, dx = L[0] - x, dy = L[1] - y, dz = L[2] - z, d2 = dx * dx + dy * dy + dz * dz, e = LAMP / (0.35 + d2), was = A[id] * 0.3 + A[id + 1] * 0.55 + A[id + 2] * 0.15, now = was + e * 0.72, l = Math.sqrt(d2) + 0.3;
      [dx, dy, dz].forEach((v, c) => { B[id + c] = (B[id + c] * was + (v / l) * e * 0.5) / now; }); A[id] += e; A[id + 1] += e * 0.68; A[id + 2] += e * 0.4;
    }
  }
  const cut = (a: Float32Array) => a.slice((k0 - z0) * nx * ny * 4, (k1 - z0) * nx * ny * 4);
  return { A: cut(A), B: cut(B), k0 };
}
