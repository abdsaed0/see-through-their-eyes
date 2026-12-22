import { clamp, fbm3, rng, smooth, vnoise3, type Rng } from '../gen/noise';
import { Geo, hex, mixc, tint, type RGB } from '../gen/geo';
import type { V3 } from '../gen/sky';
import { leafAt, signText } from './stall';

export interface Opening { x: number; y: number; w: number; h: number; arch?: boolean; kind: 'door' | 'window' | 'shop' | 'open' | 'entry'; paint?: RGB; state?: number; trim?: RGB; back?: RGB }
export interface Facade { w: number; h: number; c: RGB; seed: number; open: Opening[]; base?: RGB; wear?: number; damp?: number; cornice?: 'stone' | 'tile' | 'plain'; bottom?: number; signs?: Geo; numbers?: number[] }

const uniq = (a: number[]) => [...new Set(a.map((v) => Math.round(v * 1000) / 1000))].sort((x, y) => x - y);
function divide(marks: number[], step: number) {
  const m = uniq(marks), out: number[] = [];
  for (let i = 0; i < m.length - 1; i++) {
    const n = Math.max(1, Math.round((m[i + 1] - m[i]) / step));
    for (let k = 0; k < n; k++) out.push(m[i] + ((m[i + 1] - m[i]) * k) / n);
  }
  out.push(m[m.length - 1]);
  return out;
}

// Wall in the local xy plane facing +z, with real holes and uneven plaster
interface Kit { glass: Geo; stains: Geo; num: number }
export function facade(g: Geo, glass: Geo, stains: Geo, f: Facade) {
  const kit: Kit = { glass, stains, num: 0 };
  const r = rng(f.seed), lo = f.bottom ?? -0.7;
  const wob = (x: number, y: number) => 0.022 * fbm3(x * 0.9, y * 0.9, f.seed, 3, 2) + 0.006 * vnoise3(x * 3.5, y * 3.5, f.seed, 5);
  const xs = divide([0, f.w, ...f.open.flatMap((o) => [o.x, o.x + o.w])], 0.42);
  const ys = divide([lo, 0, f.h, ...f.open.flatMap((o) => [o.y, o.y + o.h])], 0.42);
  const inside = (x: number, y: number) => f.open.some((o) => x > o.x && x < o.x + o.w && y > o.y && y < o.y + o.h);
  const dirt = f.base ?? mixc(f.c, [0.42, 0.37, 0.31], 0.55);
  const colorAt = (x: number, y: number): RGB => {
    const n = fbm3(x * 0.7, y * 0.7, f.seed * 3, 4, 9);
    let c = mixc(f.c, dirt, clamp(smooth(1.3, 0.0, y + n * 0.9) * 0.75 + smooth(f.h - 0.9, f.h, y + n * 0.5) * 0.35));
    c = tint(c, 1 + n * 0.13, n * 0.05);
    for (const o of f.open) if (o.kind === 'window') {
      // Rain stains under sills
      const under = o.y - y;
      if (under > 0 && under < 1.3) c = tint(c, 1 - 0.2 * smooth(0.25, 0, Math.abs(x - o.x - 0.05)) * (1 - under / 1.3) - 0.2 * smooth(0.25, 0, Math.abs(x - o.x - o.w + 0.05)) * (1 - under / 1.3));
    }
    return c;
  };
  g.mat('plaster', f.c, 0.93, f.wear ?? 0.4, f.damp ?? 0);
  const id = new Map<string, number>();
  const vert = (i: number, j: number) => {
    const k = `${i},${j}`;
    if (id.has(k)) return id.get(k)!;
    const x = xs[i], y = ys[j], e = 0.05, z = wob(x, y);
    const n: V3 = [-(wob(x + e, y) - z) / e, -(wob(x, y + e) - z) / e, 1];
    const ao = 0.62 + 0.38 * smooth(0, 0.55, y);
    g.s.wear = clamp((f.wear ?? 0.4) + 0.3 * smooth(1.2, 0.1, y) + 0.12 * vnoise3(x * 0.6, y * 0.6, f.seed + 9));
    const v = g.v([x, y, z], n, x + f.seed * 0.37, y, ao, colorAt(x, y));
    id.set(k, v);
    return v;
  };
  for (let j = 0; j < ys.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) {
    if (inside((xs[i] + xs[i + 1]) / 2, (ys[j] + ys[j + 1]) / 2)) continue;
    g.quad(vert(i, j), vert(i + 1, j), vert(i + 1, j + 1), vert(i, j + 1));
  }
  for (const o of f.open) opening(g, kit, o, f, r);
  if (f.cornice) cornice(g, f, r);
  waterMarks(g, stains, f, wob);
}

// Marks only where water runs: off sill ends, from the eaves, and up from wet ground
function waterMarks(g: Geo, st: Geo, f: Facade, wob: (x: number, y: number) => number) {
  const r = rng(f.seed * 7 + 5);
  st.stack.push(st.m); st.m = g.m;
  const run = (x: number, y: number, w: number, h: number, a: number, c: RGB) => {
    const u0 = r() * 9;
    st.mat('plaster', c, 0.9, r());
    st.grid((u, v) => [x + (u - 0.5) * w, y - v * h, wob(x + (u - 0.5) * w, y - v * h) + 0.006], 4, 7, (u, v) => [u0 + u * w, v], { ao: (u) => a * smooth(0, 0.3, u) * smooth(1, 0.7, u), flip: true });
  };
  const soot = (): RGB => tint(hex(0x5b5146), r.range(0.8, 1.15)), free = (x: number, y: number) => !f.open.some((o) => x > o.x - 0.12 && x < o.x + o.w + 0.12 && y > o.y - 0.05 && y < o.y + o.h + 0.12);
  for (const o of f.open) if (o.kind === 'window') for (const s of [0, 1]) if (r() < 0.85) run(o.x + s * o.w + (s ? 0.1 : -0.1), o.y - 0.06, r.range(0.12, 0.3), Math.min(o.y + 0.3, r.range(0.6, 1.5)), r.range(0.45, 0.85), soot());
  for (let x = r.range(0.2, 1.2); x < f.w - 0.2; x += r.range(0.7, 1.9)) if (free(x, f.h - 0.5)) run(x, f.h - 0.1, r.range(0.25, 0.8), r.range(0.6, 1.9), r.range(0.4, 0.75), soot());
  for (let x = 0.3; x < f.w - 0.3; x += r.range(0.8, 1.6)) if (free(x, 0.3)) { st.push().at(0, 0, 0); run(x, -0.02, r.range(0.7, 1.3), -r.range(0.25, 0.6), r.range(0.35, 0.7), tint(hex(0x4e5140), r.range(0.85, 1.1))); st.pop(); }
  st.pop();
}

