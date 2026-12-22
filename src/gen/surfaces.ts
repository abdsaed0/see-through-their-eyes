import { clamp, fbm2, smooth, tile, tileFbm, worley2 } from './noise';

export const TEX = 1024;
export const LAYER = { plaster: 0, stone: 1, wood: 2, cloth: 3, metal: 4, straw: 5, skin: 6, fruit: 7 } as const;
export const LAYERS = 8;

type Texel = [height: number, mask: number];

// Each surface returns height 0..1 and a cavity/wear mask 0..1; u,v tile over 0..1
const recipes: ((u: number, v: number) => Texel)[] = [
  // Lime plaster: trowel sweeps, pits, fine cracks
  (u, v) => {
    const w = fbm2(u * 4, v * 4, 4, 3, 5) * 0.12;
    const sweep = tile(u + w, v + w * 0.7, 3, 9, 11) * 0.5 + fbm2(u * 8, v * 8, 8, 5, 3) * 0.7;
    const [a, b] = worley2((u + w) * 4, (v + w) * 4, 4, 21);
    const gate = smooth(0.0, 0.45, fbm2(u * 3, v * 3, 3, 2, 77));
    const crack = (1 - smooth(0.0, 0.028, b - a)) * gate;
    const [p] = worley2(u * 46, v * 46, 46, 9);
    const pit = (1 - smooth(0.05, 0.24, p)) * smooth(0.1, 0.5, fbm2(u * 6, v * 6, 6, 2, 41));
    const grain = fbm2(u * 90, v * 90, 90, 2, 8) * 0.1;
    return [clamp(0.55 + sweep * 0.3 + grain - crack * 0.42 - pit * 0.3), clamp(crack + pit * 0.55)];
  },
  // Worn stone: rounded mottling, pits, chisel grain
  (u, v) => {
    const m = fbm2(u * 6, v * 6, 6, 6, 101);
    const [p] = worley2(u * 34, v * 34, 34, 103);
    const pit = (1 - smooth(0.04, 0.3, p)) * smooth(-0.1, 0.4, fbm2(u * 9, v * 9, 9, 2, 107));
    const vein = 1 - smooth(0, 0.05, Math.abs(fbm2(u * 3, v * 3, 3, 4, 109)));
    const g = fbm2(u * 100, v * 100, 100, 2, 113) * 0.18;
    return [clamp(0.55 + m * 0.4 + g - pit * 0.24 - vein * 0.08), clamp(pit * 0.5 + vein * 0.3)];
  },
  // Wood: long fibres along v, checks and splits
  (u, v) => {
    const bend = tile(u, v, 2, 2, 201) * 0.05;
    const f = tileFbm(u + bend, v, 48, 2, 3, 203) * 0.55 + tile(u + bend, v, 12, 1, 207) * 0.5;
    const s = tile(u + bend, v, 22, 1, 211);
    const split = (1 - smooth(0.0, 0.05, Math.abs(s))) * smooth(0.1, 0.4, tile(u, v, 5, 4, 213));
    return [clamp(0.5 + f * 0.38 - split * 0.45), clamp(split + smooth(0.25, 0.8, -f) * 0.4)];
  },
  // Cloth: plain weave with slubs
  (u, v) => {
    const n = 128, x = u * n, y = v * n;
    const slub = tile(u, v, 128, 8, 301) * 0.35 + tile(u, v, 8, 128, 303) * 0.35;
    const over = (Math.floor(x) + Math.floor(y)) % 2;
    const a = Math.sin((x % 1) * Math.PI), b = Math.sin((y % 1) * Math.PI);
    const h = over ? a * 0.75 + b * 0.25 : b * 0.75 + a * 0.25;
    const soft = fbm2(u * 4, v * 4, 4, 3, 307);
    return [clamp(0.32 + h * 0.26 + slub * 0.3 + soft * 0.18), clamp(0.5 - h * 0.5 + slub * 0.4)];
  },
  // Metal and old paint: orange peel, blisters, rust pits
  (u, v) => {
    const m = fbm2(u * 7, v * 7, 7, 5, 401);
    const [p, p2] = worley2(u * 26, v * 26, 26, 403);
    const r = smooth(0.0, 0.5, m);
    const peel = fbm2(u * 70, v * 70, 70, 2, 405) * 0.12;
    return [clamp(0.5 + m * 0.35 + peel + r * (p2 - p) * 0.25), clamp(r * (1 - p))];
  },
  // Straw: diagonal basket weave
  (u, v) => {
    const n = 24, x = u * n, y = v * n;
    const over = (Math.floor(x) + Math.floor(y)) % 2;
    const fx = x % 1, fy = y % 1;
    const strand = over ? Math.sin(fy * Math.PI) : Math.sin(fx * Math.PI);
    const along = over ? fx : fy;
    const fib = tile(u, v, over ? 24 : 240, over ? 240 : 24, 503) * 0.2;
    const h = strand * (0.62 + 0.38 * Math.sin(along * Math.PI)) + fib;
    return [clamp(0.12 + h * 0.75), clamp(1 - h * 1.5)];
  },
  // Skin and fruit: soft mottling with fine pores
  (u, v) => {
    const [p, p2] = worley2(u * 60, v * 60, 60, 603);
    const m = fbm2(u * 6, v * 6, 6, 4, 601);
    return [clamp(0.55 + m * 0.12 + (p2 - p) * 0.16), clamp(0.5 + m * 0.6)];
  },
  // Apple skin: fine streaks from stem to base, pale freckles
  (u, v) => {
    const w = fbm2(u * 6, v * 3, 6, 3, 711) * 0.03, s = tile(u + w, v, 70, 3, 701) * 0.5 + tile(u + w, v, 26, 2, 703) * 0.6 + tile(u + w, v, 150, 5, 705) * 0.3;
    const [p, , id] = [...worley2(u * 34, v * 34, 34, 707), 0], keep = smooth(-0.15, 0.25, fbm2(u * 20, v * 20, 20, 2, 709));
    return [clamp(0.5 + s * 0.55), clamp((1 - smooth(0.07, 0.2, p + id)) * keep)];
  },
];
const strength = [5.5, 6.5, 6, 2.6, 4, 5, 2.4, 0.7];

