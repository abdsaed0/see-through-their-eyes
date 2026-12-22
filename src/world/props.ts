import { clamp, fbm3, rng, smooth, vnoise3, type Rng } from '../gen/noise';
import { Geo, hex, mixc, tint, type RGB } from '../gen/geo';
import type { V3 } from '../gen/sky';
import { ground, groundXZ, rest, SEA_Y, type Box } from './layout';
import { awning, basket, crate, fill, leafAt, signText, type Bin } from './stall';
import { axis, cap, chain, ell, mesh, smin } from '../people/sdf';

const LEFT = -2.55, RIGHT = 2.55;

export function pot(g: Geo, leaf: Geo, r: Rng, x: number, d: number, R: number, H: number, plant: 'bush' | 'spike' | 'trail' | 'flower', y = groundXZ(x, -d) - 0.004) {
  if (Math.abs(y - groundXZ(x, -d)) < 0.02) rest(x, d, R * 1.35, R * 1.35, 0.8);
  g.push().at(x, y, -d, r() * 6, r.jit(0.02), r.jit(0.02)).mat('stone', tint(r.pick([hex(0xb06a45), hex(0xa0593c), hex(0xc08a62), hex(0x8f8a80)]), r.range(0.8, 1.05)), 0.9, 0.55);
  g.lathe([[R * 0.66, 0], [R * 0.72, H * 0.1], [R * 0.92, H * 0.72], [R * 0.94, H * 0.82], [R * 1.08, H * 0.84], [R * 1.1, H * 0.98], [R * 1.04, H], [R * 0.94, H * 0.98], [R * 0.9, H * 0.88], [0, H * 0.87]], 18, 0.012, r() * 9);
  const green = r.pick([hex(0x5f7440), hex(0x6d7d46), hex(0x4f6a48)]), n = plant === 'bush' ? 90 : plant === 'spike' ? 16 : 70;
  for (let i = 0; i < n; i++) {
    const a = r() * 6.28, q = Math.sqrt(r()) * R * (plant === 'trail' ? 1.3 : 1.15), h = plant === 'trail' ? r.range(-H * 0.7, 0.12) : r.range(0.03, plant === 'flower' ? 0.34 : 0.3) * (1.3 - q / R * 0.6);
    if (plant === 'spike') {
      const L = r.range(0.28, 0.6), lean = r.range(0.1, 0.55);
      leaf.stack.push(leaf.m); leaf.m = g.m;
      leaf.at(Math.cos(a) * R * 0.35, H * 0.86, Math.sin(a) * R * 0.35, -a).mat('skin', tint(mixc(green, hex(0x93a06a), r() * 0.5), r.range(0.8, 1.1)), 0.5, 0.05, 0.35);
      leaf.grid((u, v) => [lean * L * v * v * 1.3 + 0.0, L * v * (1 - 0.25 * lean * v), (u - 0.5) * 0.055 * (1 - v * 0.9)], 2, 6, (u, v) => [u * 0.1, v * 0.3], { sway: (_, v) => [0.012 * v * v, a * 3] }).pop();
      continue;
    }
    const flower = plant === 'flower' && i % 3 === 0;
    leafAt(leaf, g, r, [Math.cos(a) * q, H * 0.9 + h, Math.sin(a) * q], flower ? r.range(0.018, 0.03) : r.range(0.028, 0.055), flower ? r.pick([hex(0xc75b52), hex(0xd98a6a), hex(0xe0c9b0)]) : green);
  }
  if (plant === 'bush' || plant === 'flower') for (let i = 0; i < 7; i++) g.mat('wood', hex(0x5a4a34), 0.9).tube([[0, H * 0.8, 0], [r.jit(R * 0.7), H + r.range(0.08, 0.26), r.jit(R * 0.7)]], 0.004, 4);
  g.pop();
}

function bougainvillea(g: Geo, leaf: Geo, r: Rng, side: number, d: number, y0: number, y1: number, spread: number, c: RGB) {
  const x = side * 2.5, y = ground(d);
  const stems: V3[][] = [];
  for (let s = 0; s < 5; s++) {
    const p: V3[] = [];
    for (let i = 0; i <= 9; i++) { const t = i / 9; p.push([x - side * (0.05 + 0.12 * Math.sin(t * 3)), y + y0 + (y1 - y0) * Math.pow(t, 0.8) + 0.1 * vnoise3(t * 5, s, 1), -(d + (s - 2) * spread * 0.22 * t + 0.2 * vnoise3(t * 4, s, 3))]); }
    stems.push(p);
    g.mat('wood', hex(0x6a5540), 0.92, 0.3).tube(p, (t) => 0.018 * (1 - t * 0.7), 5);
  }
  for (let i = 0; i < 620; i++) {
    const p = stems[i % 5][Math.floor(3 + r() * 7)], a = r() * 6.28, q = Math.pow(r(), 0.6) * 0.42, bloom = r() < 0.55;
    leaf.push().at(p[0] - side * Math.abs(Math.sin(a) * q * 0.7), p[1] + r.jit(0.38) - 0.08, p[2] + Math.cos(a) * q * spread * 0.75);
    leafAt(leaf, leaf, r, [0, 0, 0], bloom ? r.range(0.026, 0.042) : r.range(0.03, 0.05), bloom ? tint(c, r.range(0.8, 1.15), r.jit(0.06)) : hex(0x5b6f3b));
    leaf.pop();
  }
}