function opening(g: Geo, kit: Kit, o: Opening, f: Facade, r: Rng) {
  const D = o.kind === 'shop' ? 0.45 : 0.24, x0 = o.x, x1 = o.x + o.w, y0 = o.y, y1 = o.y + o.h;
  const paint = o.paint ?? hex(0x4f7f86), trim = o.trim ?? tint(f.c, 1.06);
  g.push().at((x0 + x1) / 2, 0, 0);
  const hw = o.w / 2;
  // Reveals
  g.mat('plaster', tint(f.c, 0.93), 0.93, 0.4);
  const rev = (a: V3, b: V3, n: V3, ln: number) => {
    const q = [g.v(a, n, 0, 0, 0.95), g.v(b, n, ln, 0, 0.95), g.v([b[0], b[1], -D], n, ln, D, 0.45), g.v([a[0], a[1], -D], n, 0, D, 0.45)];
    g.quad(q[0], q[1], q[2], q[3]);
  };
  const spring = o.arch ? y1 - hw : y1;
  rev([-hw, spring, 0.02], [-hw, y0, 0.02], [1, 0, 0], spring - y0);
  rev([hw, y0, 0.02], [hw, spring, 0.02], [-1, 0, 0], spring - y0);
  rev([-hw, y0, 0.02], [hw, y0, 0.02], [0, 1, 0], o.w);
  if (!o.arch) rev([hw, y1, 0.02], [-hw, y1, 0.02], [0, -1, 0], o.w);
  else {
    const N = 14, pt = (k: number): [number, number] => [Math.cos((k / N) * Math.PI) * hw, spring + Math.sin((k / N) * Math.PI) * hw];
    for (let k = 0; k < N; k++) {
      const a = pt(k), b = pt(k + 1), am = ((k + 0.5) / N) * Math.PI;
      rev([a[0], a[1], 0.02], [b[0], b[1], 0.02], [-Math.cos(am), -Math.sin(am), 0], 0.2);
      // Spandrel between the arch and its square hole
      const cx = k < N / 2 ? hw : -hw;
      g.mat('plaster', f.c, 0.93, 0.4);
      const c = g.v([cx, y1, 0.012], [0, 0, 1], cx + f.seed, y1), p = g.v([a[0], a[1], 0.012], [0, 0, 1], a[0] + f.seed, a[1]), q = g.v([b[0], b[1], 0.012], [0, 0, 1], b[0] + f.seed, b[1]);
      g.tri(c, q, p);
      g.push().at(Math.cos(am) * (hw + 0.045), spring + Math.sin(am) * (hw + 0.045), 0.055 - (D + 0.06) / 2, 0, 0, am);
      g.mat('stone', tint(trim, r.range(0.86, 1.06)), 0.9, 0.35).box(0.13, ((Math.PI * (hw + 0.05)) / N) * 0.985, D + 0.06, 0.012, 'k', 0.008, r);
      g.pop();
    }
  }
  // Uneven stone surround
  const surround = (sx: number) => {
    for (let y = y0; y < spring - 0.02;) {
      const h = Math.min(r.range(0.24, 0.42), spring - y), w = r.range(0.11, 0.17);
      g.push().at(sx * (hw + w / 2 - 0.03 - r() * 0.012), y + h / 2, 0.055 - (D + 0.06) / 2, 0, 0, r.jit(0.006));
      g.mat('stone', tint(trim, r.range(0.84, 1.06), r.jit(0.03)), 0.9, 0.35).box(w, h * 0.985, D + 0.06, 0.012, 'k', 0.008, r);
      g.pop();
      y += h;
    }
  };
  surround(-1); surround(1);
  if (!o.arch) g.push().at(r.jit(0.01), y1 + 0.06, 0.055 - (D + 0.06) / 2, 0, 0, r.jit(0.004)).mat('stone', tint(trim, 0.97), 0.9, 0.35).box(o.w + 0.34, 0.16, D + 0.06, 0.014, 'k', 0.01, r).pop();

  if (o.kind === 'window') {
    g.push().at(0, y0 - 0.035, 0.05, 0, 0.05, r.jit(0.004)).mat('stone', tint(trim, 0.95), 0.86, 0.4).box(o.w + 0.26, 0.075, 0.22, 0.014, 'k', 0.01, r).pop();
    windowFill(g, kit, o, D, y0, spring, y1, paint, r);
  } else if (o.kind === 'door') {
    doorFill(g, kit, o, D, y0, spring, y1, paint, r);
    if (f.signs && f.numbers) numberPlate(g, f.signs, hw + 0.33, y0 + 1.72, f.numbers[kit.num++ % f.numbers.length], r);
  }
  else if (o.kind === 'entry') entry(g, o, D, y0, y1, paint, r);
  else darkBack(g, o, D, y0, y1, r);
  g.pop();
}

