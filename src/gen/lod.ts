// Shorter index lists for distance: nearby vertices of the same material and facing share one stand-in
export function coarser(pos: Float32Array, nor: Float32Array, idx: Uint32Array, cell: number, tag?: Uint8Array) {
  const n = pos.length / 3, size = 1 << Math.ceil(Math.log2(n * 2 + 1)), slot = new Int32Array(size).fill(-1), key = new Float64Array(n), rep = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    const a = i * 3, x = nor[a], y = nor[a + 1], z = nor[a + 2], X = Math.abs(x), Y = Math.abs(y), Z = Math.abs(z);
    const face = X > Y && X > Z ? (x > 0 ? 0 : 1) : Y > Z ? (y > 0 ? 2 : 3) : z > 0 ? 4 : 5, t = tag ? tag[i * 4] : 0;
    const q = Math.round(pos[a] / cell) + 4096, w = Math.round(pos[a + 1] / cell) + 4096, e = Math.round(pos[a + 2] / cell) + 8192;
    const k = ((q * 8192 + w) * 16384 + e) * 8 + face + t * 1e-3;
    let h = (Math.imul(q, 73856093) ^ Math.imul(w, 19349663) ^ Math.imul(e, 83492791) ^ (face * 7919 + t)) & (size - 1);
    key[i] = k;
    while (slot[h] >= 0 && key[slot[h]] !== k) h = (h + 1) & (size - 1);
    if (slot[h] < 0) slot[h] = i;
    rep[i] = slot[h];
  }
  const out = new Uint32Array(idx.length);
  let m = 0;
  for (let i = 0; i < idx.length; i += 3) { const a = rep[idx[i]], b = rep[idx[i + 1]], c = rep[idx[i + 2]]; if (a !== b && b !== c && a !== c) { out[m++] = a; out[m++] = b; out[m++] = c; } }
  return out.subarray(0, m);
}

// Pack four detail levels into one index buffer
export function withLods(d: any, unit: number) {
  const a = d.idx as Uint32Array, tag = d.surf as Uint8Array | undefined, b = coarser(d.pos, d.nor, a, 0.011 * unit, tag), c = coarser(d.pos, d.nor, a, 0.025 * unit, tag), e = coarser(d.pos, d.nor, a, 0.055 * unit, tag), parts = [a, b, c, e], all = new Uint32Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) { all.set(p, o); o += p.length; }
  d.idx = all; d.lod = parts.map((p) => p.length);
}