function lamp(g: Geo, r: Rng, side: number, d: number, h: number) {
  const x = side * 2.58, y = ground(d) + h;
  g.push().at(x, y, -d, side > 0 ? Math.PI : 0).mat('metal', hex(0x35332f), 0.6, 0.55);
  g.box(0.03, 0.26, 0.09, 0.006, '', 0.003, r);
  g.tube([[0, 0.06, 0], [0.16, 0.2, 0], [0.34, 0.2, 0], [0.42, 0.1, 0]], 0.012, 7);
  g.push().at(0.42, -0.08, 0);
  g.lathe([[0.02, 0.18], [0.105, 0.115], [0.11, 0.1], [0.095, 0.1]].reverse() as [number, number][], 6);
  for (let k = 0; k < 6; k++) { const a = (k / 6) * 6.283; g.tube([[Math.sin(a) * 0.09, 0.1, Math.cos(a) * 0.09], [Math.sin(a) * 0.06, -0.1, Math.cos(a) * 0.06]], 0.005, 4); }
  g.lathe([[0, -0.13], [0.03, -0.12], [0.066, -0.1], [0.066, -0.09]], 6);
  g.mat('skin', hex(0xd8cdb4), 0.2, 0).lathe([[0.055, -0.09], [0.084, 0.09]], 6);
  g.pop().pop();
}

function hangSign(g: Geo, signs: Geo, r: Rng, side: number, d: number, h: number, cell: number, board: RGB, ink: RGB, w = 0.95, hh = 0.36) {
  const y = ground(d) + h, out = 0.12 + w / 2;
  g.push().at(side * (2.56 - out), y, -d, 0, 0, r.jit(0.015));
  g.mat('metal', hex(0x2f2d2a), 0.6, 0.6).tube([[side * out, hh / 2 + 0.13, 0], [-side * (w / 2), hh / 2 + 0.13, 0]], 0.011, 6);
  g.tube([[side * out, hh / 2 - 0.1, 0], [side * (out - 0.28), hh / 2 + 0.12, 0]], 0.008, 5);
  for (const s of [-1, 1]) g.tube([[s * w * 0.38, hh / 2 + 0.13, 0], [s * w * 0.38, hh / 2, 0]], 0.004, 4);
  g.mat('wood', board, 0.7, 0.55).box(w, hh, 0.032, 0.008, '', 0.006, r);
  for (const s of [-1, 1]) g.push().at(0, s * (hh / 2 - 0.02), 0).mat('wood', tint(board, 0.7), 0.7, 0.55).box(w + 0.02, 0.032, 0.046, 0.006, '', 0.004, r).pop();
  signs.stack.push(signs.m); signs.m = g.m;
  signText(signs, 0, 0, 0.0185, w * 0.9, hh * 0.72, cell, ink);
  signs.pop(); g.pop();
}
// Name painted on a board above a shop front
function fascia(g: Geo, signs: Geo, r: Rng, side: number, d0: number, d1: number, h: number, cell: number, board: RGB, ink: RGB) {
  const d = (d0 + d1) / 2, w = d1 - d0;
  g.push().at(side * 2.545, ground(d) + h, -d, side < 0 ? Math.PI / 2 : -Math.PI / 2, 0, r.jit(0.006)).mat('wood', board, 0.7, 0.6).box(w, 0.42, 0.05, 0.01, 'k', 0.008, r);
  g.push().at(0, 0.23, 0.02).mat('wood', tint(board, 0.75), 0.7, 0.55).box(w + 0.06, 0.05, 0.11, 0.01, 'k', 0.006, r).pop();
  signs.stack.push(signs.m); signs.m = g.m;
  signText(signs, 0, -0.01, 0.0275, Math.min(w * 0.92, 1.9), Math.min(w * 0.92, 1.9) / 6.4, cell, ink);
  signs.pop(); g.pop();
}

function cable(g: Geo, a: V3, b: V3, sag: number, R = 0.006) {
  g.mat('metal', hex(0x24221f), 0.7, 0).tube(Array.from({ length: 13 }, (_, i) => { const t = i / 12; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t] as V3; }), R, 4);
}
function pipe(g: Geo, r: Rng, side: number, d: number, h: number, c: RGB) {
  const x = side * 2.56, y = ground(d);
  g.mat('metal', c, 0.6, 0.6).tube([[x, y + 0.1, -d], [x + side * 0.0, y + h * 0.5, -d + 0.01], [x, y + h, -d]], 0.038, 8);
  for (let k = 0.6; k < h; k += r.range(1.1, 1.6)) g.push().at(x, y + k, -d).lathe([[0.046, -0.02], [0.05, -0.015], [0.05, 0.015], [0.046, 0.02]], 9).pop();
}