// A door that really opens: frame, sill and the dim hall behind; the leaf itself hangs on its own hinges
function entry(g: Geo, o: Opening, D: number, y0: number, y1: number, paint: RGB, r: Rng) {
  const w = o.w, h = y1 - y0, J = 0.05, Z = -D - 2.1, a = -w / 2 - 0.55, b = w / 2 + 0.5, top = y1 + 0.35, wall = hex(0x7a6852);
  g.push().at(0, y0, -D + 0.05);
  for (const s of [-1, 1]) { g.push().at(s * (w / 2 - J / 2), h / 2, 0.012); board(g, J, h, 0.09, tint(paint, 0.94), (_, y) => 0.34 + 0.3 * smooth(-h / 2 + 0.5, -h / 2, y), r); g.pop(); }
  g.push().at(0, h - 0.022, 0.014); board(g, w, 0.055, 0.1, tint(paint, 0.94), () => 0.36, r); g.pop(); g.pop();
  const q = (c: RGB, p: V3[], n: V3, ao: number[], k = 1) => { g.mat(k > 1 ? 'stone' : 'plaster', c, 0.95, 0); g.quad(...(p.map((v, i) => g.v(v, n, (v[0] + v[2]) * k, v[1] * k, ao[i])) as [number, number, number, number])); };
  q(wall, [[a, y0, Z], [b, y0, Z], [b, top, Z], [a, top, Z]], [0, 0, 1], [0.2, 0.2, 0.08, 0.08]);
  q(wall, [[a, y0, -D], [a, y0, Z], [a, top, Z], [a, top, -D]], [1, 0, 0], [0.42, 0.2, 0.08, 0.2]);
  q(wall, [[b, y0, Z], [b, y0, -D], [b, top, -D], [b, top, Z]], [-1, 0, 0], [0.2, 0.4, 0.2, 0.08]);
  q(hex(0x6f5646), [[a, y0, -D], [b, y0, -D], [b, y0, Z], [a, y0, Z]], [0, 1, 0], [0.62, 0.62, 0.22, 0.22]);
  q(tint(wall, 0.8), [[a, top, Z], [b, top, Z], [b, top, -D], [a, top, -D]], [0, -1, 0], [0.06, 0.06, 0.12, 0.12]);
  for (const s of [-1, 1]) q(wall, s < 0 ? [[-w / 2, y0, -D], [a, y0, -D], [a, top, -D], [-w / 2, top, -D]] : [[b, y0, -D], [w / 2, y0, -D], [w / 2, top, -D], [b, top, -D]], [0, 0, -1], [0.2, 0.15, 0.08, 0.1]);
  // Sill worn hollow, pegs with a coat and a cap, a narrow table with a jug
  g.push().at(0, y0 - 0.06, 0.13, 0, 0.015).mat('stone', hex(0xa79a86), 0.72, 0.25).box(w + 0.3, 0.15, 0.42, 0.02, '', 0.014, r).pop();
  g.push().at(0, y0 + 0.012, -D * 0.5).mat('wood', hex(0x6b4c33), 0.8, 0.5).box(w, 0.03, D, 0.006, '', 0.004, r).pop();
  g.ao = 0.42;
  g.push().at(a + 0.03, y0 + 1.62, -D - 0.72, Math.PI / 2).mat('wood', hex(0x5c412c), 0.8, 0.4).box(0.9, 0.09, 0.024, 0.005, 'k', 0.004, r);
  for (const x of [-0.32, -0.02, 0.3]) g.push().at(x, -0.01, 0.035, 0, 0.3).box(0.018, 0.018, 0.075, 0.004).pop();
  g.mat('cloth', hex(0x46525c), 0.95, 0.1).grid((u, v) => [-0.02 + (u - 0.5) * (0.2 + 0.26 * smooth(0, 0.3, v)), -0.02 - v * 0.95, 0.06 + 0.055 * Math.sin(u * Math.PI) + 0.018 * Math.sin(u * 17 + v * 2) * v], 14, 9, (u, v) => [u * 0.5, v]);
  g.push().at(0.3, -0.03, 0.07, 0, 1.2).mat('cloth', hex(0x6a5a48), 0.95, 0.1).lathe([[0, 0.05], [0.07, 0.045], [0.11, 0.01], [0.115, 0], [0, 0]], 16).pop().pop();
  g.push().at(0.1, y0, Z + 0.22); for (const x of [-0.42, 0.42]) g.push().at(x, 0.4, 0).mat('wood', hex(0x6b4c33), 0.8, 0.4).box(0.045, 0.8, 0.3, 0.005, '', 0.004, r).pop();
  g.push().at(0, 0.81, 0).mat('wood', hex(0x6b4c33), 0.8, 0.4).box(1.0, 0.035, 0.36, 0.006, 'k', 0.004, r).pop().push().at(-0.2, 0.828, 0).mat('stone', hex(0xc7b48e), 0.4, 0.1).lathe([[0, 0], [0.06, 0], [0.085, 0.07], [0.07, 0.16], [0.04, 0.2], [0.052, 0.24], [0, 0.2]], 14).pop().pop();
  g.ao = 1;
}

