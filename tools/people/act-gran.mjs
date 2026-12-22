// The grandmother: waits, notices us, her face opens, she waves from wrist and elbow, then the smile grows
import { BI, Q, V, solve } from './mocap.mjs';
import { calm, chain, clamp, darts, ease, fingers, gaze, heading, plant, write, yawQ } from './stage.mjs';
import { grip, hand, palm } from './hands.mjs';
import { groundCm } from './street.mjs';
import { loopOf } from './act-walkers.mjs';
const { GRAN, camera } = await import('../../src/film/timeline.ts');
export function grandmother(at, { box, cmu, O }) {
  const idle = box('f_idle_neutral_03', at, 'f'), idle2 = box('f_idle_neutral_06', at, 'f'), wv = cmu('111_37', at), SEC = 72, N = SEC * 30, S = { x: GRAN.x * 100, z: -GRAN.d * 100 };
  const long = { ...idle2, W: idle2.W.slice(20, 1400), hips: idle2.hips.slice(20, 1400) }; long.n = long.W.length;
  const fr = chain(at, [{ clip: long, from: 0, to: 1090, face: GRAN.ry }, { clip: idle, from: 0, to: 490, fade: 40 }, { clip: idle, from: 90, to: 490, fade: 40 }, { clip: idle, from: 60, to: 480, fade: 40 }], { ...S, face: GRAN.ry }); fr.length = Math.min(fr.length, N);
  // Only the calm body comes from the long wait; busy hands are left out
  const still = idle.W[30], h0 = heading(still);
  calm(wv.W.map((w) => ({ w })), /^(arm|fore|hand|clav|spine|chest)/, 1);
  // One wave: up (the lowering seen backwards), a loose beat that repeats, and down
  const H = wv.W.map(heading), arm = ['clavR', 'armR', 'foreR', 'handR'].map((n) => BI[n]), rel = (i) => { const c = wv.W[clamp(i, 0, wv.n - 1)], b = c[BI.chest2].clone().invert(), y = yawQ(-H[clamp(i, 0, wv.n - 1)]); return arm.map((x, k) => (k ? y : b).clone().multiply(c[x])); }, get = (f) => { const i = Math.floor(f), A = rel(i), B = rel(i + 1); return A.map((q, k) => q.slerp(B[k], f - i)); };
  let b = [1e9]; for (let i = 0; i < 26; i++) for (let j = i + 22; j < 62; j++) { const c = rel(i).reduce((s, q, k) => s + q.angleTo(rel(j)[k]), 0) + rel(i + 1).reduce((s, q, k) => s + q.angleTo(rel(j + 1)[k]), 0) - (j - i) * 0.006; if (c < b[0]) b = [c, i, j]; } const [, a, z] = b, UP0 = 39.7, UP1 = 41.5, DN0 = 48.9, DN1 = 50.7; void H; void loopOf; void h0;
  // Slower, uneven beats: a tired, happy arm
  const wave = (t) => { if (t < UP1) return get(80 - (80 - 62) * ease(UP0, UP1 - 0.1, t)); if (t > DN0) return get(62 + 18 * ease(DN0, DN1, t)); const s = t - UP1, ph = s * 30 * 0.8 + 2.2 * Math.sin(s * 1.3), L = z - a, m = ph % L, q = get(a + m), F = 8; if (m > L - F) { const p = get(Math.max(0, a - (L - m))), k = ease(-1, F, F - (L - m)); q.forEach((x, i) => x.slerp(p[i], k)); } const e = Math.min(ease(UP1, UP1 + 0.45, t), 1 - ease(DN0 - 0.45, DN0, t)), c = get(62); return c.map((x, i) => x.slerp(q[i], e)); };
  const X = new V(1, 0, 0), Z = new V(0, 0, 1), Y0 = yawQ(GRAN.ry), turn = (f, n, ax, v) => { const q = new Q().setFromAxisAngle(ax.clone().applyQuaternion(Y0), v), i = BI[n], kids = tree[i]; for (const k of kids) f.w[k].premultiply(q); };
  const tree = fr[0].w.map((_, i) => at.map((_, k) => k).filter((k) => { let p = k; while (p >= 0 && p !== i) p = PAR[p]; return p === i; }));
  const P0 = (r, u, f) => new V(-r, u, f).applyQuaternion(Y0), fl = groundCm(S.x, S.z), D = darts(3, 0.03), scarfHand = palm(at, 'L', P0(0.96, -0.12, 0.1), P0(0.1, 0.05, -1)), tall = at[BI.eyeL][1];
  const drop = (n) => { for (const f of fr) f.w[BI[n]] && 0; void n; }; void drop;
  const eye = (t) => { const c = camera(Math.min(60, t), true).p; return new V(c[0] * 100, c[1] * 100, c[2] * 100); }, sea = new V(260, groundCm(260, -6000) + 60, -6100), street = new V(60, groundCm(60, -4600) + 110, -4600), wall = new V(150, groundCm(150, -5400) + 40, -5300);
  const seen = [[0, street], [5, street], [6, sea], [13, sea], [14.2, wall], [18, wall], [19.4, street], [26, street], [27.2, sea], [33, sea], [34.0, wall], [36.6, wall], [37.7, 'eye'], [80, 'eye']];
  fr.forEach((f, i) => {
    const t = i / 30, br = Math.sin((t * 6.283) / 4.1 + 0.4 * Math.sin(t * 0.31)), sway = Math.sin(t * 0.43) + 0.6 * Math.sin(t * 0.97 + 1); fingers(f, still, 0.9);
    // Years in the back: rounded shoulders, neck forward; slow breath and weight that wanders
    turn(f, 'spine', X, 0.09 + 0.004 * br); turn(f, 'chest', X, 0.085 - 0.008 * br); turn(f, 'chest2', X, 0.07 - 0.008 * br); turn(f, 'neck', X, 0.12); turn(f, 'spine', Z, 0.006 * sway); turn(f, 'clavL', Z, 0.012 * br); turn(f, 'clavR', Z, -0.012 * br); turn(f, 'armL', X, -0.16); turn(f, 'armR', X, -0.05); turn(f, 'armR', Z, 0.035); f.hip.y -= 1.4; f.hip.x += 0.35 * sway;
    const up = ease(UP0 - 0.15, UP0 + 0.5, t) * (1 - ease(DN1 - 0.6, DN1 + 0.3, t));
    if (up > 0) { const c = f.w[BI.chest2], q = wave(t), hb = f.w[BI.handR].clone(), fk = Array.from({ length: 15 }, (_, k) => BI[`f${(k / 3) | 0}${(k % 3) + 1}R`]).map((k) => [k, hb.clone().invert().multiply(f.w[k])]); const A = yawQ(GRAN.ry - 0.58); arm.forEach((x, k) => f.w[x].slerp((k ? A : c).clone().multiply(q[k]), up)); for (const [k, l] of fk) f.w[k].copy(f.w[BI.handR]).multiply(l.slerp(new Q(), 0.55 * up)); turn(f, 'spine', Z, 0.03 * up); }
    // The other hand keeps her shawl closed
    const P = solve(at, f.w, f.hip), c2 = P[BI.chest2], hold = c2.clone().add(P0(-12.5, -tall * 0.185 + 0.4 * br, 10.4 + 0.3 * Math.sin(t * 0.7))); hand(at, f, 'L', hold, scarfHand, 1); grip(at, f, 'L', 0.8, 0.42, 0);
    let j = 0; while (j < seen.length - 2 && t > seen[j + 1][0]) j++; const pt = (q) => { const v = q === 'eye' ? eye(t) : q.clone(); v.y -= fl; return v; }, g0 = pt(seen[j][1]), g1 = pt(seen[j + 1][1]), T0 = seen[j][0], T1 = seen[j + 1][0], span = Math.min(1.1, T1 - T0), g = g0.clone().lerp(g1, ease(T1 - span, T1, t)), ge = g0.clone().lerp(g1, ease(T1 - span, T1 - span * 0.7, t));
    gaze(at, f, g, 0.86, { max: 0.95, share: [0.14, 0.4, 0.46], off: [0, 0] });
    // A small tilt of the head as the smile arrives, and one slow nod
    const tilt = 0.05 * ease(38.4, 40.5, t) + 0.11 * ease(52.6, 55.6, t) + 0.012 * Math.sin(t * 0.8), nod = 0.06 * Math.exp(-(((t - 56.6) / 0.42) ** 2)) + 0.03 * Math.exp(-(((t - 40.3) / 0.3) ** 2)); const fw = new V(0, 0, 1).applyQuaternion(f.w[BI.head]), rt = new V(1, 0, 0).applyQuaternion(f.w[BI.head]), roll = Math.asin(clamp(rt.y, -1, 1)); if (process.env.DBG && i % 60 === 0 && t > 36 && t < 60) console.log(t, 'pitch', (fw.y * 57.3).toFixed(0), 'roll', (roll * 57.3).toFixed(0), 'want', (Math.atan2(ge.y - solve(at, f.w, f.hip)[BI.eyeL].y, Math.hypot(ge.x - f.hip.x, ge.z - f.hip.z)) * 57.3).toFixed(0)); const q = new Q().setFromAxisAngle(fw, tilt - roll * 0.85).multiply(new Q().setFromAxisAngle(rt, nod)); f.w[BI.neck].premultiply(q.clone().slerp(new Q(), 0.6)); f.w[BI.head].premultiply(q); aim(at, f, ge, D(t));
  });
  const foot = plant(at, fr, () => fl + 0.5); fr.forEach((f, i) => { const t = i / 30; let j = 0; while (j < seen.length - 2 && t > seen[j + 1][0]) j++; void f; }); 
  // How her face changes, eyes always ahead of the mouth
  const face = fr.map((_, i) => { const t = i / 30, see = ease(37.7, 38.5, t), lift = see * (1 - 0.7 * ease(39.2, 40.6, t)), eyes = 0.12 + 0.28 * ease(38.3, 40.2, t) + 0.75 * ease(51.4, 54.4, t), mouth = 0.2 + 0.2 * ease(39.0, 41.6, t) + 0.9 * ease(52.4, 56.6, t); return [lift, eyes, mouth].map((x) => +x.toFixed(3)); });
  write(`${O}grandmother.motion.bin`, fr, { start: 0, loops: [[0, 36, 4, 34], [40, 49.5, 42.2, 48.4], [57, 99, 60, 71]], face });
  return { frames: fr.length, beat: [a, z], slip: +foot.slip.toFixed(2), hand: solve(at, fr[1320].w, fr[1320].hip)[BI.handR].clone().sub(new V(S.x, fl, S.z)).toArray().map(Math.round) };
}
import { PARENT as PAR } from './model.mjs';
import { aimEyes as aim } from './stage.mjs';
export const ACTS = { grandmother };
