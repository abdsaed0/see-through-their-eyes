import { clamp, fbm3, rng, smooth, vnoise3, type Rng } from '../gen/noise';
import { Geo, hex, mixc, tint, type MeshData, type RGB } from '../gen/geo';
import type { V3 } from '../gen/sky';
import { facade, shutterLeaf, type Opening } from './build';
import { ground, groundXZ, STREET_END, type Box, RESTS } from './layout';
import { bin, fruitStall } from './stall';
import { props } from './props';
import { DOOR } from '../film/life';

export const PAL = {
  lime: hex(0xe4ded0), ochre: hex(0xd6b683), rose: hex(0xcfa899), sky: hex(0xaebcbe), sand: hex(0xd9cbb0), clay: hex(0xc4957b), cream: hex(0xe2d5b9),
  teal: hex(0x4a8385), blue: hex(0x436d8d), sage: hex(0x74896a), ox: hex(0x7d4036), must: hex(0xb49a63), bone: hex(0xcfc6b2),
};

interface House { side: -1 | 1; d0: number; d1: number; h: number; c: RGB; seed: number; off?: number; cornice?: 'stone' | 'tile' | 'plain'; open: Opening[]; damp?: number; wear?: number; trim?: RGB }
const win = (x: number, y: number, paint: RGB, state = 1, w = 0.92, h = 1.35): Opening => ({ x, y, w, h, kind: 'window', paint, state });
const door = (x: number, paint: RGB, w = 1.15, h = 2.35, arch = false): Opening => ({ x, y: 0.12, w, h, kind: 'door', paint, arch });
const shop = (x: number, w = 1.9, h = 2.4, arch = false, back?: RGB): Opening => ({ x, y: 0.1, w, h, kind: 'shop', arch, back });
const P = PAL;

