// The fruit seller, a fourteen second loop: chooses an apple, turns it, looks, wipes it, puts it back
import { BI, Q, V, solve } from './mocap.mjs';
import { calm, chain, clamp, darts, ease, fingers, gaze, plant, write, yawQ } from './stage.mjs';
import { grip, hand, holdAt, palm, track } from './hands.mjs';
import { groundXZ } from './street.mjs';
const { ground } = await import('../../src/world/layout.ts');
export const LOOP = 14, FROM = 12, SPOT = { x: -260, z: -2003, ry: 1.42 }, AR = 3.8;
export function seller(at, { box, O }) {
  const fl = ground(20) * 100 + 8, work = box('m_work_table', at, 'm'), docs = box('m_documents_check', at, 'm'), idle = box('m_idle_neutral_05', at, 'm'), look = box('m_idle_look_around_01', at, 'm'), n = LOOP * 30, fade = 26;
  const list = [{ clip: idle, from: 500, to: 578, face: SPOT.ry }, { clip: work, from: 14, to: 60, fade: 16, rate: 1.15 }, { clip: work, from: 192, to: 228, fade: 12, rate: 0.9 }, { clip: work, from: 288, to: 312, fade: 13, rate: 1.1 }, { clip: docs, from: 60, to: 205, fade: 14 }, { clip: work, from: 22, to: 60, fade: 16, rate: 1.1 }, { clip: work, from: 196, to: 222, fade: 14, rate: 0.9 }, { clip: work, from: 288, to: 336, fade: 13 }, { clip: idle, from: 520, to: 700, fade: 18 }];
  const fr = chain(at, list, { x: SPOT.x, z: SPOT.z, face: SPOT.ry }), marks = list.map((s) => +(FROM + s.at / 30).toFixed(2));
  // Close the loop: the end melts into the beginning
  const tail = fr.slice(n, n + fade); fr.length = n; tail.forEach((g, i) => { const k = 1 - ease(0, fade, i + 0.5), A = fr[i]; A.hip.lerp(g.hip, k); A.w.forEach((q, x) => q.slerp(g.w[x], k)); });
  const foot = plant(at, fr, () => fl); calm(fr, /^(spine|chest|neck|head|clav|arm|fore)/, 2);
  // Directions as he sees them: r to his right, u above the shop floor, f ahead
  const Y = yawQ(SPOT.ry), place = (r, u, f) => new V(-r, u, f).applyQuaternion(Y).add(new V(SPOT.x, fl, SPOT.z)), dirOf = (r, u, f) => new V(-r, u, f).applyQuaternion(Y), P0 = (F, N) => palm(at, 'R', dirOf(...F), dirOf(...N)), L0 = (F, N) => palm(at, 'L', dirOf(...F), dirOf(...N));
  const hold = holdAt(at, 'R', AR), restA = new V(-196, ground(19.5) * 100 + 104.4, -1987), T = (t) => t - FROM;
  const wristFor = (c, q) => c.clone().sub(hold.clone().applyQuaternion(q)), qPick = P0([-0.25, -0.35, 1], [0.05, -1, -0.3]), qLift = P0([-0.6, -0.05, 0.8], [-0.55, -0.35, -0.3]), qSee = P0([-0.75, 0.35, 0.7], [-0.35, 0.75, -0.55]), qSee2 = P0([-0.8, 0.45, 0.5], [0.15, 0.55, -0.85]), qSee3 = P0([-0.65, 0.4, 0.8], [-0.85, 0.35, -0.25]), qWipe = P0([-1, -0.12, 0.12], [0.02, 0.05, -1]);
  const A = (t, c, q, x = {}) => ({ t, p: wristFor(c, q), q, g: 1, ...x }), see = place(5, 128, 37), belly = (r, u) => place(r, u, 16.5 + 0.9 * 0);
  const R = track([{ t: 13.9, p: place(24, 84, 6), q: P0([0, -1, 0.2], [-1, 0, 0]), g: 0, k: 0 }, { t: 14.75, p: wristFor(restA.clone().add(new V(-6, 15, 2)), qPick), q: qPick, g: 0.1, k: 0.9 }, A(15.3, restA.clone().add(new V(0, 0.4, 0)), qPick, { g: 0.72, stop: true }), A(15.5, restA, qPick, { stop: true }), A(16.0, place(9, 116, 45), qLift), A(16.55, see, qSee), A(17.05, see.clone().add(dirOf(-1, 1.6, 0.5)), qSee2), A(17.6, see.clone().add(dirOf(0.6, 0.4, -1)), qSee3), A(17.95, see.clone().add(dirOf(0.5, -0.8, 0)), qSee), A(18.45, belly(7, 109), qWipe), A(18.66, belly(3, 104), qWipe), A(18.88, belly(8.5, 107), qWipe), A(19.09, belly(3.5, 102.5), qWipe), A(19.31, belly(8, 106.5), qWipe), A(19.53, belly(4, 103), qWipe), A(19.95, place(6, 122, 37), qSee), A(20.4, place(7, 122, 41), qSee2), A(20.95, place(9, 108, 58), qLift), A(21.4, restA.clone().add(new V(0, 1.2, 0)), qPick, { stop: true }), A(21.6, restA, qPick, { g: 0.85, stop: true }), { t: 21.95, p: wristFor(restA.clone().add(new V(-5, 13, 2)), qPick), q: qPick, g: 0.1, k: 0.9 }, { t: 22.9, p: place(24, 86, 8), q: P0([0, -1, 0.2], [-1, 0, 0]), g: 0, k: 0 }]);
  // The other hand steadies him on the rail, then stretches the apron tight
  const rail = place(-27, 98, 33.5), qRail = L0([-0.15, -0.25, 1], [0, -1, -0.2]), qCloth = L0([0.35, -0.85, 0.3], [0.3, 0.1, -1]);
  const Lh = track([{ t: 14.0, p: place(-25, 86, 6), q: L0([0, -1, 0.2], [1, 0, 0]), k: 0 }, { t: 14.9, p: rail, q: qRail, stop: true }, { t: 16.2, p: rail, q: qRail, stop: true }, { t: 17.0, p: place(-17, 109, 27), q: L0([0.75, 0.05, 0.6], [0.45, 0.6, -0.6]), k: 0.9 }, { t: 17.8, p: place(-15, 108, 26), q: L0([0.75, 0.0, 0.6], [0.5, 0.5, -0.6]), k: 0.9 }, { t: 18.4, p: place(-13, 92, 21), q: qCloth, g: 0.55, stop: true }, { t: 19.6, p: place(-13, 91, 21), q: qCloth, g: 0.55, stop: true }, { t: 20.5, p: place(-24, 101, 27), q: qRail, k: 0.8 }, { t: 21.1, p: rail, q: qRail, stop: true }, { t: 23.2, p: rail.clone().add(dirOf(0, 0, 0)), q: qRail, stop: true }, { t: 24.3, p: place(-25, 86, 6), q: L0([0, -1, 0.2], [1, 0, 0]), k: 0 }]);
  const D = darts(5, 0.028), calmHand = idle.W[20], apple = []; let over = 0, reachMiss = 0;
  // Eyes arrive before the head, the head before the hand
  const spots = [[12, place(20, 85, 120)], [13.0, place(95, 80, 110)], [13.9, place(60, 85, 100)], [14.3, restA], [15.6, restA], [16.0, 'apple'], [19.7, 'apple'], [21.7, 'apple'], [22.3, place(-55, 85, 95)], [23.2, place(-70, 82, 100)], [23.9, place(70, 140, 380)], [25.2, place(60, 142, 360)], [25.8, place(20, 85, 120)], [26, place(20, 85, 120)]];
  fr.forEach((f, i) => {
    const t = FROM + i / 30, r = R(t), l = Lh(t), sp = 0.35 * Math.sin(t * 5.3) + 0.25 * Math.sin(t * 8.9 + 1); r.p.y += sp * 0.5; r.p.x += sp * 0.3;
    if (r.k > 0) { const o = hand(at, f, 'R', r.p, r.q, r.k); over = Math.max(over, o.over); const P = solve(at, f.w, f.hip); if (process.env.DBG && i % 6 === 0) console.log([P[BI.armR], P[BI.foreR], P[BI.handR], r.p].map((v) => { const w = v.clone().sub(new V(SPOT.x, fl, SPOT.z)).applyQuaternion(Y.clone().invert()); return [-w.x, w.y, w.z].map(Math.round).join(); }).join(' | '), t.toFixed(1), 'miss', P[BI.handR].distanceTo(r.p).toFixed(1), 'wrist', o.over.toFixed(2), 'lean', P[BI.chest2].clone().sub(P[0]).applyQuaternion(Y.clone().invert()).z.toFixed(0)); if (r.k > 0.99) reachMiss = Math.max(reachMiss, P[BI.handR].distanceTo(r.p)); } if (l.k > 0) hand(at, f, 'L', l.p, l.q, l.k);
    fingers(f, calmHand, 0.75); grip(at, f, 'R', r.g); grip(at, f, 'L', l.g, 0.9);
    const P = solve(at, f.w, f.hip), H = f.w[BI.handR], c = hold.clone().applyQuaternion(H).add(P[BI.handR]), held = t > 15.4 && t < 21.62; const spin = new Q().setFromAxisAngle(new V(0.2, 1, 0.1).normalize(), 0.5 * ease(16.6, 17.3, t) + 0.9 * ease(17.3, 18.0, t)), q0 = qPick.clone().invert(), q = held ? H.clone().multiply(q0).multiply(spin) : new Q(); apple.push({ c, q, held, H: H.clone() });
    let j = 0; while (j < spots.length - 2 && t > spots[j + 1][0]) j++; const pt = (s) => (s === 'apple' ? c : s), u = ease(spots[j][0] + (spots[j + 1][0] - spots[j][0]) * 0.45, spots[j + 1][0], t), g = pt(spots[j][1]).clone().lerp(pt(spots[j + 1][1]), u); gaze(at, f, g, 0.92, { max: 1.0, pitch: [-0.35, 0.62], off: D(t) });
  });
  // The fruit rests exactly where the hand takes it and leaves it
  const a = apple.findIndex((x) => x.held), b = apple.findLastIndex((x) => x.held), from = apple[a].c, to = apple[b].c, qe = apple[b].q, path = apple.map((x, i) => { const s = i < a ? from : i > b ? to.clone().lerp(from, 0) : x.c, k = i > b ? ease(b, b + 5, i) : 0; void k; const q = i < a ? qe : i > b ? qe : x.q; return [...s.toArray(), ...q.toArray()].map((v) => +v.toFixed(3)); });
  write(`${O}seller.motion.bin`, fr, { start: FROM, loop: LOOP, apple: path });
  return { frames: fr.length, marks, slip: +foot.slip.toFixed(2), wristOver: +over.toFixed(2), reachMiss: +reachMiss.toFixed(1), from: from.toArray().map((x) => +x.toFixed(1)), to: to.toArray().map((x) => +x.toFixed(1)), rest: restA.toArray().map((x) => +x.toFixed(1)) };
}
export const ACTS = { seller };
export { clamp, groundXZ };
