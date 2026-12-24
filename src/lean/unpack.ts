// Reads a pack (see gen/pack.ts) list by list, straight into its small form
interface Field { k: string; t: string; n: number; s: number; d: number; b: number; lo?: number[]; sc?: number[] }
const TYPES: Record<string, any> = { Float32: Float32Array, Uint32: Uint32Array, Uint16: Uint16Array, Int16: Int16Array, Uint8: Uint8Array };

// Numbers are worked through in blocks. 3072 splits evenly into twos, threes and fours
const BLOCK = 3072, raw = new Uint32Array(BLOCK);
function whole(p: Uint8Array, from: number, n: number, m: number, b: number, d: number, mask: number, old: Uint32Array, h: number) {
  for (let i = 0; i < m; i++) raw[i] = p[from + i];
  for (let k = 1; k < b; k++) for (let i = 0, at = k * n + from, sh = k * 8; i < m; i++) raw[i] |= p[at + i] << sh;
  if (d) for (let i = 0; i < m; i++) { const x = raw[i], y = ((x >>> 1) ^ -(x & 1)) + old[h] & mask; raw[i] = y; old[h] = raw[i]; if (++h === d) h = 0; }
  return h;
}
function scale(o: Float32Array, from: number, m: number, s: number, lo: number[], sc: number[]) { for (let c = 0; c < s; c++) { const L = lo[c], S = sc[c]; for (let i = c; i < m; i += s) o[from + i] = L + raw[i] * S; } }
function turn(o: Int8Array | Int16Array, top: number, from: number, m: number, lo: number[], sc: number[]) { for (let c = 0; c < 3; c++) { const L = lo[c], S = sc[c]; for (let i = c, to = (from / 3) * 4 + c; i < m; i += 3, to += 4) o[to] = Math.round((L + raw[i] * S) * top); } }

export async function unpack(file: Blob) {
  const l = new DataView(await file.slice(0, 4).arrayBuffer()).getUint32(0, true), { info, fields } = JSON.parse(await file.slice(4, 4 + l).text()) as { info: any; fields: Field[] };
  const r = file.slice(4 + l).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader(), a: Record<string, any> = {}, points: Record<string, number> = {};
  for (const { k, n } of fields) if (k.endsWith('pos')) points[k.slice(0, -3)] = n / 3;
  let p = new Uint8Array(0), rest = new Uint8Array(0);
  const fill = async (n: number) => { if (p.length < n) p = new Uint8Array(n); for (let at = 0; at < n; ) { if (!rest.length) { const { value, done } = await r.read(); if (done) throw new Error('A pack ends too early'); rest = value as Uint8Array<ArrayBuffer>; } const m = Math.min(rest.length, n - at); p.set(rest.subarray(0, m), at); rest = rest.subarray(m); at += m; } };
  for (const f of fields) {
    const { k, t, n, d, b } = f; await fill(n * b);
    // Walls do not sway
    if (/^(chunks|ground)\..*sway$/.test(k)) continue;
    const mask = b === 4 ? 0xffffffff : 2 ** (b * 8) - 1, old = new Uint32Array(Math.max(1, d)), float = t === 'Float32', slope = float && /(^|\.)nor$/.test(k), lo = f.lo ?? [], sc = f.sc ?? [];
    // Directions fit in a byte, on houses and things in two: worn paint follows them exactly
    const fine = slope && /^(?!ground)\w+\./.test(k), o = slope ? new (fine ? Int16Array : Int8Array)((n / 3) * 4) : t === 'Uint32' && /idx$/.test(k) && points[k.slice(0, -3)] < 65535 ? new Uint16Array(n) : new TYPES[t](n);
    for (let from = 0, hold = 0; from < n; from += BLOCK) {
      const m = Math.min(BLOCK, n - from); hold = whole(p, from, n, m, b, d, mask, old, hold);
      if (slope) turn(o, fine ? 32767 : 127, from, m, lo, sc); else if (float) scale(o, from, m, f.s, lo, sc); else o.set(m < BLOCK ? raw.subarray(0, m) : raw, from);
    }
    a[k] = o;
  }
  return { info, a };
}