// Openings are measured from the start-of-street edge of each wall
export const HOUSES: House[] = [
  { side: -1, d0: -7, d1: 1.6, h: 6.4, c: P.sand, seed: 1, cornice: 'plain', open: [win(5.2, 3.6, P.sage), door(6.2, P.blue)] },
  { side: -1, d0: 1.6, d1: 7.9, h: 7.3, c: P.lime, seed: 2, cornice: 'stone', open: [shop(0.8, 2.0, 2.5, true), win(4.2, 0.95, P.teal, 1, 1.0, 1.3), win(1.2, 3.75, P.teal), win(4.1, 3.7, P.teal, 2)] },
  { side: -1, d0: 7.9, d1: 15.6, h: 6.2, c: P.rose, seed: 3, off: 0.1, cornice: 'tile', open: [door(1.0, P.sage, 1.2, 2.5, true), win(3.4, 1.0, P.bone, 1), shop(5.3, 1.7, 2.35), win(1.1, 3.6, P.bone), win(3.5, 3.6, P.bone, 3), win(5.8, 3.65, P.bone)] },
  { side: -1, d0: 15.6, d1: 23.6, h: 7.0, c: P.cream, seed: 4, off: -0.06, cornice: 'stone', open: [win(0.9, 1.0, P.blue, 1, 0.85, 1.25), shop(3.0, 2.2, 2.4), win(0.95, 3.75, P.blue), win(3.55, 3.7, P.blue, 2), win(6.1, 3.75, P.blue, 1), door(6.2, P.blue, 1.05, 2.3)] },
  { side: -1, d0: 23.6, d1: 31.2, h: 5.6, c: P.sky, seed: 5, off: 0.07, cornice: 'plain', open: [win(0.9, 1.0, P.ox), door(2.8, P.ox, 1.2, 2.45, true), win(5.1, 0.95, P.ox, 1, 1.0, 1.35), win(1.2, 3.35, P.ox, 1, 0.9, 1.25), win(4.9, 3.3, P.ox, 1, 0.9, 1.25)] },
  { side: -1, d0: 31.2, d1: 39.4, h: 7.6, c: P.ochre, seed: 6, off: -0.05, cornice: 'tile', open: [shop(0.9, 1.9, 2.45, true, hex(0x5c4636)), win(3.8, 1.0, P.teal), door(6.0, P.teal, 1.1, 2.35), win(1.3, 3.8, P.teal), win(3.7, 3.8, P.teal, 1), win(6.1, 3.75, P.teal, 2)] },
  { side: -1, d0: 39.4, d1: 47.6, h: 6.0, c: P.rose, seed: 7, off: 0.05, cornice: 'plain', open: [win(1.0, 1.0, P.blue), shop(2.9, 1.8, 2.4), win(5.9, 1.0, P.blue, 2), win(1.1, 3.5, P.blue), win(3.6, 3.5, P.blue, 3), win(6.0, 3.5, P.blue)] },
  { side: -1, d0: 47.6, d1: 56.4, h: 6.3, c: P.lime, seed: 8, off: 0.0, cornice: 'stone', open: [win(1.2, 1.0, P.blue), win(3.7, 0.95, P.blue, 1), door(6.35, P.blue, 1.15, 2.35, true), win(1.3, 3.6, P.blue), win(3.7, 3.6, P.blue), win(6.5, 3.6, P.blue, 1)] },

  { side: 1, d0: -7, d1: 3.4, h: 6.8, c: P.ochre, seed: 21, cornice: 'plain', open: [win(1.0, 1.0, P.teal), win(1.2, 3.7, P.teal), win(4.2, 3.7, P.teal)] },
  { side: 1, d0: 3.4, d1: 10.4, h: 5.7, c: P.sky, seed: 22, off: 0.08, cornice: 'tile', open: [win(0.8, 1.0, P.must), door(2.6, P.must, 1.15, 2.4), shop(4.6, 1.7, 2.4, true), win(1.0, 3.3, P.must, 1, 0.9, 1.25), win(4.8, 3.3, P.must, 2, 0.9, 1.25)] },
  { side: 1, d0: 10.4, d1: 18.2, h: 6.9, c: P.lime, seed: 23, off: -0.04, cornice: 'stone', open: [shop(0.9, 2.1, 2.5), win(3.9, 0.95, P.sage), door(5.8, P.sage, 1.1, 2.35), win(1.4, 3.8, P.sage), win(3.9, 3.8, P.sage, 1), win(6.0, 3.75, P.sage, 3)] },
  { side: 1, d0: 18.2, d1: 25.2, h: 5.9, c: P.clay, seed: 24, off: 0.06, cornice: 'plain', open: [door(0.8, P.teal, 1.15, 2.4, true), win(2.9, 1.0, P.teal), shop(4.5, 1.8, 2.35), win(1.0, 3.5, P.teal), win(4.8, 3.5, P.teal, 2)] },
  { side: 1, d0: 25.2, d1: 34.0, h: 3.15, c: P.cream, seed: 25, off: 0.0, cornice: 'tile', open: [win(0.9, 1.0, P.ox, 1, 0.9, 1.2), door(2.9, P.ox, 1.1, 2.2), shop(5.2, 2.1, 2.2)] },
  { side: 1, d0: 36.4, d1: 42.6, h: 6.1, c: P.sand, seed: 26, off: 0.03, cornice: 'stone', open: [shop(0.8, 1.8, 2.4, true), win(3.3, 1.0, P.bone, 4), win(1.0, 3.6, P.bone), win(3.8, 3.6, P.bone, 2), { x: DOOR.d0 - 36.4, y: 0.12, w: DOOR.w, h: DOOR.h, kind: 'entry', paint: P.teal }] },
  { side: 1, d0: 42.6, d1: 48.2, h: 2.9, c: P.lime, seed: 27, off: 0.05, cornice: 'plain', open: [win(0.9, 0.95, P.blue, 1, 0.95, 1.2), door(3.2, P.blue, 1.1, 2.15)] },
];

export interface StreetData { chunks: MeshData[]; ground: MeshData[]; cloth: MeshData[]; signs: MeshData; foliage: MeshData[]; glass: MeshData; stains: MeshData; contact: MeshData; fruit: Float32Array[]; boxes: Box[] }
export const wallX = (side: number, off = 0) => side * (2.62 - off);