function laundry(g: Geo, cloth: Geo, r: Rng, d: number, h: number, skew: number, items: number) {
  const a: V3 = [LEFT, ground(d) + h, -d], b: V3 = [RIGHT, ground(d) + h + r.jit(0.2), -d - skew], sag = 0.2;
  cable(g, a, b, sag, 0.004);
  const at = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  let t = 0.12;
  const cols = [hex(0xd9d3c4), hex(0xc7a28a), hex(0x8ba0a6), hex(0xd6c08e), hex(0xe2ddd0), hex(0x9a6a5c), hex(0x71858a)];
  for (let i = 0; i < items && t < 0.85; i++) {
    const w = r.range(0.38, 0.85), H = r.range(0.5, 0.95), dt = w / 5.1, c = r.pick(cols), ph = r() * 9, shirt = r() < 0.4;
    cloth.mat('cloth', c, 0.92, 0.1, 0.7);
    cloth.grid((u, v) => {
      const p = at(t + dt * u), taper = shirt ? 1 - 0.14 * smooth(0.18, 0.3, v) * (1 - Math.abs(u - 0.5) * 0.2) : 1, uu = 0.5 + (u - 0.5) * taper, q = at(t + dt * uu);
      const droop = 0.035 * Math.sin(u * Math.PI) * (1 - v);
      return [q[0], p[1] - 0.01 - droop - v * H, q[2] + 0.05 * Math.sin(u * 9 + ph + v * 2) * (0.3 + v) + 0.03 * Math.sin(u * 21 + ph)];
    }, 16, 12, (u, v) => [u * w, v * H], { sway: (u, v) => [0.12 * v * v, ph + u * 2.2], col: (u, v) => tint(c, 1 - 0.12 * (v < 0.03 ? 1 : 0) + 0.05 * vnoise3(u * 4, v * 4, ph)) });
    for (const u of [0.06, 0.94]) { const p = at(t + dt * u); g.push().at(p[0], p[1] - 0.005, p[2], r() * 3).mat('wood', hex(0xb89a6c), 0.8).box(0.012, 0.075, 0.02, 0.003).pop(); }
    t += dt + r.range(0.015, 0.06);
  }
}

function chair(g: Geo, r: Rng, x: number, d: number, ry: number, c: RGB) {
  rest(x, d, 0.34, 0.34, 0.45); for (const a of [-0.18, 0.18]) for (const b of [-0.18, 0.18]) rest(x + a * Math.cos(ry) + b * Math.sin(ry), d + a * Math.sin(ry) - b * Math.cos(ry), 0.05, 0.05, 0.7);
  g.push().at(x, groundXZ(x, -d) - 0.004, -d, ry).mat('wood', c, 0.75, 0.55);
  for (const [a, b, h] of [[-0.19, 0.18, 0.45], [0.19, 0.18, 0.45], [-0.18, -0.18, 0.9], [0.18, -0.18, 0.9]]) g.push().at(a, h / 2, b, 0, h > 0.5 ? -0.07 : 0.02, r.jit(0.02)).box(0.034, h, 0.034, 0.005, '', 0.003, r).pop();
  for (const y of [0.18, 0.3]) for (const z of [0.18, -0.17]) g.push().at(0, y, z).box(0.36, 0.022, 0.022, 0.004).pop();
  for (const y of [0.62, 0.74, 0.86]) g.push().at(0, y, -0.2 - (y - 0.45) * 0.07).box(0.35, 0.05, 0.016, 0.004, '', 0.004, r).pop();
  g.mat('straw', hex(0xb99a63), 0.9, 0.2).push().at(0, 0.455, 0).box(0.42, 0.03, 0.4, 0.012).pop().pop();
}

