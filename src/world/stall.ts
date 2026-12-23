import { clamp, rng, smooth, vnoise3, type Rng } from '../gen/noise';
import { Geo, hex, mixc, tint, type RGB } from '../gen/geo';
import { FRUIT } from '../baked/fruit';
import type { V3 } from '../gen/sky';
import { ground, type Box, rest } from './layout';

export const STALL = { d0: 17.7, d1: 21.3, front: -1.12, back: -2.3 };

export type Fruit = 'red' | 'green' | 'orange' | 'lemon' | 'pomegranate' | 'onion' | 'kiwi' | 'pear';
// Fruit that people take in their hands are laid out by the film instead: place, size, scan
export const HAND = { apple: { at: [-1.96, 0.3325, -19.87], s: 0.0375, kind: 'red', cell: 1 }, bad: { at: [-1.988, 0.275, -19.702], s: 0.0415, kind: 'red', cell: 2 }, pear: { at: [-1.966, 0.272, -20.405], s: 0.034, kind: 'pear', cell: 1 } } as const;
export const TAG = { at: [-1.715, 0.14, -20.3], h: 0.205 } as const;
const GONE = [HAND.bad.at, HAND.pear.at];
// One list per scan: place, size, turn, shade, tint, warmth, roughness
export type Bin = number[][];
export const bin = (): Bin => Array.from({ length: FRUIT.cols * FRUIT.rows }, () => []);
const SKIN: Record<Fruit, number> = { red: 0.42, green: 0.44, orange: 0.6, lemon: 0.58, pomegranate: 0.52, onion: 0.55, kiwi: 0.92, pear: 0.58 };
export function lay(b: Bin, g: Geo, r: Rng, kind: Fruit, s: number, deep: boolean, pickOne?: number) {
  if (pickOne === undefined && GONE.some((p) => Math.abs(p[0] - g.m[9]) + Math.abs(p[1] - g.m[10]) + Math.abs(p[2] - g.m[11]) < 0.004)) { const e = new Geo(); e.m = g.m; g = e; b = bin(); }
  const m = g.m, of = FRUIT.kinds[kind], cell = pickOne ?? r.pick(of), T0 = m[0] + m[4] + m[8]; let q: number[];
  if (T0 > 0) { const k = Math.sqrt(T0 + 1) * 2; q = [(m[5] - m[7]) / k, (m[6] - m[2]) / k, (m[1] - m[3]) / k, k / 4]; } else if (m[0] > m[4] && m[0] > m[8]) { const k = Math.sqrt(1 + m[0] - m[4] - m[8]) * 2; q = [k / 4, (m[3] + m[1]) / k, (m[6] + m[2]) / k, (m[5] - m[7]) / k]; } else if (m[4] > m[8]) { const k = Math.sqrt(1 + m[4] - m[0] - m[8]) * 2; q = [(m[3] + m[1]) / k, k / 4, (m[7] + m[5]) / k, (m[6] - m[2]) / k]; } else { const k = Math.sqrt(1 + m[8] - m[0] - m[4]) * 2; q = [(m[6] + m[2]) / k, (m[7] + m[5]) / k, k / 4, (m[1] - m[3]) / k]; }
  b[cell].push(m[9], m[10], m[11], s, ...q, deep ? 0.5 : 1, r.range(0.86, 1.1), r.jit(0.05), SKIN[kind] + r.jit(0.06));
  // A real woody stalk where the scan had one
  const tip = FRUIT.tip[cell]; if (!tip || deep) return;
  const [x, y, z, e] = tip, pear = kind === 'pear', L = pear ? r.range(0.3, 0.5) : r.range(0.42, 0.66), bx = r.jit(0.16), bz = r.jit(0.16), e0 = e - 0.05;
  g.mat('wood', hex(0x4b3625), 0.88, 0.1).tube([0, 0.45, 0.85, 1].map((t) => [(x * e0 + (x * 0.4 + bx * t) * L * t) * s, (y * e0 + L * t) * s, (z * e0 + (z * 0.4 + bz * t) * L * t) * s] as V3), (t) => s * (0.036 + 0.022 * t * t * t), 6, true);
}