// Cuts a long mesh into short stretches of street, so what is out of sight or far away costs little
function slices(d: MeshData, len: number): MeshData[] {
  const out = new Map<number, number[]>(), z = (i: number) => d.pos[d.idx[i] * 3 + 2];
  for (let i = 0; i < d.idx.length; i += 3) { const k = Math.floor(-(z(i) + z(i + 1) + z(i + 2)) / 3 / len); let l = out.get(k); if (!l) out.set(k, (l = [])); l.push(d.idx[i], d.idx[i + 1], d.idx[i + 2]); }
  return [...out.values()].map((l) => {
    const at = new Map<number, number>(), from: number[] = [], idx = Uint32Array.from(l, (v) => { let n = at.get(v); if (n === undefined) { n = from.length; at.set(v, n); from.push(v); } return n; });
    const take = <T extends Float32Array | Uint8Array>(a: T, n: number) => { const o = new (a.constructor as any)(from.length * n) as T; from.forEach((v, i) => { for (let c = 0; c < n; c++) o[i * n + c] = a[v * n + c]; }); return o; };
    return { pos: take(d.pos, 3), nor: take(d.nor, 3), uv: take(d.uv, 2), col: take(d.col, 4), surf: take(d.surf, 4), idx, ...(d.sway ? { sway: take(d.sway, 2) } : {}) };
  });
}

export function buildStreet(): StreetData {
  const chunks: Geo[] = [], grounds: Geo[] = [], cloth = new Geo(), signs = new Geo(), foliage = new Geo(), glass = new Geo(), stains = new Geo(), boxes: Box[] = [];
  const CH = 6, fruit = bin(), chunk = (d: number) => (chunks[clamp(Math.floor((d + 8) / CH), 0, 13)] ??= new Geo());
  const gchunk = (d: number) => (grounds[clamp(Math.floor((d + 8) / CH), 0, 13)] ??= new Geo());

  for (const h of HOUSES) {
    const w = h.d1 - h.d0, mid = (h.d0 + h.d1) / 2, y0 = ground(mid), x = wallX(h.side, h.off ?? 0), g = chunk(mid);
    const yLow = ground(h.d1) - y0;
    const fromLeft = h.side < 0;
    // Mirror opening positions on the right side so "start edge" stays the start edge
    const open = h.open.map((o) => ({ ...o, trim: h.trim, x: fromLeft ? o.x : w - o.x - o.w, y: o.y + (ground(h.d0 + o.x + o.w / 2) - y0) * (o.y < 2.6 ? 1 : 0.15) }));
    g.push().at(x, y0, fromLeft ? -h.d0 : -h.d1, fromLeft ? Math.PI / 2 : -Math.PI / 2, 0, (rng(h.seed)() - 0.5) * 0.006);
    facade(g, glass, stains, { w, h: h.h, c: h.c, seed: h.seed, open, cornice: h.cornice, wear: h.wear ?? 0.42, damp: h.damp, bottom: yLow - 0.5, signs, numbers: [17 + (h.seed * 3) % 7, 17 + (h.seed * 3 + 2) % 7] });
    g.pop();
    // Side and back walls close the block where a gap reveals them
    for (const [d, ry] of [[h.d0, 0], [h.d1, Math.PI]] as const) {
      const out = h.side * 5.2;
      g.push().at(fromLeft === (ry === 0) ? x + out : x, y0, -d, ry);
      facade(g, glass, stains, { w: 5.2, h: h.h, c: h.c, seed: h.seed + 40 + ry, open: h.d1 === 56.4 && ry ? [win(2.1, 3.5, PAL.teal)] : [], wear: 0.55, bottom: -1.2 });
      g.pop();
    }
    // Flat roof
    g.push().at(x + h.side * 2.6, y0 + h.h - 0.05, -mid).mat('plaster', tint(h.c, 0.8), 0.95, 0.5);
    g.grid((u, v) => [(u - 0.5) * 5.2, 0, (0.5 - v) * w], 2, 4, (u, v) => [u * 5, v * w]).pop();
    boxes.push({ min: [Math.min(x, x + h.side * 5.2), y0 - 3, -h.d1], max: [Math.max(x, x + h.side * 5.2), y0 + h.h, -h.d0], c: h.c.map((v) => Math.pow(v, 2.2)) as RGB });
    // Hollow rooms behind shop fronts, with a little lamp light
    for (const o of h.open) if (o.kind === 'shop' || o.kind === 'entry') {
      const a = h.d0 + o.x - 0.45, b = a + o.w + 0.9, i0 = x + h.side * 0.0, i1 = x + h.side * 2.3;
      boxes.push({ min: [Math.min(i0, i1), y0 + yLow - 0.2, -b], max: [Math.max(i0, i1), y0 + o.y + o.h + 0.3, -a], c: [-1, 0, 0] });
    }
  }

  paving(gchunk, foliage);
  terrace(chunk(60), gchunk(60), boxes);
  fruitStall(chunk(19), fruit, cloth, signs, foliage, boxes);
  props(chunk, cloth, signs, foliage, boxes, fruit);

  // Soft dark where things meet the ground
  const contact = new Geo();
  for (const [x, d, rx, rd, k] of RESTS) contact.mat('stone', [1, 1, 1]).grid((u, v) => { const X = x + (u * 2 - 1) * rx, Z = -d - (v * 2 - 1) * rd; return [X, groundXZ(X, Z) + 0.007, Z]; }, 4, 4, (u, v) => [u * 2 - 1, v * 2 - 1], { ao: () => k });
  const ok = (a: Geo[]) => a.filter(Boolean).map((g) => g.data());
  return { chunks: ok(chunks), ground: ok(grounds), cloth: slices(cloth.data(), 6), signs: signs.data(), foliage: slices(foliage.data(), 6), glass: glass.data(), stains: stains.data(), contact: contact.data(), fruit: fruit.map((a) => new Float32Array(a)), boxes };
}

