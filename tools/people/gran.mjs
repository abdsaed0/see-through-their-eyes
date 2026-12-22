import { BI, finish, normals, rocketbox } from './model.mjs';
import { join, pick, push, refit, resize, round, shadeAO, weight } from './compose.mjs';
import { raw } from './dress.mjs';
const R = '.tmp/assets/rbx/';
const n1 = (a, s) => { let v = 0; for (let i = 1; i < 6; i++) v += Math.sin(a * (i * 2 + 1) + s * i * 1.7) / (i + 1); return v; };
export function skirt(at, top, hem, rx, rz) {
  const U = 132, V = 40, o = { name: 'skirt', at, morphs: [], morph: [], parts: [{ kind: 'skirt' }], pos: [], nor: [], uv: [], si: [], sw: [], idx: [], tri: [] };
  for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
    const a = (i / U) * Math.PI * 2, t = j / V, y = top + (hem - top) * t, ft = Math.pow(t, 0.75);
    // Folds start small at the waist, wander, and deepen toward the hem
    const w = a + 0.1 * Math.sin(t * 3 + a * 2), f = Math.sin(w * 17 + n1(w, 1.3) * 1.5) * 0.55 + Math.sin(w * 9 + 1.7 + n1(w, 4) * 1.1) * 0.7, d = (0.1 + 1.8 * ft * Math.min(1, t * 1.6)) * f + 0.8 * t * n1(w, 2);
    const g = t < 0.3 ? t * 0.5 : 0.15 + 0.85 * ((t - 0.3) / 0.7) ** 0.9, X = rx[0] + (rx[1] - rx[0]) * g + d, Z = rz[0] + (rz[1] - rz[0]) * g + d;
    o.pos.push(Math.sin(a) * X, y + (t > 0.9 ? 0.5 * n1(w, 3) * (t - 0.9) * 10 : 0), Math.cos(a) * Z - 1); o.nor.push(0, 0, 1); o.uv.push((a * 24) / 22, (t * (top - hem)) / 22);
    const L = Math.min(1, Math.max(0, 0.5 + Math.sin(a) * 0.9)), k = Math.max(0, t - 0.12) * 0.75, c = Math.max(0, t - 0.5) * 1.2 * k;
    o.si.push(BI.hips, BI.thighL, BI.thighR, L > 0.5 ? BI.calfL : BI.calfR); o.sw.push(1 - k, (k - c) * L, (k - c) * (1 - L), c);
  }
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const p = j * (U + 1) + i, q = p + U + 1; o.idx.push(p, q, p + 1, p + 1, q, q + 1); o.tri.push(0, 0); }
  // A turned hem so the cloth has thickness from below
  const b = V * (U + 1), base = o.pos.length / 3; for (let i = 0; i <= U; i++) { const p = b + i; o.pos.push(o.pos[p * 3] * 0.97, o.pos[p * 3 + 1] + 5, o.pos[p * 3 + 2] * 0.97); o.nor.push(0, -1, 0); o.uv.push(o.uv[p * 2], o.uv[p * 2 + 1] + 0.2); o.si.push(...o.si.slice(p * 4, p * 4 + 4)); o.sw.push(...o.sw.slice(p * 4, p * 4 + 4)); if (i < U) { o.idx.push(p, base + i, p + 1, p + 1, base + i, base + i + 1); o.tri.push(0, 0); } }
  return finish(o);
}
const OX = 570, OY = 330, uvAt = (m, x, y) => { const u = (x + OX) / 2048, v = 1 - (y + OY) / 2048; let b = 0, d = 9; for (let i = 0; i < m.uv.length / 2; i++) { const q = Math.hypot(m.uv[i * 2] - u, m.uv[i * 2 + 1] - v); if (q < d) { d = q; b = i; } } return [m.pos[b * 3], m.pos[b * 3 + 1], m.pos[b * 3 + 2]]; };
export function age(m) {
  const P = (x, y) => uvAt(m, x, y), l = [], both = (x, y, r, [a, b, c]) => { for (const X of [x, 904 - x]) { const p = P(X, y), s = Math.sign(p[0]); l.push([p, r, [s * a, b, c]]); } }, one = (x, y, r, v) => l.push([P(x, y), r, v]);
  both(240, 440, 2.9, [-0.42, 0, -0.4]); both(205, 225, 2.6, [-0.3, 0, -0.1]);
  both(276, 612, 2.3, [0.3, -0.5, 0.3]); both(330, 575, 1.6, [0.1, -0.25, 0.22]);
  both(310, 306, [1.5, 0.75, 1.5], [0, -0.1, 0.2]); both(300, 345, [1.8, 0.7, 1.6], [0, 0, -0.16]);
  both(262, 205, [1.5, 0.9, 1.6], [0, -0.26, 0.08]); both(330, 420, 1.5, [0.12, 0, 0.3]); both(320, 470, [0.7, 1.6, 1.2], [0, 0, -0.15]);
  one(452, 384, 1.25, [0, -0.1, -0.12]); one(452, 292, 0.95, [0, 0, 0.04]); one(452, 470, [2.4, 0.9, 1.4], [0, -0.03, -0.24]); one(452, 532, [2.2, 0.9, 1.4], [0, 0.06, -0.3]);
  both(352, 508, 0.95, [0, -0.2, -0.12]); one(452, 646, 1.6, [0, 0.1, 0.28]); one(452, 590, [2, 0.7, 1.2], [0, 0, -0.16]); one(452, 730, 2.6, [0, -0.35, -0.1]);
  return push(m, l, (i, q) => !q.cloth?.[i]);
}
// A true smile: eyes first, cheeks lifting, corners drawn up and back
export function joy(m) {
  const P = (x, y) => uvAt(m, x, y), mk = (rows) => { const l = []; for (const [x, y, r, [a, b, c]] of rows) for (const X of x === 452 ? [452] : [x, 904 - x]) { const p = P(X, y), g = X === 452 ? 0 : Math.sign(p[0]); l.push([p, r, [g * a, b, c]]); } const q = push({ ...m, pos: Float32Array.from(m.pos) }, l).pos; return q.map((v, i) => v - m.pos[i]); };
  m.morphs = [...m.morphs, 'joyEyes', 'joyMouth'];
  m.morph.push(mk([[312, 284, [1.5, 0.75, 1.4], [0, 0.24, 0.04]], [306, 340, [2.1, 1.5, 2.2], [0.12, 0.38, 0.32]], [262, 214, [1.4, 0.8, 1.5], [0, -0.12, 0]], [250, 262, 1.1, [-0.06, 0.05, -0.05]]]),
    mk([[346, 503, [1.5, 1.35, 1.9], [0.5, 0.72, -0.42]], [300, 400, [2.1, 1.8, 2.2], [0.28, 0.42, 0.42]], [322, 446, [0.75, 1.7, 1.3], [0.16, 0.1, -0.24]], [290, 575, [2, 1.8, 2], [0.26, 0.2, -0.05]], [400, 486, [1.1, 0.8, 1.3], [0.16, 0.12, -0.12]], [452, 470, [1.6, 0.7, 1.3], [0, 0.1, -0.16]], [452, 534, [1.8, 0.8, 1.3], [0, 0.1, -0.14]], [386, 384, 0.9, [0.1, 0.06, 0]]]));
  return m;
}
export function grandmother() {
  const f = rocketbox(R + 'Female_Adult_06'), c = rocketbox(R + 'Female_Adult_09'), h = rocketbox(R + 'Male_Adult_03'), W = f.at;
  const img = raw(R + 'Female_Adult_06/f202_head_color.tga', 512), col = (m, i) => { const x = Math.min(511, (m.uv[i * 2] * 512) | 0), y = Math.min(511, ((1 - m.uv[i * 2 + 1]) * 512) | 0), o = (y * 512 + x) * 3; return [img[o], img[o + 1], img[o + 2]]; };
  const isCloth = (v, m) => { const s = v.reduce((a, i) => { const q = col(m, i); return a + (Math.max(...q) - Math.min(...q) < 0.14 * Math.max(...q) + 4 && q[0] > 60 ? 1 : 0); }, 0); return s >= 2; };
  let face = pick(f, (v, p, m) => p.kind === 'head' && !isCloth(v, m)); const shawl = pick(f, (v, p, m) => p.kind === 'head' && isCloth(v, m)), trim = pick(f, (v, p, m) => p.kind === 'opacity' && m.pos[v[0] * 3 + 1] < 145);
  face = round(joy(age(face))); face = round(face, (v, _, m) => v.every((i) => m.uv[i * 2] > 0.2)); face.parts = face.parts.map((p) => ({ ...p, kind: 'face' }));
  const cloth = round(round(shawl)); cloth.parts = cloth.parts.map((p) => ({ ...p, kind: 'scarf' })); trim.parts = trim.parts.map((p) => ({ ...p, kind: 'fringe' }));
  // Cardigan and shoes from one, long skirt between, hands from the older man
  const top = round(pick(c, (v, p, m) => p.kind === 'body' && v.every((i) => weight(m, i, /^(hand|f\d)/) < 0.5) && !v.every((i) => (m.uv[i * 2] < 0.3 || m.uv[i * 2] > 0.7) && m.uv[i * 2 + 1] < 0.485)));
  top.parts = top.parts.map((p) => ({ ...p, kind: 'cardigan' }));
  // The shawl lies over the cardigan, the cardigan over the skirt
  for (let i = 0; i < top.pos.length / 3; i++) { const y = top.pos[i * 3 + 1], z = top.pos[i * 3 + 2], x = Math.abs(top.pos[i * 3]); if (weight(top, i, /^(arm|fore)/) > 0.4) continue; const k = Math.min(1, Math.max(0, (y - 104) / 8)) * Math.min(1, Math.max(0, (z + 2) / 6)), h = Math.min(1, Math.max(0, (106 - y) / 14)); top.pos[i * 3 + 2] += -2.6 * k + z * 0.16 * h; top.pos[i * 3] *= 1 + 0.1 * h; void x; }
  // Slimmer sleeves above the elbow, so they never push through the shawl
  for (const s of ['L', 'R']) { const A = W[BI['arm' + s]], B = W[BI['fore' + s]], d = B.map((x, k) => x - A[k]), L = d.reduce((x, y) => x + y * y, 0); for (let i = 0; i < top.pos.length / 3; i++) { const w = weight(top, i, new RegExp('^(arm|clav)' + s)); if (w < 0.05) continue; const p = [0, 1, 2].map((k) => top.pos[i * 3 + k]), t = Math.max(0, Math.min(1, p.reduce((x, y, k) => x + (y - A[k]) * d[k], 0) / L)), r = 1 - 0.17 * w * (1 - t * 0.6); for (let k = 0; k < 3; k++) { const c = A[k] + d[k] * t; top.pos[i * 3 + k] = c + (p[k] - c) * r; } } }
  const hands = round(refit(pick(h, (v, p, m) => p.kind === 'body' && v.every((i) => weight(m, i, /^(hand|f\d|fore)/) > 0.95) && v.some((i) => weight(m, i, /^(hand|f\d)/) > 0.6)), W, () => [0.84, 0.76, 0.75])); hands.parts = hands.parts.map((p) => ({ ...p, kind: 'hands' }));
  const sk = skirt(W, 99, 8, [13.4, 26], [9.8, 23]);
  const g = join('grandmother', W, [face, cloth, trim, top, hands, sk]);
  const at = resize(W, (n) => (/^(thigh|calf|foot)/.test(n) ? 0.86 : /^(spine|chest)/.test(n) ? 0.9 : /^neck/.test(n) ? 0.88 : n === 'head' ? 0.8 : /^eye/.test(n) ? 0.96 : /^arm|^clav/.test(n) ? 0.92 : /^(fore|hand)/.test(n) ? 0.88 : 0.88), 0.845);
  refit(g, at, (n) => (/^(head|eye)/.test(n) ? [0.96, 0.96, 0.96] : n === 'neck' ? [0.95, 0.9, 0.95] : /^(hips)/.test(n) ? [0.97, 0.88, 1.03] : /^(spine|chest)/.test(n) ? [1.03, 0.9, 1.12] : /^clav/.test(n) ? [0.98, 0.95, 1.08] : /^arm/.test(n) ? [1, 0.92, 1.06] : /^(fore)/.test(n) ? [0.98, 0.88, 1] : /^(thigh|calf)/.test(n) ? [1, 0.86, 1] : [0.9, 0.9, 0.9]));
  const own = g.nor; g.nor = normals(g.pos, g.idx); g.idx.forEach((v, i) => { if (g.parts[g.tri[(i / 3) | 0]].kind === 'fringe') for (let k = 0; k < 3; k++) g.nor[v * 3 + k] = own[v * 3 + k]; });
  const N = g.pos.length / 3, kind = new Uint8Array(N * 4), po = new Uint8Array(N), ao = shadeAO(g); g.idx.forEach((v, i) => { po[v] = g.tri[(i / 3) | 0]; });
  for (let i = 0; i < N; i++) { const k = g.parts[po[i]].kind; kind[i * 4] = k === 'face' || k === 'hands' ? 255 : 0; kind[i * 4 + 1] = weight(g, i, /^eye/) > 0.5 ? 255 : 0; kind[i * 4 + 3] = ao[i]; }
  g.kind = kind; return g;
}