// Cloth wound on a card tube: spiral ends, a loose last turn, a little sag
function bolt(g: Geo, r: Rng, c: RGB, L: number, R: number) {
  const s = r() * 50, a0 = r.range(-0.9, 0.9), rad = (t: number, x: number) => R * (0.955 + 0.075 * t) + 0.0022 * Math.sin(t * 19 + s + x * 6) * Math.sin(x * 9 + s) + 0.003 * vnoise3(Math.sin(t * 6.28) * 1.5, x * 7, Math.cos(t * 6.28) * 1.5 + s, 4);
  const at = (t: number, x: number, k = 1): V3 => { const a = a0 + t * 6.283, q = rad(t, x) * k; return [x, Math.cos(a) * q * 0.93 - 0.004, Math.sin(a) * q * 1.03]; };
  g.mat('cloth', c, 0.95, 0.12);
  g.grid((u, v) => at(u, (v - 0.5) * (L + 0.008 * Math.sin(u * 9 + s))), 26, 10, (u, v) => [u * 0.44 + s, v * L], { flip: true, col: (u, v) => tint(c, 1 + 0.07 * vnoise3(u * 5, v * 4, s, 3)), ao: (u, v) => 0.72 + 0.28 * Math.max(0, Math.cos(a0 + u * 6.283)) - 0.12 * smooth(0.04, 0, Math.min(v, 1 - v)) });
  // The step where the outer layer ends
  g.grid((u, v) => { const p = at(0.999, (v - 0.5) * L), q = at(0, (v - 0.5) * L); return [p[0], p[1] + (q[1] - p[1]) * u, p[2] + (q[2] - p[2]) * u]; }, 1, 6, (u, v) => [u * 0.02, v * L], { ao: () => 0.45, flip: true });
  for (const e of [-1, 1]) {
    g.grid((u, v) => { const p = at(u, e * L * 0.5, 0.16 + 0.84 * v); p[0] += e * (0.003 * Math.sin(v * 24 + u * 6.283) - 0.012 * (1 - v)); return p; }, 24, 12, (u, v) => [v * 0.06 + s, u * 0.3], { flip: e < 0, col: (u, v) => tint(c, 0.86 + 0.2 * Math.sin((v * 7 + u) * 6.283)), ao: (_, v) => 0.45 + 0.5 * v });
    g.mat('plaster', hex(0x2a221a), 0.95, 0).grid((u, v) => { const p = at(u, e * (L * 0.5 - 0.014), 0.17 * v); return p; }, 10, 1, (u, v) => [u, v], { flip: e < 0, ao: () => 0.3 }).mat('cloth', c, 0.95, 0.12);
  }
}

function cloths(g: Geo, cloth: Geo, r: Rng) {
  // Fabric shop: hanging lengths and rolled bolts, right side near the start
  const cols = [hex(0x5d747c), hex(0xa06a55), hex(0xbfa474), hex(0x82897a), hex(0xd2c8b4), hex(0x6b5560)];
  for (let i = 0; i < 4; i++) {
    const d = 8.3 + i * 0.4, y = ground(d) + 2.2, c = cols[i];
    cloth.push().at(2.42, y, -d, -Math.PI / 2 + r.jit(0.2)).mat('cloth', c, 0.92, 0.1, 0.45);
    cloth.grid((u, v) => [(u - 0.5) * 0.34, -v * (1.25 + 0.2 * Math.sin(i * 3)), 0.03 * Math.sin(u * 14 + i) * (0.4 + v * 0.6)], 12, 9, (u, v) => [u * 0.34, v * 1.2], { sway: (u, v) => [0.03 * v * v, i * 2 + u], col: (_, v) => (v > 0.88 && v < 0.94 ? tint(c, 1.5) : c) }).pop();
  }
  g.push().at(1.98, ground(9), -9.05).mat('wood', hex(0x7d6245), 0.85, 0.4);
  for (const [x, z] of [[-0.3, -0.65], [0.3, -0.65], [-0.3, 0.65], [0.3, 0.65]]) g.push().at(x, 0.32, z).box(0.05, 0.64, 0.05, 0.006, '', 0.004, r).pop();
  g.push().at(0, 0.65, 0).box(0.72, 0.035, 1.5, 0.006, '', 0.006, r).pop();
  for (let i = 0; i < 9; i++) {
    const row = i > 4 ? 1 : 0, z = -0.56 + (i % 5) * 0.27 + row * 0.13, R = r.range(0.056, 0.074);
    g.push().at(r.jit(0.05), 0.668 + (row ? 0.128 : 0) + R * 0.9, z, r.jit(0.09), row ? r.jit(0.03) : 0, 0); bolt(g, r, cols[(i * 2 + 1) % 6], r.range(0.54, 0.68), R); g.pop();
  }
  g.pop();
}

function bread(g: Geo, r: Rng) {
  // Bakery table, left side near the start
  const d = 3.55, y = ground(d);
  g.push().at(-1.98, y, -d).mat('wood', hex(0x8a6a48), 0.85, 0.4);
  for (const [x, z] of [[-0.32, -0.75], [0.32, -0.75], [-0.32, 0.75], [0.32, 0.75]]) g.push().at(x, 0.36, z).box(0.055, 0.72, 0.055, 0.006, '', 0.005, r).pop();
  g.push().at(0, 0.74, 0).box(0.8, 0.036, 1.7, 0.006, '', 0.006, r).pop();
  g.pop();
  for (const [z, k] of [[-0.55, 0], [0, 1], [0.55, 2]]) {
    basket(g, r, -1.98, y + 0.755, -d + z, 0.24, 0.13);
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4, q = Math.sqrt(i / 11) * 0.17;
      g.push().at(-1.98 + Math.cos(a) * q, y + 0.9 + (i < 4 ? 0.04 : 0), -d + z + Math.sin(a) * q, r() * 6, r.jit(0.3), Math.PI / 2 + r.jit(0.25)).mat('skin', tint(r.pick([hex(0xb87a3e), hex(0xa7662f), hex(0xc99355)]), r.range(0.85, 1.1)), 0.7, 0.15);
      const L = k === 1 ? 0.13 : 0.07, R = k === 1 ? 0.034 : 0.045;
      g.lathe([[0, -L], [R * 0.6, -L * 0.88], [R, -L * 0.4], [R * 1.03, 0], [R, L * 0.4], [R * 0.6, L * 0.88], [0, L]], 9, 0.03, i).pop();
    }
  }
}

