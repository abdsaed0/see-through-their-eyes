import { BI, BONES, finish, normals, rocketbox, settle } from './model.mjs';
import { join, pick, push, refit, resize, round, shadeAO, weight } from './compose.mjs';
import { mask } from './dress.mjs';
const R = '.tmp/assets/rbx/';
const tag = (m, k) => { m.parts = m.parts.map((p) => ({ ...p, kind: k })); return m; };
// Surface height of a body part seen from the front, for laying cloth over it
function front(m, x0, x1, y0, y1, nx, ny, minZ = -99) {
  const z = new Float32Array(nx * ny).fill(-99);
  for (let t = 0; t < m.idx.length; t += 3) {
    const v = [0, 1, 2].map((k) => m.idx[t + k] * 3), X = v.map((i) => ((m.pos[i] - x0) / (x1 - x0)) * (nx - 1)), Y = v.map((i) => ((m.pos[i + 1] - y0) / (y1 - y0)) * (ny - 1)), Z = v.map((i) => m.pos[i + 2]), d = (Y[1] - Y[2]) * (X[0] - X[2]) + (X[2] - X[1]) * (Y[0] - Y[2]); if (Math.abs(d) < 1e-6) continue;
    for (let j = Math.max(0, Math.ceil(Math.min(...Y))); j <= Math.min(ny - 1, Math.max(...Y)); j++) for (let i = Math.max(0, Math.ceil(Math.min(...X))); i <= Math.min(nx - 1, Math.max(...X)); i++) { const a = ((Y[1] - Y[2]) * (i - X[2]) + (X[2] - X[1]) * (j - Y[2])) / d, b = ((Y[2] - Y[0]) * (i - X[2]) + (X[0] - X[2]) * (j - Y[2])) / d, c = 1 - a - b; if (a < -0.01 || b < -0.01 || c < -0.01) continue; const q = a * Z[0] + b * Z[1] + c * Z[2]; if (q > minZ && q > z[j * nx + i]) z[j * nx + i] = q; }
  }
  return z;
}
// Bib apron that hangs from the chest, tied at the waist, with its own soft folds
export function apron(body, at) {
  const nx = 57, ny = 97, x0 = -21, x1 = 21, y0 = 46, y1 = 133, torso = pick(body, (v, _, m) => v.every((i) => weight(m, i, /^(arm|fore|hand|f\d)/) < 0.35)), z = front(torso, x0, x1, y0, y1, nx, ny, 0);
  const o = { name: 'apron', at, morphs: [], morph: [], parts: [{ kind: 'apron' }], pos: [], nor: [], uv: [], si: [], sw: [], idx: [], tri: [] }, W = (y) => (y > 108 ? 10.5 + (133 - y) * 0.09 + Math.max(0, 112 - y) ** 1.6 * 0.5 : 20.5), g = new Float32Array(nx * ny);
  // Cloth hangs straight: below the belly it never falls back to the legs
  for (let i = 0; i < nx; i++) { let hang = -99; for (let j = ny - 1; j >= 0; j--) { const q = z[j * nx + i], y = y0 + ((y1 - y0) * j) / (ny - 1); if (q > -50) hang = Math.max(q, y > 100 ? hang - 0.35 : hang - 0.05); g[j * nx + i] = hang; } let up = -99; for (let j = 0; j < ny; j++) { if (g[j * nx + i] > -50) up = g[j * nx + i]; else g[j * nx + i] = up; } }
  for (let p = 0; p < 14; p++) { const c = g.slice(); for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { let s = 0, n = 0; for (const [a, b] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) { const I = i + a, J = j + b; if (I >= 0 && J >= 0 && I < nx && J < ny && c[J * nx + I] > -50) { s += c[J * nx + I]; n++; } } if (n) g[j * nx + i] = Math.max(s / n, z[j * nx + i] - 0.2); } }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const y = y0 + ((y1 - y0) * j) / (ny - 1), u = (i / (nx - 1)) * 2 - 1, x = u * W(y), fi = Math.min(nx - 1.001, Math.max(0, ((x - x0) / (x1 - x0)) * (nx - 1))), a = fi | 0, zz = g[j * nx + a] * (1 - fi + a) + g[j * nx + a + 1] * (fi - a), low = Math.max(0, (98 - y) / 52), k = Math.sin(x * 0.62 + 1.1 * Math.sin(y * 0.06) + 0.6) * 0.5 + Math.sin(x * 0.31 - 0.7) * 0.6;
    const pinch = Math.exp(-(((y - 104) / 3.2) ** 2));
    o.pos.push(x, y + low * 0.6 * Math.sin(x * 0.4), zz + 0.75 + low * 1.15 * k + low * 1.2 - pinch * 0.35 + 0.22 * Math.sin(x * 0.9 + y * 0.35) * (1 - low) * Math.exp(-(((y - 112) / 9) ** 2))); o.nor.push(0, 0, 1); o.uv.push(x / 16, 1 - y / 16);
    const leg = low * 0.62, L = Math.min(1, Math.max(0, 0.5 + x / 14)), sum = {}; let tot = 0;
    // Above the waist the cloth copies the shirt right behind it, so it bends exactly as he does
    for (let k = 0; k < torso.pos.length / 3; k++) if (torso.pos[k * 3 + 2] > 0) { const d = ((torso.pos[k * 3] - x) ** 2 + (torso.pos[k * 3 + 1] - y) ** 2) / 14; if (d > 5) continue; const e = Math.exp(-d); for (let m = 0; m < 4; m++) { const b = torso.si[k * 4 + m]; if (/^(hips|spine|chest)/.test(BONES[b][0])) { sum[b] = (sum[b] ?? 0) + e * torso.sw[k * 4 + m]; tot += e * torso.sw[k * 4 + m]; } } }
    const top = Object.entries(sum).sort((a, b) => b[1] - a[1]).slice(0, leg > 0 ? 2 : 4), T = top.reduce((a, b) => a + b[1], 0); const l = tot ? top.map(([b, q]) => [+b, (q / T) * (1 - leg)]) : [[BI.hips, 1 - leg]]; if (leg > 0) l.push([BI.thighL, leg * L], [BI.thighR, leg * (1 - L)]); while (l.length < 4) l.push([0, 0]); for (const [b, q] of l) { o.si.push(b); o.sw.push(q); }
  }
  for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { const p = j * nx + i; o.idx.push(p, p + 1, p + nx, p + 1, p + nx + 1, p + nx); o.tri.push(0, 0); }
  // Neck strap and waist tie: flat ribbons just off the shirt
  const ribbon = (pts, wd) => { const b = o.pos.length / 3; pts.forEach(([p, side, w], i) => { for (const e of [-1, 1]) { o.pos.push(p[0] + side[0] * wd * e, p[1] + side[1] * wd * e, p[2] + side[2] * wd * e); o.nor.push(0, 0, 1); o.uv.push(e * 0.05, i * 0.12); for (let k = 0; k < 4; k++) { o.si.push(w[k]?.[0] ?? 0); o.sw.push(w[k]?.[1] ?? 0); } } if (i) { const q = b + i * 2; o.idx.push(q - 2, q - 1, q, q - 1, q + 1, q); o.tri.push(0, 0); } }); };
  const N = torso.pos.length / 3, out = (dx, dz, y, band) => { let r = 0; for (let i = 0; i < N; i++) if (Math.abs(torso.pos[i * 3 + 1] - y) < band) { const x = torso.pos[i * 3], q = torso.pos[i * 3 + 2]; const l = x * dx + q * dz, off = Math.abs(x * dz - q * dx); if (l > r && off < 4) r = l; } return r + 1.0; };
  ribbon(Array.from({ length: 41 }, (_, i) => { const a = 1.22 + (Math.PI * 2 - 2.44) * (i / 40), d = [Math.sin(a), Math.cos(a)], r = out(d[0], d[1], 104, 3.5); return [[d[0] * r, 104.5, d[1] * r], [0, 1, 0], [[BI.hips, 0.6], [BI.spine, 0.4]]]; }), 1.1);
  // Straps follow the widest reach of the shirt under them, smoothed, and move with it
  for (const s of [-1, 1]) { const n = 25, P = Array.from({ length: n }, (_, i) => { const t = i / (n - 1), y = 131 + 21 * Math.sin(t * 1.62), x = s * (9.6 - 2.4 * t); let q = -99, sum = {}, tot = 0; for (let k = 0; k < N; k++) { const d = Math.hypot(torso.pos[k * 3] - x, torso.pos[k * 3 + 1] - y); if (d > 4 || torso.pos[k * 3 + 2] < (t < 0.8 ? 2 : -99)) continue; q = Math.max(q, torso.pos[k * 3 + 2] - d * 0.12); const e = Math.exp(-d); for (let m = 0; m < 4; m++) { const b = torso.si[k * 4 + m]; sum[b] = (sum[b] ?? 0) + e * torso.sw[k * 4 + m]; tot += e * torso.sw[k * 4 + m]; } } const w = Object.entries(sum).sort((a, b) => b[1] - a[1]).slice(0, 4), T = w.reduce((a, b) => a + b[1], 0); void tot; return { x, y, z: q, w: w.map(([b, v]) => [+b, v / T]) }; });
    ribbon(P.map((p, i) => { let z = 0, W = 0; for (let j = -2; j <= 2; j++) { const q = P[Math.min(n - 1, Math.max(0, i + j))].z, k = 3 - Math.abs(j); if (q > -50) { z += q * k; W += k; } } return [[p.x, p.y, Math.max(z / W, p.z) + 1.15], [1, 0, 0], p.w]; }), 1.1); }
  const F = finish(o); F.under = (x, y, z) => { if (y < y0 + 4 || y > y1 - 2.5 || Math.abs(x) > W(y) - 2.2) return false; const i = Math.round(((x - x0) / (x1 - x0)) * (nx - 1)), j = Math.round(((y - y0) / (y1 - y0)) * (ny - 1)), q = g[j * nx + i]; return z > q - 9 && z > 0.5; };
  return F;
}
// Hand-woven straw hat, soft with age, worn low
function hat(head, at) {
  const e = at[BI.eyeL], band = e[1] + 5.4, o = { name: 'hat', at, morphs: [], morph: [], parts: [{ kind: 'hat' }], pos: [], nor: [], uv: [], si: [], sw: [], idx: [], tri: [] }; let X = 0, z0 = 99, z1 = -99;
  for (let i = 0; i < head.pos.length / 3; i++) if (Math.abs(head.pos[i * 3 + 1] - band) < 1.6) { X = Math.max(X, Math.abs(head.pos[i * 3])); z0 = Math.min(z0, head.pos[i * 3 + 2]); z1 = Math.max(z1, head.pos[i * 3 + 2]); }
  const cz = (z0 + z1) / 2, rx = X + 0.75, rz = (z1 - z0) / 2 + 0.75, N = 96, prof = [];
  // Outside from the crown to the brim edge, then back underneath
  for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI * 0.5; prof.push([Math.sin(a) ** 0.72 * 0.94, 0, 10.6 - 2.4 * (1 - Math.cos(a)) ** 2.0]); } for (let i = 1; i <= 7; i++) prof.push([0.94 + 0.07 * (i / 7), 0, 8.2 * (1 - i / 7)]); for (let i = 1; i <= 12; i++) prof.push([1.01, (i / 12) * 6.6, 0]); prof.push([1.01, 6.75, -0.28]); for (let i = 12; i >= 0; i--) prof.push([1.0, (i / 12) * 6.6, -0.55]); for (let i = 1; i <= 4; i++) prof.push([0.985, 0, -0.55 + i * 1.6]);
  let L = 0; prof.forEach(([k, br, h], j) => { if (j) { const p = prof[j - 1]; L += Math.hypot((k - p[0]) * 9.5 + br - p[1], h - p[2]); } for (let i = 0; i <= N; i++) {
    const a = (i / N) * Math.PI * 2, sx = Math.sin(a), cs = Math.cos(a), u = br / 6.6, dip = -2.3 * u * u * (0.35 + 0.65 * cs * cs) + 1.1 * u * u * sx * sx + 0.35 * u * Math.sin(a * 3 + 0.8) + 0.2 * u * Math.sin(a * 5 + 2.1), dent = h > 3 ? -1.7 * Math.exp(-((sx * k * 3.1) ** 2)) * Math.min(1, (h - 3) / 5) * (0.75 + 0.25 * cs) : 0, wob = 1 + 0.012 * Math.sin(a * 4 + h * 0.5) + 0.008 * Math.sin(a * 7 + br);
    o.pos.push(sx * (rx * k + br) * wob, band + h + dip + dent, cz + cs * (rz * k + br * 1.04) * wob); o.nor.push(0, 1, 0); o.uv.push(((i / N) * Math.round((br * 0.7 + 9.5 * Math.max(0.35, k)) * 0.42)) || 0, L / 15); o.si.push(BI.head, 0, 0, 0); o.sw.push(1, 0, 0, 0); if (i && j) { const q = j * (N + 1) + i; o.idx.push(q - N - 2, q - 1, q - N - 1, q - N - 1, q - 1, q); o.tri.push(0, 0); }
  } });
  // Dark cotton band
  const b0 = o.pos.length / 3; o.parts.push({ kind: 'hatband' }); for (let i = 0; i <= N; i++) for (const h of [0.25, 3.0]) { const a = (i / N) * Math.PI * 2; o.pos.push(Math.sin(a) * (rx * 1.024 - h * 0.05), band + h + 0.12 * Math.sin(a * 5), cz + Math.cos(a) * (rz * 1.024 - h * 0.05)); o.nor.push(Math.sin(a), 0, Math.cos(a)); o.uv.push((i / N) * 4, h / 15); o.si.push(BI.head, 0, 0, 0); o.sw.push(1, 0, 0, 0); if (i && h > 1) { const q = b0 + i * 2; o.idx.push(q - 2, q, q - 1, q - 1, q, q + 1); o.tri.push(1, 1); } }
  // Pushed back a little, so the sun reaches his eyes
  const t = -0.13, ly = band, c = Math.cos(t), S = Math.sin(t); for (let i = 0; i < o.pos.length; i += 3) { const y = o.pos[i + 1] - ly, z = o.pos[i + 2] - cz; o.pos[i + 1] = ly + y * c - z * S; o.pos[i + 2] = cz + y * S + z * c; }
  return finish(o);
}
const kinds = (g, src) => { const N = g.pos.length / 3, kind = new Uint8Array(N * 4), po = new Uint8Array(N), ao = shadeAO(g); g.idx.forEach((v, i) => { po[v] = g.tri[(i / 3) | 0]; }); for (let i = 0; i < N; i++) { const k = g.parts[po[i]].kind; kind[i * 4] = src ? src[i] : k === 'head' || k === 'hands' ? 255 : 0; kind[i * 4 + 1] = weight(g, i, /^eye/) > 0.5 ? 255 : 0; kind[i * 4 + 3] = ao[i]; } g.kind = kind; return g; };
// Skin found on short sleeves and bare legs by its colour
export function dressed(name, list, at, change, smooth = 1) {
  const src = []; list.forEach((m) => { const c = mask({ ...m }); for (let i = 0; i < c.kind.length; i += 4) src.push(c.kind[i]); });
  let g = join(name, at, list); g.morphs.push('skinmask'); const S = new Float32Array(g.pos.length); src.forEach((x, i) => (S[i * 3] = x)); g.morph.push(S);
  for (let k = 0; k < smooth; k++) g = round(g, (v, p, m) => !/^(apron|hat)/.test(p.kind)); if (change) change(g);
  const M = g.morph.pop(); g.morphs = g.morphs.filter((x) => x !== 'skinmask'); const own = g.nor; g.nor = normals(g.pos, g.idx); g.idx.forEach((v, i) => { if (/opacity|hair/.test(g.parts[g.tri[(i / 3) | 0]].kind)) for (let k = 0; k < 3; k++) g.nor[v * 3 + k] = own[v * 3 + k]; });
  return kinds(g, Float32Array.from({ length: g.pos.length / 3 }, (_, i) => M[i * 3]));
}
export function seller() {
  const a = settle(rocketbox(R + 'Male_Adult_05'), R + 'Male_Adult_05', { frownL: -0.75, frownR: -0.75, browL: -1, browR: -1, browUp: 0.42, outL: 0.1, outR: 0.1, wideL: 0.8, wideR: 0.8, blinkL: -0.1, blinkR: -0.1, smileL: 0.24, smileR: 0.24 }), b = rocketbox(R + 'Male_Adult_08'), head = tag(pick(a, (v, p) => p.kind === 'head'), 'head'), body = pick(b, (v, p) => p.kind === 'body');
  const ap = apron(body, a.at), hid = pick(body, (v, p, m) => !v.every((i) => ap.under(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]) && weight(m, i, /^(arm|fore|hand|f\d)/) < 0.3)); return dressed('seller', [head, hid, ap, hat(head, a.at)], a.at, (g) => refit(g, resize(a.at, () => 1, 0.96), () => [1, 0.97, 1.03]));
}
// Eight years old: shorter limbs, rounder cheeks, a head nearly as big as a grown-up's
export function boy(src = 'Male_Child_02') {
  const m = rocketbox(R + src), A = m.at, f = (re, v) => (n) => (re.test(n) ? v : null);
  const uvAt = (x, y) => { let b = 0, d = 9; for (let i = 0; i < m.uv.length / 2; i++) { const q = Math.hypot(m.uv[i * 2] - x, m.uv[i * 2 + 1] - y); if (q < d) { d = q; b = i; } } return b; }; void uvAt; void f;
  return dressed('boy', [m], A, (g) => {
    const e = A[BI.eyeL], c = [[[e[0] * 1.3, e[1] - 3.4, e[2] + 0.6], 2.8, [0.3, 0.05, 0.4]], [[e[0] * 1.35, e[1] - 6.4, e[2] - 1], 2.6, [0.3, -0.1, 0.35]], [[0, e[1] - 9.8, e[2] + 1.4], 1.7, [0, 0.35, -0.35]], [[0, e[1] + 4.5, e[2]], 4.5, [0, 0.35, 0.35]], [[0, e[1] - 2.9, e[2] + 3], 1.3, [0, 0.15, -0.3]]];
    push(g, c.flatMap(([p, r, v]) => (p[0] ? [[p, r, v], [[-p[0], p[1], p[2]], r, [-v[0], v[1], v[2]]]] : [[p, r, v]])), (i, q) => weight(q, i, /^(head|eye)/) > 0.5);
    const at = resize(A, (n) => (/^(thigh|calf)/.test(n) ? 0.845 : /^foot/.test(n) ? 0.9 : /^(spine|chest)/.test(n) ? 0.92 : n === 'neck' ? 0.9 : n === 'head' ? 0.78 : /^eye/.test(n) ? 1.0 : /^(clav|arm)/.test(n) ? 0.89 : /^(fore|hand)/.test(n) ? 0.86 : 0.9), 0.862);
    refit(g, at, (n) => (/^(head|eye)/.test(n) ? [0.985, 0.985, 0.985] : n === 'neck' ? [0.88, 0.85, 0.9] : /^(thigh)/.test(n) ? [0.95, 0.85, 0.97] : /^calf/.test(n) ? [0.95, 0.85, 0.97] : /^(hips|spine|chest|clav)/.test(n) ? [0.92, 0.9, 1.0] : /^(arm|fore)/.test(n) ? [0.89, 0.87, 0.97] : [0.9, 0.9, 0.9]));
  });
}
export function walker(name, head, body, k = [1, 1, 1], tall = 1) {
  const h = rocketbox(R + head), b = head === body ? h : rocketbox(R + body); const parts = head === body ? [h] : [tag(pick(h, (v, p) => p.kind === 'head'), 'head'), pick(b, (v, p) => p.kind === 'body')];
  return dressed(name, parts, h.at, (g) => refit(g, resize(h.at, () => 1, tall), () => k.map((x) => x * tall)));
}
export { BONES };
