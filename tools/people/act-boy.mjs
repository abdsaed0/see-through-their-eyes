// The boy: jogs in, plants, kicks, finds his balance, chases the ball and watches it
import { BI, Q, V, solve } from './mocap.mjs';
import { calm, chain, clamp, darts, ease, fingers, gaze, heading, plant, write, wrists, yawQ } from './stage.mjs';
import { groundCm } from './street.mjs';
import { level } from './act-walkers.mjs';
export const START = 0, HIT = 22.25, BR = 12.5;
// Ball: struck at HIT, two small bounces off the stones, then a slow roll with rattle
export function ballPath(P0, dir) {
  return (t) => { const s = Math.max(0, t - Math.round(HIT * 30) / 30), roll = 105 * (1 - Math.exp(-s * 3.4)) + 172 * (1 - Math.exp(-s * 0.62)), side = 5 * Math.sin(s * 1.1) * (1 - Math.exp(-s)), x = P0.x + dir.x * roll + dir.z * side, z = P0.z + dir.z * roll - dir.x * side;
    const a = 0.6, b = 0.61, hop = s < a ? 4 * 34 * (s / a) * (1 - s / a) : s < a + b ? 4 * 11 * ((s - a) / b) * (1 - (s - a) / b) : 0, sp = 127 * Math.exp(-s * 0.62), rat = s > 1.21 ? 0.9 * Math.abs(Math.sin(roll * 0.21)) * clamp(sp / 120) : 0; return { p: new V(x, groundCm(x, z) + BR + hop + rat, z), roll: roll / BR }; };
}
export function boyKick(at, { box, cmu, O }) {
  const k = cmu('10_06', at), idle = box('m_idle_neutral_02', at, 'm'), run = box('m_run_slow_01', at, 'm'), stop = box('m_run_stop', at, 'm'), look = box('m_idle_look_around_01', at, 'm'), long = box('m_idle_neutral_05', at, 'm');
  k.W.forEach((w) => wrists({ w }, 0.3)); level(k, -0.12); calm(k.W.map((w) => ({ w })), /^(arm|fore|hand|clav|head|neck)/, 2);
  const PK = 102, kickYaw = -0.12, dir = new V(0.965, 0, 0.26).normalize(), face = Math.atan2(dir.x, dir.z), runOf = (f) => { const a = k.hips[f]; return new V(a.x, 0, a.z); };
  // Turn the capture so the strike sends the ball along its path
  const h0 = heading(k.W[0]), strike = Math.atan2(k.hips[PK].x - k.hips[PK - 25].x, k.hips[PK].z - k.hips[PK - 25].z) + kickYaw * 0; const rel = strike - h0; void runOf;
  const run2 = { ...run }, loops = 3, cyc = run.n - 1; run2.W = []; run2.hips = []; const step = run.hips[cyc].clone().sub(run.hips[0]).setY(0); for (let c = 0; c < loops; c++) for (let i = 0; i < cyc; i++) { run2.W.push(run.W[i]); run2.hips.push(run.hips[i].clone().addScaledVector(step, c)); } run2.n = run2.W.length;
  const pre = Math.round((HIT - START) * 30), from = 22, list = [
    { clip: long, from: 440, to: 440 + pre - (PK - from) + 14, face: 0 },
    { clip: k, from, to: 127, fade: 14, face: face - rel },
    { clip: run2, from: 13, to: 13 + 35, fade: 9, rate: 0.9, pace: 0.8, face: 1.36 },
    { clip: stop, from: 0, to: stop.n - 1, fade: 8, rate: 0.9, pace: 0.85, face: 1.4 },
    { clip: long, from: 490, to: 700, fade: 14 }, { clip: look, from: 0, to: look.n - 1, fade: 16, rate: 0.75 }, { clip: long, from: 60, to: 420, fade: 20 } ];
  let fr = chain(at, list, { x: 0, z: 0, face: 0 });
  // Slide the whole scene so the struck point is exactly where the ball rests
  const hit = pre; const P = solve(at, fr[hit].w, fr[hit].hip), toe = P[BI.toeR].clone(), ball0 = new V(-62, 0, -2968), d2 = dir.clone(), want = ball0.clone().addScaledVector(d2, -BR - 1.2), off = want.sub(toe).setY(0); fr.forEach((f) => f.hip.add(off));
  const D = darts(9), foot = plant(at, fr, groundCm), ball = ballPath(ball0, d2);
  fr.forEach((f, i) => {
    const t = START + i / 30, b = ball(t).p.clone(); fingers(f, idle.W[20], 1);
    const w = t < 19 ? 0.35 + 0.5 * (0.5 + 0.5 * Math.sin(t * 0.55 + 1)) : 0.9; gaze(at, f, b, w * (t > 26.5 ? 0.55 + 0.45 * Math.sin((t - 26.5) * 0.7) ** 2 : 1), { max: 1.2, pitch: [-0.35, 0.95], off: D(t) });
  });
  const s = solve(at, fr[hit].w, fr[hit].hip); write(`${O}boy.motion.bin`, fr, { start: START, hit: HIT, ball: true, loops: [[0, 20.3, 1, 19], [28.4, 99, 32, 43]], path: fr.map((_, i) => { const b = ball(START + i / 30); return [...b.p.toArray(), b.roll].map((x) => +x.toFixed(2)); }) });
  return { frames: fr.length, end: (START + fr.length / 30).toFixed(1), slipCmS: +foot.slip.toFixed(1), toeToBall: +(s[BI.toeR].distanceTo(ball(HIT).p) - BR).toFixed(1), start: fr[hit - 70].hip.toArray().map((x) => Math.round(x)), stopAt: fr.at(-300).hip.toArray().map((x) => Math.round(x)), toeY: +(s[BI.toeR].y - groundCm(ball0.x, ball0.z)).toFixed(1) };
}
export { Q, yawQ };
