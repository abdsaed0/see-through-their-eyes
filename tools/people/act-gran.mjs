// The grandmother: waits, notices us, her face opens, she waves from wrist and elbow, then the smile grows
import { BI, Q, V, solve } from './mocap.mjs';
import { calm, chain, clamp, darts, ease, fingers, gaze, heading, plant, reach, write, yawQ } from './stage.mjs';
import { along, dir, noise, path, right, swing, watch } from './life.mjs';
import { gait } from './act-walkers.mjs';
import { grip, hand, lay, palm, track } from './hands.mjs';
import { rest } from './touch.mjs';
import { groundCm } from './street.mjs';

// Left wrist from the chest, finger and palm directions, finger bends
const LH = [-7.5, -20.5, 16], LF = [0.94, -0.2, 0.2], LN = [0.22, 0.04, -1], LB = [[0.12, 0.16, 0.1], [0.16, 0.18, 0.12], [0.2, 0.2, 0.14], [0.22, 0.2, 0.14]];
const { GRAN, camera } = await import('../../src/film/timeline.ts');
// Before she sees us: dry leaves off one pot, then the other, a hand to her back, and home to her place by the door
const POTS = [[-2.25, 52.8], [-2.25, 53.25]], KEEP = 36.95;
function garden(at, fr, { box, S, fl }) {
  const c = box('f_walk_neutral_01', at, 'f'), g0 = gait(at, c, { a: 0, b: c.n - 1 }), legs = /^(thigh|calf|foot|toe)/, names = Object.keys(BI), mean = g0.fr[0].w.map((q0, b) => { const v = [0, 0, 0, 0]; for (const f of g0.fr) { const q = f.w[b], k = q.dot(q0) < 0 ? -1 : 1; v[0] += q.x * k; v[1] += q.y * k; v[2] += q.z * k; v[3] += q.w * k; } return new Q(...v).normalize(); });
  // Short old steps at an honest pace
  const small = (w) => w.map((q, b) => (legs.test(names[b]) ? q.clone().slerp(mean[b], 0.42) : q)), g = { ...g0, mean: g0.mean * 0.56, at: (x) => { const f = g0.at(x); return { ...f, w: small(f.w), y: f.y - 0.6 }; } }, n = Math.round(KEEP * 30), base = fr.slice(0, n).map((f) => ({ hip: f.hip.clone(), w: f.w.map((q) => q.clone()) }));
  const A = [-1.84, 53.16], B = [-1.82, 53.66], hA = -0.86, hB = -0.74, way = path([[0, ...A, 'stop'], [11.2, ...A, 'stop'], [12.6, ...B, 'stop'], [32.1, ...B, 'stop'], [33.2, -1.62, 54.05], [34.6, -1.62, 54.8], [35.7, S.x / 100, -S.z / 100, 'stop'], [40, S.x / 100, -S.z / 100, 'stop']]), GY = GRAN.ry, inv = yawQ(-GY), turnTo = [[0, hA], [11.2, hA], [12.4, hB], [31.7, hB], [32.7, 2.75], [34.7, 2.9], [35.9, GY], [40, GY]], K = (L, t) => { let j = 0; while (j < L.length - 2 && t > L[j + 1][0]) j++; return L[j][1] + (L[j + 1][1] - L[j][1]) * ease(L[j][0], L[j + 1][0], t); };
  const out = along(at, { place: way, gait: g, still: (i) => { const f = base[Math.min(n - 1, i)]; return { y: f.hip.y - fl - 0.5, w: f.w.map((q) => inv.clone().multiply(q)) }; }, n, phase: 5, face: (t) => K(turnTo, t) }); plant(at, out, groundCm);
  const sole = out.map((f) => { const P = solve(at, f.w, f.hip); return ['L', 'R'].map((s) => [s, P[BI['foot' + s]].clone(), f.w[BI['foot' + s]].clone(), f.w[BI['toe' + s]].clone()]); });
  // Down to the leaves and up again, never the same depth twice
  const bend = [[0, 0.62], [1.6, 0.68], [4.3, 0.6], [5.2, 0.7], [8.6, 0.64], [10.2, 0.08], [11.4, 0.1], [12.8, 0.55], [14.2, 0.68], [17.0, 0.62], [19.6, 0.7], [21.2, -0.05], [24.6, -0.03], [26.0, 0.6], [28.3, 0.68], [30.6, 0.06], [32, 0]], top = (k) => new V(POTS[k][0] * 100, groundCm(POTS[k][0] * 100, -POTS[k][1] * 100), -POTS[k][1] * 100), leaf = (k, x, u, z) => top(k).add(new V(x, u, z)), wob = noise(31), wob2 = noise(44);
  const down = (h, r = 0) => palm(at, 'R', dir(h).multiplyScalar(0.75).add(new V(0, -0.65, 0)), right(h).multiplyScalar(-1).add(new V(0, -0.5 - r, 0))), P0 = (h, r, u, f) => right(h).multiplyScalar(r).addScaledVector(dir(h), f).add(new V(0, u, 0));
  const at0 = (i) => out[clamp(i, 0, n - 1)], pot = (t) => (t < 11.5 ? 0 : 1), side = (t, h) => at0(Math.round(t * 30)).hip.clone().add(P0(h, 23, -16, 30)), wr = (p, h) => p.clone().addScaledVector(dir(h), -9).add(new V(0, 10, 0));
  // Touch, choose, pinch, a short tug, and the leaf goes into the other hand
  const acts = [[0.9, 6, 47, 4], [3.1, -4, 50, 9], [6.0, 8, 44, 1], [8.0, 0, 51, 6], [13.6, 8, 48, 3], [15.8, -3, 53, 10], [18.4, 10, 46, -4], [20.1, 4, 52, 6], [26.6, 9, 49, 8], [28.6, 0, 47, 0]], keys = [{ t: -1, p: wr(leaf(0, 10, 56, 10), hA), q: down(hA), g: 0.2 }];
  for (const [t, x, u, z] of acts) { const h = pot(t) ? hB : hA, p = leaf(pot(t), x + 6, u, z + 5), q = down(h, 0.2 * Math.sin(t)), H = at0(Math.round((t + 1.2) * 30)).hip; keys.push({ t: t - 0.35, p: wr(p, h).add(P0(h, 2, 5, -4)), q, g: 0.15 }, { t, p: wr(p, h), q, g: 0.3, stop: true }, { t: t + 0.28, p: wr(p, h).add(new V(1.5, -1, 0)), q, g: 0.75, stop: true }, { t: t + 0.42, p: wr(p, h).add(P0(h, 2, 6, -6)), q, g: 0.8 }, { t: t + 1.0, p: H.clone().add(P0(h, -5, -8, 34)), q: palm(at, 'R', P0(h, -0.6, -0.5, 0.6), P0(h, -0.3, -0.9, 0)), g: 0.75, stop: true }, { t: t + 1.2, p: H.clone().add(P0(h, -5, -9, 34)), q: palm(at, 'R', P0(h, -0.6, -0.5, 0.6), P0(h, -0.3, -0.9, 0)), g: 0.2, stop: true }); }
  keys.sort((a, b) => a.t - b.t); const R = track(keys), on = (t) => 1 - ease(9.6, 10.5, t) * (1 - ease(12.3, 13.1, t)) - ease(21.1, 22, t) * (1 - ease(25.2, 26, t)) - ease(29.8, 30.8, t), back = (t) => ease(21.4, 22.3, t) * (1 - ease(24.6, 25.4, t));
  out.forEach((f, i) => { const t = i / 30, h = f.h, b = K(bend, t) + 0.025 * wob(t), ax = right(h).negate(); f.hip.addScaledVector(dir(h), -15 * Math.max(0, b)).add(new V(0, -7 * Math.max(0, b), 0)); swing(f, 'hips', ax, b * 0.45); swing(f, 'spine', ax, b * 0.28); swing(f, 'chest', ax, b * 0.2); swing(f, 'chest2', ax, b * 0.12); swing(f, 'spine', dir(h), 0.03 * wob2(t)); for (const [s, p, q, e] of sole[i]) { reach(at, f.w, solve(at, f.w, f.hip), ['thigh' + s, 'calf' + s, 'foot' + s], p, 0.996); f.w[BI['foot' + s]].copy(q); f.w[BI['toe' + s]].copy(e); } });
  const loose = base[600].w; out.forEach((f, i) => { const t = i / 30, h = f.h, k = clamp(on(t)), r = R(t), m = ease(30.6, 32, t); if (k > 0) { r.p.x += 0.5 * wob(t * 2); r.p.y += 0.4 * wob2(t * 2.3); hand(at, f, 'R', r.p, r.q, k); grip(at, f, 'R', r.g * k, 0.85); }
    // The left hand cups what she picked; between pots it lies closed at her waist
    const P = solve(at, f.w, f.hip), cup = f.hip.clone().add(P0(h, -9, -5 + 0.6 * wob(t), 33)), kL = (1 - m) * (1 - 0.0); hand(at, f, 'L', cup, palm(at, 'L', P0(h, 0.75, -0.1, 0.6), P0(h, 0.1, 0.95, -0.2)), kL); grip(at, f, 'L', 0.5 * kL, 0.8); const B0 = back(t); if (B0 > 0) hand(at, f, 'R', f.hip.clone().add(P0(h, 15, 12, -11)), palm(at, 'R', P0(h, -0.75, -0.35, -0.3), P0(h, -0.25, -0.1, 0.95)), B0); void P; void loose; });
  const street = new V(60, groundCm(60, -4600) + 110, -4600), sea = new V(260, groundCm(260, -6000) + 60, -6100), L = [[0, leaf(0, 6, 47, 4)]]; for (const [t, x, u, z] of acts) L.push([t - 0.62, leaf(pot(t), x + 4, u, z + 3)], [t + 0.55, (tt, i) => at0(i).hip.clone().add(P0(at0(i).h, -6, 0, 34)), 0.55]); L.push([9.55, leaf(0, 0, 45, 0)], [10.9, leaf(1, 4, 45, 4)], [21.5, sea], [23.2, street], [24.7, leaf(1, 5, 50, 5)], [30.2, (tt, i) => at0(i).hip.clone().add(P0(at0(i).h, -6, 0, 34)), 0.7], [31.5, null], [33.4, new V(-172, fl + 20, -5560)], [34.8, null], [35.6, street]); L.sort((a, b) => a[0] - b[0]);
  watch(at, out, 0, L, { seed: 7, stiff: 6.5, tilt: 0.6, down: 0.75, up: 0.3 });
  // The last steps melt into the performance that was already there
  for (let i = 0; i < n; i++) { const k = ease(35.75 * 30, KEEP * 30 - 1, i), f = out[i], e = base[i]; if (k > 0) { f.hip.lerp(e.hip, k); f.w.forEach((q, b) => q.slerp(e.w[b], k)); } fr[i] = { hip: f.hip, w: f.w }; } return { from: KEEP };
}
export function grandmother(at, { box, cmu, O }) {
  const idle = box('f_idle_neutral_03', at, 'f'), idle2 = box('f_idle_neutral_06', at, 'f'), wv = cmu('111_37', at), SEC = 72, N = SEC * 30, S = { x: GRAN.x * 100, z: -GRAN.d * 100 };
  const long = { ...idle2, W: idle2.W.slice(20, 1400), hips: idle2.hips.slice(20, 1400) }; long.n = long.W.length;
  const fr = chain(at, [{ clip: long, from: 0, to: 1090, face: GRAN.ry }, { clip: idle, from: 0, to: 490, fade: 40 }, { clip: idle, from: 90, to: 490, fade: 40 }, { clip: idle, from: 60, to: 480, fade: 40 }], { ...S, face: GRAN.ry }); fr.length = Math.min(fr.length, N);
  // Only the calm body comes from the long wait; busy hands are left out
  const still = idle.W[30];
  calm(wv.W.map((w) => ({ w })), /^(arm|fore|hand|clav|spine|chest)/, 1);
  // One wave: up (the lowering seen backwards), a loose beat that repeats, and down
  const H = wv.W.map(heading), arm = ['clavR', 'armR', 'foreR', 'handR'].map((n) => BI[n]), rel = (i) => { const c = wv.W[clamp(i, 0, wv.n - 1)], b = c[BI.chest2].clone().invert(), y = yawQ(-H[clamp(i, 0, wv.n - 1)]); return arm.map((x, k) => (k ? y : b).clone().multiply(c[x])); }, get = (f) => { const i = Math.floor(f), A = rel(i), B = rel(i + 1); return A.map((q, k) => q.slerp(B[k], f - i)); };
  const UP0 = 39.7, UP1 = 41.5, DN0 = 48.7, DN1 = 51.2;
  const base = (t) => (t < UP1 ? get(80 - 18 * ease(UP0, UP1 - 0.1, t)) : t > DN0 ? get(62 + 18 * ease(DN0, DN1, t)) : get(62));
  // Four gentle waves, each slower than the last, no two the same; wrist and fingers trail behind the forearm
  const beatT = [[41.0, 1.2], [43.4, 1.5], [45.2, 1.75], [48.8, 2.3]], size = [[41.0, 0], [41.8, 0.85], [42.7, 1], [43.8, 0.8], [45, 0.96], [46.4, 0.72], [47.6, 0.4], [48.7, 0]], lin = (K, t) => { if (t <= K[0][0]) return K[0][1]; for (let i = 0; i < K.length - 1; i++) if (t < K[i + 1][0]) return K[i][1] + (K[i + 1][1] - K[i][1]) * ease(K[i][0], K[i + 1][0], t); return K.at(-1)[1]; };
  const ph = [0]; for (let i = 1; i < 400; i++) ph[i] = ph[i - 1] + (Math.PI * 2) / 30 / lin(beatT, 41 + i / 30); const swing = (t) => { const u = clamp((t - 41) * 30, 0, 398), i = Math.floor(u), p = ph[i] + (ph[i + 1] - ph[i]) * (u - i); return lin(size, t) * (Math.sin(p) + 0.1 * Math.sin(2 * p + 1)); };
  const X = new V(1, 0, 0), Z = new V(0, 0, 1), Y0 = yawQ(GRAN.ry), turn = (f, n, ax, v) => { const q = new Q().setFromAxisAngle(ax.clone().applyQuaternion(Y0), v), i = BI[n], kids = tree[i]; for (const k of kids) f.w[k].premultiply(q); };
  const tree = fr[0].w.map((_, i) => at.map((_, k) => k).filter((k) => { let p = k; while (p >= 0 && p !== i) p = PAR[p]; return p === i; }));
  const P0 = (r, u, f) => new V(-r, u, f).applyQuaternion(Y0), fl = groundCm(S.x, S.z), D = darts(3, 0.03), scarfHand = palm(at, 'L', P0(...LF), P0(...LN)), tall = at[BI.eyeL][1];
  const drop = (n) => { for (const f of fr) f.w[BI[n]] && 0; void n; }; void drop;
  const eye = (t) => { const c = camera(Math.min(60, t), true).p; return new V(c[0] * 100, c[1] * 100, c[2] * 100); }, sea = new V(260, groundCm(260, -6000) + 60, -6100), street = new V(60, groundCm(60, -4600) + 110, -4600), wall = new V(150, groundCm(150, -5400) + 40, -5300);
  let laid = null; const LT = [[0.78, 0.1, 0.6], [0.55, 0.12, 0.82], [0.45, 0.16, 0.87]], LS = [0, 0.05, 0, -0.04, -0.1];
  const seen = [[0, street], [5, street], [6, sea], [13, sea], [14.2, wall], [18, wall], [19.4, street], [26, street], [27.2, sea], [33, sea], [34.0, wall], [36.6, wall], [37.7, 'eye'], [80, 'eye']];
  fr.forEach((f, i) => {
    const t = i / 30, br = Math.sin((t * 6.283) / 4.1 + 0.4 * Math.sin(t * 0.31)), sway = Math.sin(t * 0.43) + 0.6 * Math.sin(t * 0.97 + 1); fingers(f, still, 0.9);
    // Years in the back: rounded shoulders, neck forward; slow breath and weight that wanders
    turn(f, 'spine', X, 0.09 + 0.004 * br); turn(f, 'chest', X, 0.085 - 0.008 * br); turn(f, 'chest2', X, 0.07 - 0.008 * br); turn(f, 'neck', X, 0.12); turn(f, 'spine', Z, 0.006 * sway); turn(f, 'clavL', Z, 0.012 * br); turn(f, 'clavR', Z, -0.012 * br); turn(f, 'armL', X, -0.16); turn(f, 'armR', X, -0.05); turn(f, 'armR', Z, 0.035); f.hip.y -= 1.4; f.hip.x += 0.35 * sway;
    const up = ease(UP0 - 0.15, UP0 + 0.5, t) * (1 - ease(DN1 - 0.6, DN1 + 0.3, t));
    if (up > 0) { const c = f.w[BI.chest2], q = base(t), hb = f.w[BI.handR].clone(), fk = Array.from({ length: 15 }, (_, k) => BI[`f${(k / 3) | 0}${(k % 3) + 1}R`]).map((k) => [k, hb.clone().invert().multiply(f.w[k])]); const A = yawQ(GRAN.ry - 0.58); arm.forEach((x, k) => f.w[x].slerp((k ? A : c).clone().multiply(q[k]), up)); for (const [k, l] of fk) f.w[k].copy(f.w[BI.handR]).multiply(l.slerp(new Q(), 0.55 * up)); turn(f, 'spine', Z, 0.03 * up + 0.006 * swing(t));
      const op = ease(UP0 + 0.35, UP1 + 0.1, t) * (1 - ease(DN0 - 0.1, DN1 - 0.5, t)), P1 = solve(at, f.w, f.hip), E = P1[BI.foreR], W1 = P1[BI.handR], to = eye(t).setY(0).sub(new V(W1.x, 0, W1.z)).normalize(), out = P1[BI.armR].clone().sub(P1[BI.armL]).setY(0).normalize(), L1 = E.distanceTo(W1); out.addScaledVector(to, -out.dot(to)).normalize();
      const dir = (a) => new V(0, Math.cos(a), 0).addScaledVector(out, Math.sin(a)), d = dir(0.17 + 0.25 * swing(t)).addScaledVector(to, 0.3).normalize(), goal = E.clone().addScaledVector(d, L1), F = dir(0.05 + 0.25 * swing(t) + 0.27 * swing(t - 0.1)).addScaledVector(to, -0.02), N1 = to.clone().addScaledVector(out, -0.12 - 0.1 * swing(t - 0.05)).add(new V(0, -0.1, 0));
      hand(at, f, 'R', W1.clone().lerp(goal, op), palm(at, 'R', F, N1), op);
      const lo = 0.02 * Math.sin(t * 1.7), v = swing(t - 0.2) - swing(t - 0.1); lay(at, f, 'R', 0.92 * up, { bend: [0, [0.1 + lo, 0.2, 0.14], [0.2, 0.3 + lo, 0.2], [0.27 - lo, 0.36, 0.24], [0.2, 0.32 - lo, 0.22]], spread: [0, 0.09, 0.02, -0.05, -0.16], side: 0.34 * v, thumb: [[0.74, 0.28, 0.62], [0.52, 0.24, 0.82], [0.42, 0.2, 0.88]] }); }
    // The other hand rests on her waist, over the closed cardigan
    const P = solve(at, f.w, f.hip), c2 = P[BI.chest2], hold = c2.clone().add(P0(LH[0], LH[1], LH[2] + 0.25 * br)); const inn = P0(...LN).normalize(); if (!laid) { laid = rest(at, f, 'L', { from: hold, q: scarfHand, N: inn, bend: [0, ...LB], spread: LS, thumb: LT }); console.log(JSON.stringify(laid)); } hold.addScaledVector(inn, laid.d); hand(at, f, 'L', hold, scarfHand, 1); lay(at, f, 'L', 1, { bend: laid.bend, spread: LS, thumb: LT });
    let j = 0; while (j < seen.length - 2 && t > seen[j + 1][0]) j++; const pt = (q) => { const v = q === 'eye' ? eye(t) : q.clone(); v.y -= fl; return v; }, g0 = pt(seen[j][1]), g1 = pt(seen[j + 1][1]), T0 = seen[j][0], T1 = seen[j + 1][0], span = Math.min(1.1, T1 - T0), g = g0.clone().lerp(g1, ease(T1 - span, T1, t)), ge = g0.clone().lerp(g1, ease(T1 - span, T1 - span * 0.7, t));
    gaze(at, f, g, 0.86, { max: 0.95, share: [0.14, 0.4, 0.46], off: [0, 0] });
    // A small tilt of the head as the smile arrives, and one slow nod
    const tilt = 0.05 * ease(38.4, 40.5, t) + 0.075 * ease(52.6, 55.6, t) + 0.012 * Math.sin(t * 0.8), nod = 0.06 * Math.exp(-(((t - 56.6) / 0.42) ** 2)) + 0.03 * Math.exp(-(((t - 40.3) / 0.3) ** 2)); const fw = new V(0, 0, 1).applyQuaternion(f.w[BI.head]), rt = new V(1, 0, 0).applyQuaternion(f.w[BI.head]), roll = Math.asin(clamp(rt.y, -1, 1)); if (process.env.DBG && i % 60 === 0 && t > 36 && t < 60) console.log(t, 'pitch', (fw.y * 57.3).toFixed(0), 'roll', (roll * 57.3).toFixed(0), 'want', (Math.atan2(ge.y - solve(at, f.w, f.hip)[BI.eyeL].y, Math.hypot(ge.x - f.hip.x, ge.z - f.hip.z)) * 57.3).toFixed(0)); const q = new Q().setFromAxisAngle(fw, tilt - roll * 0.85).multiply(new Q().setFromAxisAngle(rt, nod)); f.w[BI.neck].premultiply(q.clone().slerp(new Q(), 0.6)); f.w[BI.head].premultiply(q); aim(at, f, ge, D(t));
  });
  const foot = plant(at, fr, () => fl + 0.5); fr.forEach((f, i) => { const t = i / 30; let j = 0; while (j < seen.length - 2 && t > seen[j + 1][0]) j++; void f; }); 
  const busy = garden(at, fr, { box, S, fl, eye, seen });
  // How her face changes, eyes always ahead of the mouth
  const face = fr.map((_, i) => { const t = i / 30, see = ease(37.6, 38.4, t), lift = see * (1 - 0.65 * ease(39.2, 40.6, t)) + 0.25 * ease(52.4, 54, t), eyes = 0.15 + 0.6 * ease(37.9, 39.2, t) + 0.75 * ease(51.6, 54.6, t), mouth = 0.18 + 0.52 * ease(38.1, 39.8, t) + 1.08 * ease(52.2, 56.2, t);
    // The cloth follows the arm a moment later, and its fringe swings on
    const T = t - 0.12, dr = ease(UP0, UP1 + 0.2, T) * (1 - ease(DN0, DN1 + 0.3, T)) * (1 + 0.1 * swing(T)), sw = 0.9 * swing(t - 0.28) + 0.8 * Math.sin((t - UP1) * 5.2) * Math.exp(-Math.max(0, t - UP1) * 1.3) * ease(UP0, UP1, t) + 0.7 * Math.sin((t - DN1) * 5) * Math.exp(-Math.max(0, t - DN1) * 1.2) * ease(DN0, DN1, t) + 0.22 * Math.sin(t * 1.1) + 0.12 * Math.sin(t * 2.6 + 1);
    return [lift, eyes, mouth, dr, sw].map((x) => +x.toFixed(3)); });
  write(`${O}grandmother.motion.bin`, fr, { start: 0, loops: [[0, 36.9, 1.2, 29.6], [40, 49.5, 42.2, 48.4], [57, 99, 60, 71]], face });
  return { busy, frames: fr.length, slip: +foot.slip.toFixed(2), hand: solve(at, fr[1320].w, fr[1320].hip)[BI.handR].clone().sub(new V(S.x, fl, S.z)).toArray().map(Math.round) };
}
import { PARENT as PAR } from './model.mjs';
import { aimEyes as aim } from './stage.mjs';
export const ACTS = { grandmother };