const STONES: RGB[] = [hex(0x9d9385), hex(0x8b8479), hex(0xa99c88), hex(0x7f7c76), hex(0xb0a08a), hex(0x94897a)];

const FLAT = [0, 0, 0, 0, 0, 0, 0, 0];
function slab(g: Geo, r: Rng, x: number, d: number, w: number, l: number, lean: number[] = FLAT, H = 0.09) {
  const z = -d, y = groundXZ(x, z);
  const slope = Math.atan2(groundXZ(x, z - 0.4) - groundXZ(x, z + 0.4), 0.8), tilt = Math.atan2(groundXZ(x + 0.3, z) - groundXZ(x - 0.3, z), 0.6);
  g.push().at(x, y - H / 2 + r.jit(0.0028), z, r.jit(0.014), slope + r.jit(0.009), tilt + r.jit(0.009));
  const c = tint(r.pick(STONES), r.range(0.8, 1.1), r.jit(0.03));
  // Damp follows the middle channel and low corners
  const wetAt = clamp(0.29 + 0.5 * smooth(0.95, 0.1, Math.abs(x + 0.25 * Math.sin(d * 0.3))) + 0.55 * fbm3(x * 0.55, 0, z * 0.42, 3, 6));
  g.mat('stone', c, 0.84, 0.1 + r() * 0.34, wetAt);
  stone(g, r, w, H, l, lean);
  g.pop();
}