// One leaf, hung at x = 0 and reaching to x = w, face toward the street
export function doorLeaf(g: Geo, w: number, H: number, paint: RGB, r: Rng) {
  const st = 0.11, wear = (x: number, y: number) => 0.18 + 0.32 * Math.exp(-(((x - w + 0.075) / 0.13) ** 2) - (((y - 1.0) / 0.24) ** 2)) + 0.36 * smooth(0.42, 0, y) + 0.12 * smooth(1.6, 0.9, y), put = (x: number, y: number, a: number, b: number, d: number, c: RGB, z = 0, less = 0) => { g.push().at(x, y, z); board(g, a, b, d, c, (u, v) => wear(x + u, y + v) - less, r); g.pop(); };
  for (const x of [st / 2, w - st / 2]) put(x, H / 2, st, H, 0.046, paint);
  const rails = [[0, 0.21], [0.84, 0.17], [H - 0.13, 0.13]], mid = w / 2;
  for (const [y, b] of rails) put(mid, y + b / 2, w - st * 2 + 0.004, b, 0.045, tint(paint, r.range(0.96, 1.03)), -0.0008);
  for (let k = 0; k < 2; k++) {
    const y0 = rails[k][0] + rails[k][1], y1 = rails[k + 1][0], b = y1 - y0, cy = (y0 + y1) / 2; put(mid, cy, 0.09, b, 0.045, paint, -0.0008);
    for (const s of [-1, 1]) {
      const a = (w - st * 2 - 0.09) / 2, x = mid + s * (0.045 + a / 2); put(x, cy, a + 0.01, b + 0.01, 0.014, tint(paint, 0.9), -0.012, 0.08); put(x, cy, a - 0.08, b - 0.08, 0.012, tint(paint, 1.02), -0.0035, 0.02);
      for (const q of [-1, 1]) { g.push().at(x + q * (a / 2 - 0.007), cy, 0.006).mat('wood', tint(paint, 1.03), 0.6, 0.36, 1).box(0.015, b, 0.014, 0.006, 'k', 0.001, r).pop(); g.push().at(x, cy + q * (b / 2 - 0.007), 0.006).mat('wood', tint(paint, 1.03), 0.6, 0.36, 1).box(a, 0.015, 0.014, 0.006, 'k', 0.001, r).pop(); }
    }
  }
  for (const y of [0.22, H * 0.5, H - 0.22]) { g.push().at(-0.004, y, 0.025); iron(g, 0.9).lathe([[0, -0.052], [0.006, -0.05], [0.009, -0.046], [0.009, 0.046], [0.006, 0.05], [0, 0.054]], 9).push().at(0.026, 0, 0).box(0.045, 0.082, 0.004, 0.0015, 'k').pop().pop(); }
  // A knob on both sides, a letter slot, a small iron ring
  for (const s of [1, -1]) { g.push().at(w - 0.06, 1.0, s * 0.0255, s < 0 ? Math.PI : 0); brass(g, 0.15).box(0.047, 0.19, 0.005, 0.0022, 'k').push().at(0, 0.03, 0.002, 0, Math.PI / 2); brass(g, 0.3).lathe([[0.02, 0], [0.019, 0.005], [0.01, 0.009], [0.009, 0.026]], 16); brass(g, 1).lathe([[0.009, 0.025], [0.019, 0.031], [0.0265, 0.041], [0.028, 0.05], [0.025, 0.06], [0.016, 0.067], [0, 0.069]], 18).pop().pop(); }
  g.push().at(mid, 0.925, 0.0245, 0, 0, 0.004); brass(g, 0.2).box(0.235, 0.062, 0.005, 0.002, 'k'); brass(g, 0.7).push().at(0, 0.002, 0.004, 0, 0.05).box(0.2, 0.036, 0.004, 0.0015, 'k').pop().pop();
}

function darkBack(g: Geo, o: Opening, D: number, y0: number, y1: number, r: Rng) {
  const c = o.back ?? hex(0x5a4a3a), Z = -D - 1.9, hw = o.w / 2;
  g.mat('plaster', c, 0.95, 0);
  const q = (a: V3, b: V3, c1: V3, d: V3, n: V3, ao: number[]) => g.quad(g.v(a, n, a[0] + a[2], a[1], ao[0]), g.v(b, n, b[0] + b[2], b[1], ao[1]), g.v(c1, n, c1[0] + c1[2], c1[1], ao[2]), g.v(d, n, d[0] + d[2], d[1], ao[3]));
  q([-hw - 0.4, y0, Z], [hw + 0.4, y0, Z], [hw + 0.4, y1 + 0.3, Z], [-hw - 0.4, y1 + 0.3, Z], [0, 0, 1], [0.3, 0.3, 0.12, 0.12]);
  q([-hw - 0.4, y0, -D], [-hw - 0.4, y0, Z], [-hw - 0.4, y1 + 0.3, Z], [-hw - 0.4, y1 + 0.3, -D], [1, 0, 0], [0.4, 0.25, 0.1, 0.2]);
  q([hw + 0.4, y0, Z], [hw + 0.4, y0, -D], [hw + 0.4, y1 + 0.3, -D], [hw + 0.4, y1 + 0.3, Z], [-1, 0, 0], [0.25, 0.4, 0.2, 0.1]);
  q([-hw - 0.4, y0, -D], [hw + 0.4, y0, -D], [hw + 0.4, y0, Z], [-hw - 0.4, y0, Z], [0, 1, 0], [0.5, 0.5, 0.25, 0.25]);
  q([-hw - 0.4, y1 + 0.3, Z], [hw + 0.4, y1 + 0.3, Z], [hw + 0.4, y1 + 0.3, -D], [-hw - 0.4, y1 + 0.3, -D], [0, -1, 0], [0.1, 0.1, 0.15, 0.15]);
  // Shelves with jars and folded goods
  for (let s = 0; s < 3; s++) {
    const y = y0 + 0.75 + s * 0.48;
    if (y > y1 - 0.25) break;
    g.push().at(0, y, Z + 0.18).mat('wood', hex(0x6b4c33), 0.8, 0.3).box(o.w + 0.5, 0.035, 0.32, 0.006, 'k', 0.01, r).pop();
    for (let x = -hw; x < hw; x += r.range(0.13, 0.26)) {
      const h = r.range(0.12, 0.27), w = r.range(0.045, 0.08);
      if (r() < 0.2) continue;
      g.push().at(x, y + 0.018, Z + 0.17 + r.jit(0.05), r() * 6);
      g.mat('metal', r.pick([hex(0xa8562f), hex(0xc7a46a), hex(0x506b5c), hex(0x8f9a94), hex(0x7b3b2a), hex(0xb9b09c)]), 0.45, 0.25);
      g.ao = 0.4;
      g.lathe([[0, 0], [w * 0.92, 0], [w, 0.012], [w, h * 0.72], [w * 0.7, h * 0.84], [w * 0.72, h], [0, h]], 10).pop();
    }
  }
}