export function crate(g: Geo, r: Rng, w: number, h: number, d: number, fine = false) {
  const c = r.pick([hex(0xa98a62), hex(0x957653), hex(0xb79b72), hex(0x8a7152)]);
  // Rough-sawn slats: no two ends line up, corners split away
  const slat = (x: number, y: number, z: number, a: number, b: number, e: number) => {
    const long = Math.max(a, e), k = r.range(0.76, 1.1);
    g.push().at(x, y, z, 0, 0, r.jit(0.01)).mat('wood', tint(mixc(c, hex(0x8d867a), r() * 0.5), k), 0.86, 0.42).box(a + (a === long ? r.jit(0.014) : 0), b * r.range(0.9, 1.02), e + (e === long ? r.jit(0.014) : 0), 0.0025, '', fine ? 0.008 : 0.004, r);
    if (fine) for (const s of [-1, 1]) for (const q of [-0.22, 0.24]) {
      const ax = a === long, p = long / 2 - 0.016;
      // Nail heads, a little rust below each
      for (const f of [-1, 1]) { g.push().at(ax ? s * p : f * (a / 2 + 0.0008), q * b, ax ? f * (e / 2 + 0.0008) : s * p, ax ? 0 : Math.PI / 2, 0, 0).at(0, 0, 0, 0, f * Math.PI / 2 * (ax ? 1 : 1)).mat('metal', hex(0x4b4038), 0.55, 0.5).lathe([[0.0032, 0], [0.0026, 0.0012], [0, 0.0016]], 6).pop(); }
    }
    if (fine && r() < 0.45) { const ax = a === long, s = r() < 0.5 ? -1 : 1, L = r.range(0.03, 0.07); g.push().at(ax ? s * (a / 2 - L * 0.6) : 0, b / 2, ax ? 0 : s * (e / 2 - L * 0.6), ax ? 0 : Math.PI / 2, 0, s * r.range(0.03, 0.12)).mat('wood', tint(c, 1.2), 0.9, 0).box(L, 0.0025, 0.003, 0.0008, '', 0.002, r).pop(); }
    g.pop();
  };
  const n = Math.max(1, Math.round(h / 0.075));
  for (let i = 0; i < n; i++) {
    const y = (i + 0.5) * (h / n);
    for (const s of [-1, 1]) { slat(0, y, s * (d / 2), w, h / n - 0.012, 0.011); slat(s * (w / 2), y, 0, 0.011, h / n - 0.012, d); }
  }
  for (const a of [-1, 1]) for (const b of [-1, 1]) slat(a * (w / 2 - 0.018), h / 2, b * (d / 2 - 0.018), 0.026, h + 0.01, 0.026);
  slat(0, 0.008, 0, w, 0.012, d);
}

// Let fruit fall into a box and come to rest on each other
export function settle(r: Rng, w: number, d: number, n: number, R: number, tall = 1): [number, number, number, number][] {
  const b = Array.from({ length: n }, (_, i) => ({ x: r.jit(w / 2 - R), y: R + 0.02 + (i / n) * R * 5, z: r.jit(d / 2 - R), q: R * r.range(0.88, 1.1) }));
  for (let it = 0; it < 150; it++) {
    const g = it < 110 ? 0.0024 : 0.0006;
    for (const a of b) { a.y -= g; a.x += -a.x * 0.0012 * (a.y / R > 2.4 ? 1 : 0); }
    for (let k = 0; k < 3; k++) {
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const A = b[i], B = b[j], x = B.x - A.x, y = (B.y - A.y) / tall, z = B.z - A.z, m = A.q + B.q, l2 = x * x + y * y + z * z;
        if (l2 >= m * m) continue;
        const l = Math.sqrt(l2) || 1e-4, f = ((m - l) / l) * 0.5;
        A.x -= x * f; A.y -= y * f * tall; A.z -= z * f; B.x += x * f; B.y += y * f * tall; B.z += z * f;
      }
      for (const a of b) { a.x = clamp(a.x, -w / 2 + a.q, w / 2 - a.q); a.z = clamp(a.z, -d / 2 + a.q, d / 2 - a.q); a.y = Math.max(a.y, a.q * tall); }
    }
  }
  return b.map((a) => [a.x, a.y, a.z, a.q]);
}

