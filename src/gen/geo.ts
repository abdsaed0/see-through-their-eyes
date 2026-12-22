import { type V3, norm } from './sky';
import { LAYER } from './surfaces';

export interface MeshData {
  pos: Float32Array; nor: Float32Array; uv: Float32Array;
  col: Uint8Array; surf: Uint8Array; idx: Uint32Array;
  sway?: Float32Array; lod?: number[];
}
export interface Surf { layer: number; rough: number; wear: number; extra: number }
export type RGB = V3;

export const hex = (h: number): RGB => [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255];
// Colours are authored in sRGB, stored as square roots of linear values
const toStore = (c: number) => Math.sqrt(Math.max(0, Math.min(1, Math.pow(Math.max(c, 0), 2.2)))) * 255;
export const tint = (c: RGB, k: number, warm = 0): RGB => [c[0] * k * (1 + warm), c[1] * k, c[2] * k * (1 - warm)];
export const mixc = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

type M = number[];
const I: M = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0];

export class Geo {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; col: number[] = []; surf: number[] = []; idx: number[] = []; sway: number[] = [];
  m: M = I; stack: M[] = [];
  c: RGB = [1, 1, 1]; ao = 1;
  s: Surf = { layer: 0, rough: 0.9, wear: 0.3, extra: 0 };
  sw: [number, number] = [0, 0];

  get count() { return this.pos.length / 3; }

  mat(layer: keyof typeof LAYER, c: RGB, rough = 0.9, wear = 0.3, extra = 0) {
    this.s = { layer: LAYER[layer], rough, wear, extra };
    this.c = c; this.ao = 1;
    return this;
  }
  push() { this.stack.push(this.m); return this; }
  pop() { this.m = this.stack.pop()!; return this; }
  at(x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, s = 1) {
    const a = this.m;
    const cx = Math.cos(rx), sx = Math.sin(rx), cy = Math.cos(ry), sy = Math.sin(ry), cz = Math.cos(rz), sz = Math.sin(rz);
    // Rotation order: Y, then X, then Z
    const b = [
      cy * cz + sy * sx * sz, cx * sz, -sy * cz + cy * sx * sz,
      -cy * sz + sy * sx * cz, cx * cz, sy * sz + cy * sx * cz,
      sy * cx, -sx, cy * cx,
    ].map((v) => v * s);
    const r: M = new Array(12);
    for (let c = 0; c < 3; c++) for (let i = 0; i < 3; i++)
      r[c * 3 + i] = a[i] * b[c * 3] + a[3 + i] * b[c * 3 + 1] + a[6 + i] * b[c * 3 + 2];
    for (let i = 0; i < 3; i++) r[9 + i] = a[i] * x + a[3 + i] * y + a[6 + i] * z + a[9 + i];
    this.m = r;
    return this;
  }
  world(p: V3): V3 {
    const m = this.m;
    return [m[0] * p[0] + m[3] * p[1] + m[6] * p[2] + m[9], m[1] * p[0] + m[4] * p[1] + m[7] * p[2] + m[10], m[2] * p[0] + m[5] * p[1] + m[8] * p[2] + m[11]];
  }
  v(p: V3, n: V3, u: number, v: number, ao = 1, c: RGB = this.c) {
    const m = this.m, w = this.world(p);
    this.pos.push(w[0], w[1], w[2]);
    const N = norm([m[0] * n[0] + m[3] * n[1] + m[6] * n[2], m[1] * n[0] + m[4] * n[1] + m[7] * n[2], m[2] * n[0] + m[5] * n[1] + m[8] * n[2]]);
    this.nor.push(N[0], N[1], N[2]);
    this.uv.push(u, v);
    this.col.push(toStore(c[0]), toStore(c[1]), toStore(c[2]), Math.max(0, Math.min(1, this.ao * ao)) * 255);
    this.surf.push(this.s.layer * 16 + 8, this.s.rough * 255, this.s.wear * 255, this.s.extra * 255);
    this.sway.push(this.sw[0], this.sw[1]);
    return this.count - 1;
  }
  tri(a: number, b: number, c: number) { this.idx.push(a, b, c); }
  quad(a: number, b: number, c: number, d: number) { this.idx.push(a, b, c, a, c, d); }