// Glass in front of a shallow dark room
function pane(g: Geo, glass: Geo, w: number, h: number, deep: number, r: Rng) {
  const x = w / 2, y = h / 2, q = (a: V3, b: V3, c: V3, d: V3, n: V3, ao: number) => g.quad(g.v(a, n, 0, 0, ao), g.v(b, n, w, 0, ao), g.v(c, n, w, h, ao * 0.6), g.v(d, n, 0, h, ao * 0.6));
  g.mat('plaster', hex(0x4a3f35), 0.95, 0.2);
  q([-x, -y, -deep], [x, -y, -deep], [x, y, -deep], [-x, y, -deep], [0, 0, 1], 0.1);
  q([-x, -y, 0], [-x, -y, -deep], [-x, y, -deep], [-x, y, 0], [1, 0, 0], 0.22); q([x, -y, -deep], [x, -y, 0], [x, y, 0], [x, y, -deep], [-1, 0, 0], 0.22);
  q([-x, -y, 0], [x, -y, 0], [x, -y, -deep], [-x, -y, -deep], [0, 1, 0], 0.35);
  q([-x, y, -deep], [x, y, -deep], [x, y, 0], [-x, y, 0], [0, -1, 0], 0.12);
  glass.stack.push(glass.m); glass.m = g.m; glass.mat('metal', [1, 1, 1], 0.1, r());
  glass.quad(glass.v([-x, -y, 0.012], [0, 0, 1], 0, -y), glass.v([x, -y, 0.012], [0, 0, 1], w, -y), glass.v([x, y, 0.012], [0, 0, 1], w, y), glass.v([-x, y, 0.012], [0, 0, 1], 0, y));
  glass.pop();
}

// Four-sided louvre, ends hidden in the frame
function slat(g: Geo, w: number, h: number, d: number) {
  const x = w / 2, y = h / 2, z = d / 2, u = (g.m[9] * 7 + g.m[10] * 5) % 3;
  for (const [a, b, n] of [[[y, z], [-y, z], [0, 0, 1]], [[-y, -z], [y, -z], [0, 0, -1]], [[y, -z], [y, z], [0, 1, 0]], [[-y, z], [-y, -z], [0, -1, 0]]] as [number[], number[], V3][])
    g.quad(g.v([-x, a[0], a[1]], n, u, 0), g.v([-x, b[0], b[1]], n, u + h, 0), g.v([x, b[0], b[1]], n, u + h, w), g.v([x, a[0], a[1]], n, u, w));
}

export function shutterLeaf(g: Geo, w: number, h: number, paint: RGB, r: Rng) {
  g.mat('wood', paint, 0.72, 0.62);
  const st = 0.055;
  for (const s of [-1, 1]) g.push().at(s * (w / 2 - st / 2), 0, 0).box(st, h, 0.036, 0.005, '', 0.004, r).pop();
  for (const y of [-h / 2 + st / 2, r.jit(0.05), h / 2 - st / 2]) g.push().at(0, y, 0).box(w - 0.08, st, 0.032, 0.005, '', 0.004, r).pop();
  const n = Math.floor(h / 0.06);
  for (let i = 1; i < n; i++) {
    if (r() < 0.012) continue;
    g.push().at(0, -h / 2 + (i * h) / n, 0, 0, 0.62 + r.jit(0.05), r.jit(0.012));
    g.mat('wood', tint(paint, r.range(0.86, 1.08), r.jit(0.03)), 0.72, 0.62);
    slat(g, w - 0.1, 0.056, 0.01);
    g.pop();
  }
}

const iron = (g: Geo, k = 1) => g.mat('metal', tint(hex(0x3d3833), k), 0.55, 0.45);
// Brass goes dull in the corners and bright where hands polish it
const brass = (g: Geo, hand: number) => g.mat('metal', mixc(hex(0x544733), hex(0xa68f63), hand), 0.5 - hand * 0.18, 0, 1);