export function fill(b: Bin, g: Geo, r: Rng, w: number, d: number, y: number, kind: Fruit, layers = 2) {
  const R = { red: 0.039, green: 0.038, orange: 0.037, lemon: 0.031, pomegranate: 0.043, onion: 0.036, kiwi: 0.029, pear: 0.037 }[kind], fit = { red: 0.98, green: 0.98, orange: 0.93, lemon: 0.93, pomegranate: 1, onion: 0.97, kiwi: 0.93, pear: 0.9 }[kind], single = w < 0.1;
  const n = single ? 1 : Math.round(((w * d) / (4 * R * R)) * (layers > 2 ? 2.05 : layers > 1 ? 1.55 : 0.8)), sq = { red: 0.93, green: 0.93, orange: 0.95, lemon: 0.95, pomegranate: 0.95, onion: 0.95, kiwi: 0.95, pear: 0.95 }[kind];
  const at = single ? [[0, R, 0, R * r.range(0.9, 1.08)]] : settle(r, w, d, n, R, sq), top = Math.max(...at.map((a) => a[1]));
  for (const [x, h, z, q] of at) {
    const deep = !single && h < top - R * 2.1, flat = kind === 'pear' || kind === 'kiwi' || kind === 'lemon', side = r() < 0.4;
    g.push().at(x, y + h, z, r() * 6.28, flat ? Math.PI / 2 + r.jit(0.35) : side ? r.jit(1.3) : r.jit(0.5), flat ? r.jit(0.5) : r.jit(side ? 1.2 : 0.5));
    lay(b, g, r, kind, q * fit, deep); g.pop();
  }
}

export function awning(cloth: Geo, metal: Geo, r: Rng, a: V3, len: number, out: number, drop: number, side: number, colA: RGB, colB: RGB, trans = 0.55, stripe = 0.16) {
  // Local frame: x along the street, z away from the wall
  const n = Math.round(len / 0.09), sag = 0.05;
  const f = (u: number, v: number): V3 => [u * len, -v * drop - sag * Math.sin(v * Math.PI) - 0.022 * Math.sin(u * Math.PI * 4.0) * Math.sin(v * 3.1) - 0.02 * Math.sin(u * 2.4), v * out];
  const stripeCol = (u: number, v: number): RGB => {
    const k = Math.floor((u * len) / stripe) % 2 ? colA : colB;
    return tint(k, 0.96 + 0.14 * vnoise3(u * 5, v * 3, a[2], 3) - 0.12 * smooth(0.85, 1, v));
  };
  const ry = side < 0 ? Math.PI / 2 : -Math.PI / 2;
  cloth.push().at(a[0], a[1], a[2], ry).mat('cloth', colA, 0.92, 0.2, trans);
  // Hard stripe edges come from doubled columns
  for (let i = 0; i < Math.ceil(len / stripe); i++) {
    const u0 = (i * stripe) / len, u1 = Math.min(1, ((i + 1) * stripe) / len);
    const c = (_: number, v: number) => stripeCol((u0 + u1) / 2, v);
    cloth.grid((u, v) => f(u0 + (u1 - u0) * u, v), 2, 10, (u, v) => [(u0 + (u1 - u0) * u) * len, v * out], { col: c, sway: (u, v) => [0.012 * Math.sin(v * 3.1) + 0.01 * v, (u0 + (u1 - u0) * u) * 3] });
    // Scalloped valance
    cloth.grid((u, v) => {
      const uu = u0 + (u1 - u0) * u, p = f(uu, 1), h = 0.13 + 0.05 * Math.sin(u * Math.PI);
      return [p[0], p[1] - v * h, p[2] + 0.012 * Math.sin(uu * 40 + v)];
    }, 4, 2, (u, v) => [(u0 + (u1 - u0) * u) * len, v * 0.18], { col: c, sway: (u, v) => [0.01 + 0.035 * v, (u0 + (u1 - u0) * u) * 5] });
  }
  cloth.pop();
  metal.push().at(a[0], a[1], a[2], ry).mat('metal', hex(0x6d6a63), 0.55, 0.6);
  metal.tube([[0, -drop - 0.012, out], [len / 2, -drop - 0.03, out], [len, -drop - 0.012, out]], 0.013, 7);
  for (const x of [0.04, len - 0.04]) {
    metal.tube([[x, -0.012, 0], [x, -drop * 0.5 - sag - 0.014, out / 2], [x, -drop - 0.012, out]], 0.011, 6);
    metal.tube([[x, -drop - 0.55, 0.0], [x, -drop - 0.012, out - 0.05]], 0.009, 6);
  }
  metal.pop();
}

