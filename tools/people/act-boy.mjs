// The boy: keeps the ball up, loses it, wins it back, traps it, steps back, kicks along one line, chases it, stops it and dribbles on
import { BI, Q, V, solve } from './mocap.mjs';
import fs from 'fs';
import { calm, clamp, ease, fingers, heading, plant, reach, write, wrists, yawQ } from './stage.mjs';
import { along, arm, dir, feet, mixTo, noise, path, right, setFoot, soft, softV, swing, watch, wrap as turnTo } from './life.mjs';
import { groundCm } from './street.mjs';
import { gait, level, loopOf } from './act-walkers.mjs';
import { START, lightKick } from './act-kick.mjs';
import { pack, posed } from './touch.mjs';
const { TOUCHES } = await import('../../src/film/juggle.ts');
const { BR, HIT, LINE, TEE, STOP, ballAt, reachAt } = await import('../../src/film/ball.ts');
const TIP = 4.8, ball = (t) => { const b = ballAt(t); return new V(b[0] * 100, b[1] * 100, b[2] * 100); };
function captured(at, { box, cmu }) { const idle = box('m_idle_neutral_02', at, 'm'), run = cmu(process.env.JOG ?? '16_35', at); level(run, -0.1); run.W.forEach((w) => wrists({ w }, 0.45)); calm(run.W.map((w) => ({ w })), /^(arm|fore|hand|clav|head|neck|spine|chest)/, 1); return { idle, run }; }
export { Q, yawQ };
// No foot, shin or knee inside the ball, no toes under the paving: each leg eases aside just as far as it has to
function clear(at, all, g) {
  const p = pack('boy'), nm = Object.keys(BI), ids = [...new Set(p.a.idx)], of = (s) => ids.filter((i) => new RegExp('^(foot|toe|calf|thigh)' + s + '$').test(nm[p.a.si[i * 4]])), L = { R: of('R'), L: of('L') }, low = (i) => /^(foot|toe)/.test(nm[p.a.si[i * 4]]), deep = [];
  for (let it = 0; it < 6; it++) { let worst = 0, floor = 0; const D = { R: [], L: [] };
    all.forEach((f, i) => { const b = ball(i / 30); for (const s of ['R', 'L']) { const d = new V(); let m = 0.35, n = null, bone = '', up = 0; for (const v of posed(p, f, L[s])) { const r = v.p.clone().sub(b), k = BR * 100 - r.length(); if (k > m) { m = k; n = r.normalize(); bone = nm[p.a.si[v.i * 4]]; } if (low(v.i)) up = Math.max(up, g(v.p.x, v.p.z) - v.p.y - 1.5); } if (n) { const J = solve(at, f.w, f.hip); if (bone.startsWith('thigh')) d.copy(J[BI['foot' + s]]).sub(J[BI['thigh' + s]]).normalize().multiplyScalar(m); else d.addScaledVector(n, m * (bone.startsWith('calf') ? 1.5 : 1)); worst = Math.max(worst, m); } d.y = Math.max(d.y, up); floor = Math.max(floor, up); D[s].push(d); } });
    deep.push([worst.toFixed(1), floor.toFixed(1)].join('/'));
    for (const s of ['R', 'L']) { const N = all.length, W = D[s].map((d, i) => { const o = d.clone(); for (let j = -3; j <= 3; j++) { const q = D[s][clamp(i + j, 0, N - 1)], k = 1 - Math.abs(j) * 0.25; if (q.length() * k > o.length()) o.copy(q).multiplyScalar(k); } return o; }), S = softV(W, 0.8); all.forEach((f, i) => { if (S[i].length() < 0.05) return; const foot = f.w[BI['foot' + s]].clone(), toe = f.w[BI['toe' + s]].clone(), P = solve(at, f.w, f.hip); reach(at, f.w, P, ['thigh' + s, 'calf' + s, 'foot' + s], P[BI['foot' + s]].clone().add(S[i]), 0.995); f.w[BI['foot' + s]].copy(foot); f.w[BI['toe' + s]].copy(toe); }); } }
  return deep.join(' ');
}
const RUN = HIT + 0.3, SEC = 43, WAY = process.env.KICK ?? 'steps';
export function boyKick(at, ctx) {
  const old = captured(at, ctx), FL = new V(LINE[0], 0, LINE[1]), SR = right(Math.atan2(FL.x, FL.z)), tee = new V(TEE[0] * 100, 0, TEE[1] * 100), y0 = at[BI.footR][1], N = Math.round((START + 0.4) * 30), J0 = 0, wob = [1, 2, 3, 4, 5, 6].map(noise), g = (x, z) => groundCm(x, z);
  const place = (x, z) => new V(x, g(x, z) + y0, z), T = TOUCHES.map((q) => ({ ...q, c: new V(...q.p).multiplyScalar(100) }));
  // Where his middle wants to be, and which way he faces
  const back = [[19.04, null], [19.42, 40], [19.8, 95], [20.25, 158]], endC = tee.clone().addScaledVector(FL, -143).addScaledVector(SR, -24), endH = Math.atan2(tee.x - endC.x, tee.z - endC.z);
  const marks = T.map((q) => ({ t: q.t, c: q.c.clone().addScaledVector(dir(q.h), q.k === 'foot' ? -(process.env.OT ?? 45) : q.k === 'knee' ? -36 : -38).setY(0), h: q.h })); { const l = marks.at(-1); marks.push({ t: 19.0, c: l.c.clone(), h: l.h }, ...back.slice(1).map(([t], i) => ({ t, c: l.c.clone().lerp(endC.clone().setY(0), [0.22, 0.62, 1][i]), h: l.h + turnTo(endH - l.h) * [0.2, 0.6, 1][i] })), { t: 22, c: endC.clone().setY(0), h: endH }); }
  const at1 = (t) => { let i = 0; while (i < marks.length - 2 && t > marks[i + 1].t) i++; const A = marks[i], B = marks[i + 1], u = ease(0, 1, clamp((t - A.t) / (B.t - A.t))); return { c: A.c.clone().lerp(B.c, u), h: A.h + turnTo(B.h - A.h) * u }; };
  const ideal = (t, s) => { const q = at1(t), k = s === 'R' ? 1 : -1, a = q.c.clone().addScaledVector(right(q.h), k * (8.5 + 1.5 * wob[0](t * 3 + k))).addScaledVector(dir(q.h), 2.5 * wob[1](t * 2.3 + k)); return { p: place(a.x, a.z), h: q.h - k * 0.16 }; };
  // Contacts as the foot sees them: ankle place, speed and pitch at the instant of touch
  const acts = [], ankle = (c, h, x, k) => { const q = yawQ(h).multiply(new Q().setFromAxisAngle(new V(1, 0, 0), -x)); return k === 'foot' ? c.clone().sub(new V(0, 11.6, 10.6).applyQuaternion(q)) : c.clone(); };
  T.forEach((q, i) => {
    if (q.k === 'flick') return; const h = q.h - (q.s === 'R' ? 0.05 : -0.05), nx = T[i + 1];
    if (q.k === 'foot') { const x = 0.14 + 0.08 * wob[2](q.t * 5), p = ankle(q.c, h, x, 'foot'), F = dir(h); const ds = [T[i - 1], nx].map((o, k) => (o ? clamp(Math.abs(o.t - q.t) * 0.51, 0.21, k ? 0.27 : 0.32) : 0.25)); acts.push({ s: q.s, t0: q.t - ds[0], last: q.t + 0.03, t1: q.t + ds[1], via: [{ t: q.t - 0.13, p: p.clone().addScaledVector(F, -7).add(new V(0, -14, 0)), v: F.clone().multiplyScalar(70).setY(105), h, x: -0.1 }, { t: q.t, p, v: F.clone().multiplyScalar(18).setY(78), h, x }, { t: q.t + 0.07, p: p.clone().addScaledVector(F, 1.5).add(new V(0, 3.2, 0)), v: F.clone().multiplyScalar(-20).setY(-10), h, x: x + 0.05 }] }); }
    if (q.k === 'knee') { const F = dir(h), k = q.c.clone().addScaledVector(F, 1).add(new V(0, -BR * 100 - 6.4, 0)), p = k.clone().addScaledVector(F, -6).add(new V(0, -27, 0)); acts.push({ s: q.s, t0: q.t - 0.27, last: q.t + 0.04, t1: q.t + 0.27, via: [{ t: q.t - 0.15, p: p.clone().addScaledVector(F, -9).add(new V(0, -15, 0)), v: F.clone().multiplyScalar(60).setY(115), h, x: -0.4 }, { t: q.t, p, v: new V(0, 62, 0), h, x: -0.32 }, { t: q.t + 0.08, p: p.clone().add(new V(0, 2.6, 0)), v: new V(0, -20, 0), h, x: -0.25 }] }); }
    if (q.k === 'sole') {
      const F = dir(h), b = (t) => ball(t), on = (t) => { const c = b(t); return { t, p: new V(c.x, c.y + BR * 100 + 6.2, c.z).addScaledVector(F, -4.5), v: new V(), h, x: 0.24 }; }, U = q.until, flick = nx?.k === 'flick', via = [{ t: q.t - 0.18, p: on(q.t).p.clone().addScaledVector(F, -9).add(new V(0, 7, 0)), v: F.clone().multiplyScalar(60), h, x: 0.3 }, on(q.t)];
      const held = flick ? T[i].t + 0.2 : U; via.push({ ...on(Math.min(U, held)) }); if (flick) { via.push({ ...on((held + U) / 2) }, { ...on(U) }); const under = b(nx.t).clone(), f = under.clone().addScaledVector(F, -BR * 100 - 8.5); via.push({ t: (U + nx.t) / 2 - 0.01, p: f.clone().addScaledVector(F, -5).setY(g(f.x, f.z) + y0 + 5), v: new V(0, -60, 0), h, x: 0.05 }, { t: nx.t, p: f.clone().addScaledVector(F, 5).setY(g(f.x, f.z) + y0 + 0.5), v: F.clone().multiplyScalar(40), h, x: 0.12 }); const e = b(nx.until); via.push({ t: nx.until, p: ankle(e, h, 0.3, 'foot').addScaledVector(F, -2), v: new V(0, 110, 0), h, x: 0.34 }, { t: nx.until + 0.07, p: ankle(e, h, 0.3, 'foot').addScaledVector(F, -3).add(new V(0, 4, 0)), v: new V(0, -10, 0), h, x: 0.25 }); acts.push({ s: q.s, t0: q.t - 0.36, last: nx.until + 0.08, t1: nx.until + 0.27, via }); } else acts.push({ s: q.s, t0: q.t - 0.36, last: U + 0.02, t1: U + 0.3, via });
    }
  });
  // Three quick steps back to where he starts his run
  const endF = (s) => { const q = endC.clone().addScaledVector(right(endH), s === 'R' ? 9 : -9).addScaledVector(dir(endH), s === 'R' ? -4 : 2); return { p: place(q.x, q.z), h: endH - (s === 'R' ? 0.16 : -0.16) }; }, mid = (p, h, x) => ({ v: new V(), h, x, p });
  { const st = (s, t0, t1, a, b, land) => { const m = a.clone().lerp(b, 0.5); m.y += 8; acts.push({ s, t0, t1, last: t1, land, via: [{ t: (t0 + t1) / 2, ...mid(m, land.h, -0.25), v: b.clone().sub(a).setY(0).multiplyScalar(1.45 / (t1 - t0)) }] }); }, A = at1(18.7), wayTo = endC.clone().setY(0).sub(A.c), k = (u, s) => { const q = A.c.clone().addScaledVector(wayTo, u).addScaledVector(right(A.h), (s === 'R' ? 1 : -1) * 9); return { p: place(q.x, q.z), h: A.h + turnTo(endH - A.h) * u - (s === 'R' ? 1 : -1) * 0.15 }; };
    acts.at(-1).land = k(0.24, 'R'); acts.at(-1).t1 = 19.36; const l1 = k(0.5, 'L'), r2 = k(0.8, 'R'), eL = endF('L'), eR = endF('R'); st('L', 19.3, 19.64, ideal(18.6, 'L').p, l1.p, l1); st('R', 19.58, 19.92, acts.at(-2).land.p, r2.p, r2); st('L', 19.86, 20.2, l1.p, eL.p, eL); st('R', 20.14, 20.46, r2.p, eR.p, eR); }
  const F = feet(at, N, { start: { R: ideal(0, 'R').p, L: ideal(0, 'L').p }, acts, ideal, yaw: (t) => at1(t).h, fixed: [[18.3, 21]] });
  // Weight moves over the standing foot before the other one leaves the ground
  const wR = soft(F.R.on.map((o, i) => (o ? 1 : 0) + 0.02), 2.6), wL = soft(F.L.on.map((o) => (o ? 1 : 0) + 0.02), 2.6), hR = soft(F.R.P.map((p) => p.y - g(p.x, p.z) - y0), 1.6), hL = soft(F.L.P.map((p) => p.y - g(p.x, p.z) - y0), 1.6), pos = [], hd = soft(F.R.Y.map((_, i) => at1(i / 30).h), 4);
  for (let i = 0; i < N; i++) { const q = at1(i / 30), s = F.R.P[i].clone().multiplyScalar(wR[i]).add(F.L.P[i].clone().multiplyScalar(wL[i])).multiplyScalar(1 / (wR[i] + wL[i])).setY(0).addScaledVector(dir(q.h), 5); pos.push(s.lerp(q.c.clone().addScaledVector(dir(q.h), 1), 0.42)); }
  const base = softV(pos, 3.6), hipY = soft(base.map((b, i) => { const t = i / 30; return g(b.x, b.z) + at[BI.hips][1] - 2.6 - 1.1 * Math.max(0, wob[3](t * 2)) + 1.5 * Math.min(1, (hR[i] + hL[i]) / 34); }), 2), fr = [];
  const X = new V(1, 0, 0), Z = new V(0, 0, 1), relaxed = old.idle.W[20];
  for (let i = 0; i < N; i++) {
    const t = i / 30, h = hd[i], Y = yawQ(h), ax = X.clone().applyQuaternion(Y), az = Z.clone().applyQuaternion(Y), up = new V(0, 1, 0), f = { hip: base[i].clone().setY(hipY[i]), w: Array.from({ length: at.length }, () => Y.clone()) }, rise = clamp(hR[i] / 34), lise = clamp(hL[i] / 34), lift = rise - lise;
    // Pelvis tips and turns with the lifted leg, the shoulders answer the other way
    swing(f, 'hips', az, 0.12 * -lift); swing(f, 'hips', up, 0.17 * lift); swing(f, 'hips', ax, -0.1 * (rise + lise)); swing(f, 'spine', ax, 0.1 + 0.05 * (rise + lise) + 0.025 * wob[0](t)); swing(f, 'chest', ax, 0.09 + 0.04 * (rise + lise)); swing(f, 'chest2', ax, 0.05); swing(f, 'spine', az, 0.085 * lift + 0.03 * wob[1](t * 1.4)); swing(f, 'chest', az, 0.1 * lift); swing(f, 'chest', up, -0.17 * lift + 0.05 * wob[2](t)); swing(f, 'chest2', up, -0.14 * lift);
    const C = f.w[BI.chest2].clone(), busy = clamp(0.35 + 0.65 * Math.max(rise, lise) + 0.25 * wob[4](t * 1.2)), late = Math.min(i + 0, N - 1), L2 = clamp((hR[Math.max(0, late - 3)] - hL[Math.max(0, late - 3)]) / 34, -1, 1);
    for (const s of ['R', 'L']) { const m = s === 'R' ? 1 : -1, opp = -m * L2, o = wob[s === 'R' ? 4 : 5](t * 1.7), out = 0.5 + 0.44 * busy + 0.3 * opp + 0.24 * o, fwd = -0.14 + 0.7 * opp + 0.22 * o; arm(at, f, s, [Math.sin(out), Math.cos(out), fwd], [0.3 + 0.5 * busy * busy + 0.26 * o, 0.62 - 0.62 * busy - 0.34 * opp + 0.22 * o, 0.8 + 0.4 * opp], C, 1); swing(f, 'hand' + s, az, m * (0.12 + 0.12 * o)); }
    fingers(f, relaxed, 1); fr.push(f);
  }
  // Legs reach what the feet already decided
  const ln = (a, b) => new V(...at[BI[a]]).distanceTo(new V(...at[BI[b]])), LL = (ln('thighR', 'calfR') + ln('calfR', 'footR')) * 0.992, drop = fr.map((f, i) => { const P = solve(at, f.w, f.hip); let d = 0; for (const s of ['R', 'L']) { const h = P[BI['thigh' + s]], q = F[s].P[i], fl = Math.hypot(h.x - q.x, h.z - q.z); d = Math.max(d, h.y - q.y - Math.sqrt(Math.max(1, LL * LL - fl * fl))); } return d; }), wide = drop.map((_, i) => { let m = 0; for (let j = -7; j <= 7; j++) m = Math.max(m, drop[clamp(i + j, 0, N - 1)] - Math.abs(j) * 0.25); return m; }), ds = soft(wide, 2.4);
  let miss = 0; fr.forEach((f, i) => { f.hip.y -= ds[i]; for (const s of ['R', 'L']) { setFoot(at, f, s, F[s].P[i], F[s].Y[i], F[s].X[i]); const P = solve(at, f.w, f.hip); miss = Math.max(miss, P[BI['foot' + s]].distanceTo(F[s].P[i])); } });
  watch(at, fr, 0, [[0, (t) => ball(t)]], { seed: 9, stiff: 13, share: 0.85, tilt: 0.66, down: 0.8, size: 0.012 });
  // From standing into his few steps, the kick and the first step after it
  const i0 = Math.round(START * 30), st0 = fr[i0], hs0 = heading(st0.w), kick = lightKick(at, { cmu: ctx.cmu, HIT, F: FL, tee, tip: TIP, v: WAY, from: st0.hip, stance: st0.w.map((q) => yawQ(-hs0).multiply(q)), sy: st0.hip.y - g(st0.hip.x, st0.hip.z) }), all = fr.slice(0, i0);
  kick.fr.forEach((f, k) => all.push(k < 8 && fr[i0 + k] ? mixTo(fr[i0 + k], f, ease(0, 8, k + 0.5)) : f)); { const t0 = START - 0.3; watch(at, all, 0, [[0, (t) => ball(t)]], { seed: 9, stiff: 13, share: 0.85, tilt: 0.66, down: 0.8, size: 0.012, from: Math.round(t0 * 30), k: (t) => ease(START, START + 0.25, t) }); for (let k = i0; k < all.length; k++) fingers(all[k], relaxed, 1); } const K = all.map((f) => f);
  // Chase: his own captured run, out to where the ball slows, a sole to stop it, then on down the street
  const at0 = K[Math.round(RUN * 30)].hip, c = Math.round(RUN * 30), n = SEC * 30 - c;
  // The ball comes out of the missing area first; only then does he reach it
  const TS = 24.95, HS = Math.atan2(0.33, -0.94);
  const way = path([[RUN - 0.2, K[c - 6].hip.x / 100, -K[c - 6].hip.z / 100], [RUN, at0.x / 100, -at0.z / 100], ...[[23.1, 0.235], [23.7, 0.54], [24.2, 0.79], [24.55, 0.93]].map(([t, u]) => [t, at0.x / 100 + (1.85 - at0.x / 100) * u - 0.1 * Math.sin(u * Math.PI), -at0.z / 100 + (32.46 + at0.z / 100) * u]), [24.97, 1.85, 32.46, 'stop'], [25.22, 1.87, 32.52, 'stop'], [26.05, 1.66, 33.6], [27.05, 1.15, 35.7], [28.4, 0.86, 38.0], [30.2, 0.62, 41.4], [32.4, 0.72, 45.6], [34.8, 1.05, 50.2], [37.2, 1.9, 54.6], [39.2, 3.7, 57.6], [41.2, 6.8, 59.2], [43, 9.8, 59.8]]);
  const rg = gait(at, old.run, loopOf(old.run, 20, 1)), stl = { W: old.idle.W, hips: old.idle.hips }, sy = stl.hips[30].y - Math.min(...stl.hips.slice(20, 40).map((q) => q.y)) + at[BI.hips][1] - 1.5, h0 = heading(stl.W[30]), stance = stl.W[30].map((q) => yawQ(-h0).multiply(q));
  // The run picks up on the same foot the kick lands on
  const pose = (f) => { const h = heading(f.w); return ['thighL', 'thighR', 'calfL', 'calfR', 'footL', 'footR', 'armL', 'armR'].map((b) => yawQ(-h).multiply(f.w[BI[b]])); }, goal = pose(K[c + 3]), PH = Array.from({ length: rg.len }, (_, p) => { const q = { w: rg.at(p + 3 * 0.8).w }; return [pose(q).reduce((a, w, k) => a + w.angleTo(goal[k]), 0), p]; }).sort((a, b) => a[0] - b[0])[0][1];
  const run = along(at, { place: way, gait: rg, still: () => ({ y: sy, w: stance }), n, t0: RUN, phase: PH, face: (t, a) => { return t < TS + 0.12 ? a + turnTo(HS - a) * ease(TS - 0.5, TS - 0.12, t) : HS + turnTo(a - HS) * ease(TS + 0.15, TS + 0.76, t); } });
  run.forEach((f, i) => { const t = RUN + i / 30, sp = f.go; swing(f, 'spine', right(f.h).negate(), 0.1 * sp + 0.12 * ease(TS - 0.33, TS - 0.04, t) * (1 - ease(TS + 0.26, TS + 0.66, t))); fingers(f, relaxed, 1); });
  const slip = plant(at, run, groundCm);
  // The stop: sole on the ball, a short pull, and away
  const bq = ball(TS), hS = HS;
  for (let i = 0; i < n; i++) { const t = RUN + i / 30, k = ease(TS - 0.26, TS, t) * (1 - ease(TS + 0.28, TS + 0.5, t)); if (k <= 0) continue; const f = run[i], P = solve(at, f.w, f.hip)[BI.footR], goal = new V(bq.x, bq.y + BR * 100 + 6.2 + 5 * Math.sin(Math.PI * clamp((t - TS + 0.26) / 0.3)) * (t < TS + 0.04 ? 1 : 0), bq.z).addScaledVector(dir(hS), -5); setFoot(at, f, 'R', P.clone().lerp(goal, k), hS, 0.22 * k); }
  // Where each forward swing of a foot meets the ball while he runs
  const TT = [[TS, bq.x / 100, bq.z / 100, TS + 0.34]], toe = (i, s) => solve(at, run[i].w, run[i].hip)[BI['toe' + s]];
  let last = TS + 0.34, side = 'R'; for (let i = Math.round((TS + 0.56 - RUN) * 30); i < n - 3; i++) {
    const t = RUN + i / 30, gap = TT.length === 1 ? 0.3 : 0.92; if (t - last < gap) continue; let best = null;
    for (const s of ['R', 'L']) { if (TT.length > 2 && s === side && t - last < 1.2) continue; const h = run[i].h, F1 = dir(h), rel = toe(i, s).clone().sub(run[i].hip).dot(F1), r0 = toe(i - 1, s).clone().sub(run[i - 1].hip).dot(F1), v = rel - r0, low = toe(i, s).y - g(toe(i, s).x, toe(i, s).z); if (v > 2.2 && rel > 14 && rel < 32 && low < 9) best = s; }
    if (best) { const q = toe(i, best).clone().addScaledVector(dir(run[i].h), BR * 100 + TIP - 0.5).addScaledVector(right(run[i].h), best === 'R' ? -2 : 2); TT.push([+t.toFixed(4), +(q.x / 100).toFixed(4), +(q.z / 100).toFixed(4), +t.toFixed(4)]); last = t; side = best; }
  }
  { const [A, B] = TT.slice(-2), k = 1.2 / (B[0] - A[0]); TT.push([+(B[0] + 1.2).toFixed(4), +(B[1] + (B[1] - A[1]) * k).toFixed(4), +(B[2] + (B[2] - A[2]) * k).toFixed(4), +(B[0] + 1.2).toFixed(4)]); }
  fs.writeFileSync('src/film/dribble.ts', `// Written by tools/people/act-boy.mjs: where his own feet meet the ball after the kick\nexport const DRIBBLE: number[][] = ${JSON.stringify(TT)};\n`);
  const roll = (t) => { let i = TT.length - 1; while (i > 0 && t < TT[i][0]) i--; if (t < TT[0][0]) return ball(t); const A = TT[i], B = TT[i + 1] ?? A, u = B === A ? 0 : clamp((t - A[3]) / (B[0] - A[3])), x = A[1] + (B[1] - A[1]) * u, z = A[2] + (B[2] - A[2]) * u; return new V(x * 100, g(x * 100, z * 100) + 9, z * 100); };
  const road = (t) => way(t + 2.6).setY(g(way(t + 2.6).x, way(t + 2.6).z) + 90), looks = [[RUN - 1, roll]]; for (let t = 26.4; t < 42; t += 1.7 + 0.5 * wob[2](t * 3)) looks.push([t, road, 0.6], [t + 0.42 + 0.12 * wob[1](t), roll]);
  watch(at, run, RUN, looks, { seed: 9, stiff: 11, share: 0.8, tilt: 0.6, down: 0.75 });
  for (let i = 0; i < 9; i++) run[i] = mixTo({ hip: K[c + i].hip.clone(), w: K[c + i].w.map((q) => q.clone()) }, run[i], ease(0, 9, i + 0.5)); all.length = c; all.push(...run);
  const clean = clear(at, all, g);
  write(`${ctx.O}${process.env.OUT ?? 'boy'}.motion.bin`, all, { start: 0 }); const rest = old;
  void rest; return { kick: WAY, ...kick.note, kickSlip: kick.slip, clean, frames: all.length, footMiss: +miss.toFixed(1), gait: +(rg.mean * 0.3).toFixed(2), runSlip: +slip.slip.toFixed(1), touches: TT.map((q) => q[0]).join(' '), at: [24.5, 28, 32, 36].map((t) => all[t * 30].hip.toArray().map(Math.round).join()).join(' ') };
}
