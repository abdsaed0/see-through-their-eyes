// Joins captures into one performance, steers it, plants the feet and aims the eyes
import fs from 'fs';
import { BI, BONES, NB, PARENT, Q, V, solve } from './mocap.mjs';
const UP = new V(0, 1, 0), yawQ = (a) => new Q().setFromAxisAngle(UP, a), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const ease = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * t * (t * (t * 6 - 15) + 10); };
export { UP, clamp, yawQ };
// Lowest sole height of a clip, so every capture stands on the same floor
export function floor(at, c) { const h = c.W.map((w, i) => { const P = solve(at, w, c.hips[i]); return Math.min(...['L', 'R'].flatMap((s) => [P[BI['toe' + s]].y - at[BI['toe' + s]][1], heel(at, P, w, s).y])); }).sort((a, b) => a - b); return h[(h.length * 0.12) | 0]; }
export const heel = (at, P, w, s) => new V(0, -at[BI['foot' + s]][1], -4).applyQuaternion(w[BI['foot' + s]]).add(P[BI['foot' + s]]);
export const heading = (w) => { const f = new V(0, 0, 1).applyQuaternion(w[0]); return Math.atan2(f.x, f.z); };
// list: { clip, from, to, rate, fade, turn(t 0..1) radians added over the piece, pace }
export function chain(at, list, start) {
  let pos = new V(start.x, 0, start.z), psi = null, out = null;
  for (const s of list) {
    const c = s.clip, a = s.from ?? 0, b = s.to ?? c.n - 1, rate = s.rate ?? 1, y0 = s.floor ?? (c.floor ??= floor(at, c)), n = Math.max(2, Math.floor((b - a) / rate) + 1), fr = [];
    const get = (f) => { const i = Math.min(c.n - 1, Math.floor(f)), j = Math.min(c.n - 1, i + 1), u = f - i; return { hip: c.hips[i].clone().lerp(c.hips[j], u), w: c.W[i].map((q, k) => q.clone().slerp(c.W[j][k], u)) }; };
    const g0 = get(a), fade = Math.min(s.fade ?? 0, n - 1), want = s.face ?? (out ? heading(out.at(-1 - (out.length > fade ? fade : 0)).w) : start.face), base = want - heading(g0.w); psi = base;
    let p = out ? out.at(-1 - fade).hip.clone().setY(0) : pos, prev = g0.hip;
    for (let i = 0; i < n; i++) { const g = get(Math.min(b, a + i * rate)), u = i / (n - 1), extra = s.turn ? s.turn(u, i / 30) : 0; psi = base + extra; const d = g.hip.clone().sub(prev).setY(0).applyQuaternion(yawQ(psi)).multiplyScalar(s.pace ?? 1); p = p.clone().add(d); prev = g.hip; fr.push({ hip: new V(p.x, g.hip.y - y0, p.z), w: g.w.map((q) => yawQ(psi).multiply(q)) }); }
    if (!out) out = fr; else { const o = out.length - 1 - fade; for (let i = 0; i <= fade; i++) { const k = ease(0, 1, (i + 0.5) / (fade + 1)), A = out[o + i], B = fr[i]; A.hip.lerp(B.hip, k); A.w.forEach((q, x) => q.slerp(B.w[x], k)); } out.push(...fr.slice(fade + 1)); }
    s.at = out.length - n;
  }
  return out;
}
export const toClip = (fr) => ({ n: fr.length, W: fr.map((f) => f.w), hips: fr.map((f) => f.hip) });
// Bends one arm or leg so its end reaches a point, keeping the natural bend direction
export function reach(at, w, P, [r, m, e], goal, soft = 0.985) {
  const A = P[BI[r]], B = P[BI[m]], C = P[BI[e]], l1 = A.distanceTo(B), l2 = B.distanceTo(C), d = goal.clone().sub(A), D = Math.min(d.length(), (l1 + l2) * soft), ax = C.clone().sub(A), pole = B.clone().sub(A); d.normalize(); ax.normalize();
  pole.addScaledVector(ax, -pole.dot(ax)); if (pole.lengthSq() < 1e-6) pole.set(0, 0, 1); pole.normalize(); const sw = new Q().setFromUnitVectors(ax, d), pd = pole.applyQuaternion(sw); pd.addScaledVector(d, -pd.dot(d)).normalize();
  const c = (l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), s = Math.sqrt(Math.max(0, 1 - c * c)), nB = A.clone().addScaledVector(d, l1 * c).addScaledVector(pd, l1 * s), nC = A.clone().addScaledVector(d, D);
  const turn = (q, from, to) => q.premultiply(new Q().setFromUnitVectors(from.normalize(), to.normalize()));
  turn(w[BI[r]], B.clone().sub(A), nB.clone().sub(A)); turn(w[BI[m]], C.clone().sub(B), nC.clone().sub(nB)); P[BI[m]].copy(nB); P[BI[e]].copy(nC);
}
// Feet hold still while they carry weight, and stand on the real ground
export function plant(at, fr, ground, { fast = 34, high = 4.5, lift = 0 } = {}) {
  const n = fr.length, corr = {}, P = fr.map((f) => solve(at, f.w, f.hip));
  for (const s of ['L', 'R']) {
    const toe = P.map((p) => p[BI['toe' + s]]), hl = P.map((p, i) => heel(at, p, fr[i].w, s)), sp = (a, i) => a[Math.min(n - 1, i + 1)].clone().sub(a[Math.max(0, i - 1)]).setY(0).length() * 15, T0 = at[BI['toe' + s]][1];
    const on = toe.map((_, i) => { const a = sp(toe, i) < fast && toe[i].y - T0 < high ? sp(toe, i) : 1e9, b = sp(hl, i) < fast && hl[i].y < high ? sp(hl, i) : 1e9; return a === 1e9 && b === 1e9 ? 0 : a <= b ? 1 : 2; });
    for (let i = 1; i < n - 1; i++) if (!on[i] && on[i - 1] && on[i + 1]) on[i] = on[i - 1];
    const c = [new V()]; for (let i = 1; i < n; i++) { const k = on[i] && on[i - 1] ? (on[i] === 1 ? toe : hl) : null; c[i] = k ? c[i - 1].clone().sub(k[i].clone().sub(k[i - 1]).setY(0)) : c[i - 1].clone().multiplyScalar(0.86); }
    // Start each step without a jump
    const sm = c.map((_, i) => { const v = new V(); let W = 0; for (let j = -2; j <= 2; j++) { const q = c[clamp(i + j, 0, n - 1)], k = [6, 4, 1][Math.abs(j)]; v.addScaledVector(q, k); W += k; } return on[i] ? c[i].clone().lerp(v.multiplyScalar(1 / W), 0.35) : v.multiplyScalar(1 / W); });
    corr[s] = { sm, on, toe, hl };
  }
  // Hips ride the ground smoothly
  const gy = fr.map((f) => ground(f.hip.x, f.hip.z)), gs = gy.map((_, i) => { let v = 0, W = 0; for (let j = -7; j <= 7; j++) { const k = 8 - Math.abs(j); v += gy[clamp(i + j, 0, n - 1)] * k; W += k; } return v / W; });
  const goal = fr.map((f, i) => Object.fromEntries(['L', 'R'].map((s) => { const c = corr[s], q = P[i][BI['foot' + s]].clone().add(c.sm[i]), x = c.toe[i].x + c.sm[i].x, z = c.toe[i].z + c.sm[i].z; let g = ground(x, z) + lift; const low = Math.min(c.toe[i].y - at[BI['toe' + s]][1], c.hl[i].y), down = c.on[i] ? Math.min(0, -Math.max(0, low) * 0.85) : 0; q.y += g + (low < 0 ? -low : down); return [s, q]; })));
  for (const s of ['L', 'R']) { const y = goal.map((g) => g[s].y); goal.forEach((g, i) => { g[s].y = (y[Math.max(0, i - 1)] + 2 * y[i] + y[Math.min(n - 1, i + 1)]) / 4; }); }
  const drop = fr.map((f, i) => { let d = 0; for (const s of ['L', 'R']) { const h = P[i][BI['thigh' + s]].clone(); h.y += gs[i]; const L = (new V(...at[BI['calf' + s]]).distanceTo(new V(...at[BI['thigh' + s]])) + new V(...at[BI['foot' + s]]).distanceTo(new V(...at[BI['calf' + s]]))) * 0.992, g = goal[i][s], flat = Math.hypot(h.x - g.x, h.z - g.z), max = Math.sqrt(Math.max(1, L * L - flat * flat)); d = Math.max(d, h.y - g.y - max); } return d; }), ds = drop.map((_, i) => { let m = 0; for (let j = -4; j <= 4; j++) m = Math.max(m, drop[clamp(i + j, 0, n - 1)] * (1 - Math.abs(j) / 6)); return m; }), dd = ds.map((_, i) => (ds[Math.max(0, i - 1)] + ds[i] * 2 + ds[Math.min(n - 1, i + 1)]) / 4);
  let slip = 0, cnt = 0, last = {};
  fr.forEach((f, i) => { f.hip.y += gs[i] - dd[i]; const p = solve(at, f.w, f.hip); for (const s of ['L', 'R']) { reach(at, f.w, p, ['thigh' + s, 'calf' + s, 'foot' + s], goal[i][s], 0.997); const e = new V(at[BI['toe' + s]][0] - at[BI['foot' + s]][0], at[BI['toe' + s]][1] - at[BI['foot' + s]][1], at[BI['toe' + s]][2] - at[BI['foot' + s]][2]).applyQuaternion(f.w[BI['foot' + s]]).add(p[BI['foot' + s]]), h = heel(at, p, f.w, s), k = corr[s].on[i] === 2 ? h : e; if (last[s] && corr[s].on[i] && corr[s].on[i] === corr[s].on[i - 1]) { slip += Math.hypot(k.x - last[s].x, k.z - last[s].z); cnt++; } last[s] = k; } });
  return { slip: (slip / Math.max(1, cnt)) * 30, on: corr };
}
// Head, neck and chest share a turn toward something worth looking at
export function gaze(at, f, target, k = 1, { max = 1.1, share = [0.12, 0.3, 0.58], pitch = [-0.5, 0.75], off } = {}) {
  const P = solve(at, f.w, f.hip), head = P[BI.head].clone(), eyes = new V(0, at[BI.eyeL][1] - at[BI.head][1], at[BI.eyeL][2] - at[BI.head][2]).applyQuaternion(f.w[BI.head]).add(head), d = target.clone().sub(eyes), F = new V(0, 0, 1).applyQuaternion(f.w[BI.chest2]), y0 = Math.atan2(F.x, F.z), H = new V(0, 0, 1).applyQuaternion(f.w[BI.head]), hy = Math.atan2(H.x, H.z), hp = Math.asin(clamp(H.y, -1, 1));
  let dy = Math.atan2(d.x, d.z) - y0; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); dy = clamp(dy, -max, max); let cy = y0 + dy - hy; cy = Math.atan2(Math.sin(cy), Math.cos(cy)) * k; const tp = clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -pitch[1], -pitch[0]), cp = (tp - hp) * k * 0.86;
  const right = new V(Math.cos(y0 + dy), 0, -Math.sin(y0 + dy)); ['chest2', 'neck', 'head'].forEach((b, i) => { const a = share.slice(0, i + 1).reduce((x, y) => x + y, 0), q = new Q().setFromAxisAngle(right, -cp * a).multiply(yawQ(cy * a)); if (b === 'chest2') { const pre = f.w[BI.chest2].clone(); f.w[BI.chest2].premultiply(q); const D = f.w[BI.chest2].clone().multiply(pre.invert()); for (const s of ['L', 'R']) f.w[BI['clav' + s]].premultiply(D.clone().slerp(new Q(), 0.5)); } else f.w[BI[b]].premultiply(q); });
  aimEyes(at, f, target, k, off);
}
export function aimEyes(at, f, target, k = 1, off = [0, 0]) { const p = solve(at, f.w, f.hip)[BI.eyeL], hq = f.w[BI.head], l = target.clone().sub(p).applyQuaternion(hq.clone().invert()), y = clamp(Math.atan2(l.x, l.z), -0.5, 0.5) * k + off[0], x = clamp(Math.atan2(l.y, Math.hypot(l.x, l.z)), -0.42, 0.32) * k + off[1]; for (const s of ['L', 'R']) f.w[BI['eye' + s]].copy(hq).multiply(yawQ(y)).multiply(new Q().setFromAxisAngle(new V(1, 0, 0), -x)); }
// Eyes jump in tiny steps and rest between them
export function darts(seed, size = 0.035) { let a = seed * 7919 + 13; const R = () => ((a = (a * 1103515245 + 12345) % 2147483648) / 2147483648), L = []; let t = 0; while (t < 70) { L.push([t, (R() - 0.5) * 2 * size, (R() - 0.5) * 1.1 * size]); t += 0.35 + R() * R() * 2.2; } return (x) => { let i = 0; while (i < L.length - 1 && x >= L[i + 1][0]) i++; const p = L[Math.max(0, i - 1)], u = clamp((x - L[i][0]) / 0.045); return [p[1] + (L[i][1] - p[1]) * u, p[2] + (L[i][2] - p[2]) * u]; }; }
// Loose fingers borrowed from a captured hand at rest
export function fingers(f, from, k = 1) { for (const s of ['L', 'R']) { const h = from[BI['hand' + s]].clone().invert(); for (let a = 0; a < 5; a++) for (let b = 1; b < 4; b++) { const i = BI[`f${a}${b}${s}`]; f.w[i].slerp(f.w[BI['hand' + s]].clone().multiply(h.clone().multiply(from[i])), k); } } }
export function wrists(f, k = 0.3) { for (const s of ['L', 'R']) f.w[BI['hand' + s]].copy(f.w[BI['fore' + s]].clone().slerp(f.w[BI['hand' + s]], k)); }
// Light smoothing that keeps timing but removes capture jitter
export function calm(fr, bones = null, r = 2) { const n = fr.length, src = fr.map((f) => f.w.map((q) => q.clone())), idx = BONES.map(([b], i) => (!bones || bones.test(b) ? i : -1)).filter((i) => i >= 0); fr.forEach((f, i) => { for (const b of idx) { const q0 = src[i][b], a = [0, 0, 0, 0]; for (let j = -r; j <= r; j++) { const q = src[clamp(i + j, 0, n - 1)][b], k = Math.exp((-j * j) / (r * r * 0.6)) * (q.dot(q0) < 0 ? -1 : 1); a[0] += q.x * k; a[1] += q.y * k; a[2] += q.z * k; a[3] += q.w * k; } f.w[b].set(...a).normalize(); } }); }
// Rotations relative to the parent, sixteen bits each; hips in centimetres
export function write(file, fr, extra = {}) {
  const n = fr.length, q = new Int16Array(n * NB * 4), h = new Float32Array(n * 3), last = BONES.map(() => new Q());
  fr.forEach((f, i) => { h.set([f.hip.x, f.hip.y, f.hip.z], i * 3); for (let b = 0; b < NB; b++) { const l = PARENT[b] < 0 ? f.w[b].clone() : f.w[PARENT[b]].clone().invert().multiply(f.w[b]); if (l.dot(last[b]) < 0) l.set(-l.x, -l.y, -l.z, -l.w); last[b] = l; l.toArray().forEach((x, k) => { q[(i * NB + b) * 4 + k] = Math.round(clamp(x, -1, 1) * 32767); }); } });
  let j = Buffer.from(JSON.stringify({ n, ...extra })); j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]); const l = Buffer.alloc(4); l.writeUInt32LE(j.length); fs.writeFileSync(file, Buffer.concat([l, j, Buffer.from(h.buffer), Buffer.from(q.buffer)]));
}
export { solve };