// Old hand-cut sett: walked flat, crooked outline, a thin worn edge, some corners lost
function stone(g: Geo, r: Rng, w: number, H: number, l: number, lean: number[]) {
  const nx = 5, nz = 4, sd = r() * 99, uo = r() * 7, vo = r() * 7, bev = r.range(0.007, 0.013), drop = r.range(0.0035, 0.007), hollow = r.range(-0.0008, 0.0026);
  const chip = r() < 0.22 ? [r() < 0.5 ? -1 : 1, r() < 0.5 ? -1 : 1, r.range(0.03, 0.07)] : null, cut = Array.from({ length: 4 }, () => [r() * 0.007, r() * 0.006]), cr = Array.from({ length: 4 }, () => r.range(0.35, 0.95));
  const at = (i: number, j: number, u: number, v: number): V3 => {
    const x = u * 2 - 1, z = v * 2 - 1, rx = i === 0 || i === nx, rz = j === 0 || j === nz, q = (x > 0 ? 1 : 0) + (z > 0 ? 2 : 0);
    // Each corner sits a little in from square; edges wander between them
    const mixq = (k: number) => (cut[0][k] * (1 - u) + cut[1][k] * u) * (1 - v) + (cut[2][k] * (1 - u) + cut[3][k] * u) * v, wob = (a: number, b: number) => 0.0035 * (0.5 + 0.5 * vnoise3(a * 1.9 + sd, b * 3, sd, 7));
    let X = x * (w / 2 - mixq(0) - wob(z, Math.sign(x))), Z = z * (l / 2 - mixq(1) - wob(x, Math.sign(z) + 5)), y = H / 2 + hollow * (x * x + z * z - 1) + 0.0016 * vnoise3(x * 1.7 + sd, z * 1.7, sd, 4);
    // Neighbours share the same crooked joints
    const off = (k: number) => (lean[k] * (1 - u) + lean[k + 2] * u) * (1 - v) + (lean[k + 4] * (1 - u) + lean[k + 6] * u) * v; X += off(0); Z += off(1);
    if (rx || rz) y -= drop;
    if (rx && rz) { X -= Math.sign(x) * bev * cr[q]; Z -= Math.sign(z) * bev * cr[q]; y -= drop * 0.6; }
    if (chip) { const e = Math.sqrt((X - chip[0] * w / 2) ** 2 + (Z - chip[1] * l / 2) ** 2) / chip[2]; if (e < 1) y -= (1 - e) * 0.013; }
    return [X, y, Z];
  };
  const sp = (i: number, n: number, L: number) => { const b = bev / L; return i === 0 ? 0 : i === n ? 1 : b + ((i - 1) / (n - 2)) * (1 - 2 * b); };
  const base = g.count, W = nx + 1, P: V3[] = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) P.push(at(i, j, sp(i, nx, w), sp(j, nz, l)));
  const id = (i: number, j: number) => j * W + i;
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const ic = clamp(i, 1, nx - 1), jc = clamp(j, 1, nz - 1), a = P[id(Math.max(1, ic - 1), jc)], b = P[id(Math.min(nx - 1, ic + 1), jc)], c = P[id(ic, Math.max(1, jc - 1))], d = P[id(ic, Math.min(nz - 1, jc + 1))], p = P[id(i, j)], ex = i === 0 ? -0.6 : i === nx ? 0.6 : 0, ez = j === 0 ? -0.6 : j === nz ? 0.6 : 0;
    const n: V3 = [-(b[1] - a[1]) / Math.max(1e-4, b[0] - a[0]) + ex, 1, -(d[1] - c[1]) / Math.max(1e-4, d[2] - c[2]) + ez];
    g.v(p, n, uo + p[0], vo + p[2], ex || ez ? 0.75 : 1);
  }
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) g.quad(base + id(i, j + 1), base + id(i + 1, j + 1), base + id(i + 1, j), base + id(i, j));
  // Sides drop into the joint
  const rim: [number, number, V3][] = [];
  for (let i = 0; i < nx; i++) rim.push([i, 0, [0, 0, -1]]); for (let j = 0; j < nz; j++) rim.push([nx, j, [1, 0, 0]]);
  for (let i = nx; i > 0; i--) rim.push([i, nz, [0, 0, 1]]); for (let j = nz; j > 0; j--) rim.push([0, j, [-1, 0, 0]]);
  const s0 = g.count;
  for (const [i, j, n] of rim) { const p = P[id(i, j)]; g.v(p, [n[0], 0.7, n[2]], uo + p[0] + p[2], vo, 0.72); g.v([p[0] * 1.005, -H / 2, p[2] * 1.005], n, uo + p[0] + p[2], vo + H, 0.15); }
  for (let k = 0; k < rim.length; k++) { const a = s0 + k * 2, b = s0 + ((k + 1) % rim.length) * 2; g.quad(a, b, b + 1, a + 1); }
}

// Uneven courses: every line wanders, every upright joint leans, now and then a stone is split in two
function courses(at: (d: number) => Geo, r: Rng, d0: number, d1: number, x0: number, x1: number, L: [number, number], W: [number, number], jag: number) {
  const line = (n: number, x: number) => (n ? 0.03 * vnoise3(x * 0.9, n * 3.7, 0, 31) + 0.016 * vnoise3(x * 3.1, n * 5.1, 0, 32) : 0);
  for (let d = d0, n = 1; d < d1; n++) {
    const l = r.range(...L), put = (xa: number, xb: number, la: number, lb: number, a: number, b: number, c: number, e: number, last: boolean) => {
      // a and b lean the left joint, c and e the right; far edge comes first
      const w = xb - xa, m = (la + lb) / 2, far = (x: number) => (last ? line(n + 1, x) : 0), near = (x: number) => (la === 0 ? line(n, x) : 0);
      slab(at(d), r, (xa + xb) / 2, d + m, w - r.range(0.004, 0.008), lb - la - r.range(0.004, 0.008), [b, -far(xa), e, -far(xb), a, -near(xa), c, -near(xb)]);
    };
    let x = x0 - r() * jag, a = 0, b = 0;
    while (x < x1) {
      const w = r.range(...W), c = r.jit(0.022), e = r.jit(0.022);
      if (l > 0.29 && w < 0.36 && r() < 0.5) { const k = l * r.range(0.42, 0.58), t = k / l, p = (u: number, v: number) => u + (v - u) * t; put(x, x + w, 0, k, a, p(a, b), c, p(c, e), false); put(x, x + w, k, l, p(a, b), b, p(c, e), e, true); } else put(x, x + w, 0, l, a, b, c, e, true);
      x += w; a = c; b = e;
    }
    d += l;
  }
}