export function fruitStall(g: Geo, fruit: Bin, cloth: Geo, signs: Geo, leaf: Geo, boxes: Box[]) {
  const r = rng(1234), { d0, d1, front, back } = STALL, len = d1 - d0, y = ground((d0 + d1) / 2);
  g.push().at(0, y, 0);
  // Trestle legs and rails
  const wd = hex(0x7a5c3e);
  for (const d of [d0 + 0.12, (d0 + d1) / 2, d1 - 0.12]) for (const x of [front - 0.12, back + 0.15]) g.push().at(x, 0.32, -d, r.jit(0.05), r.jit(0.02), r.jit(0.03)).mat('wood', tint(wd, r.range(0.8, 1.1)), 0.86, 0.45).box(0.062, 0.86, 0.062, 0.006, '', 0.006, r).pop();
  for (const [x, h] of [[front - 0.08, 0.6], [back + 0.1, 0.86]]) g.push().at(x, h, -(d0 + d1) / 2, 0, 0, r.jit(0.02)).mat('wood', tint(wd, 0.95), 0.86, 0.45).box(0.045, 0.085, len, 0.006, '', 0.006, r).pop();
  for (const d of [d0 + 0.12, (d0 + d1) / 2, d1 - 0.12]) for (const x of [front - 0.12, back + 0.15]) rest(x, d, 0.09);
  rest((front + back) / 2, (d0 + d1) / 2, 0.75, len * 0.62, 0.5);
  // Sloping planks
  for (let i = 0; i < 8; i++) {
    const t = (i + 0.5) / 8;
    g.push().at(front - 0.02 + (back + 0.1 - front) * t, 0.665 + 0.25 * t, -(d0 + d1) / 2, 0, 0, -0.226 + r.jit(0.008)).mat('wood', tint(wd, r.range(0.85, 1.15)), 0.84, 0.4).box(0.142, 0.022, len + r.jit(0.04), 0.004, '', 0.006, r).pop();
  }
  const rows: Fruit[][] = [['lemon', 'red', 'green', 'red', 'green', 'orange'], ['pomegranate', 'orange', 'onion', 'red', 'pear', 'kiwi']];
  const cw = len / 6;
  rows.forEach((row, k) => row.forEach((kind, i) => {
    const t = k ? 0.7 : 0.22, d = d0 + (i + 0.5) * cw;
    g.push().at(front - 0.02 + (back + 0.1 - front) * t, 0.685 + 0.25 * t, -d, r.jit(0.035), 0, -0.226 + r.jit(0.012));
    crate(g, r, 0.49, 0.13, cw - 0.03, true);
    // Red apples within the seller's reach keep their places
    fill(fruit, g, rng(k && i === 3 ? 77 : 500 + k * 10 + i), 0.47, cw - 0.05, 0.02, kind, k ? 2 : 3);
    // Vine leaves tucked between the apples
    if (!k && (kind === 'red' || kind === 'green')) for (let q = 0; q < 3; q++) leafAt(leaf, g, r, [r.jit(0.18), 0.19 + r() * 0.012, r.jit(cw / 2 - 0.1)], 0.034);
    g.pop();
    if (!k) {
      // Chalked board in a split stick, never quite straight
      g.push().at(front - 0.24, 0.8, -d + r.jit(0.07), Math.PI / 2 + r.jit(0.22), -0.16, r.jit(0.1));
      priceTag(g, signs, r, 8 + i); g.pop();
    }
  }));
  // Cloth skirt under the table
  cloth.push().at(front + 0.015, y + 0.6, -d0, Math.PI / 2).mat('cloth', hex(0x5a6f6a), 0.95, 0.15, 0.2);
  cloth.grid((u, v) => [u * len, -v * 0.52, 0.02 * Math.sin(u * 46 + Math.sin(u * 9) * 2) * (0.4 + v) + 0.012 * Math.sin(u * 17)], 90, 6, (u, v) => [u * len, v * 0.5], { ao: (_, v) => 0.85 - 0.35 * v, sway: (u, v) => [0.012 * v, u * 9] }).pop();
  // Hanging scale
  g.push().at(front - 0.05, 1.78, -(d0 + 0.62));
  g.mat('metal', hex(0x8d8a80), 0.4, 0.4).tube([[0, 0.45, 0], [0, 0.12, 0]], 0.003, 5);
  // Two-faced dial in an iron rim, facing up and down the street
  g.push().at(0, 0.02, 0, 0.35).mat('metal', hex(0x4f5a55), 0.5, 0.35);
  g.push().at(0, 0, 0, 0, Math.PI / 2).lathe([[0, -0.028], [0.098, -0.028], [0.108, -0.02], [0.108, 0.02], [0.098, 0.028], [0.094, 0.024], [0.094, 0.018], [0, 0.018]], 32).pop();
  for (const f of [0, Math.PI]) {
    g.push().at(0, 0, 0, f).push().at(0, 0, 0.0235, 0, Math.PI / 2).mat('skin', hex(0xe6dfcd), 0.35, 0, 0.8).lathe([[0.095, 0], [0, 0.0004]], 30).pop();
    signs.stack.push(signs.m); signs.m = g.m; signText(signs, 0, 0, 0.0252, 0.186, 0.186, 16, hex(0x2a2520)); signs.pop();
    g.push().at(0, 0, 0.0275, 0, 0, -0.9).mat('metal', hex(0x8e2f22), 0.4, 0.1).box(0.0045, 0.072, 0.0012, 0.0004).push().at(0, -0.036, 0).mat('metal', hex(0x4a3f33), 0.4, 0.2).at(0, 0.01, 0, 0, Math.PI / 2).lathe([[0.007, 0], [0.006, 0.003], [0, 0.004]], 10).pop().pop().pop();
  }
  g.pop();
  for (let k = 0; k < 3; k++) { const a = (k / 3) * 6.28; g.tube([[0, -0.08, 0], [Math.sin(a) * 0.14, -0.34, Math.cos(a) * 0.14]], 0.002, 4); }
  g.push().at(0, -0.4, 0).lathe([[0, 0], [0.09, 0.008], [0.145, 0.045], [0.15, 0.06], [0.145, 0.055], [0.085, 0.018], [0, 0.012]], 20).pop().pop();
  // Sacks and baskets on the ground
  for (const [x, d, k] of [[-1.35, d1 + 0.22, 'onion'], [-1.05, d0 - 0.32, 'lemon']] as const) basket(g, r, x, 0.0, -d, 0.25, 0.3, k, fruit);
  g.pop();
  awning(cloth, g, r, [-2.6, y + 2.78, -(d0 - 0.25)], len + 0.5, 1.95, 0.62, -1, hex(0xb5502f), hex(0xe4d6b8), 0.62, 0.205);
  boxes.push({ min: [back, y, -d1], max: [front, y + 0.85, -d0], c: [0.32, 0.18, 0.08] });
  boxes.push({ min: [-2.6, y + 2.32, -d1 - 0.25], max: [-0.75, y + 2.5, -d0 + 0.25], c: [0.55, 0.3, 0.17] });
}