  // Drop faces nobody can see from above
  trimBelow(from: number, y = -0.5) {
    const N = this.nor, out: number[] = [];
    for (let i = from; i < this.idx.length; i += 3) { const a = this.idx[i], b = this.idx[i + 1], c = this.idx[i + 2]; if ((N[a * 3 + 1] + N[b * 3 + 1] + N[c * 3 + 1]) / 3 > y) out.push(a, b, c); }
    this.idx.length = from;
    for (const i of out) this.idx.push(i);
  }

  // Bevelled box centred on x/z and y, faces keep flat normals and the bevels blend
  box(w: number, h: number, d: number, b = 0.008, skip = '', jit = 0, rnd: () => number = Math.random) {
    const H = [w / 2, h / 2, d / 2];
    b = Math.min(b, H[0] * 0.8, H[1] * 0.8, H[2] * 0.8);
    const faces: [string, number, number][] = [['r', 0, 1], ['l', 0, -1], ['t', 1, 1], ['b', 1, -1], ['f', 2, 1], ['k', 2, -1]];
    const off: Record<string, V3> = {};
    const jitter = (sx: number, sy: number, sz: number): V3 => {
      const k = `${sx}${sy}${sz}`;
      return (off[k] ??= jit ? [(rnd() - 0.5) * jit, (rnd() - 0.5) * jit, (rnd() - 0.5) * jit] : [0, 0, 0]);
    };
    const ids: Record<string, number> = {};
    const uo = jit ? rnd() * 7 : (H[0] * 13.7 + H[1] * 7.1) % 3, vo = jit ? rnd() * 7 : (H[2] * 11.3) % 3;
    for (const [name, ax, sg] of faces) {
      if (skip.includes(name)) continue;
      const u = (ax + 1) % 3, v = (ax + 2) % 3, n: V3 = [0, 0, 0];
      n[ax] = sg;
      const q: number[] = [];
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const p: V3 = [0, 0, 0], s = [0, 0, 0];
        p[ax] = sg * H[ax]; p[u] = su * (H[u] - b); p[v] = sv * (H[v] - b);
        s[ax] = sg; s[u] = su; s[v] = sv;
        const j = jitter(s[0], s[1], s[2]);
        // Long axis runs along texture v so wood grain follows it
        const longU = H[u] > H[v];
        const id = this.v(add(p, j), n, uo + (longU ? p[v] : p[u]), vo + (longU ? p[u] : p[v]));
        ids[name + s.join('')] = id;
        q.push(id);
      }
      sg > 0 ? this.quad(q[0], q[1], q[2], q[3]) : this.quad(q[3], q[2], q[1], q[0]);
    }
    const face = (ax: number, sg: number) => faces.find((f) => f[1] === ax && f[2] === sg)![0];
    // Edge strips and corner triangles
    for (let ax = 0; ax < 3; ax++) {
      const u = (ax + 1) % 3, v = (ax + 2) % 3;
      for (const su of [-1, 1]) for (const sv of [-1, 1]) {
        const fu = face(u, su), fv = face(v, sv);
        const s0 = [0, 0, 0], s1 = [0, 0, 0];
        s0[ax] = -1; s1[ax] = 1; s0[u] = s1[u] = su; s0[v] = s1[v] = sv;
        const a = ids[fu + s0.join('')], bb = ids[fu + s1.join('')], c = ids[fv + s1.join('')], e = ids[fv + s0.join('')];
        if ([a, bb, c, e].some((i) => i === undefined)) continue;
        su * sv > 0 ? this.quad(e, c, bb, a) : this.quad(a, bb, c, e);
      }
    }
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
      const k = [x, y, z].join(''), a = ids[face(0, x) + k], bb = ids[face(1, y) + k], c = ids[face(2, z) + k];
      if ([a, bb, c].some((i) => i === undefined)) continue;
      x * y * z > 0 ? this.tri(a, bb, c) : this.tri(a, c, bb);
    }
    return this;
  }

  // Parametric surface with normals from finite differences
  grid(f: (u: number, v: number) => V3, nu: number, nv: number, uvf: (u: number, v: number) => [number, number], opt: { ao?: (u: number, v: number) => number; col?: (u: number, v: number) => RGB; sway?: (u: number, v: number) => [number, number]; flip?: boolean } = {}) {
    const base = this.count, e = 1e-3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const u = i / nu, v = j / nv, p = f(u, v);
      const du = sub(f(Math.min(1, u + e), v), f(Math.max(0, u - e), v)), dv = sub(f(u, Math.min(1, v + e)), f(u, Math.max(0, v - e)));
      let n = norm(cross(du, dv));
      if (opt.flip) n = mul(n, -1);
      const t = uvf(u, v);
      if (opt.sway) this.sw = opt.sway(u, v);
      this.v(p, n, t[0], t[1], opt.ao ? opt.ao(u, v) : 1, opt.col ? opt.col(u, v) : this.c);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) {
      const a = base + j * (nu + 1) + i, b = a + 1, c = b + nu + 1, d = a + nu + 1;
      opt.flip ? this.quad(d, c, b, a) : this.quad(a, b, c, d);
    }
    this.sw = [0, 0];
    return this;
  }

  // Surface of revolution, profile is [radius, y] from bottom to top
  lathe(prof: [number, number][], seg = 12, wob = 0, seed = 0) {
    const base = this.count, n = prof.length;
    let len = 0;
    for (let j = 0; j < n; j++) {
      const a = prof[Math.max(0, j - 1)], b = prof[Math.min(n - 1, j + 1)];
      const nx = b[1] - a[1], ny = -(b[0] - a[0]);
      if (j) len += Math.hypot(prof[j][0] - prof[j - 1][0], prof[j][1] - prof[j - 1][1]);
      for (let i = 0; i <= seg; i++) {
        const t = (i / seg) * Math.PI * 2, r = prof[j][0] * (1 + wob * Math.sin(t * 2 + seed) + wob * 0.6 * Math.sin(t * 3 + seed * 2));
        this.v([Math.sin(t) * r, prof[j][1], Math.cos(t) * r], [Math.sin(t) * nx, ny, Math.cos(t) * nx], (i / seg) * Math.max(0.1, prof[j][0]) * 6.28 + seed, len);
      }
    }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) {
      const a = base + j * (seg + 1) + i;
      this.quad(a, a + 1, a + seg + 2, a + seg + 1);
    }
    return this;
  }

  tube(path: V3[], r: number | ((t: number) => number), seg = 6, cap = false) {
    const base = this.count, n = path.length;
    let up: V3 = [0.13, 0.98, 0.11], len = 0;
    for (let j = 0; j < n; j++) {
      const t = norm(sub(path[Math.min(n - 1, j + 1)], path[Math.max(0, j - 1)]));
      let x = cross(up, t);
      if (Math.hypot(...x) < 0.05) x = cross([1, 0, 0], t);
      x = norm(x);
      const y = cross(t, x);
      up = y;
      const R = typeof r === 'number' ? r : r(j / (n - 1));
      if (j) len += Math.hypot(...sub(path[j], path[j - 1]));
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2, d = add(mul(x, Math.cos(a)), mul(y, Math.sin(a)));
        this.v(add(path[j], mul(d, R)), d, (i / seg) * R * 6.28, len);
      }
    }
    for (let j = 0; j < n - 1; j++) for (let i = 0; i < seg; i++) {
      const a = base + j * (seg + 1) + i;
      this.quad(a, a + 1, a + seg + 2, a + seg + 1);
    }
    if (cap) for (const j of [0, n - 1]) {
      const a = base + j * (seg + 1);
      for (let i = 1; i < seg - 1; i++) j ? this.tri(a, a + i, a + i + 1) : this.tri(a, a + i + 1, a + i);
    }
    return this;
  }

  append(o: MeshData, c?: RGB) {
    const base = this.count, n = o.pos.length / 3, cc = this.c;
    for (let i = 0; i < n; i++) {
      this.v([o.pos[i * 3], o.pos[i * 3 + 1], o.pos[i * 3 + 2]], [o.nor[i * 3], o.nor[i * 3 + 1], o.nor[i * 3 + 2]], o.uv[i * 2], o.uv[i * 2 + 1], 1, c ?? cc);
      if (!c) for (let k = 0; k < 4; k++) this.col[(base + i) * 4 + k] = o.col[i * 4 + k];
      for (let k = 0; k < 4; k++) this.surf[(base + i) * 4 + k] = o.surf[i * 4 + k];
    }
    for (const i of o.idx) this.idx.push(base + i);
    return this;
  }

  data(): MeshData {
    return {
      pos: new Float32Array(this.pos), nor: new Float32Array(this.nor), uv: new Float32Array(this.uv),
      col: Uint8Array.from(this.col, (x) => Math.round(x)), surf: Uint8Array.from(this.surf, (x) => Math.round(x)),
      idx: new Uint32Array(this.idx), sway: this.sway.some((x) => x !== 0) ? new Float32Array(this.sway) : undefined,
    };
  }
}
