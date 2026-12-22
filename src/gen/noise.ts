export const clamp = (x: number, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

export function rng(seed: number) {
  let a = seed >>> 0;
  const f = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Object.assign(f, {
    range: (lo: number, hi: number) => lo + (hi - lo) * f(),
    jit: (s: number) => (f() * 2 - 1) * s,
    pick: <T>(arr: readonly T[]): T => arr[Math.floor(f() * arr.length)],
  });
}
export type Rng = ReturnType<typeof rng>;

const hashInt = (x: number, y: number, z: number) => {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647 - 1640531);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
};
export const hash3 = (x: number, y: number, z: number) => hashInt(x, y, z) / 4294967296;

const GX = new Float32Array(1024), GY = new Float32Array(1024), VT = new Float32Array(32768);
for (let i = 0; i < 1024; i++) { GX[i] = Math.cos((i / 1024) * 6.2831853); GY[i] = Math.sin((i / 1024) * 6.2831853); }
for (let i = 0; i < 32768; i++) VT[i] = hash3(i, 17, 5) * 2 - 1;

const mod = (n: number, m: number) => ((n % m) + m) % m;
const q = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);

// Periodic 2D gradient noise, about -1..1
export function gnoise2(x: number, y: number, p: number, seed = 0, py = p) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const xf = x - xi, yf = y - yi;
  const x0 = mod(xi, p), x1 = mod(xi + 1, p), y0 = mod(yi, py), y1 = mod(yi + 1, py);
  const g = (ix: number, iy: number, dx: number, dy: number) => {
    const a = hashInt(ix, iy, seed) & 1023;
    return GX[a] * dx + GY[a] * dy;
  };
  const u = q(xf), v = q(yf);
  return 1.5 * lerp(
    lerp(g(x0, y0, xf, yf), g(x1, y0, xf - 1, yf), u),
    lerp(g(x0, y1, xf, yf - 1), g(x1, y1, xf - 1, yf - 1), u), v);
}

// Tiling noise over 0..1 with separate frequencies
export const tile = (u: number, v: number, fx: number, fy: number, seed = 0) => gnoise2(u * fx, v * fy, fx, seed, fy);
export function tileFbm(u: number, v: number, fx: number, fy: number, oct: number, seed = 0) {
  let a = 1, s = 0, n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * tile(u, v, fx, fy, seed + i * 17);
    n += a; a *= 0.5; fx *= 2; fy *= 2;
  }
  return s / n;
}

export function fbm2(x: number, y: number, p: number, oct: number, seed = 0, gain = 0.5) {
  let a = 1, s = 0, n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * gnoise2(x, y, p, seed + i * 17);
    n += a;
    a *= gain; x *= 2; y *= 2; p *= 2;
  }
  return s / n;
}

// Periodic Worley: returns [f1, f2, cell id]
export function worley2(x: number, y: number, p: number, seed = 0, jitter = 1): [number, number, number] {
  const xi = Math.floor(x), yi = Math.floor(y);
  let f1 = 9, f2 = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = xi + i, cy = yi + j, mx = mod(cx, p), my = mod(cy, p);
    const h = hashInt(mx, my, seed);
    const px = cx + 0.5 + ((h & 2047) / 2047 - 0.5) * jitter - x;
    const py = cy + 0.5 + (((h >>> 11) & 2047) / 2047 - 0.5) * jitter - y;
    const d = px * px + py * py;
    if (d < f1) { f2 = f1; f1 = d; id = (h >>> 22) / 1024; } else if (d < f2) f2 = d;
  }
  return [Math.sqrt(f1), Math.sqrt(f2), id];
}

// Value noise 3D, -1..1
export function vnoise3(x: number, y: number, z: number, seed = 0) {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), xf = x - X, yf = y - Y, zf = z - Z;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
  const x0 = (X + seed * 7) & 31, x1 = (x0 + 1) & 31, y0 = ((Y + seed * 13) & 31) << 5, y1 = (y0 + 32) & 1023, z0 = ((Z + seed * 5) & 31) << 10, z1 = (z0 + 1024) & 32767;
  const a = VT[z0 | y0 | x0], b = VT[z0 | y1 | x0], c = VT[z1 | y0 | x0], d = VT[z1 | y1 | x0];
  const p = a + (VT[z0 | y0 | x1] - a) * u, q = b + (VT[z0 | y1 | x1] - b) * u, r = c + (VT[z1 | y0 | x1] - c) * u, t = d + (VT[z1 | y1 | x1] - d) * u;
  const m = p + (q - p) * v;
  return m + (r + (t - r) * v - m) * w;
}
export function fbm3(x: number, y: number, z: number, oct: number, seed = 0) {
  let a = 1, s = 0, n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * vnoise3(x, y, z, seed + i);
    n += a; a *= 0.5; x *= 2.03; y *= 2.03; z *= 2.03;
  }
  return s / n;
}
