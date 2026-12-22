// Directed hands laid over captured motion: smooth paths, turning palms, closing fingers
import { BI, Q, THREE, V, solve } from './mocap.mjs';
import { clamp, ease, reach, yawQ } from './stage.mjs';
const J = (at, n) => new V(...at[BI[n]]), basis = (f, n) => { const y = n.clone().addScaledVector(f, -n.dot(f)).normalize(); return new Q().setFromRotationMatrix(new THREE.Matrix4().makeBasis(f, y, new V().crossVectors(f, y))); };
// Resting palm: fingers along the hand, the palm facing away from the knuckle arch
export function restPalm(at, s) { const F = J(at, 'f21' + s).sub(J(at, 'hand' + s)).normalize(), across = J(at, 'f11' + s).sub(J(at, 'f41' + s)), N = new V().crossVectors(across, F).multiplyScalar(s === 'R' ? 1 : -1).normalize(); if (N.y > 0) N.negate(); return { F, N, q: basis(F, N).invert() }; }
// Hand turn from finger direction and palm direction
export const palm = (at, s, F, N) => basis(F.clone().normalize(), N).multiply(restPalm(at, s).q);
// Smooth curve through timed keys
export function track(keys) {
  const T = keys.map((k) => k.t), n = keys.length, tan = keys.map((k, i) => (!i || i === n - 1 || k.stop ? k.p.clone().multiplyScalar(0) : keys[i + 1].p.clone().sub(keys[i - 1].p).multiplyScalar(1 / (T[i + 1] - T[i - 1]))));
  return (t) => { if (t <= T[0]) return { p: keys[0].p.clone(), q: keys[0].q.clone(), g: keys[0].g ?? 0, k: keys[0].k ?? 1 }; if (t >= T[n - 1]) { const l = keys[n - 1]; return { p: l.p.clone(), q: l.q.clone(), g: l.g ?? 0, k: l.k ?? 1 }; } let i = 0; while (t > T[i + 1]) i++; const h = T[i + 1] - T[i], u = (t - T[i]) / h, u2 = u * u, u3 = u2 * u, A = keys[i], B = keys[i + 1], e = u * u * (3 - 2 * u), p = A.p.clone().multiplyScalar(2 * u3 - 3 * u2 + 1).addScaledVector(tan[i], (u3 - 2 * u2 + u) * h).addScaledVector(B.p, 3 * u2 - 2 * u3).addScaledVector(tan[i + 1], (u3 - u2) * h); return { p, q: A.q.clone().slerp(B.q, e), g: (A.g ?? 0) + ((B.g ?? 0) - (A.g ?? 0)) * e, k: (A.k ?? 1) + ((B.k ?? 1) - (A.k ?? 1)) * e }; };
}
// Wrist goes to p with turn q; the forearm shares the roll, and the wrist never folds past its natural range
export function hand(at, f, s, p, q, k = 1) {
  if (k <= 0) return; const P = solve(at, f.w, f.hip), names = ['arm' + s, 'fore' + s, 'hand' + s], keep = names.map((n) => f.w[BI[n]].clone()), fk = Array.from({ length: 15 }, (_, i) => { const n = BI[`f${(i / 3) | 0}${(i % 3) + 1}${s}`]; return [n, f.w[BI[names[2]]].clone().invert().multiply(f.w[n])]; });
  reach(at, f.w, P, names, P[BI[names[2]]].clone().lerp(p, k), 0.985);
  const X = J(at, names[2]).sub(J(at, names[1])).normalize(), F = f.w[BI[names[1]]], rel = F.clone().invert().multiply(q), px = rel.x * X.x + rel.y * X.y + rel.z * X.z, len = Math.hypot(px, rel.w), tw = new Q((X.x * px) / len, (X.y * px) / len, (X.z * px) / len, rel.w / len); if (tw.w < 0) tw.set(-tw.x, -tw.y, -tw.z, -tw.w);
  let a = 2 * Math.atan2(tw.x * X.x + tw.y * X.y + tw.z * X.z, tw.w); a = clamp(a, -2.4, 2.4); const bend = rel.clone().multiply(tw.clone().invert()), ang = 2 * Math.acos(clamp(Math.abs(bend.w), 0, 1)), max = 0.95; if (ang > max) bend.slerp(new Q(), 1 - max / ang);
  const nF = F.clone().multiply(new Q().setFromAxisAngle(X, a * 0.62)), nH = F.clone().multiply(bend).multiply(new Q().setFromAxisAngle(X, a));
  f.w[BI[names[1]]].slerp(nF, k); f.w[BI[names[2]]].copy(keep[2].slerp(nH, k)); for (const [n, l] of fk) f.w[n].copy(f.w[BI[names[2]]]).multiply(l);
  return { over: Math.max(0, ang - max) };
}
// Fingers close around something round; amount 0 open to 1 holding
export function grip(at, f, s, g, size = 1, thumb = 1) {
  const { F, N } = restPalm(at, s), H = f.w[BI['hand' + s]], bend = [0, [0.36, 0.62, 0.42], [0.4, 0.66, 0.42], [0.44, 0.66, 0.42], [0.5, 0.62, 0.4]], spread = [0, 0.14, 0.04, -0.05, -0.16];
  const side = new V().crossVectors(N, F).normalize(), toThumb = J(at, 'f01' + s).sub(J(at, 'hand' + s)); if (side.dot(toThumb) < 0) side.negate();
  for (let a = 1; a < 5; a++) { const d = J(at, `f${a}2${s}`).sub(J(at, `f${a}1${s}`)).normalize(), ax = new V().crossVectors(d, N).normalize(), sp = new Q().setFromUnitVectors(d, d.clone().addScaledVector(side, spread[a] * g).normalize()); let sum = 0; for (let b = 0; b < 3; b++) { sum += bend[a][b] * size; f.w[BI[`f${a}${b + 1}${s}`]].slerp(H.clone().multiply(new Q().setFromAxisAngle(ax, sum)).multiply(sp), g); } }
  // Thumb swings under the palm to meet the fingers
  const d0 = J(at, 'f02' + s).sub(J(at, 'f01' + s)).normalize(), aim = (n, a, b, c) => { const d = J(at, n + s), e = d.sub(J(at, 'f01' + s)); void e; const want = side.clone().multiplyScalar(a).addScaledVector(N, b).addScaledVector(F, c).normalize(); return new Q().setFromUnitVectors(d0, want); };
  f.w[BI['f01' + s]].slerp(H.clone().multiply(aim('f01', 0.72, 0.62, 0.3)), g * thumb); f.w[BI['f02' + s]].slerp(H.clone().multiply(aim('f02', 0.3, 0.8, 0.52)), g * thumb); f.w[BI['f03' + s]].slerp(H.clone().multiply(aim('f03', -0.05, 0.75, 0.66)), g * thumb);
}
// Fingers laid out one by one: bend of each joint and spread, measured from a flat palm
export function lay(at, f, s, k, { bend, spread, side: sw = 0, thumb }) {
  if (k <= 0) return; const { F, N } = restPalm(at, s), H = f.w[BI['hand' + s]], T = J(at, 'f11' + s).sub(J(at, 'f41' + s)), S = T.addScaledVector(F, -T.dot(F)).normalize();
  for (let a = 1; a < 5; a++) { const d1 = J(at, `f${a}2${s}`).sub(J(at, `f${a}1${s}`)).normalize(), d2 = J(at, `f${a}3${s}`).sub(J(at, `f${a}2${s}`)).normalize(), d3 = d2.clone().multiplyScalar(1.6).addScaledVector(d1, -0.6).normalize(), an = spread[a] + sw, D = F.clone().multiplyScalar(Math.cos(an)).addScaledVector(S, Math.sin(an)); let sum = 0; [d1, d2, d3].forEach((d, b) => { sum += bend[a][b]; const want = D.clone().multiplyScalar(Math.cos(sum)).addScaledVector(N, Math.sin(sum)).normalize(); f.w[BI[`f${a}${b + 1}${s}`]].slerp(H.clone().multiply(new Q().setFromUnitVectors(d, want)), k); }); }
  const t1 = J(at, 'f02' + s).sub(J(at, 'f01' + s)).normalize(), t2 = J(at, 'f03' + s).sub(J(at, 'f02' + s)).normalize(); [t1, t2, t2].forEach((d, b) => { const [x, y, z] = thumb[b], want = S.clone().multiplyScalar(x + sw * 0.4).addScaledVector(N, y).addScaledVector(F, z).normalize(); f.w[BI[`f0${b + 1}${s}`]].slerp(H.clone().multiply(new Q().setFromUnitVectors(d, want)), k); });
}
// Middle of something round of radius R resting in the closed palm
export const holdAt = (at, s, R) => { const { F, N } = restPalm(at, s), l = J(at, 'f21' + s).distanceTo(J(at, 'hand' + s)); return F.clone().multiplyScalar(l * 0.98).addScaledVector(N, R + 1.4); };
export { ease, yawQ };
// Lets the elbow hang beside the body instead of pointing out; wrist and hand stay where they are
export function tuck(at, f, s, back, k = 0.7) {
  const P = solve(at, f.w, f.hip), A = P[BI['arm' + s]], E = P[BI['fore' + s]], W = P[BI['hand' + s]], ax = W.clone().sub(A).normalize(), flat = (v) => v.addScaledVector(ax, -v.dot(ax)), a = flat(E.clone().sub(A)), b = flat(new V(0, -1, 0).addScaledVector(back, 0.45)); if (a.lengthSq() < 1 || b.lengthSq() < 1e-3) return;
  a.normalize(); b.normalize(); const ang = Math.atan2(a.clone().cross(b).dot(ax), a.dot(b)) * k, q = new Q().setFromAxisAngle(ax, ang); f.w[BI['arm' + s]].premultiply(q); f.w[BI['fore' + s]].premultiply(q);
}
