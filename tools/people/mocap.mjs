// Real captured motion, turned into world rotations away from the rest pose of our own skeletons
import fs from 'fs';
import { loadFbx, THREE } from './fbx.mjs';
import { BI, BONES, PARENT, rbName, rocketbox } from './model.mjs';
const Q = THREE.Quaternion, V = THREE.Vector3, NB = BONES.length;
export { Q, V };
const CMU = { Hips: 'hips', LowerBack: 'spine', Spine: 'chest', Spine1: 'chest2', Neck: null, Neck1: 'neck', Head: 'head', LeftShoulder: 'clavL', LeftArm: 'armL', LeftForeArm: 'foreL', LeftHand: 'handL', RightShoulder: 'clavR', RightArm: 'armR', RightForeArm: 'foreR', RightHand: 'handR', LeftUpLeg: 'thighL', LeftLeg: 'calfL', LeftFoot: 'footL', LeftToeBase: 'toeL', RightUpLeg: 'thighR', RightLeg: 'calfR', RightFoot: 'footR', RightToeBase: 'toeR' };
export function readBvh(file) {
  const L = fs.readFileSync(file, 'utf8').split(/\r?\n/), J = [], st = []; let i = 0, ch = 0;
  for (; !/^MOTION/.test(L[i]); i++) { const p = L[i].trim().split(/\s+/); if (p[0] === 'ROOT' || p[0] === 'JOINT') { J.push({ name: p[1], parent: st.length ? st.at(-1) : -1, off: [0, 0, 0], ch: [] }); st.push(J.length - 1); } else if (p[0] === 'End') st.push(-9); else if (p[0] === '}') st.pop(); else if (p[0] === 'OFFSET' && st.at(-1) >= 0) J[st.at(-1)].off = p.slice(1).map(Number); else if (p[0] === 'CHANNELS') { const j = J[st.at(-1)]; j.at = ch; j.ch = p.slice(2); ch += j.ch.length; } }
  const n = Number(L[i + 1].split(/\s+/)[1]), dt = Number(L[i + 2].split(/\s+/).at(-1)), rows = []; for (let k = 0; k < n; k++) rows.push(L[i + 3 + k].trim().split(/\s+/).map(Number));
  const ax = { X: new V(1, 0, 0), Y: new V(0, 1, 0), Z: new V(0, 0, 1) }, frames = rows.map((r) => { const R = [], P = []; J.forEach((j, k) => { const q = new Q(), t = new V(...j.off); j.ch.forEach((c, m) => { const v = r[j.at + m]; if (c.endsWith('rotation')) q.multiply(new Q().setFromAxisAngle(ax[c[0]], (v * Math.PI) / 180)); else t['XYZ'.indexOf(c[0]) < 0 ? 'x' : c[0].toLowerCase()] = v; }); if (j.parent < 0) { R[k] = q; P[k] = t; } else { R[k] = R[j.parent].clone().multiply(q); P[k] = t.applyQuaternion(R[j.parent]).add(P[j.parent]); } }); return { R, P }; });
  return { J, frames, dt, by: Object.fromEntries(J.map((j, k) => [j.name, k])) };
}
const child = { arm: 'fore', fore: 'hand', hand: 'f21', thigh: 'calf', calf: 'foot', foot: 'toe', clav: 'arm' }, cmuChild = { arm: 'ForeArm', fore: 'Hand', thigh: 'Leg', calf: 'Foot', foot: 'ToeBase', clav: 'Arm' };
// at30: evenly spaced thirty frames a second; result: { n, hips: [V], W: [[Q]] }
export function fromCmu(file, at, a = 1, b = 1e9) {
  const m = readBvh(file), T = m.frames[0], A = BONES.map(() => new Q()), src = BONES.map(() => -1);
  for (const [s, t] of Object.entries(CMU)) if (t) src[BI[t]] = m.by[s];
  for (const s of ['L', 'R']) { const S = s === 'L' ? 'Left' : 'Right'; for (const k of Object.keys(cmuChild)) { const nm = { arm: 'Arm', fore: 'ForeArm', thigh: 'UpLeg', calf: 'Leg', foot: 'Foot', clav: 'Shoulder' }[k], p = T.P[m.by[S + nm]], q = T.P[m.by[S + cmuChild[k]]], d = q.clone().sub(p).normalize(), i = BI[k + s], c = BI[child[k] + s], r = new V(...at[c]).sub(new V(...at[i])).normalize(); if (k === 'foot') { r.y = d.y; r.normalize(); } A[i].setFromUnitVectors(r, d); if (k === 'clav') A[i].identity(); } A[BI['hand' + s]].copy(A[BI['fore' + s]]); A[BI['toe' + s]].copy(A[BI['foot' + s]]); }
  const leg = (p, q) => new V(...at[BI[p]]).distanceTo(new V(...at[BI[q]])), L0 = leg('thighL', 'calfL') + leg('calfL', 'footL'), L1 = T.P[m.by.LeftUpLeg].distanceTo(T.P[m.by.LeftLeg]) + T.P[m.by.LeftLeg].distanceTo(T.P[m.by.LeftFoot]), k = L0 / L1;
  const inv = m.J.map((_, j) => T.R[j].clone().invert()), step = 1 / 30 / m.dt, W = [], hips = []; b = Math.min(b, m.frames.length - 1);
  for (let f = Math.max(1, a); f <= b; f += step) { const i = Math.floor(f), g = Math.min(b, i + 1), u = f - i, F = m.frames[i], G = m.frames[g], w = []; BONES.forEach(([n], x) => { const j = src[x]; if (j < 0) { w[x] = PARENT[x] < 0 ? new Q() : w[PARENT[x]].clone(); return; } w[x] = F.R[j].clone().slerp(G.R[j], u).multiply(inv[j]).multiply(A[x]); }); W.push(w); hips.push(F.P[0].clone().lerp(G.P[0], u).multiplyScalar(k)); }
  // Fingers rest in a loose curl; the captures have none
  return { n: W.length, W, hips, k };
}
const rest = {};
export function bind(sex) {
  if (rest[sex]) return rest[sex]; const r = loadFbx(`.tmp/assets/rbx/${sex === 'f' ? 'Female_Adult_06/Female_Adult_06' : 'Male_Adult_05/Male_Adult_05'}_facial.fbx`); r.updateMatrixWorld(true);
  const q = {}, p = {}; r.traverse((o) => { if (o.isBone) { q[o.name] = new Q().setFromRotationMatrix(new THREE.Matrix4().extractRotation(o.matrixWorld)); p[o.name] = new V().setFromMatrixPosition(o.matrixWorld); } }); return (rest[sex] = { q, p });
}
export function fromBox(file, at, sex) {
  const r = loadFbx(file), clip = r.animations[0], mix = new THREE.AnimationMixer(r), B = bind(sex), bones = []; mix.clipAction(clip).play(); r.traverse((o) => { if (o.isBone && B.q[o.name]) { const n = rbName(o.name); if (o.name !== 'Bip01' && (n !== 'head' || o.name === 'Bip01_Head')) bones.push([BI[n], o]); } });
  const n = Math.round(clip.duration * 30) + 1, W = [], hips = [], k = at[BI.hips][1] / B.p.Bip01_Pelvis.y;
  for (let f = 0; f < n; f++) { mix.setTime(Math.min(clip.duration - 1e-4, f / 30)); r.updateMatrixWorld(true); const w = BONES.map(() => null); for (const [i, o] of bones) { w[i] ??= new Q().setFromRotationMatrix(new THREE.Matrix4().extractRotation(o.matrixWorld)).multiply(B.q[o.name].clone().invert()); if (i === 0) hips.push(new V().setFromMatrixPosition(o.matrixWorld).multiplyScalar(k)); } BONES.forEach((_, i) => { w[i] ??= w[PARENT[i]].clone(); }); W.push(w); }
  return { n, W, hips, k };
}
// Joint positions of one pose
export function solve(at, w, hip) { const P = []; for (let i = 0; i < NB; i++) { const p = PARENT[i]; P[i] = p < 0 ? hip.clone() : new V(at[i][0] - at[p][0], at[i][1] - at[p][1], at[i][2] - at[p][2]).applyQuaternion(w[p]).add(P[p]); } return P; }
export { BI, BONES, PARENT, NB, rocketbox, THREE };
