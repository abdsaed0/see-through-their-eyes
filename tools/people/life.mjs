// What makes someone alive: eyes that lead the head, feet that step when the weight needs them, arms that balance, bodies that follow a path
import { BI, NB, Q, V, solve } from './mocap.mjs';
import { aimEyes, clamp, darts, ease, gaze, reach, yawQ } from './stage.mjs';
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), dir = (h) => new V(Math.sin(h), 0, Math.cos(h)), right = (h) => new V(-Math.cos(h), 0, Math.sin(h));
export const noise = (seed) => { const p = [0, 1, 2, 3].map((k) => { const x = Math.sin(seed * 91.7 + k * 37.3) * 4375.5; return (x - Math.floor(x)) * 6.283; }); return (t) => 0.45 * Math.sin(t * 0.83 + p[0]) + 0.3 * Math.sin(t * 1.57 + p[1]) + 0.17 * Math.sin(t * 3.1 + p[2]) + 0.08 * Math.sin(t * 5.3 + p[3]); };
// Gaussian smoothing that sees the future too, as bodies do before a step
export const soft = (a, s) => a.map((_, i) => { let v = 0, W = 0; const r = Math.ceil(s * 2.6); for (let j = -r; j <= r; j++) { const k = Math.exp((-j * j) / (2 * s * s)); v += a[clamp(i + j, 0, a.length - 1)] * k; W += k; } return v / W; });
export const softV = (a, s) => { const [x, y, z] = ['x', 'y', 'z'].map((c) => soft(a.map((v) => v[c]), s)); return a.map((_, i) => new V(x[i], y[i], z[i])); };
export const swing = (f, n, ax, a) => { const q = new Q().setFromAxisAngle(ax, a); for (const k of kids(BI[n])) f.w[k].premultiply(q); };
const tree = {}; import { PARENT } from './model.mjs';
export const kids = (i) => (tree[i] ??= Array.from({ length: NB }, (_, k) => k).filter((k) => { let p = k; while (p >= 0 && p !== i) p = PARENT[p]; return p === i; }));

// keys: [time, place | (t, i) => place | null for straight ahead, share of the head 0..1]
// Eyes jump first, the head swings after them, the chest gives a little and later
export function watch(at, fr, T0, keys, { seed = 1, stiff = 8.5, share = 0.78, tilt = 0.7, max = 1.15, down = 0.95, up = 0.55, from = 0, to = fr.length, k = () => 1, size = 0.03 } = {}) {
  const D = darts(seed, size); let y = null, p = 0, vy = 0, vp = 0;
  for (let i = Math.max(0, from); i < to; i++) {
    const f = fr[i], t = T0 + i / 30, K = k(t); let j = 0; while (j < keys.length - 1 && t >= keys[j + 1][0]) j++;
    const P = solve(at, f.w, f.hip), eye = P[BI.eyeL].clone().lerp(P[BI.eyeR], 0.5), C = new V(0, 0, 1).applyQuaternion(f.w[BI.chest2]), y0 = Math.atan2(C.x, C.z), aim = (key) => { let g = typeof key[1] === 'function' ? key[1](t, i) : key[1]; return g ? g.clone() : eye.clone().add(dir(y0).multiplyScalar(400)).setY(eye.y - 30); };
    const g = aim(keys[j]), d = g.clone().sub(eye), ty = clamp(wrap(Math.atan2(d.x, d.z) - y0), -max, max), tp = Math.atan2(d.y, Math.hypot(d.x, d.z)), late = t - keys[j][0] < 0.09 && j ? aim(keys[j - 1]).sub(eye) : d, ly = clamp(wrap(Math.atan2(late.x, late.z) - y0), -max, max), lp = Math.atan2(late.y, Math.hypot(late.x, late.z)), s = keys[j][2] ?? share, wy = ly * s, wp = clamp(lp * (keys[j][3] ?? tilt) + (keys[j][4] ?? 0), -down, up);
    if (y === null) { y = wy; p = wp; } const dt = 1 / 30; vy += (stiff * stiff * (wy - y) - 2 * stiff * vy) * dt; y += vy * dt; vp += (stiff * stiff * (wp - p) - 2 * stiff * vp) * dt; p += vp * dt; void ty; void tp;
    if (K <= 0) continue; const h = y0 + y, look = new V(Math.sin(h) * Math.cos(p), Math.sin(p) / 0.86, Math.cos(h) * Math.cos(p)).multiplyScalar(300).add(eye);
    gaze(at, f, look, K, { max: 1.4, pitch: [-1.1, 1.1], share: [0.12, 0.42, 0.46] }); aimEyes(at, f, g, K, D(t));
  }
}

