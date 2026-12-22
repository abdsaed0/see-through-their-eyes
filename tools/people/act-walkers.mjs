// Three strangers, three bodies, three rhythms; every step is captured, only the route is directed
import { BI, Q, V, solve } from './mocap.mjs';
import { calm, clamp, darts, ease, fingers, floor, gaze, heading, plant, write, wrists, yawQ } from './stage.mjs';
import { groundCm } from './street.mjs';
const mod = (a, n) => ((a % n) + n) % n;
// Best place to join a walk to itself after at least one full stride
export function loopOf(c, min = 28, a0 = 4) {
  const parts = ['hips', 'spine', 'chest2', 'armL', 'armR', 'foreL', 'foreR', 'thighL', 'thighR', 'calfL', 'calfR', 'footL', 'footR'].map((n) => BI[n]), rel = (i, b) => yawQ(-heading(c.W[i])).multiply(c.W[i][b]), cost = (i, j) => { let s = 0; for (const b of parts) s += rel(i, b).angleTo(rel(j, b)) + 0.6 * rel(Math.min(c.n - 1, i + 2), b).angleTo(rel(Math.min(c.n - 1, j + 2), b)); return s; };
  let best = [1e9]; for (let i = a0; i < Math.min(c.n * 0.4, a0 + 60); i += 2) for (let j = i + min; j < c.n - 5; j++) { const q = cost(i, j) - (j - i) * 0.004; if (q < best[0]) best = [q, i, j]; } return { a: best[1], b: best[2], cost: best[0] };
}
// A strip of walking: local poses, forward travel and sway, free of its own route
export function gait(at, c, L) {
  const y0 = floor(at, c), len = L.b - L.a, yaw = c.W.map(heading), sm = (i) => { let sx = 0, sz = 0; for (let j = -16; j <= 16; j++) { const k = clamp(i + j, 0, c.n - 1); sx += Math.sin(yaw[k]); sz += Math.cos(yaw[k]); } return Math.atan2(sx, sz); }, S = c.W.map((_, i) => sm(i)), fr = [];
  for (let i = L.a; i < L.b; i++) { const d = c.hips[i + 1].clone().sub(c.hips[i]).setY(0).applyQuaternion(yawQ(-S[i])); fr.push({ w: c.W[i].map((q) => yawQ(-S[i]).multiply(q)), y: c.hips[i].y - y0, go: d.z, side: d.x }); }
  // The last frames lean into the first
  const f = Math.min(9, len >> 2); for (let i = 0; i < f; i++) { const k = ease(-1, f, i), A = fr[len - f + i], p = L.a - f + i; if (p < 0) continue; const s = S[p]; A.w.forEach((q, b) => q.slerp(yawQ(-s).multiply(c.W[p][b]), k)); A.y += (c.hips[p].y - y0 - A.y) * k; }
  const mean = fr.reduce((a, b) => a + b.go, 0) / len, ms = fr.reduce((a, b) => a + b.side, 0) / len; fr.forEach((q) => (q.side -= ms)); return { fr, len, mean, at: (x) => { const t = mod(x, len), i = Math.floor(t), j = (i + 1) % len, u = t - i, A = fr[i], B = fr[j]; return { w: A.w.map((q, b) => q.clone().slerp(B.w[b], u)), y: A.y + (B.y - A.y) * u, go: A.go + (B.go - A.go) * u, side: A.side + (B.side - A.side) * u }; } };
}
// Standing, seen the same way
export function stand(at, c, from = 0) { const y0 = floor(at, c), h = heading(c.W[from]), o = c.hips[from]; return (x) => { const i = clamp(Math.round(from + x), 0, c.n - 1), d = c.hips[i].clone().sub(o).applyQuaternion(yawQ(-h)); return { w: c.W[i].map((q) => yawQ(-h).multiply(q)), y: c.hips[i].y - y0, dx: d.x, dz: d.z }; }; }
// legs: [{ to: [x, d] | wait seconds, face }]; the body eases between walking and standing
export function route(at, { start, face, legs, walk, still, pace = 1, seconds, phase = 0 }) {
  const fr = [], N = seconds * 30, tick = (v) => v; let x = start[0] * 100, z = -start[1] * 100, h = face, ph = phase, leg = 0, wait = 0, go = 0, st = still[0](0), side = 0, stT = 0, stI = 0;
  for (let i = 0; i < N; i++) {
    const L = legs[Math.min(leg, legs.length - 1)], done = leg >= legs.length; let want = 0, aim = h, left = 1e9;
    if (!done && L.to) { const dx = L.to[0] * 100 - x, dz = -L.to[1] * 100 - z; left = Math.hypot(dx, dz); aim = Math.atan2(dx, dz); const last = !legs[leg + 1]?.to; want = last ? clamp(left / 55, 0.0, 1) : 1; if (left < (last ? 16 : 45)) { leg++; wait = 0; } } else { if (L.face !== undefined) aim = L.face; wait += 1 / 30; if (!done && L.wait && wait > L.wait) { leg++; stI = (stI + 1) % still.length; } }
    go += clamp(want - go, -1 / 17, 1 / 15); let dh = Math.atan2(Math.sin(aim - h), Math.cos(aim - h)); h += clamp(dh * 0.07, -0.05, 0.05) * (go > 0.05 || Math.abs(dh) > 0.25 ? 1 : 0.3);
    const g = walk.at(ph), k = ease(0, 1, go), r = (L.pace ?? pace) * (0.72 + 0.28 * go); ph += r * (go > 0.02 || Math.abs(dh) > 0.3 ? Math.max(go, 0.55) : 0); stT += 1; const s = still[stI % still.length](stT % (still[stI % still.length].len ?? 400)); st = s; void tick; void side;
    const f = g.go * r * Math.min(1, go * 1.05), sd = g.side * go; x += Math.sin(h) * f + Math.cos(h) * sd; z += Math.cos(h) * f - Math.sin(h) * sd;
    const w = s.w.map((q, b) => yawQ(h).multiply(q.clone().slerp(g.w[b], k))); fr.push({ hip: new V(x, s.y + (g.y - s.y) * k, z), w, go: k, h });
  }
  return fr;
}
// Living attention: heads turn now and then, eyes first
export function attend(at, fr, list, still) { const D = darts(fr.length + list.length + list[0][0]); fr.forEach((f, i) => { const t = i / 30; let k = 0, p = null; for (const [a, b, q] of list) { const e = ease(a, a + 0.7, t) * ease(b, b - 0.8, t); if (e > k) { k = e; p = typeof q === 'function' ? q(f, t) : new V(q[0] * 100, groundCm(q[0] * 100, -q[2] * 100) + q[1] * 100, -q[2] * 100); } } if (p) p.y -= groundCm(f.hip.x, f.hip.z); else p = f.hip.clone().add(new V(Math.sin(f.h) * 600, 40, Math.cos(f.h) * 600)), (k = 0.35); gaze(at, f, p, k * 0.9, { max: 1.15, off: D(t) }); void still; }); }
const done = (at, fr, O, name, relaxed, extra = {}) => { const s = plant(at, fr, groundCm); fr.forEach((f) => fingers(f, relaxed, 1)); write(`${O}${name}.motion.bin`, fr, { start: 0, ...extra }); let sp = 0; for (let i = 30; i < 60; i++) sp += fr[i].hip.distanceTo(fr[i - 1].hip); const P = [0, 10, 20, 30, 40, 50, 59].map((t) => { const h = fr[t * 30].hip; return `${t}:${(h.x / 100).toFixed(1)},${(-h.z / 100).toFixed(1)}`; }).join(' '); return { name, slip: +s.slip.toFixed(2), path: P }; };
// Captured heads can lean back a little; bring the average gaze level
export const level = (c, want = -0.07) => { for (const [b, part] of [['neck', 0.5], ['head', 1]]) { let m = 0; c.W.forEach((w) => (m += Math.asin(clamp(new V(0, 0, 1).applyQuaternion(w[BI.head]).y, -1, 1)) / c.n)); const a = (m - want) * part; c.W.forEach((w) => { const x = new V(1, 0, 0).applyQuaternion(yawQ(heading(w))), q = new Q().setFromAxisAngle(x, a); w[BI[b]].premultiply(q); if (b === 'neck') w[BI.head].premultiply(q); }); } return c; };
const soften = (c, k = 0.35) => { level(c); c.W.forEach((w) => wrists({ w }, k)); calm(c.W.map((w) => ({ w })), /^(arm|fore|hand|clav|head|neck|spine|chest)/, 1); return c; };
const lens = (f, len) => Object.assign(f, { len });
export const SEA = Math.PI;
export function man(at, { box, cmu, O }) {
  const c = soften(cmu('104_19', at)), L = loopOf(c, 60), w = gait(at, c, L), a = box('m_idle_neutral_05', at, 'm'), b = box('m_idle_look_around_01', at, 'm'), still = [lens(stand(at, a, 480), 300), lens(stand(at, a, 60), 640)];
  const fr = route(at, { start: [1.95, 36.7], face: 1.75, walk: w, still, pace: 1.14, seconds: 72, phase: 7, legs: [{ wait: 3.6, face: 1.75 }, { to: [1.15, 38.6] }, { to: [1.2, 41] }, { to: [2.0, 43.4] }, { wait: 15.2, face: 1.7 }, { to: [1.7, 45] }, { to: [2.1, 47.2] }, { wait: 5.0, face: 1.6 }, { to: [2.7, 53], pace: 1.3 }, { to: [3.6, 58], pace: 1.3 }, { to: [4.6, 60.9], pace: 1.25 }, { wait: 99, face: SEA - 0.2 }] });
  attend(at, fr, [[-1, 3.4, [3.2, 1.35, 37.6]], [5, 8, [0.4, 1.4, 55]], [13.5, 18, [3.3, 1.45, 43.8]], [18.5, 21, [3.2, 1.0, 42.8]], [21.5, 24, [0, 1.2, 33]], [24.5, 28, [3.2, 1.3, 43.9]], [33, 38, [3.4, 1.4, 47.6]], [44, 47, [-1.6, 1.5, 55]], [58, 71, [2, 0.5, 90]]]); void b; return { ...done(at, fr, O, 'man', a.W[20], { loops: [[0, 4.2, 0.3, 4.1], [58, 99, 61, 71]], rest: [14, 27, 14, 27] }), loop: L, speed: w.mean * 30 * 1.12 };
}
export function woman(at, { box, cmu, O }) {
  const f = box('f_walk_neutral_01', at, 'f'), W2 = gait(at, f, { a: 0, b: f.n - 1 }), a = box('f_idle_neutral_03', at, 'f');
  // A woman's captured walk
  const mix = { ...W2 }; const fr = route(at, { start: [7.2, 61.2], face: -1.5, walk: mix, still: [lens(stand(at, a, 0), 480)], pace: 0.98, seconds: 62, phase: 3, legs: [{ wait: 5.3, face: -1.9 }, { to: [3.4, 59.4] }, { to: [1.2, 55.5] }, { to: [0.4, 48] }, { to: [-0.5, 40] }, { to: [-1.05, 32] }, { to: [-1.0, 22] }, { to: [-0.9, 10] }, { to: [-0.6, 1] }, { to: [-0.3, -6] }] });
  // Breath of difference from step to step
  fr.forEach((q, i) => { const t = i / 30, s = Math.sin; const add = (b, ax, v) => q.w[BI[b]].premultiply(new Q().setFromAxisAngle(ax.clone().applyQuaternion(yawQ(q.h)), v)), X = new V(1, 0, 0), Y = new V(0, 1, 0); const v = 0.07 * s(t * 0.83 + 1) + 0.05 * s(t * 1.71), u = 0.06 * s(t * 0.61) + 0.05 * s(t * 1.37 + 2); add('armL', X, v); add('foreL', X, v * 1.8); add('handL', X, v * 2); add('armR', X, u); add('foreR', X, u * 1.8); add('handR', X, u * 2); add('neck', Y, 0.05 * s(t * 0.47)); add('head', Y, 0.09 * s(t * 0.47)); });
  attend(at, fr, [[1, 4, [0, 0.5, 90]], [12, 15, [-1.7, 1.45, 55.2]], [17.6, 19.4, [2.6, 1.6, 42]], [19.9, 21.7, [-3, 2.6, 38]], [22.2, 24.8, [0.9, 0.5, 30]], [25.4, 27, [2.9, 2, 34]], [27.5, 28.9, [0.3, 1.6, 26.5]], [29.5, 31.6, [-2.8, 1.5, 24]], [32.2, 34.6, [2.4, 1.3, 20]], [36, 39, [-2, 1.7, 8]]]); return { ...done(at, fr, O, 'woman', a.W[20], { loops: [], rest: [0, 5, 0.5, 5] }), speed: W2.mean * 30 * 0.98 };
}
export function denim(at, { box, cmu, O }) {
  const c = soften(cmu('91_29', at)), L = loopOf(c, 90, 20), w = gait(at, c, L), a = box('m_idle_look_around_01', at, 'm'), b = box('m_idle_neutral_05', at, 'm');
  const fr = route(at, { start: [5.5, 62.0], face: SEA + 0.35, walk: w, still: [lens(stand(at, b, 480), 380), lens(stand(at, a, 0), 135)], pace: 1.2, seconds: 62, phase: 20, legs: [{ wait: 10.5, face: SEA + 0.35 }, { to: [2, 60.6] }, { to: [-1.4, 60.2] }, { wait: 6.5, face: SEA - 0.25 }, { to: [-5, 60.6] }, { to: [-12, 61] }] });
  attend(at, fr, [[1, 7, [9, 0, 95]], [11.5, 14, [0, 1.5, 40]], [19, 25, [-3, 0, 100]], [27, 30, [-12, 1.5, 62]]]); return { ...done(at, fr, O, 'denim', b.W[20], { loops: [], rest: [0, 10, 0.5, 10] }), loop: L, speed: w.mean * 30 * 1.2 };
}
export const ACTS = { man, woman, denim };