function paving(at: (d: number) => Geo, leaf: Geo) {
  const r = rng(77);
  // Earth and grit between stones
  for (let d = -8; d < 64; d += 12) {
    const g = at(d + 1);
    g.mat('stone', hex(0x5b5246), 0.96, 0, 0.5);
    g.grid((u, v) => { const x = (u - 0.5) * 16, z = -(d + v * 12); return [x, groundXZ(x, z) - 0.013 + 0.006 * vnoise3(x * 6, 1, z * 6, 3), z]; }, 50, 40, (u, v) => [u * 16, v * 12]);
  }
  courses(at, r, -5, STREET_END, -3.0, 3.0, [0.17, 0.37], [0.2, 0.56], 0.3);
  // Weeds find the joints, mostly by the walls
  for (let i = 0; i < 210; i++) {
    const wall = r() < 0.72, d = r.range(0.5, 61), side = r() < 0.5 ? -1 : 1, x = wall ? side * r.range(2.15, 2.56) : r.jit(1.9), n = wall ? 9 : 5, tall = wall ? r.range(0.04, 0.11) : r.range(0.02, 0.045);
    if (x > 0 && d > 34 && d < 36.4) continue;
    const y = groundXZ(x, -d) - 0.012, c = r.pick([hex(0x5f7038), hex(0x74803f), hex(0x4f6134), hex(0x8a8a4c)]);
    for (let k = 0; k < n; k++) {
      const a = r() * 6.28, h = tall * r.range(0.5, 1.2), lean = r.range(0.2, 0.9) * h, w = r.range(0.004, 0.009), ox = r.jit(0.03), oz = r.jit(0.03);
      leaf.push().at(x + ox, y, -d + oz, a).mat('skin', tint(c, r.range(0.75, 1.15), r.jit(0.08)), 0.6, 0.05, 0.4);
      leaf.grid((u, v) => [(u - 0.5) * w * 2 * (1 - v * 0.92), h * v * (1 - 0.25 * v), lean * v * v], 1, 3, (u, v) => [u * 0.03, v * 0.1], { sway: (_, v) => [0.006 * v * v, a] }).pop();
    }
  }
  // Side alleys keep the same stones
  for (let d = 34; d < 36.4; d += 0.34) for (let x = 3; x < 7.5; x += 0.46) slab(at(d), r, x + 0.2, d + 0.17, 0.453, 0.333);
}

function terrace(g: Geo, gg: Geo, boxes: Box[]) {
  const r = rng(91);
  courses(() => gg, r, STREET_END + 0.1, 63.4, -7.6, 9, [0.34, 0.62], [0.4, 0.98], 0.2);
  courses(() => gg, r, 48.3, STREET_END - 0.1, 3.05, 9, [0.34, 0.6], [0.4, 0.9], 0);
  // Low sea wall of rough blocks with worn coping
  const y0 = ground(63.4), run = (x0: number, x1: number, zed: number) => {
    for (let row = 0; row < 3; row++) for (let x = x0 - (row % 2) * 0.2; x < x1;) {
      const w = r.range(0.38, 0.72);
      g.push().at(x + w / 2, y0 + 0.1 + row * 0.21, -zed, r.jit(0.012), 0, r.jit(0.01)).mat('stone', tint(r.pick(STONES), r.range(0.95, 1.22), 0.04), 0.92, 0.5, 0.1);
      g.box(w - 0.012, 0.205, 0.42, 0.022, 'b', 0.022, r).pop();
      x += w;
    }
    for (let x = x0; x < x1;) {
      const w = r.range(0.7, 1.15);
      g.push().at(x + w / 2, y0 + 0.69, -zed, r.jit(0.01), 0, r.jit(0.007)).mat('stone', tint(hex(0xb5a992), r.range(0.92, 1.08)), 0.88, 0.45);
      g.box(w - 0.01, 0.1, 0.52, 0.03, 'b', 0.014, r).pop();
      x += w;
    }
  };
  run(-7.8, 9.2, 63.4);
  boxes.push({ min: [-7.8, y0 - 3, -63.7], max: [9.2, y0 + 0.74, -63.1], c: [0.42, 0.37, 0.3] });
}

export { shutterLeaf };