function heightToTexels(h: Float32Array, m: Float32Array, n: number, s: number) {
  const out = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x;
    const dx = h[y * n + ((x + 1) % n)] - h[y * n + ((x + n - 1) % n)];
    const dy = h[((y + 1) % n) * n + x] - h[((y + n - 1) % n) * n + x];
    const nx = -dx * s, ny = -dy * s, l = 1 / Math.hypot(nx, ny, 1);
    out[i * 4] = (nx * l * 0.5 + 0.5) * 255;
    out[i * 4 + 1] = (ny * l * 0.5 + 0.5) * 255;
    out[i * 4 + 2] = h[i] * 255;
    out[i * 4 + 3] = m[i] * 255;
  }
  return out;
}

export function makeLayer(layer: number) {
  const n = TEX, h = new Float32Array(n * n), m = new Float32Array(n * n);
  const f = recipes[layer];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const [a, b] = f((x + 0.5) / n, (y + 0.5) / n);
    h[y * n + x] = a; m[y * n + x] = b;
  }
  return heightToTexels(h, m, n, strength[layer]);
}

// Macro variation: broad stain, patchy ridges, vertical streaks, fine speckle
export function makeMacro() {
  const n = 512, out = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const u = x / n, v = y / n, i = (y * n + x) * 4;
    out[i] = clamp(0.5 + fbm2(u * 4, v * 4, 4, 6, 900) * 0.75) * 255;
    out[i + 1] = clamp(1 - Math.abs(fbm2(u * 6, v * 6, 6, 5, 920)) * 3) * 255;
    out[i + 2] = clamp(0.5 + (tile(u, v, 40, 3, 940) * 0.5 + tile(u, v, 90, 5, 950) * 0.35 + tile(u, v, 10, 2, 955) * 0.4) * 0.9) * 255;
    out[i + 3] = clamp(0.5 + fbm2(u * 48, v * 48, 48, 3, 960) * 0.8) * 255;
  }
  return out;
}
