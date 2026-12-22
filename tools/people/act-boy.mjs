// The boy: jogs in, plants, kicks along one line, runs loosely after the ball, slows, waits and steps up to it
import { BI, Q, V, solve } from './mocap.mjs';
import { calm, chain, clamp, darts, ease, fingers, gaze, heading, plant, reach, write, wrists, yawQ } from './stage.mjs';
import { groundCm } from './street.mjs';
import { level } from './act-walkers.mjs';
const { BR, HIT, LINE, TEE, STOP, ballAt, reachAt } = await import('../../src/film/ball.ts');
const TIP = 4.8, ball = (t) => { const b = ballAt(t); return new V(b[0] * 100, b[1] * 100, b[2] * 100); };
export function boyKick(at, { box, cmu, O }) {
  const k = cmu('10_06', at), idle = box('m_idle_neutral_02', at, 'm'), run = box('m_run_slow_01', at, 'm'), slow = box('m_run_to_walk', at, 'm'), stop = box('m_walk_stop', at, 'm'), pace = box('m_waiting_walk', at, 'm'), look = box('m_idle_look_around_01', at, 'm'), long = box('m_idle_neutral_05', at, 'm');
  k.W.forEach((w) => wrists({ w }, 0.3)); level(k, -0.12); calm(k.W.map((w) => ({ w })), /^(arm|fore|hand|clav|head|neck)/, 2); level(slow, -0.1); level(stop, -0.1); level(run, -0.1);
  // Everything is measured along the line the ball will take
  const F = new V(LINE[0], 0, LINE[1]), R = new V(-F.z, 0, F.x), psi = Math.atan2(F.x, F.z), PK = 102, came = Math.atan2(k.hips[PK].x - k.hips[PK - 25].x, k.hips[PK].z - k.hips[PK - 25].z), rel = came - heading(k.W[0]), hit = Math.round(HIT * 30), from = 22;
  const list = [
    { clip: long, from: 440, to: 440 + hit - (PK - from) + 14, face: psi - 0.25 }, { clip: k, from, to: PK + 6, fade: 14, face: psi - rel },
    { clip: run, from: 1, to: run.n - 1, fade: 6, rate: 0.95, face: psi, pace: 1.2 }, { clip: slow, from: 0, to: slow.n - 1, fade: 5, rate: 0.95, face: psi, pace: 1.12 }, { clip: stop, from: 0, to: 48, fade: 5, rate: 1, face: psi, pace: 1.08 },
    { clip: long, from: 505, to: 560, fade: 14, face: psi - 0.05 }, { clip: pace, from: 34, to: 78, fade: 10, rate: 0.95, face: psi, pace: 1.0 }, { clip: long, from: 60, to: 420, fade: 14, face: psi - 0.12 }, { clip: look, from: 0, to: look.n - 1, fade: 20, rate: 0.75, face: psi - 0.05 }, { clip: long, from: 490, to: 700, fade: 20 } ];
  const fr = chain(at, list, { x: 0, z: 0, face: psi }), tee = new V(TEE[0] * 100, 0, TEE[1] * 100), P0 = solve(at, fr[hit].w, fr[hit].hip), toe0 = P0[BI.toeR].clone();
  const want = tee.clone().addScaledVector(F, -BR * 100 - TIP).addScaledVector(R, 7), off = want.sub(toe0).setY(0); fr.forEach((f) => f.hip.add(off));
  // Standing foot points down the line; the striking leg swings straight through the ball's middle and on
  const spin = (f, names, a) => names.forEach((n) => f.w[BI[n]].premultiply(yawQ(a))), dirOf = (f, s) => { const v = new V(0, 0, 1).applyQuaternion(f.w[BI['foot' + s]]); return Math.atan2(v.x, v.z); }, wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const strike = () => { const E = solve(at, fr[hit].w, fr[hit].hip)[BI.toeR].clone().sub(tee).dot(F) + BR * 100 + TIP; for (let i = hit - 14; i < hit + 16; i++) {
    const n = i - hit, f = fr[i], wl = ease(-14, -8, n) * (1 - ease(5, 12, n)); spin(f, ['footL', 'toeL'], clamp(wrap(psi - dirOf(f, 'L')), -0.5, 0.5) * wl);
    const w = ease(-13, -5, n) * (1 - ease(5, 13, n)); if (w <= 0) continue; spin(f, ['footR', 'toeR'], clamp(wrap(psi - dirOf(f, 'R')), -0.8, 0.8) * w);
    const low = solve(at, fr[hit].w, fr[hit].hip)[BI.toeR].y, P = solve(at, f.w, f.hip), toe = P[BI.toeR].clone(), d = toe.clone().sub(tee), along = d.dot(F) - (n > 0 ? 0 : E), side = d.dot(R), A0 = -BR * 100 - TIP;
    // After the strike the foot stays just behind the leaving ball, then rises
    const a = n > 0 ? A0 + 66 * (1 - Math.exp(-n / 4.4)) : along, y = n > 0 ? low + 21 * ease(0, 9, n) : toe.y, goal = toe.clone().addScaledVector(F, (a - d.dot(F)) * w).addScaledVector(R, -side * w); goal.y += (y - toe.y) * w;
    reach(at, f.w, P, ['thighR', 'calfR', 'footR'], P[BI.footR].clone().add(goal.sub(toe)), 0.99);
  } };
  strike();
  const D = darts(9), foot = plant(at, fr, groundCm); strike();
  // Weight that never settles: a slow sway through hips and back while he stands
  fr.forEach((f, i) => {
    const t = i / 30, b = ball(t); fingers(f, idle.W[20], 1);
    // Elbows open so the arms swing loose instead of being held
    const free = 0.34 * ease(HIT + 0.05, HIT + 0.35, t) * (1 - ease(24.6, 25.4, t)); if (free > 0) for (const s of ['L', 'R']) { const q = f.w[BI['fore' + s]].clone(), g = q.clone().slerp(f.w[BI['arm' + s]], free), d = g.clone().multiply(q.clone().invert()); f.w[BI['fore' + s]].copy(g); f.w[BI['hand' + s]].premultiply(d); }
    const before = 0.35 + 0.5 * (0.5 + 0.5 * Math.sin(t * 0.55 + 1)), glance = t > 31 ? 0.6 + 0.4 * Math.sin((t - 31) * 0.6) ** 2 : 1; gaze(at, f, b, t < 19 ? before : 0.92 * glance, { max: 1.2, pitch: [-0.35, 0.8], share: [0.1, 0.34, 0.56], off: D(t) });
  });
  const s = solve(at, fr[hit].w, fr[hit].hip), sL = s[BI.toeL].clone().sub(tee), end = solve(at, fr[870].w, fr[870].hip)[BI.hips], rest = ball(40), lean = (i) => { const u = new V(0, 1, 0).applyQuaternion(fr[i].w[BI.chest2]); return Math.round(u.dot(F) * 57); };
  write(`${O}boy.motion.bin`, fr, { start: 0, loops: [[0, 20.0, 1, 18.6], [30.5, 99, 33, 44]] });
  return { frames: fr.length, slip: +foot.slip.toFixed(2), tipToBall: +(s[BI.toeR].clone().addScaledVector(F, TIP).distanceTo(ball(HIT)) - BR * 100).toFixed(1), standingFoot: [sL.dot(F), sL.dot(R)].map(Math.round), standYaw: Math.round(wrap(dirOf(fr[hit], 'L') - psi) * 57), hips: Math.round(wrap(heading(fr[hit].w) - psi) * 57), stops: STOP.toFixed(2), travel: +reachAt(99).toFixed(2), leftToBall: Math.round(end.clone().setY(0).distanceTo(rest.clone().setY(0))), start: fr[hit - 70].hip.toArray().map(Math.round), pieces: list.map((l) => (l.at / 30).toFixed(1)).join(' '), lean: [690, 720, 740, 755, 770, 790].map(lean).join(' ') };
}
export { Q, yawQ };