// The head stays level however the back leans
export function upright(fr, k = 0.9) { for (const f of fr) for (const [b, s] of [['neck', 0.5], ['head', 1]]) { const q = f.w[BI[b]], x = new V(1, 0, 0).applyQuaternion(q), z = new V(0, 0, 1).applyQuaternion(q); swing(f, b, z, -Math.asin(clamp(x.y, -1, 1)) * k * s); } }

// Feet: every touch, trap and step is a swing between two planted places
export function feet(at, n, { start, acts, ideal, ground, yaw, quick = 0.27, reachOut = 24, fixed = [] }) {
  const foot = {}, side = { R: 1, L: -1 };
  for (const s of ['R', 'L']) foot[s] = { p: start[s].clone(), h: start.h?.[s] ?? yaw(0), on: [], P: [], Y: [], X: [], sw: null, acts: acts.filter((a) => a.s === s).sort((a, b) => a.t0 - b.t0) };
  const land = (t, s) => ideal(t, s);
  for (let i = 0; i < n; i++) {
    const t = i / 30;
    for (const s of ['R', 'L']) {
      const F = foot[s], O = foot[s === 'R' ? 'L' : 'R'];
      if (F.sw && t >= F.sw.t1) { F.p = F.sw.keys.at(-1).p; F.h = F.sw.keys.at(-1).h; F.sw = null; }
      if (!F.sw) {
        const a = F.acts[0];
        if (a && t >= a.t0 - 1e-6) { F.acts.shift(); const nx = F.acts[0], t1 = nx ? Math.min(a.t1, Math.max(a.last + 0.1, nx.t0)) : a.t1, to = a.land ?? land(t1, s); F.sw = { t0: t, t1, keys: [{ t, p: F.p.clone(), v: new V(), h: F.h, x: 0 }, ...a.via, { t: t1, p: to.p, v: new V(), h: to.h, x: 0 }] }; }
        else if (!O.sw && !fixed.some(([a0, b0]) => t > a0 && t < b0)) {
          const q = quick, to = land(t + q + 0.12, s), far = to.p.clone().sub(F.p).setY(0).length() + 22 * Math.abs(wrap(to.h - F.h)), other = land(t + q + 0.12, s === 'R' ? 'L' : 'R'), farO = other.p.clone().sub(O.p).setY(0).length() + 22 * Math.abs(wrap(other.h - O.h));
          if (far > reachOut && far >= farO * 0.9 && (!a || a.t0 > t + q) && (!O.acts[0] || O.acts[0].t0 > t + q)) { const m = F.p.clone().lerp(to.p, 0.5); m.y = Math.max(F.p.y, to.p.y) + 7 + 0.06 * far; F.sw = { t0: t, t1: t + q, keys: [{ t, p: F.p.clone(), v: new V(), h: F.h, x: 0 }, { t: t + q * 0.5, p: m, v: to.p.clone().sub(F.p).setY(0).multiplyScalar(1.5 / q), h: F.h + wrap(to.h - F.h) * 0.5, x: -0.32 }, { t: t + q, p: to.p, v: new V(0, -20, 0), h: to.h, x: 0.06 }] }; }
        }
      }
      if (!F.sw) { F.P.push(F.p.clone()); F.Y.push(F.h); F.X.push(0); F.on.push(1); continue; }
      const K = F.sw.keys; let j = 0; while (j < K.length - 2 && t >= K[j + 1].t) j++; const A = K[j], B = K[j + 1], d = Math.max(1e-3, B.t - A.t), u = clamp((t - A.t) / d), u2 = u * u, u3 = u2 * u;
      F.P.push(A.p.clone().multiplyScalar(2 * u3 - 3 * u2 + 1).addScaledVector(A.v, (u3 - 2 * u2 + u) * d).addScaledVector(B.p, 3 * u2 - 2 * u3).addScaledVector(B.v, (u3 - u2) * d)); F.Y.push(A.h + wrap(B.h - A.h) * ease(0, 1, u)); F.X.push(A.x + (B.x - A.x) * (u * u * (3 - 2 * u)) - (j === 0 && B.x > -0.2 ? 0.5 * Math.sin(Math.PI * Math.min(1, u * 1.6)) : 0)); F.on.push(0);
    }
  }
  void ground; void side; return foot;
}
// Puts a foot down with its own turn and pitch
export function setFoot(at, f, s, p, h, x) {
  const q = yawQ(h).multiply(new Q().setFromAxisAngle(new V(1, 0, 0), -x)); reach(at, f.w, solve(at, f.w, f.hip), ['thigh' + s, 'calf' + s, 'foot' + s], p, 0.995); f.w[BI['foot' + s]].copy(q); f.w[BI['toe' + s]].copy(yawQ(h).multiply(new Q().setFromAxisAngle(new V(1, 0, 0), -Math.max(x, -0.12) * (x < 0 ? 1 : 1))));
}
// Upper arm and forearm given as directions: out to the side, down, ahead
export function arm(at, f, s, up, fore, turn, k = 1) { const J = (n) => new V(...at[BI[n + s]]), m = s === 'R' ? -1 : 1, D = (v) => new V(v[0] * m, -v[1], v[2]).normalize().applyQuaternion(turn), a = new Q().setFromUnitVectors(J('fore').sub(J('arm')).normalize().applyQuaternion(turn), D(up)).multiply(turn), b0 = J('hand').sub(J('fore')).normalize().applyQuaternion(a), b = new Q().setFromUnitVectors(b0, D(fore)).multiply(a); const hb = f.w[BI['hand' + s]].clone().invert(), fk = Array.from({ length: 15 }, (_, i) => BI[`f${(i / 3) | 0}${(i % 3) + 1}${s}`]).map((x) => [x, hb.clone().multiply(f.w[x])]); f.w[BI['arm' + s]].slerp(a, k); f.w[BI['fore' + s]].slerp(b, k); f.w[BI['hand' + s]].slerp(b, k); for (const [x, l] of fk) f.w[x].copy(f.w[BI['hand' + s]]).multiply(l); }
// Captured steps carried along a path: place(t) in centimetres; the stride follows the pace
export function along(at, { place, gait, still, n, t0 = 0, phase = 0, face, lag = 3 }) {
  const P = Array.from({ length: n + 8 }, (_, i) => place(t0 + (i - 4) / 30)), v = P.map((_, i) => (i && i < P.length - 1 ? P[i + 1].clone().sub(P[i - 1]).multiplyScalar(0.5) : new V())), sp = soft(v.map((q) => q.length()), 2); let h = null, ph = phase; const H = []; for (let i = 0; i < P.length; i++) { const w = sp[i] > 0.25 ? Math.atan2(v[i].x, v[i].z) : h ?? Math.atan2(v[i].x, v[i].z); h = h === null ? w : h + wrap(w - h) * clamp(sp[i] / 2); H.push(h); }
  const fr = [], hs = soft(H, lag); for (let i = 0; i < n; i++) { const s = sp[i + 4], go = clamp(s / (gait.mean * 0.72)), k = ease(0, 1, go), g = gait.at(ph), st = still(i); ph += s > 0.15 ? Math.max(s / gait.mean, 0.45 * go) : 0; let a = hs[i + 4]; if (face) a = face(t0 + i / 30, a); fr.push({ h: a, go: k, ph, hip: P[i + 4].clone().add(right(a).multiplyScalar(-g.side * 0)).setY(st.y + (g.y - st.y) * k), w: st.w.map((q, b) => yawQ(a).multiply(q.clone().slerp(g.w[b], k))) }); }
  return fr;
}
export const mixTo = (A, B, k) => { A.hip.lerp(B.hip, k); A.w.forEach((q, x) => q.slerp(B.w[x], k)); return A; };
// Timed path through points [t, x, d], metres in, centimetres out
export function path(keys) { const n = keys.length, tan = keys.map((k, i) => (!i || i === n - 1 || k[3] === 'stop' ? [0, 0] : [1, 2].map((c) => (keys[i + 1][c] - keys[i - 1][c]) / (keys[i + 1][0] - keys[i - 1][0])))); if (keys[0][3] !== 'stop') tan[0] = [1, 2].map((c) => (keys[1][c] - keys[0][c]) / (keys[1][0] - keys[0][0])); if (keys[n - 1][3] !== 'stop') tan[n - 1] = [1, 2].map((c) => (keys[n - 1][c] - keys[n - 2][c]) / (keys[n - 1][0] - keys[n - 2][0])); return (t) => { let i = 0; while (i < n - 2 && t > keys[i + 1][0]) i++; const A = keys[i], B = keys[i + 1], h = B[0] - A[0]; let u = (t - A[0]) / h; if (u < 0) return new V((A[1] + tan[i][0] * u * h) * 100, 0, -(A[2] + tan[i][1] * u * h) * 100); if (u > 1) return new V((B[1] + tan[i + 1][0] * (u - 1) * h) * 100, 0, -(B[2] + tan[i + 1][1] * (u - 1) * h) * 100); const u2 = u * u, u3 = u2 * u, H = [2 * u3 - 3 * u2 + 1, (u3 - 2 * u2 + u) * h, 3 * u2 - 2 * u3, (u3 - u2) * h], c = (k) => A[k + 1] * H[0] + tan[i][k] * H[1] + B[k + 1] * H[2] + tan[i + 1][k] * H[3]; return new V(c(0) * 100, 0, -c(1) * 100); }; }
