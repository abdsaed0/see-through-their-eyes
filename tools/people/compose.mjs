// Cutting, joining, refitting and smoothing of neutral characters
import { BI, BONES, PARENT, finish, normals } from './model.mjs';
const NB = BONES.length;
export function pick(m, keep) {
  const map = new Map(), o = { ...m, pos: [], nor: [], uv: [], si: [], sw: [], idx: [], tri: [], morph: m.morphs.map(() => []) };
  for (let t = 0; t < m.tri.length; t++) {
    const v = [m.idx[t * 3], m.idx[t * 3 + 1], m.idx[t * 3 + 2]]; if (!keep(v, m.parts[m.tri[t]], m)) continue;
    for (const i of v) { if (!map.has(i)) { map.set(i, map.size); for (let k = 0; k < 3; k++) { o.pos.push(m.pos[i * 3 + k]); o.nor.push(m.nor[i * 3 + k]); } o.uv.push(m.uv[i * 2], m.uv[i * 2 + 1]); for (let k = 0; k < 4; k++) { o.si.push(m.si[i * 4 + k]); o.sw.push(m.sw[i * 4 + k]); } m.morph.forEach((d, q) => o.morph[q].push(d[i * 3], d[i * 3 + 1], d[i * 3 + 2])); } o.idx.push(map.get(i)); }
    o.tri.push(m.tri[t]);
  }
  return finish(o);
}
export function join(name, at, list) {
  const morphs = list.reduce((a, m) => (m.morphs.length > a.length ? m.morphs : a), []), o = { name, at, parts: [], morphs, pos: [], nor: [], uv: [], si: [], sw: [], idx: [], tri: [], morph: morphs.map(() => []) };
  const put = (a, b) => { for (const x of b) a.push(x); };
  for (const m of list) {
    const base = o.pos.length / 3, n = m.pos.length / 3, used = [...new Set(m.tri)], pm = new Map(used.map((p) => [p, o.parts.push(m.parts[p]) - 1]));
    put(o.pos, m.pos); put(o.nor, m.nor); put(o.uv, m.uv); put(o.si, m.si); put(o.sw, m.sw); for (const i of m.idx) o.idx.push(i + base); for (const t of m.tri) o.tri.push(pm.get(t));
    morphs.forEach((k, q) => { const s = m.morphs.indexOf(k); put(o.morph[q], s < 0 ? new Float32Array(n * 3) : m.morph[s]); });
  }
  return finish(o);
}
// Moves every joint to a new place and scales each limb about it
export function refit(m, at, scale = () => [1, 1, 1]) {
  const S = BONES.map(([n]) => scale(n)), P = m.pos, N = P.length / 3, out = new Float32Array(P.length);
  for (let i = 0; i < N; i++) for (let k = 0; k < 4; k++) { const w = m.sw[i * 4 + k], b = m.si[i * 4 + k]; if (w) for (let c = 0; c < 3; c++) out[i * 3 + c] += w * (at[b][c] + S[b][c] * (P[i * 3 + c] - m.at[b][c])); }
  m.pos = out; m.morph.forEach((d) => { for (let i = 0; i < N; i++) for (let c = 0; c < 3; c++) { let s = 0; for (let k = 0; k < 4; k++) s += m.sw[i * 4 + k] * S[m.si[i * 4 + k]][c]; d[i * 3 + c] *= s; } });
  m.at = at.map((a) => [...a]); return m;
}
// New joint positions from per-bone length factors
export function resize(at, len, root = 1) {
  const o = []; BONES.forEach(([n], i) => { const p = PARENT[i]; if (p < 0) { o[i] = [at[i][0] * root, at[i][1] * root, at[i][2] * root]; return; } const f = len(n); o[i] = [0, 1, 2].map((c) => o[p][c] + (at[i][c] - at[p][c]) * (Array.isArray(f) ? f[c] : f)); }); return o;
}
export const weight = (m, i, re) => { let s = 0; for (let k = 0; k < 4; k++) if (re.test(BONES[m.si[i * 4 + k]][0])) s += m.sw[i * 4 + k]; return s; };
// Curved split of each triangle into four, so outlines are round
export function round(m, which = () => true, amount = 1) {
  const n0 = normals(m.pos, m.idx), P = m.pos, o = { ...m, pos: [...P], nor: [...m.nor], uv: [...m.uv], si: [...m.si], sw: [...m.sw], idx: [], tri: [], morph: m.morph.map((d) => [...d]) }, E = new Map(), n = P.length / 3;
  const near = new Map(), key = (i) => `${Math.round(P[i * 3] * 200)},${Math.round(P[i * 3 + 1] * 200)},${Math.round(P[i * 3 + 2] * 200)}`, id = Array.from({ length: n }, (_, i) => key(i));
  const split = new Set(), ek = (a, b) => (id[a] < id[b] ? id[a] + '|' + id[b] : id[b] + '|' + id[a]);
  const on = [...m.tri].map((p, t) => which([m.idx[t * 3], m.idx[t * 3 + 1], m.idx[t * 3 + 2]], m.parts[p], m));
  on.forEach((x, t) => { if (x) for (let k = 0; k < 3; k++) split.add(ek(m.idx[t * 3 + k], m.idx[t * 3 + ((k + 1) % 3)])); });
  const mid = (a, b) => {
    const q = a * n + b, r = b * n + a; if (E.has(q)) return E.get(q); if (E.has(r)) return E.get(r);
    const k = o.pos.length / 3, d = [0, 1, 2].map((c) => P[b * 3 + c] - P[a * 3 + c]), wa = d.reduce((s, x, c) => s + x * n0[a * 3 + c], 0), wb = -d.reduce((s, x, c) => s + x * n0[b * 3 + c], 0);
    for (let c = 0; c < 3; c++) o.pos.push((P[a * 3 + c] + P[b * 3 + c]) / 2 - (amount * (wa * n0[a * 3 + c] + wb * n0[b * 3 + c])) / 8);
    const nn = [0, 1, 2].map((c) => m.nor[a * 3 + c] + m.nor[b * 3 + c]), l = Math.hypot(...nn) || 1; o.nor.push(...nn.map((x) => x / l)); o.uv.push((m.uv[a * 2] + m.uv[b * 2]) / 2, (m.uv[a * 2 + 1] + m.uv[b * 2 + 1]) / 2);
    const W = new Map(); for (const i of [a, b]) for (let c = 0; c < 4; c++) if (m.sw[i * 4 + c]) W.set(m.si[i * 4 + c], (W.get(m.si[i * 4 + c]) ?? 0) + m.sw[i * 4 + c] / 2); const e = [...W].sort((x, y) => y[1] - x[1]).slice(0, 4), t = e.reduce((s, x) => s + x[1], 0) || 1; for (let c = 0; c < 4; c++) { o.si.push(e[c]?.[0] ?? 0); o.sw.push(e[c] ? e[c][1] / t : 0); }
    m.morph.forEach((M, z) => { for (let c = 0; c < 3; c++) o.morph[z].push((M[a * 3 + c] + M[b * 3 + c]) / 2); });
    E.set(q, k); return k;
  };
  for (let t = 0; t < m.tri.length; t++) {
    const [a, b, c] = [m.idx[t * 3], m.idx[t * 3 + 1], m.idx[t * 3 + 2]], s = [split.has(ek(a, b)), split.has(ek(b, c)), split.has(ek(c, a))], put = (...x) => { o.idx.push(...x); o.tri.push(m.tri[t]); };
    const [x, y, z] = [s[0] && mid(a, b), s[1] && mid(b, c), s[2] && mid(c, a)], cnt = s.filter(Boolean).length;
    if (cnt === 3) { put(a, x, z); put(x, b, y); put(z, y, c); put(x, y, z); } else if (cnt === 0) put(a, b, c);
    else { const ring = [a, ...(s[0] ? [x] : []), b, ...(s[1] ? [y] : []), c, ...(s[2] ? [z] : [])], st = s[0] ? 1 : s[1] ? ring.indexOf(y) : ring.indexOf(z); for (let k = 1; k + 1 < ring.length; k++) put(ring[st], ring[(st + k) % ring.length], ring[(st + k + 1) % ring.length]); }
  }
  void near; return finish(o);
}
// Smooth pushes around named points: [point, radius, move]
export function push(m, list, which = () => true) {
  const N = m.pos.length / 3; for (let i = 0; i < N; i++) { if (!which(i, m)) continue; const p = [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]], d = [0, 0, 0]; for (const [c, r, v] of list) { const R = Array.isArray(r) ? r : [r, r, r], q = Math.hypot(...p.map((x, k) => (x - c[k]) / R[k])); if (q < 1) { const w = (1 - q * q) ** 2; for (let k = 0; k < 3; k++) d[k] += v[k] * w; } } for (let k = 0; k < 3; k++) m.pos[i * 3 + k] += d[k]; }
  return m;
}
// Shade under chins, collars and hems, felt out with short rays against the model itself
export function shadeAO(m, reach = 14, rays = 20) {
  const P = m.pos, nor = m.nor, N = P.length / 3, C = 2.5, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
  for (let i = 0; i < P.length; i++) { const c = i % 3; if (P[i] < lo[c]) lo[c] = P[i]; if (P[i] > hi[c]) hi[c] = P[i]; }
  const D = lo.map((x, c) => Math.floor((hi[c] - x) / C) + 1), size = D[0] * D[1] * D[2], count = new Uint32Array(size + 1), T = m.idx.length / 3, solid = m.parts.map((p) => !/opacity|lash|fringe/.test(p.kind));
  const cells = (t, f) => { const a = [0, 1, 2].map((c) => { const q = [P[m.idx[t * 3] * 3 + c], P[m.idx[t * 3 + 1] * 3 + c], P[m.idx[t * 3 + 2] * 3 + c]]; return [Math.floor((Math.min(...q) - lo[c]) / C), Math.floor((Math.max(...q) - lo[c]) / C)]; }); for (let x = a[0][0]; x <= a[0][1]; x++) for (let y = a[1][0]; y <= a[1][1]; y++) for (let z = a[2][0]; z <= a[2][1]; z++) f((z * D[1] + y) * D[0] + x); };
  for (let t = 0; t < T; t++) if (solid[m.tri[t]]) cells(t, (q) => count[q + 1]++);
  for (let i = 0; i < size; i++) count[i + 1] += count[i];
  const list = new Uint32Array(count[size]), fill = count.slice(); for (let t = 0; t < T; t++) if (solid[m.tri[t]]) cells(t, (q) => { list[fill[q]++] = t; });
  const seen = new Int32Array(T).fill(-1); let ray = 0;
  const hit = (ox, oy, oz, dx, dy, dz) => {
    ray++; let last = -1;
    for (let s = 0; s < reach; s += C * 0.6) {
      const x = Math.floor((ox + dx * s - lo[0]) / C), y = Math.floor((oy + dy * s - lo[1]) / C), z = Math.floor((oz + dz * s - lo[2]) / C);
      if (x < 0 || y < 0 || z < 0 || x >= D[0] || y >= D[1] || z >= D[2]) continue;
      const q = (z * D[1] + y) * D[0] + x; if (q === last) continue; last = q;
      for (let e = count[q]; e < count[q + 1]; e++) {
        const t = list[e]; if (seen[t] === ray) continue; seen[t] = ray;
        const a = m.idx[t * 3] * 3, b = m.idx[t * 3 + 1] * 3, c = m.idx[t * 3 + 2] * 3, ax = P[a], ay = P[a + 1], az = P[a + 2], e1x = P[b] - ax, e1y = P[b + 1] - ay, e1z = P[b + 2] - az, e2x = P[c] - ax, e2y = P[c + 1] - ay, e2z = P[c + 2] - az;
        const hx = dy * e2z - dz * e2y, hy = dz * e2x - dx * e2z, hz = dx * e2y - dy * e2x, det = e1x * hx + e1y * hy + e1z * hz; if (det > -1e-9 && det < 1e-9) continue;
        const sx = ox - ax, sy = oy - ay, sz = oz - az, u = (sx * hx + sy * hy + sz * hz) / det; if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, w = (dx * qx + dy * qy + dz * qz) / det; if (w < 0 || u + w > 1) continue;
        const r = (e2x * qx + e2y * qy + e2z * qz) / det; if (r > 0.05 && r < reach) return r;
      }
    }
    return 0;
  };
  const dirs = Array.from({ length: rays }, (_, i) => { const z = 1 - (i + 0.5) / rays, r = Math.sqrt(1 - z * z), a = i * 2.39996; return [r * Math.cos(a), r * Math.sin(a), z]; }), out = new Uint8Array(N), memo = new Map(), tw = dirs.reduce((s, d) => s + d[2], 0);
  for (let i = 0; i < N; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], a = nor[i * 3], b = nor[i * 3 + 1], c = nor[i * 3 + 2], key = ((Math.round(x * 2) + 400) * 1000 + Math.round(y * 2)) * 1000 + Math.round(z * 2) + 400 + (Math.round(a * 1.5 + 2) * 16 + Math.round(b * 1.5 + 2) * 4 + Math.round(c * 1.5 + 2)) / 100;
    let v = memo.get(key);
    if (v === undefined) {
      let ux = c, uy = 0, uz = -a; if (Math.abs(b) > 0.9) { ux = 0; uy = -c; uz = b; } const l = Math.hypot(ux, uy, uz) || 1; ux /= l; uy /= l; uz /= l; const wx = b * uz - c * uy, wy = c * ux - a * uz, wz = a * uy - b * ux;
      let s = 0; for (const d of dirs) { const r = hit(x + a * 0.25, y + b * 0.25, z + c * 0.25, ux * d[0] + wx * d[1] + a * d[2], uy * d[0] + wy * d[1] + b * d[2], uz * d[0] + wz * d[1] + c * d[2]); s += d[2] * (r ? (r / reach) ** 0.8 : 1); }
      v = Math.round(255 * Math.min(1, 0.12 + (0.93 * s) / tw)); memo.set(key, v);
    }
    out[i] = v;
  }
  return out;
}
export { BI, NB };