function windowFill(g: Geo, kit: Kit, o: Opening, D: number, y0: number, sp: number, y1: number, paint: RGB, r: Rng) {
  const h = y1 - y0, w = o.w, my = (y0 + y1) / 2;
  g.push().at(0, my, -D + 0.02);
  pane(g, kit.glass, w + 0.05, h + 0.05, 0.5, r);
  const look = r();
  if (look < 0.72) {
    // Curtain pulled aside, or a short one on a wire
    const short = look > 0.5, sides = short ? [0] : look < 0.28 ? [-1, 1] : [r() < 0.5 ? -1 : 1], c = r.pick([hex(0xd8ccb4), hex(0xcabfae), hex(0xbfae92), hex(0xa9b0a8)]);
    for (const sd of sides) {
      const cw = short ? w : w * r.range(0.24, 0.42), ch = short ? h * 0.5 : h, n = Math.round(cw * 26), seed = r() * 9;
      g.mat('cloth', c, 0.95, 0.1).push().at(sd * (w / 2 - cw / 2), short ? -h * 0.2 : 0, -0.07);
      g.grid((u, v) => [(u - 0.5) * cw * (1 - (short ? 0 : 0.35) * Math.sin(Math.min(1, (1 - v) * 1.5) * 1.57) * (sd ? 1 : 0)) + (short ? 0 : sd * cw * 0.12 * (1 - v)), (v - 0.5) * ch, 0.016 * Math.sin(u * n * 2.1 + seed + Math.sin(v * 3 + seed) * 0.6) + 0.006 * Math.sin(u * n * 4.7)], Math.max(12, n * 2), 6, (u, v) => [u * cw, v * ch], { ao: (u, v) => 0.62 + 0.25 * Math.sin(u * n * 2.1 + seed + Math.sin(v * 3 + seed) * 0.6) }).pop();
      if (short) iron(g).tube([[-w / 2, h * 0.05, -0.07], [w / 2, h * 0.05, -0.07]], 0.003, 4);
    }
  } else {
    // A pot plant keeps the pane company
    const px = r.jit(w * 0.25);
    g.push().at(px, -h / 2 + 0.03, -0.14).mat('stone', hex(0x9c5d40), 0.9, 0.3).lathe([[0.05, 0], [0.075, 0.12], [0.082, 0.125], [0.08, 0.14], [0, 0.13]], 12);
    for (let i = 0; i < 26; i++) { const a = r() * 6.28, q = r() * 0.13; leafAt(g, g, r, [Math.cos(a) * q, 0.16 + r() * 0.28, Math.sin(a) * q * 0.5], r.range(0.03, 0.05), hex(0x50663c)); }
    g.pop();
  }
  const fr = tint(paint, 1.0);
  const bar = (x: number, y: number, a: number, b: number, d = 0.045) => g.push().at(x, y, 0.035).mat('wood', tint(fr, r.range(0.92, 1.05)), 0.62, 0.4, 0.9).box(a, b, d, 0.005, 'k', 0.003, r).pop();
  for (const s of [-1, 1]) { bar(s * (w / 2 - 0.02), 0, 0.045, h); bar(s * 0.024, 0, 0.045, h - 0.05, 0.04); }
  bar(0, h / 2 - 0.022, w, 0.05); bar(0, -h / 2 + 0.03, w, 0.062);
  for (const s of [-1, 1]) for (const y of [0.17, -0.17]) g.push().at(s * w * 0.24, h * y, 0.03).mat('wood', fr, 0.62, 0.4, 0.9).box(w * 0.42, 0.022, 0.026, 0.004, 'k', 0.002, r).pop();
  // Turn-latch where the casements meet
  g.push().at(0.012, -h * 0.02, 0.062); iron(g, 1.1).box(0.016, 0.07, 0.006, 0.002, 'k').push().at(0.012, 0, 0.012, 0, 0, 0.5).box(0.05, 0.011, 0.008, 0.003).pop().pop();
  g.pop();
  const st = o.state ?? 1;
  if (st > 0) for (const s of [-1, 1]) {
    const lw = w / 2 - 0.004, open = st === 4 ? r.range(3.06, 3.1) : st === 1 ? r.range(2.5, 3.07) : st === 2 ? r.range(0.08, 0.4) : r.range(1.2, 2.9), sag = -s * r.range(0, 0.012);
    g.push().at(s * (w / 2 + 0.012), my, 0.05, s * open, 0, sag).at(-s * (lw / 2), 0, 0, 0);
    shutterLeaf(g, lw, h - 0.02, tint(paint, r.range(0.9, 1.05)), r);
    for (const y of [-0.36, 0.36]) for (const f of [-1, 1]) { g.push().at(s * (lw / 2 - 0.07), h * y, f * 0.0195); iron(g, r.range(0.85, 1.2)).box(0.15, 0.022, 0.003, 0.001).push().at(-s * 0.05, 0, f * 0.002).box(0.006, 0.006, 0.003, 0.001).pop().pop(); }
    g.pop();
    for (const y of [-0.36, 0.36]) { g.push().at(s * (w / 2 + 0.014), my + (h - 0.02) * y, 0.052); iron(g).lathe([[0.009, -0.03], [0.009, 0.03], [0, 0.033]], 8).push().at(0, 0, -0.03).box(0.02, 0.018, 0.06, 0.003).pop().pop(); }
    // Little iron catch holding the open leaf
    if (st === 1 || st === 4) { g.push().at(s * (w / 2 + lw * 0.93), y0 + 0.02, 0.03); iron(g).tube([[0, -0.045, 0], [0, -0.045, 0.05], [0.004, -0.02, 0.062], [0, 0.03, 0.062], [0.012, 0.048, 0.06]], 0.0045, 6, true).pop(); }
  }
}

// Board with a fine front face so paint can wear unevenly
function board(g: Geo, w: number, h: number, d: number, c: RGB, wear: (x: number, y: number) => number, r: Rng, ox = 0, oy = 0) {
  const uo = r() * 5, vo = r() * 5, k = r.range(0.94, 1.05), nx = Math.max(1, Math.round(w / 0.09)), ny = Math.max(1, Math.round(h / 0.09));
  g.mat('wood', tint(c, k), 0.6, clamp(wear(ox, oy) + 0.12), 1).box(w, h, d, 0.0045, 'k', 0.0015, r);
  g.grid((u, v) => [(u - 0.5) * (w - 0.008), (v - 0.5) * (h - 0.008), d / 2 + 0.0007], nx, ny, (u, v) => (h >= w ? [uo + u * w, vo + v * h] : [uo + v * h, vo + u * w]), { col: (u, v) => { g.s.wear = clamp(wear(ox + (u - 0.5) * w, oy + (v - 0.5) * h)); return tint(c, k); } });
}