function nets(g: Geo, r: Rng) {
  // Fish crates, coiled rope and floats near the sea
  for (const [x, d, ry, lv] of [[2.1, 38.4, 0.1, 0], [2.12, 38.42, -0.06, 1], [2.05, 39.0, 0.2, 0], [5.6, 58.4, 0.4, 0], [5.7, 58.5, 0.2, 1], [6.3, 58.9, -0.3, 0]]) { g.push().at(x, groundXZ(x, -d) + lv * 0.21, -d, ry); crate(g, r, 0.42, 0.19, 0.6); g.pop(); }
  for (const [x, d] of [[2.0, 39.7], [4.6, 58.2]]) {
    g.push().at(x, groundXZ(x, -d), -d).mat('straw', hex(0xa58f68), 0.95, 0.1);
    const p: V3[] = [];
    for (let i = 0; i < 110; i++) { const a = i * 0.33; p.push([Math.cos(a) * (0.24 - i * 0.0006 + r.jit(0.006)), 0.02 + i * 0.0016, Math.sin(a) * (0.24 - i * 0.0006 + r.jit(0.006))]); }
    g.tube(p, 0.016, 6).pop();
  }
}

function boats(g: Geo, r: Rng) {
  for (const [x, z, ry, c, s] of [[-9, -104, 0.5, 0x3f6f80, 1.3], [7, -128, -0.35, 0xa9583f, 1.5], [17, -98, 1.0, 0xcabf9f, 1.15], [-22, -150, 0.2, 0xd0c8b4, 1.6]] as const) {
    g.push().at(x, SEA_Y + 0.18, z, ry, r.jit(0.03), r.jit(0.04), s).mat('wood', hex(c), 0.6, 0.45);
    const hull = (u: number, v: number): V3 => { const t = u * 2 - 1, w = 0.95 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(t), 2.6)), 0.7), a = (v - 0.5) * Math.PI; return [Math.sin(a) * w, -Math.cos(a) * 0.55 * Math.sqrt(w) + 0.45 + 0.35 * t * t, t * 2.7]; };
    g.grid(hull, 18, 9, (u, v) => [u * 4, v * 2], { flip: true }); g.grid((u, v) => { const p = hull(u, v); return [p[0] * 0.93, p[1] + 0.05, p[2] * 0.97]; }, 18, 9, (u, v) => [u * 4, v * 2], { ao: () => 0.5 });
    g.mat('wood', hex(0xd8d0bc), 0.7, 0.3).push().at(0, 0.62, -0.6).box(0.95, 0.75, 1.15, 0.04).pop();
    g.mat('wood', hex(0x6b5138), 0.8).tube([[0, 0.2, 0.7], [0.03, 3.1, 0.6]], 0.035, 6); cable(g, [0.03, 3.0, 0.6], [0, 0.85, 2.6], 0.05, 0.01); cable(g, [0.03, 3.0, 0.6], [0, 0.85, -2.5], 0.05, 0.01);
    g.pop();
  }
}

function headland(g: Geo) {
  g.mat('stone', hex(0x8f9076), 0.95, 0.3);
  g.grid((u, v) => { const x = -420 + u * 330, e = Math.sin(u * Math.PI) ** 0.7; return [x, SEA_Y - 1 + e * v * (34 + 22 * fbm3(u * 5, 1, 2, 4, 3)) + v * 5 * fbm3(u * 30, v * 4, 1, 3), -520 - v * 90 + 20 * fbm3(u * 8, v * 2, 5, 3)]; }, 70, 8, (u, v) => [u * 300, v * 60]);
}

