// Small binary packs: numbers are quantised, stored as differences and split by byte, then deflated
export type Arr = Float32Array | Uint32Array | Uint16Array | Int16Array | Uint8Array;
interface Field { k: string; t: string; n: number; s: number; q?: number; d: number; b: number; lo?: number[]; sc?: number[] }
const TYPES: Record<string, any> = { Float32: Float32Array, Uint32: Uint32Array, Uint16: Uint16Array, Int16: Int16Array, Uint8: Uint8Array };

export function encode(arrays: Record<string, Arr>, spec: Record<string, { s?: number; q?: number; d?: number[] }>, info: unknown, deflate: (b: Uint8Array, level: number) => Uint8Array) {
  const fields: Field[] = [], out: Uint8Array[] = [];
  for (const [k, a] of Object.entries(arrays)) {
    const t = a.constructor.name.replace('Array', ''), o = spec[k] ?? spec['*'] ?? {}, s = o.s ?? 1, f: Field = { k, t, n: a.length, s, d: 0, b: a.BYTES_PER_ELEMENT };
    let v: Uint32Array;
    if (t === 'Float32') {
      const q = o.q ?? 16, top = 2 ** q - 1; f.q = q; f.b = Math.ceil(q / 8); f.lo = Array(s).fill(Infinity); const hi = Array(s).fill(-Infinity);
      for (let i = 0; i < a.length; i++) { const c = i % s; if (a[i] < f.lo[c]) f.lo[c] = a[i]; if (a[i] > hi[c]) hi[c] = a[i]; }
      f.sc = f.lo.map((l, c) => (hi[c] - l) / top || 0); v = Uint32Array.from(a, (x, i) => (f.sc![i % s] ? Math.round((x - f.lo![i % s]) / f.sc![i % s]) : 0));
    } else { v = Uint32Array.from(a as Uint16Array, (x) => x & (t === 'Int16' ? 0xffff : 0xffffffff)); if (t === 'Uint32') { let m = 0; for (const x of v) m = Math.max(m, x); f.b = m < 65536 ? 2 : m < 1 << 23 ? 3 : 4; } }
    // Try a few neighbours to subtract and keep the smallest result
    let best: Uint8Array | null = null, size = Infinity;
    for (const d of o.d ?? [0, s]) { const p = planes(v, d, f.b), z = deflate(p, 4).length; if (z < size) { size = z; best = p; f.d = d; } }
    fields.push(f); out.push(best!);
  }
  const body = new Uint8Array(out.reduce((n, p) => n + p.length, 0)); let at = 0; for (const p of out) { body.set(p, at); at += p.length; }
  const head = new TextEncoder().encode(JSON.stringify({ info, fields })), z = deflate(body, 9), file = new Uint8Array(4 + head.length + z.length); new DataView(file.buffer).setUint32(0, head.length, true); file.set(head, 4); file.set(z, 4 + head.length); return file;
}
function planes(v: Uint32Array, d: number, b: number) {
  const n = v.length, p = new Uint8Array(n * b), bits = b * 8, sh = 32 - bits;
  for (let i = 0; i < n; i++) { let x = v[i]; if (d) { const e = ((x - (i >= d ? v[i - d] : 0)) << sh) >> sh; x = ((e << 1) ^ (e >> 31)) >>> 0; } for (let k = 0; k < b; k++) p[k * n + i] = x >>> (k * 8); }
  return p;
}

export async function decode<T = any>(file: ArrayBuffer): Promise<{ info: T; a: Record<string, any> }> {
  const l = new DataView(file).getUint32(0, true), { info, fields } = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, l))) as { info: T; fields: Field[] };
  const body = new Uint8Array(await new Response(new Blob([new Uint8Array(file, 4 + l)]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()), a: Record<string, any> = {};
  let at = 0;
  for (const f of fields) {
    const { n, d, b } = f, v = new Uint32Array(n), p = body.subarray(at, at + n * b), mask = b === 4 ? 0xffffffff : 2 ** (b * 8) - 1; at += n * b;
    if (b === 1) for (let i = 0; i < n; i++) v[i] = p[i]; else if (b === 2) for (let i = 0; i < n; i++) v[i] = p[i] | (p[n + i] << 8); else if (b === 3) for (let i = 0; i < n; i++) v[i] = p[i] | (p[n + i] << 8) | (p[2 * n + i] << 16); else for (let i = 0; i < n; i++) v[i] = p[i] | (p[n + i] << 8) | (p[2 * n + i] << 16) | (p[3 * n + i] << 24);
    if (d) for (let i = 0; i < n; i++) { const x = v[i]; v[i] = (((x >>> 1) ^ -(x & 1)) + (i >= d ? v[i - d] : 0)) & mask; }
    if (f.t === 'Float32') { const o = new Float32Array(n), { lo, sc, s } = f as Required<Field>; for (let c = 0; c < s; c++) { const L = lo[c], S = sc[c]; for (let i = c; i < n; i += s) o[i] = L + v[i] * S; } a[f.k] = o; } else a[f.k] = f.t === 'Uint32' ? v : new TYPES[f.t](v);
  }
  return { info, a };
}