function doorFill(g: Geo, kit: Kit, o: Opening, D: number, y0: number, sp: number, y1: number, paint: RGB, r: Rng) {
  const w = o.w, h = sp - y0, J = 0.05, gap = 0.014, H = h - 0.05 - gap, W = w - J * 2;
  g.push().at(0, y0, -D + 0.05);
  // Shadow behind the leaves and under the door
  g.mat('plaster', hex(0x15120f), 0.95, 0).quad(g.v([-w / 2, 0, -0.03], [0, 0, 1], 0, 0, 0.1), g.v([w / 2, 0, -0.03], [0, 0, 1], 1, 0, 0.1), g.v([w / 2, h, -0.03], [0, 0, 1], 1, 1, 0.1), g.v([-w / 2, h, -0.03], [0, 0, 1], 0, 1, 0.1));
  if (o.arch) {
    pane(g.push().at(0, h + w / 4, -0.03), kit.glass, w, w / 2, 0.4, r); g.pop();
    for (let k = 1; k < 6; k++) { const a = (k / 6) * Math.PI; iron(g).tube([[0, h + 0.02, 0.01], [Math.cos(a) * w * 0.5, h + Math.sin(a) * w * 0.5, 0.01]], 0.008, 6); }
    iron(g).tube(Array.from({ length: 11 }, (_, k) => [Math.cos((k / 10) * Math.PI) * w * 0.17, h + 0.03 + Math.sin((k / 10) * Math.PI) * w * 0.17, 0.012] as V3), 0.008, 6);
  }
  // Frame
  const flat = () => 0.36;
  for (const s of [-1, 1]) { g.push().at(s * (w / 2 - J / 2), h / 2, 0.012); board(g, J, h, 0.09, tint(paint, 0.94), (_, y) => 0.34 + 0.3 * smooth(-h / 2 + 0.5, -h / 2, y), r); g.pop(); }
  g.push().at(0, h - 0.022, 0.014); board(g, w, 0.055, 0.1, tint(paint, 0.94), flat, r); g.pop();
  const hy = 1.0, hx = 0.052, lw = W / 2 - 0.003;
  for (const s of [-1, 1]) {
    // Wear gathers around the handle, along the foot and on outer edges
    const wear = (x: number, y: number) => { const X = s * lw / 2 + x, Y = y + gap + H / 2, e = Math.min(lw / 2 - Math.abs(x), Y); return 0.2 + 0.34 * Math.exp(-(((X - hx) / 0.13) ** 2) - ((Y - hy) / 0.24) ** 2) + 0.4 * smooth(0.42, 0.0, Y) + 0.2 * smooth(0.035, 0, e) + 0.1 * smooth(1.6, 0.9, Y); };
    g.push().at(s * (lw / 2 + 0.0015), gap + H / 2, 0, r.jit(0.012));
    const st = 0.098, rails: [number, number][] = [[0, 0.2], [0.86, 0.17], [H * 0.73, 0.1], [H - 0.115, 0.115]];
    for (const q of [-1, 1]) { g.push().at(q * (lw / 2 - st / 2), 0, 0); board(g, st, H, 0.046, paint, (x, y) => wear(x + q * (lw / 2 - st / 2), y), r); g.pop(); }
    for (const [y, rh] of rails) { const cy = -H / 2 + y + rh / 2; g.push().at(0, cy, -0.0008); board(g, lw - st * 2 + 0.004, rh, 0.045, tint(paint, r.range(0.96, 1.03)), (x, yy) => wear(x, yy + cy), r); g.pop(); }
    for (let k = 0; k < 3; k++) {
      const a = -H / 2 + rails[k][0] + rails[k][1], b = -H / 2 + rails[k + 1][0], ph = b - a, pw = lw - st * 2, cy = (a + b) / 2;
      g.push().at(0, cy, -0.012); board(g, pw + 0.01, ph + 0.01, 0.014, tint(paint, 0.9), (x, y) => wear(x, y + cy) - 0.08, r);
      // Raised field and a moulding round the recess
      g.push().at(0, 0, 0.0085); board(g, pw - 0.09, ph - 0.09, 0.012, tint(paint, 1.02), (x, y) => wear(x, y + cy) - 0.02, r); g.pop();
      for (const q of [-1, 1]) { g.push().at(q * (pw / 2 - 0.007), 0, 0.016, 0, 0, 0).mat('wood', tint(paint, 1.03), 0.6, 0.36, 1).box(0.015, ph, 0.014, 0.006, 'k', 0.001, r).pop(); g.push().at(0, q * (ph / 2 - 0.007), 0.016).mat('wood', tint(paint, 1.03), 0.6, 0.36, 1).box(pw, 0.015, 0.014, 0.006, 'k', 0.001, r).pop(); }
      g.pop();
    }
    // Hinges
    for (const y of [0.2, H * 0.5, H - 0.2]) { g.push().at(s * (lw / 2 + 0.004), -H / 2 + y, 0.025); iron(g, 0.9).lathe([[0, -0.052], [0.006, -0.05], [0.009, -0.046], [0.009, 0.046], [0.006, 0.05], [0, 0.054]], 9).push().at(-s * 0.026, 0, 0.0).box(0.045, 0.082, 0.004, 0.0015, 'k').pop().pop(); }
    g.pop();
  }
  // Meeting strip covers the joint between leaves
  g.push().at(-0.006, gap + H / 2, 0.027); board(g, 0.034, H - 0.01, 0.012, tint(paint, 1.03), (_, y) => 0.36 + 0.4 * Math.exp(-(((y + H / 2 - hy) / 0.3) ** 2)), r); g.pop();
  // Handle plate with screws and keyhole
  g.push().at(hx + 0.012, hy, 0.0255, 0, 0, r.jit(0.012));
  brass(g, 0.12).box(0.047, 0.205, 0.005, 0.0022, 'k'); brass(g, 0.4).push().at(0, 0, 0.0018).box(0.037, 0.19, 0.005, 0.002, 'k').pop();
  for (const y of [-0.086, 0.086]) g.push().at(0, y, 0.0044, 0, Math.PI / 2).mat('metal', hex(0x5b4a30), 0.4, 0, 1).lathe([[0.0042, 0], [0.0036, 0.0012], [0, 0.0016]], 9).pop();
  g.push().at(0, -0.052, 0.0046).mat('plaster', hex(0x080706), 0.9, 0).push().at(0, 0.004, 0, 0, Math.PI / 2).lathe([[0.0052, 0], [0, 0.0002]], 12).pop().at(0, -0.006, 0).box(0.0046, 0.016, 0.0004, 0.0001).pop();
  if (r() < 0.55 || o.arch) {
    // Lever: turned neck, curved grip
    g.push().at(0, 0.034, 0.004, 0, Math.PI / 2); brass(g, 0.35).lathe([[0.016, 0], [0.016, 0.004], [0.0095, 0.008], [0.0085, 0.036], [0.011, 0.044], [0.0105, 0.052], [0, 0.055]], 16).pop();
    brass(g, 1).tube([[0, 0.034, 0.045], [0.018, 0.0345, 0.049], [0.05, 0.036, 0.05], [0.088, 0.031, 0.047], [0.112, 0.026, 0.042], [0.118, 0.027, 0.036]], (t) => 0.0078 - 0.0022 * Math.sin(t * 3.1) * 0.6 + 0.0014 * t, 11, true);
  } else {
    g.push().at(0, 0.03, 0.004, 0, Math.PI / 2); brass(g, 0.3).lathe([[0.02, 0], [0.019, 0.005], [0.01, 0.009], [0.009, 0.026]], 18); brass(g, 1).lathe([[0.009, 0.025], [0.019, 0.031], [0.0265, 0.041], [0.028, 0.05], [0.025, 0.06], [0.016, 0.067], [0, 0.069]], 20).pop();
  }
  g.pop();
  if (r() < 0.6) {
    // Letter slot in the lock rail
    g.push().at(-lw / 2, 0.955, 0.0245, 0, 0, r.jit(0.01)); brass(g, 0.2).box(0.235, 0.062, 0.005, 0.002, 'k'); brass(g, 0.7).push().at(0, 0.002, 0.004, 0, 0.05).box(0.2, 0.036, 0.004, 0.0015, 'k').pop();
    for (const q of [-1, 1]) g.push().at(q * 0.109, 0, 0.003, 0, Math.PI / 2).mat('metal', hex(0x5b4a30), 0.4, 0, 1).lathe([[0.004, 0], [0, 0.0016]], 8).pop(); g.pop();
  }
  if (r() < 0.6 || o.arch) {
    // Ring knocker on its strike plate
    g.push().at(-lw / 2, H * 0.73 + 0.06, 0.0245); iron(g, 1.0).push().at(0, 0, 0, 0, Math.PI / 2).lathe([[0.032, 0], [0.03, 0.006], [0.016, 0.012], [0.014, 0.022], [0, 0.026]], 16).pop();
    iron(g, 1.35).tube(Array.from({ length: 21 }, (_, k) => { const a = (k / 20) * 6.283; return [Math.sin(a) * 0.044, -0.042 + Math.cos(a) * 0.044, 0.022 + 0.004 * Math.cos(a)] as V3; }), (t) => 0.0052 + 0.003 * Math.exp(-(((t - 0.5) / 0.12) ** 2)), 8);
    g.push().at(0, -0.09, 0, 0, Math.PI / 2).lathe([[0.012, 0], [0.01, 0.008], [0, 0.01]], 10).pop().pop();
  }
  g.pop();
  // Threshold hollowed by feet
  const ts = r() * 9, tw = w + 0.3;
  g.push().at(0, y0 - 0.06, 0.13, 0, 0.015).mat('stone', hex(0xa79a86), 0.72, 0.25).box(tw, 0.15, 0.42, 0.02, '', 0.014, r);
  g.grid((u, v) => { const x = (u - 0.5) * tw, z = (0.5 - v) * 0.42, e = Math.max(Math.abs(u - 0.5), Math.abs(v - 0.5)) * 2; return [x, 0.086 - 0.016 * Math.exp(-((x / (w * 0.3)) ** 2)) * (1 - 0.5 * v) - 0.02 * smooth(0.9, 1, e) + 0.002 * vnoise3(x * 9, z * 9, ts), z]; }, 16, 8, (u, v) => [u * tw + ts, v * 0.42]).pop();
}