// Chalked board held from behind by its stick; nothing crosses the numbers
export function priceTag(g: Geo, signs: Geo, r: Rng, cell: number) {
  const bw = r.range(0.122, 0.136), bh = r.range(0.084, 0.094), slip = r.jit(0.012), lean = r.jit(0.12);
  g.mat('wood', hex(0x9c7a52), 0.85, 0.2).tube([[0, -0.02, -0.009], [0.001, 0.13, -0.009], [0, 0.21 + bh * 0.62, -0.008]], 0.0042, 6, true);
  g.push().at(0, 0.21, 0).mat('wood', tint(hex(0x33363a), r.range(0.85, 1.15)), 0.92, 0.3, 0.3).box(bw, bh, 0.007, 0.0018, '', 0.006, r);
  // A short peg on the top edge only
  g.push().at(slip + bw * 0.3, bh / 2 + 0.006, 0, 0, 0, lean).mat('wood', hex(0xc2a274), 0.85, 0.1); for (const f of [-1, 1]) g.push().at(0, 0, f * 0.0062, 0, f * 0.09).box(0.008, 0.018, 0.005, 0.001, '', 0.001, r).pop(); g.pop().pop();
  signs.stack.push(signs.m); signs.m = g.m; signText(signs, 0, 0.206, 0.0062, bw * 0.92, bh * 0.92, cell, hex(0xdfdbcf)); signs.pop();
}