function cat(g: Geo) {
  // Sitting tabby, centimetres
  const f = (x: number, y: number, z: number) => {
    let d = smin(ell(x, y - 9, z + 2, 6.2, 8.4, 7.5), ell(x, y - 17, z - 2.6, 4.4, 7.2, 4.6), 4);
    d = smin(d, ell(x, y - 27, z - 5, 4.1, 3.7, 4.2), 2.4); d = smin(d, ell(x, y - 25.8, z - 8.3, 2.0, 1.5, 1.6), 1.2);
    const ax = Math.abs(x);
    d = smin(d, cap(ax, y, z, [2.2, 29.2, 4.6], [3.1, 33.2, 4.2], 1.7, 0.25), 0.8);
    d = smin(d, chain(ax, y, z, [[2.0, 16, 1.5], [2.1, 7, 4.2], [2.1, 1.2, 4.6]], [2.4, 1.6, 1.35]), 1.6); d = smin(d, ell(ax - 2.1, y - 1.1, z - 5.8, 1.4, 1.1, 2.1), 0.8);
    d = smin(d, ell(ax - 5.4, y - 4.4, z - 0.2, 2.7, 4.2, 5.4), 1.8);
    d = smin(d, chain(x, y, z, [[2, 2, -8.5], [8, 1.6, -7.5], [10.6, 1.5, -1], [8.6, 1.5, 5], [5, 1.5, 8]], [1.6, 1.5, 1.4, 1.3, 0.9]), 1);
    return d + 0.18 * vnoise3(x * 2, y * 1.2, z * 2, 4);
  };
  const m = mesh(f, axis(-9, 13, 0.62), axis(-0.5, 35, 0.62), axis(-12, 11, 0.62), 0.1, 1.6), b = g.count, k = 0.01;
  g.mat('straw', hex(0x9c7a55), 0.95, 0.0);
  for (let i = 0; i < m.pos.length; i += 3) {
    const [x, y, z] = [m.pos[i], m.pos[i + 1], m.pos[i + 2]], band = Math.sin(y * 1.15 + 1.3 * vnoise3(x * 0.4, y * 0.3, z * 0.4, 2) + Math.abs(z) * 0.35), white = clamp(smooth(3.5, 7, z) * smooth(24, 20, y) + smooth(7.5, 9, z) * smooth(24, 26, y) + smooth(3, 1.2, y) * smooth(3, 5, z));
    const eye = Math.hypot(Math.abs(x) - 1.75, y - 27.9, z - 8.4) < 0.85;
    g.v([x * k, y * k, z * k], [m.nor[i], m.nor[i + 1], m.nor[i + 2]], x * 0.02, y * 0.02, smooth(-2, 9, y) * 0.5 + 0.5, eye ? hex(0x20200c) : mixc(mixc(hex(0xb08d62), hex(0x54402e), smooth(0.1, 0.7, band)), hex(0xe2d8c6), white));
  }
  for (const i of m.idx) g.idx.push(b + i);
}