// Small glazed tile beside the door
function numberPlate(g: Geo, signs: Geo, x: number, y: number, cell: number, r: Rng) {
  g.push().at(x, y, 0.03, 0, 0, r.jit(0.04)).mat('skin', hex(0xe3dcc8), 0.25, 0, 0.8).box(0.15, 0.15, 0.014, 0.004, 'k', 0.002, r);
  for (const q of [-1, 1]) { g.mat('skin', hex(0x3a5a78), 0.25, 0, 0.8).push().at(q * 0.066, 0, 0.0068).box(0.007, 0.138, 0.0016, 0.0004, 'k').pop().push().at(0, q * 0.066, 0.0068).box(0.138, 0.007, 0.0016, 0.0004, 'k').pop(); }
  signs.stack.push(signs.m); signs.m = g.m; signText(signs, 0, 0, 0.0085, 0.115, 0.115, cell, hex(0x2c4a66)); signs.pop(); g.pop();
}

function cornice(g: Geo, f: Facade, r: Rng) {
  if (f.cornice === 'tile') {
    for (let x = 0.09; x < f.w - 0.03; x += 0.185) {
      const c = r.pick([hex(0xb4683f), hex(0xa5583a), hex(0xc27e52), hex(0x9a5a41), hex(0xb98a62)]);
      g.push().at(x + r.jit(0.012), f.h + 0.1 + r.jit(0.008), 0.06, r.jit(0.03), 0.3 + r.jit(0.03), 0).mat('stone', tint(c, r.range(0.85, 1.1)), 0.9, 0.45);
      g.grid((u, v) => { const a = (u - 0.5) * Math.PI, R = 0.088 - v * 0.012; return [Math.sin(a) * R, Math.cos(a) * R, 0.26 - v * 0.62]; }, 7, 1, (u, v) => [u * 0.27, v * 0.6]);
      g.grid((u, v) => { const a = (u - 0.5) * Math.PI, R = 0.074 - v * 0.012; return [Math.sin(a) * R, Math.cos(a) * R, 0.26 - v * 0.3]; }, 7, 1, (u, v) => [u * 0.27, v * 0.6], { flip: true, ao: (_, v) => 0.5 - v * 0.4 }).pop();
    }
    g.push().at(f.w / 2, f.h + 0.02, 0.07).mat('plaster', tint(f.c, 0.9), 0.93, 0.5).box(f.w, 0.13, 0.2, 0.03, '', 0.02, r).pop();
    return;
  }
  for (let x = 0; x < f.w - 0.01;) {
    const w = Math.min(f.cornice === 'stone' ? r.range(0.5, 0.9) : r.range(1.2, 2.2), f.w - x);
    g.push().at(x + w / 2, f.h + 0.05 + r.jit(0.012), 0.0, 0, 0, r.jit(0.006)).mat('stone', tint(mixc(f.c, hex(0xa89b86), 0.5), r.range(0.82, 1.0)), 0.92, 0.6);
    g.box(w * 0.992, 0.12, 0.42, 0.02, '', 0.016, r).pop();
    x += w;
  }
  g.push().at(f.w / 2, f.h - 0.06, 0.05).mat('plaster', tint(f.c, 0.94), 0.93, 0.5).box(f.w, 0.09, 0.13, 0.02, 'k', 0.015, r).pop();
}
