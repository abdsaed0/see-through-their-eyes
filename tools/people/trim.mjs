// Yarn fringe, woven border, ribbed cuffs and slim old hands
import { execFileSync } from 'child_process';
import { BI, finish } from './model.mjs';
import { weight } from './compose.mjs';
const sub = (a, b) => a.map((x, k) => x - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(...a), unit = (a) => { const l = len(a) || 1; return a.map((x) => x / l); }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], add = (a, b, k = 1) => a.map((x, i) => x + b[i] * k);
let seed = 11; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const blank = (at, kind) => ({ name: kind, at, morphs: [], morph: [], parts: [{ kind }], pos: [], nor: [], uv: [], si: [], sw: [], idx: [], tri: [] });
const top4 = (list) => { const m = new Map(); for (const [b, w] of list) m.set(b, (m.get(b) ?? 0) + w); const e = [...m].filter((x) => x[1] > 1e-4).sort((a, b) => b[1] - a[1]).slice(0, 4), s = e.reduce((t, x) => t + x[1], 0) || 1; while (e.length < 4) e.push([0, 0]); return [e.map((x) => x[0]), e.map((x) => x[1] / s)]; };
// The photographed fringe strip tells where the border runs; real strands are spun along it
export function yarn(m) {
  const n = m.pos.length / 3, id = Array.from({ length: n }, (_, i) => i), find = (i) => { while (id[i] !== i) i = id[i] = id[id[i]]; return i; }, T = m.tri.length, band = blank(m.at, 'band'), str = blank(m.at, 'yarn'), sway = []; str.morphs = ['sway']; str.morph = [sway];
  const near = new Map(); for (let i = 0; i < n; i++) { const k = [0, 1, 2].map((c) => Math.round(m.pos[i * 3 + c] * 50)).join() + (m.uv[i * 2 + 1] > 0.57 ? 'a' : 'b') + Math.round(m.uv[i * 2] * 100); if (near.has(k)) id[find(i)] = find(near.get(k)); else near.set(k, i); }
  for (let t = 0; t < T; t++) { const a = find(m.idx[t * 3]); for (let k = 1; k < 3; k++) id[find(m.idx[t * 3 + k])] = a; }
  const groups = new Map(); for (let t = 0; t < T; t++) { const g = find(m.idx[t * 3]); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(t); }
  let count = 0;
  for (const g of groups.values()) {
    const U = g.flatMap((t) => [0, 1, 2].map((k) => m.uv[m.idx[t * 3 + k] * 2])), Vv = g.flatMap((t) => [0, 1, 2].map((k) => m.uv[m.idx[t * 3 + k] * 2 + 1])), u0 = Math.min(...U), u1 = Math.max(...U), v0 = Math.max(...Vv), v1 = Math.min(...Vv); if (v0 - v1 < 0.2) continue;
    const at = (u, v) => { for (const t of g) { const [a, b, c] = [0, 1, 2].map((k) => m.idx[t * 3 + k]), A = [m.uv[a * 2], m.uv[a * 2 + 1]], B = [m.uv[b * 2] - A[0], m.uv[b * 2 + 1] - A[1]], C = [m.uv[c * 2] - A[0], m.uv[c * 2 + 1] - A[1]], d = B[0] * C[1] - B[1] * C[0]; if (Math.abs(d) < 1e-9) continue; const x = u - A[0], y = v - A[1], s = (x * C[1] - y * C[0]) / d, r = (B[0] * y - B[1] * x) / d; if (s < -0.002 || r < -0.002 || s + r > 1.002) continue; const w = [1 - s - r, s, r], I = [a, b, c]; return { p: [0, 1, 2].map((k) => I.reduce((q, i, j) => q + m.pos[i * 3 + k] * w[j], 0)), n: unit([0, 1, 2].map((k) => I.reduce((q, i, j) => q + m.nor[i * 3 + k] * w[j], 0))), W: top4(I.flatMap((i, j) => [0, 1, 2, 3].map((k) => [m.si[i * 4 + k], m.sw[i * 4 + k] * w[j]]))) }; } return null; };
    const VT = (f) => v0 - 0.003 + (v1 - v0 + 0.006) * f, put = (o, p, nn, W, u, v) => { o.pos.push(...p); o.nor.push(...nn); o.uv.push(u, v); o.si.push(...W[0]); o.sw.push(...W[1]); return o.pos.length / 3 - 1; };
    // Width of one strip step in centimetres
    const probe = []; for (let i = 0; i <= 40; i++) probe.push(at(u0 + (u1 - u0) * (0.002 + 0.996 * i / 40), VT(0.2))?.p); let cm = 0; for (let i = 1; i < probe.length; i++) if (probe[i] && probe[i - 1]) cm += len(sub(probe[i], probe[i - 1]));
    const cols = Math.max(4, Math.round(cm / 1.1)), rows = 3, edge = 0.27, grid = [];
    for (let i = 0; i <= cols; i++) { const u = u0 + (u1 - u0) * (0.002 + 0.996 * i / cols), c = []; for (let j = 0; j <= rows; j++) { const q = at(u, VT((j / rows) * edge)); c.push(q ? put(band, q.p, q.n, q.W, (cm * i) / cols / 22, (j / rows) * 0.2) : -1); } grid.push(c); }
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const [a, b, c, d] = [grid[i][j], grid[i][j + 1], grid[i + 1][j], grid[i + 1][j + 1]]; if (Math.min(a, b, c, d) < 0) continue; band.idx.push(a, b, c, c, b, d); band.tri.push(0, 0); }
    const N = Math.round(cm / 0.72), S = 6, K = 5; for (let i = 0; i < N; i++) {
      const u = u0 + (u1 - u0) * (0.004 + 0.992 * (i + 0.5 + 0.3 * (rnd() - 0.5)) / N), end = 0.92 + 0.08 * rnd() - 0.05, drift = (rnd() - 0.5) * 0.012, ring = []; const pts = Array.from({ length: S + 1 }, (_, j) => { const f = edge - 0.02 + (end - edge + 0.02) * (j / S); return at(Math.min(u1 - 0.002, Math.max(u0 + 0.002, u + drift * (j / S) ** 2)), VT(f)); }); if (pts.some((q) => !q)) continue; count++;
      pts.forEach((q, j) => { const d = unit(sub(pts[Math.min(S, j + 1)].p, pts[Math.max(0, j - 1)].p)), x = unit(cross(d, q.n)), y = cross(x, d), R = (j === 0 ? 0.26 : j === S ? 0.1 : 0.2 + 0.035 * Math.sin(j * 2.1 + i)) , o = add(q.p, q.n, 0.12 * Math.sin(i * 1.9 + j) ); ring.push(Array.from({ length: K }, (_, k) => { const a = (k / K) * 6.2832 + j * 0.5, nn = add(x.map((v) => v * Math.cos(a)), y, Math.sin(a)); const rl = Math.hypot(o[0], o[2] + 4) || 1, w = (j / S) ** 2, rx = o[0] / rl, rz = (o[2] + 4) / rl; sway.push(-rz * 1.5 * w + rx * 0.3 * w, 0.12 * w, rx * 1.5 * w + rz * 0.3 * w); return put(str, add(o, nn, R), nn, q.W, k / K, j * 0.9 + i * 0.13); })); });
      for (let j = 0; j < S; j++) for (let k = 0; k < K; k++) { const a = ring[j][k], b = ring[j][(k + 1) % K], c = ring[j + 1][k], d = ring[j + 1][(k + 1) % K]; str.idx.push(a, c, b, b, c, d); str.tri.push(0, 0); }
    }
  }
  console.log('strands', count); return [finish(band), finish(str)];
}
// Finger shafts narrower than their knuckles, a narrow palm
export function slim(m, at) {
  for (const s of ['L', 'R']) {
    const J = (n) => at[BI[n + s]], F = unit(sub(J('f21'), J('hand'))), X = unit(sub(J('f11'), J('f41'))), side = unit(sub(X, F.map((x) => x * dot(X, F))));
    for (let i = 0; i < m.pos.length / 3; i++) {
      if (!(m.si[i * 4] >= 0) || weight(m, i, new RegExp(`^(hand|f\\d+)${s}$`)) < 0.4) continue; let p = [0, 1, 2].map((k) => m.pos[i * 3 + k]); const q = p.slice(), d = [0, 0, 0]; let W = 0;
      for (let k = 0; k < 4; k++) { const w = m.sw[i * 4 + k], b = m.si[i * 4 + k]; if (!w) continue; const nm = Object.keys(BI)[b], f = nm.match(/^f(\d)(\d)/); W += w;
        if (f) { const A = J(`f${f[1]}${f[2]}`), B = f[2] < 3 ? J(`f${f[1]}${+f[2] + 1}`) : add(A, sub(A, J(`f${f[1]}2`)), 0.95), a = sub(B, A), L = len(a), e = a.map((x) => x / L), t = Math.min(1, Math.max(0, dot(sub(q, A), e) / L)), kn = f[2] === '3' ? 1 - t : Math.abs(t - 0.5) * 2, r = 0.8 + 0.15 * kn * kn, c = add(A, e, t * L); const v = sub(q, c), ax = dot(v, e), rad = sub(v, e.map((x) => x * ax)); for (let c2 = 0; c2 < 3; c2++) d[c2] += w * rad[c2] * (r - 1); }
        else if (/^hand/.test(nm)) { const v = sub(q, J('hand')), a = dot(v, side); for (let c2 = 0; c2 < 3; c2++) d[c2] += w * side[c2] * a * -0.1; } }
      for (let k = 0; k < 3; k++) m.pos[i * 3 + k] = p[k] + d[k] / (W || 1);
    }
  }
  return m;
}
// The part of the wrist that hides in the cuff follows the skin below it
export function wrists(m, at) {
  for (const s of ['L', 'R']) {
    const A = at[BI['fore' + s]], B = at[BI['hand' + s]], u = unit(sub(B, A)), L = len(sub(B, A)), x = unit(cross(u, [0, 0, 1])), y = cross(u, x), low = [];
    const cyl = (i) => { const p = sub([0, 1, 2].map((k) => m.pos[i * 3 + k]), A), t = dot(p, u); return [t - L, Math.hypot(dot(p, x), dot(p, y)), Math.atan2(dot(p, y), dot(p, x))]; }, row = (i) => (1 - m.uv[i * 2 + 1]) * 2048, mine = (i) => weight(m, i, new RegExp('^(fore|hand)' + s + '$')) > 0.5;
    for (let i = 0; i < m.pos.length / 3; i++) if (mine(i) && row(i) > 1782) { const c = cyl(i); if (c[0] < 2.2) low.push(c); }
    const rad = (a) => { let W = 0, r = 0; for (const v of low) { const d = Math.atan2(Math.sin(v[2] - a), Math.cos(v[2] - a)), w = Math.exp(-(d * d) / 0.12) * Math.exp(-Math.max(0, v[0] + 0.5) * 0.8); W += w; r += w * v[1]; } return W ? r / W : 2; };
    for (let i = 0; i < m.pos.length / 3; i++) if (mine(i) && row(i) <= 1782) { const [t, r, a] = cyl(i), k = Math.min(r, rad(a) * 0.97) / (r || 1), c = add(A, u, t + L); for (let q = 0; q < 3; q++) m.pos[i * 3 + q] = c[q] + (m.pos[i * 3 + q] - c[q]) * k; }
  }
  return m;
}
// How far down the forearm a point lies, from the wrist
export const along = (m, at, i, s) => { const A = at[BI['fore' + s]], B = at[BI['hand' + s]]; return dot(sub([0, 1, 2].map((k) => m.pos[i * 3 + k]), A), unit(sub(B, A))) - len(sub(B, A)); };
// Ribbed knit cuff that follows the shape of the wrist and tucks over the sleeve
export function cuffs(at, hand, sleeve) {
  const o = blank(at, 'cuff'), K = 72, rows = 10;
  for (const s of ['L', 'R']) {
    const A = at[BI['fore' + s]], B = at[BI['hand' + s]], u = unit(sub(B, A)), L = len(sub(B, A)), x = unit(cross(u, [0, 0, 1])), y = cross(u, x), cyl = (m, i) => { const p = sub([0, 1, 2].map((k) => m.pos[i * 3 + k]), A), t = dot(p, u); return [t - L, Math.hypot(dot(p, x), dot(p, y)), Math.atan2(dot(p, y), dot(p, x))]; };
    const reach = (m, re, t0, t1) => { const V = []; for (let i = 0; i < m.pos.length / 3; i++) if (weight(m, i, re) > 0.5) { const c = cyl(m, i); if (c[0] > t0 && c[0] < t1) V.push(c); } return (a) => { let r = 0; for (const v of V) { const d = Math.atan2(Math.sin(v[2] - a), Math.cos(v[2] - a)); r = Math.max(r, v[1] * Math.cos(Math.min(1.5, Math.abs(d)))); } return r; }; };
    const wrist = reach(hand, new RegExp(`^(fore|hand)${s}`), -2.5, 1.2), arm = reach(sleeve, new RegExp(`^(fore|hand)${s}`), -7.5, -4.5), base = o.pos.length / 3, sm = (f) => { const v = Array.from({ length: K }, (_, k) => f((k / K) * 6.2832)); for (let q = 0; q < 6; q++) v.splice(0, K, ...v.map((z, k) => (v[(k + K - 1) % K] + 2 * z + v[(k + 1) % K]) / 4)); return v; }, skin = Array.from({ length: hand.pos.length / 3 }, (_, i) => i).filter((i) => weight(hand, i, new RegExp(`^(fore|hand)${s}`)) > 0.5), rw = sm(wrist), ra = sm(arm), T = [-6.15, -6.3, -6.0, -4.8, -3.6, -2.4, -1.2, 0, 0.9, 1.5, 1.35];
    console.log('cuff', s, 'wrist', Math.min(...rw).toFixed(1), Math.max(...rw).toFixed(1), 'sleeve', Math.min(...ra).toFixed(1), Math.max(...ra).toFixed(1));
    for (let j = 0; j <= rows; j++) for (let k = 0; k <= K; k++) { const a = (k / K) * 6.2832, q = k % K, f = Math.min(1, Math.max(0, (T[j] + 5.6) / 4.2)), g = f * f * (3 - 2 * f), rib = 0.075 * Math.cos(a * 18), R = (ra[q] + 0.16) * (1 - g) + (rw[q] + 0.3) * g + (j === rows ? -0.3 : rib) + (j === 0 ? -0.5 : j < 3 ? 0.1 : 0) + 0.07 * Math.sin(T[j] * 1.3 + a * 2), p = add(add(A, u, L + T[j]), add(x.map((v) => v * Math.cos(a)), y, Math.sin(a)), R); o.pos.push(...p); o.nor.push(...unit(add(x.map((v) => v * Math.cos(a)), y, Math.sin(a)))); o.uv.push((k / K) * 1.2, T[j] / 16); // The knit moves exactly as the skin beneath it
      const nb = []; for (const i of skin) { if (Math.abs(hand.pos[i * 3] - p[0]) > 3 || Math.abs(hand.pos[i * 3 + 1] - p[1]) > 3 || Math.abs(hand.pos[i * 3 + 2] - p[2]) > 3) continue; const e = Math.hypot(hand.pos[i * 3] - p[0], hand.pos[i * 3 + 1] - p[1], hand.pos[i * 3 + 2] - p[2]); nb.push([1 / (0.05 + e ** 4), i]); } nb.sort((a, b) => b[0] - a[0]); const near = nb.slice(0, 6), bl = near.length ? Math.min(1, Math.max(0, (T[j] + 4.5) / 1.5)) : 0, tot = near.reduce((t, x) => t + x[0], 0) || 1, [si, sw] = top4([[BI['fore' + s], 1 - bl], ...near.flatMap(([w, i]) => [0, 1, 2, 3].map((c) => [hand.si[i * 4 + c], (hand.sw[i * 4 + c] * w * bl) / tot]))]); o.si.push(...si); o.sw.push(...sw); }
    for (let j = 0; j < rows; j++) for (let k = 0; k < K; k++) { const a = base + j * (K + 1) + k, b = a + K + 1; o.idx.push(a, a + 1, b, b, a + 1, b + 1); o.tri.push(0, 0); }
  }
  return finish(o);
}
// Old skin cropped to the hands alone, toned like her face, with soft veins on the back
export const HB = { x0: 0, x1: 500, y0: 1690, w: 2048 };
export function handUV(m) { for (let i = 0; i < m.uv.length / 2; i++) { const px = m.uv[i * 2] * 2048, py = (1 - m.uv[i * 2 + 1]) * 2048, right = px > 1024; m.uv[i * 2] = (right ? px - 1548 : px) / 500; m.uv[i * 2 + 1] = 1 - ((py - 1690) / 358) * 0.5 - (right ? 0.5 : 0); } return m; }
export function handSkin(col, nor, out) {
  const N = 2048, rd = (f) => execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 }), C = rd(col), M = rd(nor), w = 1000, h = 1432, oc = Buffer.alloc(w * h * 3), on = Buffer.alloc(w * h * 3), H = new Float32Array(w * h);
  // Veins wander over the back of the hand, between the tendons
  const paint = (pts, r, a, y0, flip) => { for (let k = 0; k < pts.length - 1; k++) { const p = pts[Math.max(0, k - 1)], q = pts[k], e = pts[k + 1], z = pts[Math.min(pts.length - 1, k + 2)]; for (let t = 0; t < 1; t += 0.01) { const c = [0, 1].map((i) => 0.5 * (2 * q[i] + (e[i] - p[i]) * t + (2 * p[i] - 5 * q[i] + 4 * e[i] - z[i]) * t * t + (3 * q[i] - p[i] - 3 * e[i] + z[i]) * t ** 3)), X = (flip ? 500 - c[0] : c[0]) * 2, Y = c[1] * 2 + y0, R = Math.ceil(r * 3); for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const x = Math.round(X + i), y = Math.round(Y + j); if (x < 0 || y < 0 || x >= w || y >= h) continue; const v = a * Math.exp(-(i * i + j * j) / (r * r)); if (v > H[y * w + x]) H[y * w + x] = v; } } } };
  const V = [[[258, 92], [262, 120], [255, 145], [262, 172]], [[262, 120], [280, 140], [284, 168]], [[300, 88], [305, 118], [318, 140], [322, 170]], [[305, 118], [292, 138], [290, 160]], [[340, 92], [352, 118], [350, 146], [362, 166]], [[352, 118], [372, 132], [384, 150]], [[235, 100], [240, 130], [236, 150]]];
  for (const [y0, f] of [[0, false], [716, true]]) for (const l of V) paint(l, 5.2, 1, y0, f);
  for (let half = 0; half < 2; half++) for (let y = 0; y < 716; y++) for (let x = 0; x < w; x++) {
    const sx = (half ? 1548 : 0) + x / 2, s0 = 1690 + y / 2, sy = s0 < 1796 ? Math.min(1830, 1796 + (1796 - s0) * 0.4) : s0, i = Math.min(N - 2, sx | 0), j = Math.min(N - 2, sy | 0), f = sx - i, g = sy - j, b = (B, k) => { const o = (j * N + i) * 3 + k; return (B[o] * (1 - f) + B[o + 3] * f) * (1 - g) + (B[o + N * 3] * (1 - f) + B[o + N * 3 + 3] * f) * g; }, o = ((y + half * 716) * w + x) * 3, q = (y + half * 716) * w + x, v = H[q], c = [b(C, 0), b(C, 1), b(C, 2)], l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
    // Less pink, a little paler; blue-green under the thin skin
    const base = [l * 1.17, l * 0.965, l * 0.79], k = 0.62; for (let z = 0; z < 3; z++) oc[o + z] = Math.max(0, Math.min(255, (c[z] * (1 - k) + base[z] * k) * 0.97 * (1 - v * [0.13, 0.055, 0.03][z])));
    const e = (a) => H[Math.max(0, Math.min(w * h - 1, a))], dx = (e(q + 2) - e(q - 2)) * 26, dy = (e(q + w * 2) - e(q - w * 2)) * 26; on[o] = Math.max(0, Math.min(255, 128 + (b(M, 0) - 128) * 1.15 - dx)); on[o + 1] = Math.max(0, Math.min(255, 128 + (b(M, 1) - 128) * 1.15 + dy)); on[o + 2] = b(M, 2);
  }
  for (const [B, n, q] of [[oc, 'color', 88], [on, 'normal', 90]]) execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${w}x${h}`, '-i', '-', '-c:v', 'libwebp', '-quality', String(q), `${out}_${n}.webp`], { input: B });
}