export function props(at: (d: number) => Geo, cloth: Geo, signs: Geo, leaf: Geo, boxes: Box[], fruit: Bin) {
  const r = rng(2025), ink = hex(0xe6dcc2), dark = hex(0x2a2f30);
  bread(at(3), r); cloths(at(9), cloth, r); nets(at(39), r); boats(at(60), r); headland(at(60));

  hangSign(at(6), signs, r, -1, 5.55, 2.95, 0, hex(0x3f5a55), ink);
  hangSign(at(14), signs, r, -1, 14.9, 3.0, 4, hex(0x4b5f3f), ink, 0.95, 0.36);
  hangSign(at(26), signs, r, -1, 26.1, 2.95, 3, hex(0x2f4a5c), ink, 0.9, 0.34);
  hangSign(at(34), signs, r, -1, 34.5, 3.0, 6, hex(0xb08a45), dark, 0.85, 0.34);
  fascia(at(9), signs, r, 1, 7.95, 9.75, 2.95, 1, hex(0x38596a), ink);
  fascia(at(12), signs, r, 1, 11.2, 13.4, 2.98, 5, hex(0x6d3a30), ink);
  fascia(at(19), signs, r, -1, 18.55, 20.85, 3.12, 7, hex(0x44624e), ink);
  fascia(at(38), signs, r, 1, 37.1, 39.1, 2.95, 2, hex(0x3e6a78), ink);

  awning(cloth, at(9), r, [2.6, ground(9) + 2.72, -9.95], 2.2, 1.2, 0.42, 1, hex(0x5d7c86), hex(0xddd2ba), 0.6, 0.18);
  awning(cloth, at(12), r, [2.6, ground(12) + 2.74, -13.6], 2.6, 1.25, 0.45, 1, hex(0xb98f4c), hex(0xe0d6be), 0.6, 0.2);
  awning(cloth, at(33), r, [-2.6, ground(33) + 2.85, -31.9], 2.3, 1.2, 0.45, -1, hex(0x8a9a78), hex(0xe2d8c0), 0.65, 0.19);
  awning(cloth, at(38), r, [2.6, ground(38) + 2.72, -39.3], 2.3, 1.3, 0.45, 1, hex(0xa65a45), hex(0xe2d6bc), 0.6, 0.19);
  awning(cloth, at(43), r, [-2.6, ground(43) + 2.7, -42.1], 2.2, 1.15, 0.42, -1, hex(0x54788a), hex(0xe2d8c2), 0.65, 0.18);
  for (const [s, d0, d1] of [[1, 7.75, 9.95], [1, 11, 13.6], [-1, 31.9, 34.2], [1, 37, 39.3], [-1, 42.1, 44.3]]) boxes.push({ min: [Math.min(s * 1.4, s * 2.6), ground(d0) + 2.3, -d1], max: [Math.max(s * 1.4, s * 2.6), ground(d0) + 2.46, -d0], c: [0.4, 0.33, 0.26] });

  laundry(at(16), cloth, r, 15.7, 5.2, 0.8, 5); laundry(at(29), cloth, r, 28.5, 4.7, -0.7, 5); laundry(at(40), cloth, r, 40.4, 4.4, 0.6, 5);
  for (const [d, h, e] of [[2.4, 5.6, 1.6], [7.2, 5.1, -1.2], [12.6, 5.5, 2.4], [21.8, 5.3, -1.5], [23.4, 5.2, 2.1], [36.2, 5.6, 0.9], [46.5, 5.0, -2.2]]) { const y = ground(d) + h; cable(at(d), [-2.6, y, -d], [2.6, y + r.jit(0.4) - (d > 25 && d < 35 ? 2 : 0), -d - e], r.range(0.18, 0.4)); if (r() < 0.6) cable(at(d), [-2.6, y + 0.12, -d], [2.6, y + 0.1, -d - e * 1.2], r.range(0.25, 0.5), 0.005); }
  // Wires pinned along the walls
  for (const s of [-1, 1]) for (let d = 1; d < 46; d += 7) if (!(s > 0 && d > 21)) for (const o of [0, 0.07]) cable(at(d + 3), [s * 2.585, ground(d) + 3.18 + o, -d], [s * 2.585, ground(d + 7) + 3.2 + o * 1.4, -d - 7], 0.05, 0.006);

  pipe(at(8), r, -1, 7.82, 6.6, hex(0x8a8678)); pipe(at(15), r, -1, 15.45, 6.0, hex(0x9a7f62)); pipe(at(24), r, -1, 23.75, 5.6, hex(0x86897f)); pipe(at(31), r, -1, 31.35, 5.4, hex(0xa08c6c)); pipe(at(39), r, -1, 39.55, 5.8, hex(0x8c8f88)); pipe(at(47), r, -1, 47.75, 5.8, hex(0x9c9c92)); pipe(at(10), r, 1, 10.3, 5.6, hex(0x88847a)); pipe(at(18), r, 1, 18.3, 5.8, hex(0xa28568));
  lamp(at(1), r, 1, 2.6, 2.9); lamp(at(10), r, -1, 10.7, 2.95); lamp(at(23), r, 1, 20.6, 2.95); lamp(at(30), r, -1, 27.9, 2.95); lamp(at(45), r, -1, 46.6, 2.9); lamp(at(53), r, -1, 52.4, 2.75);

  const K = ['bush', 'spike', 'flower', 'trail'] as const;
  for (const [s, d, R, k, o] of [[1, 1.7, 0.2, 0, 0.3], [1, 2.25, 0.14, 2, 0.24], [-1, 1.3, 0.18, 1, 0.28], [-1, 8.6, 0.17, 2, 0.24], [-1, 10.45, 0.21, 0, 0.3], [-1, 11.05, 0.13, 3, 0.2], [1, 5.6, 0.18, 1, 0.26], [1, 14.6, 0.2, 0, 0.3], [1, 17.6, 0.17, 2, 0.24], [-1, 16.4, 0.16, 3, 0.22], [1, 20.5, 0.21, 1, 0.3], [1, 21.15, 0.15, 2, 0.22], [-1, 24.4, 0.2, 2, 0.28], [-1, 25.0, 0.14, 0, 0.2], [-1, 28.1, 0.22, 1, 0.32], [1, 27.5, 0.18, 0, 0.26], [1, 29.8, 0.16, 2, 0.24], [-1, 36.3, 0.2, 0, 0.28], [1, 39.85, 0.2, 2, 0.28], [1, 40.45, 0.15, 1, 0.22], [-1, 45.3, 0.21, 0, 0.3], [1, 45.0, 0.17, 2, 0.24], [-1, 49.2, 0.18, 1, 0.26], [-1, 52.8, 0.17, 2, 0.24], [-1, 53.25, 0.22, 0, 0.32]] as [number, number, number, number, number][]) pot(at(d), leaf, r, s * (2.5 - R - 0.03 - r() * 0.06), d, R, o, K[k]);
  // Pots on upper sills
  for (const [s, d, h] of [[-1, 6.2, 3.75], [-1, 12, 3.65], [1, 4.9, 3.35], [1, 14.7, 3.82], [-1, 25.4, 3.4], [-1, 41, 3.55]]) for (const o of [-0.22, 0.14]) pot(at(d), leaf, r, s * 2.46, d + o, 0.085, 0.13, 'trail', ground(d) + h);
  bougainvillea(at(23), leaf, r, -1, 23.3, 0.0, 4.3, 1.7, hex(0xb8486a)); bougainvillea(at(33), leaf, r, 1, 33.4, 0.0, 3.0, 1.9, hex(0xc4577a)); bougainvillea(at(48), leaf, r, -1, 47.3, 0.0, 4.2, 1.5, hex(0xcf7a4a));

  chair(at(16), r, 2.05, 16.7, -1.3, hex(0x4e7478)); chair(at(33), r, -2.1, 31.5, 1.25, hex(0x9a7a52)); chair(at(53), r, -2.05, 51.4, 1.45, hex(0x55788a));
  basket(at(2), r, 1.9, groundXZ(1.9, -6.7) - 0.004, -6.7, 0.24, 0.3); basket(at(13), r, 1.95, groundXZ(1.95, -11.6) - 0.004, -11.6, 0.26, 0.34, 'lemon', fruit); basket(at(13), r, 1.9, groundXZ(1.9, -12.3) - 0.004, -12.3, 0.22, 0.28, 'onion', fruit); basket(at(34), r, -2.05, groundXZ(-2.05, -32.4) - 0.004, -32.4, 0.25, 0.32); basket(at(34), r, -1.98, groundXZ(-1.98, -33.1) - 0.004, -33.1, 0.21, 0.36);
  for (const [x, d] of [[2.0, 23.2], [2.0, 23.75], [-2.05, 43.0], [2.1, 38.4], [2.05, 39.0], [5.6, 58.4], [6.3, 58.9]]) rest(x, d, 0.31, 0.38, 0.8);
  for (const [x, d, s] of [[2.1, 13.9, 1], [1.95, 36.9, 0.9], [-2.1, 35.2, 1.05]]) rest(x, d, 0.3 * s, 0.3 * s, 0.8);
  for (const x of [-4.6, -1.0, 2.8, 6.4]) rest(x, 62.2, 0.24); rest(1.98, 9.05, 0.5, 0.9, 0.4); rest(-1.98, 3.55, 0.5, 0.95, 0.4);
  for (const [x, z] of [[-0.3, -0.65], [0.3, -0.65], [-0.3, 0.65], [0.3, 0.65]]) { rest(1.98 + x, 9.05 - z, 0.07); rest(-1.98 + x, 3.55 - z * 1.15, 0.07); }
  for (const [x, d, k] of [[2.0, 23.2, 'orange'], [2.0, 23.75, 'pomegranate'], [-2.05, 43.0, 'lemon']] as const) { const g = at(d); g.push().at(x, groundXZ(x, -d) + 0.236, -d, 0.05, 0, -Math.sign(x) * -0.18); crate(g, r, 0.42, 0.16, 0.5); fill(fruit, g, r, 0.4, 0.48, 0.02, k, 2); g.pop(); g.push().at(x, groundXZ(x, -d) - 0.004, -d, 0.08); crate(g, r, 0.42, 0.22, 0.5); g.pop(); }
  // Broom, crate stack and sacks
  at(26).push().at(2.38, ground(25.7), -25.7, 0, 0.0, -0.16).mat('wood', hex(0xa3835a), 0.8, 0.3).tube([[0, 0.25, 0], [0, 1.45, 0]], 0.013, 6).mat('straw', hex(0xb79a5e), 0.95).lathe([[0.1, 0], [0.075, 0.18], [0.03, 0.32], [0, 0.33]], 10).pop();
  for (const [x, d, s] of [[2.1, 13.9, 1], [1.95, 36.9, 0.9], [-2.1, 35.2, 1.05]]) at(d).push().at(x, groundXZ(x, -d) - 0.006, -d, r() * 6, 0, r.jit(0.06), s).mat('cloth', tint(hex(0xb39a70), r.range(0.8, 1.05)), 0.95, 0.2).lathe([[0, 0], [0.17, 0.005], [0.21, 0.08], [0.2, 0.28], [0.17, 0.42], [0.08, 0.5], [0.05, 0.53], [0.09, 0.6], [0.05, 0.61], [0, 0.56]], 16, 0.05, r() * 9).pop();
  // Cat on the warm step, bollards by the sea
  const cg = at(10); cg.push().at(1.92, ground(6.62) + 0.075, -6.05, -2.3); cat(cg); cg.pop();
  for (const x of [-4.6, -1.0, 2.8, 6.4]) at(60).push().at(x, ground(62) + 0.0, -62.2).mat('metal', hex(0x3a3b3a), 0.6, 0.7).lathe([[0.15, 0], [0.14, 0.05], [0.1, 0.09], [0.09, 0.32], [0.14, 0.38], [0.15, 0.44], [0.1, 0.5], [0, 0.52]], 14).pop();
}
