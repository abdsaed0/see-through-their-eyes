// A light kick, like a child playing alone: a few easy steps, a loose swing from the hip, and the swing becomes the first step of the run
import { BI, Q, V, solve } from './mocap.mjs';
import { calm, chain, clamp, ease, heading, plant, reach, wrists, yawQ } from './stage.mjs';
import { along, path, right, setFoot, soft, swing, wrap } from './life.mjs';
import { gait, level, loopOf } from './act-walkers.mjs';
import { groundCm } from './street.mjs';
const BK = +(process.env.BK ?? 8), ST = +(process.env.ST ?? 15), LD = +(process.env.LD ?? 4), HF = +(process.env.HF ?? 4), TO = +(process.env.TO ?? 7), PB = +(process.env.PB ?? 4), GAP = +(process.env.GAP ?? 13), GW = +(process.env.GW ?? 0.4);
export const START = 619 / 30, LAND = 0.36;
const g = (p) => groundCm(p.x, p.z);
// v 'steps': his kick is one of his own walking steps; v 'soft': the gentlest captured kick, held upright
export function lightKick(at, { cmu, HIT, F, tee, tip, v = 'steps', from, stance, sy }) {
  const psi = Math.atan2(F.x, F.z), n = Math.round((HIT + 0.9 - START) * 30), iH = Math.round((HIT - START) * 30), S = right(psi), want = tee.clone().addScaledVector(S, -15.5).addScaledVector(F, -ST), y0 = at[BI.footR][1]; let fr, note = {};
  const flat = (a) => a.clone().setY(0);
  if (v === 'steps') {
    const c = cmu('35_01', at); level(c, -0.12); c.W.forEach((w) => wrists({ w }, 0.4)); calm(c.W.map((w) => ({ w })), /^(arm|fore|hand|clav|head|neck|spine|chest)/, 1); const w = gait(at, c, loopOf(c, 28));
    const make = (phase, off, side) => { const at0 = (k, s = 0) => { const p = tee.clone().addScaledVector(F, k + off).addScaledVector(S, s + side); return [p.x / 100, -p.z / 100]; }, a = [from.x / 100, -from.z / 100]; return along(at, { place: path([[START, ...a, 'stop'], [START + 0.3, a[0] + (at0(-14)[0] - a[0]) * 0.1, a[1] + (at0(-14)[1] - a[1]) * 0.1], [HIT - 0.2, ...at0(-14 - BK - 15)], [HIT, ...at0(-14 - BK)], [HIT + 0.36, ...at0(HF + 13)], [HIT + 0.95, ...at0(142)]]), gait: w, still: () => ({ y: sy, w: stance }), n, t0: START, phase, lag: 5, face: (t, h) => heading0 + wrap(psi - heading0) * ease(START, START + 0.7, t) + 0 * h }); }, heading0 = Math.atan2(tee.x - from.x, tee.z - from.z);
    // Whichever foot starts, the left one carries him and the right one is passing it when the ball is there
    let best, off = 0, side = 0; for (let it = 0; it < 4; it++) { best = [1e9]; for (let p = 0; p < w.len; p++) { const q = make(p, off, side), at1 = (k) => solve(at, q[iH + k].w, q[iH + k].hip), L = [-LD, -LD + 2, 0, 3].map((k) => at1(k)[BI.footL]), e = L[0].distanceTo(L[1]) * 1.5 + L[1].distanceTo(L[2]) + L[2].distanceTo(L[3]) + Math.max(0, GAP - L[2].clone().sub(q[iH].hip).dot(F)) * GW; if (e < best[0]) best = [e, p, L[2].clone().sub(q[iH].hip).dot(F), 0]; }
      for (let k = 0; k < 3; k++) { const q = make(best[1], off, side), P = solve(at, q[iH].w, q[iH].hip)[BI.footL], d = want.clone().sub(P); off += d.dot(F) * 0.8; side += d.dot(S) * 0.8; } }
    fr = make(best[1], off, side); note = { phase: best[1], rel: Math.round(best[2]), err: Math.round(best[0]), off: Math.round(off), side: Math.round(side), step: +(w.mean * 0.3).toFixed(2) };
  } else {
    const c = cmu('10_01', at); level(c, -0.12); c.W.forEach((w) => wrists({ w }, 0.4)); calm(c.W.map((w) => ({ w })), /^(arm|fore|hand|clav|head|neck)/, 2); const PK = 148, came = Math.atan2(c.hips[PK].x - c.hips[PK - 20].x, c.hips[PK].z - c.hips[PK - 20].z);
    const q = chain(at, [{ clip: c, from: Math.max(0, PK - iH), to: Math.min(c.n - 1, PK + n - iH - 1), face: psi - (came - heading(c.W[PK - iH])) }], { x: 0, z: 0, face: psi }), d = want.clone().sub(solve(at, q[iH].w, q[iH].hip)[BI.footL]); d.y = 0; const e = flat(from).sub(flat(q[0].hip).add(d)); q.forEach((f, i) => { f.hip.add(d).addScaledVector(e, 1 - ease(0, iH - 10, i)); f.h = heading(f.w); f.go = 1; });
    // He stays tall: the dip of the capture is almost taken out and the back comes up
    const ys = soft(q.map((f) => f.hip.y), 3); q.forEach((f, i) => { f.hip.y += (sy - 1 - ys[i]) * 0.88; const u = new V(0, 1, 0).applyQuaternion(f.w[BI.chest2]), ax = new V().crossVectors(u, new V(0, 1, 0)), a = Math.asin(clamp(ax.length())); if (a > 0.1) swing(f, 'spine', ax.normalize(), (a - 0.1) * 0.75); }); fr = q; note = { shift: e.toArray().map(Math.round) };
  }
  const slip = plant(at, fr, groundCm);
  // The swing: off the ground behind him, to knee height, loosely down, through the ball, on to the first step
  const pit = (h, x) => yawQ(h).multiply(new Q().setFromAxisAngle(new V(1, 0, 0), -x)), toeOff = new V(...at[BI.toeR]).sub(new V(...at[BI.footR])), yaw = psi - 0.1, xH = -0.13, touch = tee.clone().setY(g(tee) + 5.2).addScaledVector(F, -9.25 - tip), A = touch.clone().sub(toeOff.clone().applyQuaternion(pit(yaw, xH))), aim = (k, y, s = 0) => { const p = A.clone().addScaledVector(F, k).addScaledVector(S, s); return p.setY(g(p) + y); };
  const off = iH - TO, P0 = solve(at, fr[off].w, fr[off].hip)[BI.footR].clone(), P1 = solve(at, fr[off - 1].w, fr[off - 1].hip)[BI.footR], land = aim(68, y0 + 0.5, 1.5), K = [{ t: off, p: P0, v: P0.clone().sub(P1), x: -0.45 }, { t: iH - PB, p: aim(-40, 21, 1), v: F.clone().multiplyScalar(1.2).setY(-0.1), x: -1.0 }, { t: iH, p: A.clone(), v: F.clone().multiplyScalar(13.8).setY(0.2), x: xH }, { t: iH + 3, p: aim(36, 17), v: F.clone().multiplyScalar(7.6).setY(2.2), x: -0.12 }, { t: iH + 6, p: aim(55, 20), v: F.clone().multiplyScalar(3.8).setY(-0.6), x: 0.02 }, { t: iH + Math.round(LAND * 30), p: land, v: F.clone().multiplyScalar(0.8).setY(-1.2), x: 0.08 }];
  const foot = (i) => { let j = 0; while (j < K.length - 2 && i >= K[j + 1].t) j++; const a = K[j], b = K[j + 1], d = b.t - a.t, u = clamp((i - a.t) / d), u2 = u * u, u3 = u2 * u; return { p: a.p.clone().multiplyScalar(2 * u3 - 3 * u2 + 1).addScaledVector(a.v, (u3 - 2 * u2 + u) * d).addScaledVector(b.p, 3 * u2 - 2 * u3).addScaledVector(b.v, (u3 - u2) * d), x: a.x + (b.x - a.x) * u * u * (3 - 2 * u) }; };
  // Arms answer the swing, loosely, from a little before to a little after
  fr.forEach((f, i) => { const t = (i - iH) / 30; if (Math.abs(t) < 0.75) { const k1 = Math.exp(-(((t + 0.06) / 0.2) ** 2)), k2 = Math.exp(-(((t - 0.12) / 0.17) ** 2)); swing(f, 'armL', F, -0.42 * k1 - 0.1 * k2); swing(f, 'armL', S, -0.3 * k1 + 0.45 * k2); swing(f, 'armR', F, 0.3 * k1 + 0.22 * k2); swing(f, 'armR', S, 0.3 * k1 - 0.3 * k2); swing(f, 'foreL', S, 0.25 * (k1 + k2)); swing(f, 'foreR', S, 0.25 * (k1 + k2)); } });
  const end = K.at(-1).t; for (let i = off; i <= end + 3 && i < n; i++) { const q = foot(Math.min(i, end)), f = fr[i], k = ease(off - 1, off + 3, i), P = solve(at, f.w, f.hip)[BI.footR];
    // The hip opens behind and turns through with the leg; the far arm answers
    const PL = solve(at, f.w, f.hip)[BI.footL].clone(), qL = [f.w[BI.footL].clone(), f.w[BI.toeL].clone()], t = (i - iH) / 30, a = -0.16 * Math.exp(-(((t + 0.17) / 0.09) ** 2)) + 0.26 * Math.exp(-(((t - 0.05) / 0.13) ** 2)); swing(f, 'hips', new V(0, 1, 0), a); swing(f, 'spine', new V(0, 1, 0), -a * 1.5); swing(f, 'spine', S, 0.05 * Math.exp(-(((t - 0.06) / 0.14) ** 2)));
    reach(at, f.w, solve(at, f.w, f.hip), ['thighL', 'calfL', 'footL'], PL, 0.997); f.w[BI.footL].copy(qL[0]); f.w[BI.toeL].copy(qL[1]);
    setFoot(at, f, 'R', P.clone().lerp(q.p, k), yaw + (heading(f.w) - yaw) * ease(iH + 5, end, i), q.x); }
  return { fr, iH, slip: +slip.slip.toFixed(1), note, landing: end };
}