export function leafAt(leaf: Geo, ref: Geo, r: Rng, p: V3, size: number, c: RGB = hex(0x5d7336)) {
  leaf.stack.push(leaf.m); leaf.m = ref.m;
  leaf.at(p[0], p[1], p[2], r() * 6.28, r.jit(0.7), r.jit(0.7)).mat('skin', tint(c, r.range(0.7, 1.2), r.jit(0.08)), 0.55, 0.1, 0.5);
  const w = size * r.range(0.4, 0.6), curl = r.range(-0.3, 0.5);
  leaf.grid((u, v) => { const s = 0.05 + 0.95 * Math.sin(Math.pow(v, 0.8) * Math.PI), x = (u - 0.5) * w * 2 * s; return [x, curl * size * v * v + Math.abs(x) * 0.35, (v - 0.5) * size * 2]; }, 4, 7, (u, v) => [u * 0.1, v * 0.1], { sway: (_, v) => [0.004 * v, p[0] * 9 + p[2] * 7] });
  leaf.pop();
}

export function basket(g: Geo, r: Rng, x: number, y: number, z: number, R: number, H: number, kind?: Fruit, b?: Bin) {
  rest(x, -z, R * 1.15, R * 1.15, 0.8);
  g.push().at(x, y, z, r() * 6).mat('straw', tint(hex(0xb48d57), r.range(0.8, 1.1)), 0.88, 0.2);
  g.lathe([[R * 0.72, 0], [R * 0.86, H * 0.35], [R * 0.97, H * 0.75], [R * 1.02, H], [R * 1.06, H * 1.03], [R * 1.02, H * 1.06], [R * 0.95, H * 1.0], [R * 0.9, H * 0.8], [0, H * 0.78]], 26, 0.014, r() * 9);
  for (const s of [0, Math.PI]) g.push().at(0, H, 0, s).tube([[-0.09, 0, R * 0.98], [-0.05, 0.075, R * 1.04], [0.05, 0.075, R * 1.04], [0.09, 0, R * 0.98]], 0.012, 6).pop();
  if (kind && b) { const n = 30; for (let i = 0; i < n; i++) { const a = i * 2.4, q = Math.sqrt(i / n) * R * 0.82; g.push().at(Math.cos(a) * q, H * 0.66, Math.sin(a) * q); fill(b, g, r, 0.075, 0.075, 0.05 * (1 - q / R), kind, 1); g.pop(); } }
  g.pop();
}

// Atlas: 8 wide shop names on top, 16 small cards below
export function signText(g: Geo, x: number, y: number, z: number, w: number, h: number, cell: number, c: RGB) {
  let u0 = 0, u1 = 1, v0: number, v1: number;
  if (cell < 8) { v0 = cell / 10; v1 = (cell + 1) / 10; } else {
    const k = cell - 8;
    u0 = (k % 8) / 8; u1 = u0 + 1 / 8; v0 = 0.8 + Math.floor(k / 8) * 0.1; v1 = v0 + 0.1;
  }
  g.mat('wood', c, 0.8, cell < 8 ? 0.35 : 0);
  const n: V3 = [0, 0, 1];
  g.quad(g.v([x - w / 2, y - h / 2, z], n, u0, v1), g.v([x + w / 2, y - h / 2, z], n, u1, v1), g.v([x + w / 2, y + h / 2, z], n, u1, v0), g.v([x - w / 2, y + h / 2, z], n, u0, v0));
}
