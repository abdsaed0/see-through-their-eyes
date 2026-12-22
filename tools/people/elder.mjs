// The grandmother's head, neck and hands
import fs from 'fs';
import { BI, BONES, finish, group } from './model.mjs';
import { base, person, proxy, rig, shape, target } from './makehuman.mjs';
import { refine } from './subdiv.mjs';
const FU = { smileL: 'mouthSmileLeft', smileR: 'mouthSmileRight', cheekL: 'cheekSquintLeft', cheekR: 'cheekSquintRight', squintL: 'eyeSquintLeft', squintR: 'eyeSquintRight', blinkL: 'eyeBlinkLeft', blinkR: 'eyeBlinkRight', browUp: 'browInnerUp', browL: 'browDownLeft', browR: 'browDownRight', jaw: 'jawOpen', dimpleL: 'mouthDimpleLeft', dimpleR: 'mouthDimpleRight', part: 'mouthLowerDownLeft' };
export function mhPerson(root, spec, { height, keep = /^(head|neck|hand|f\d|eye)/, morphs = Object.keys(FU), lash = 'eyelashes02', brow = '', skin, eye, levels = 1, cover = 0.02 } = {}) {
  const B = base(root), list = person(spec), v0 = shape(root, list), { per } = rig(root, v0);
  // Metres above the soles, then centimetres
  let lo = 1e9, hi = -1e9; for (const [g, f] of B.faces) if (g === 'body') for (const [i] of f) { lo = Math.min(lo, v0[i * 3 + 1]); hi = Math.max(hi, v0[i * 3 + 1]); }
  const S = height / (hi - lo), fix = (v) => { const o = new Float64Array(v.length); for (let i = 0; i < v.length; i += 3) { o[i] = v[i] * S; o[i + 1] = (v[i + 1] - lo) * S; o[i + 2] = v[i + 2] * S; } return o; };
  const v = fix(v0), at = rig(root, v0).at.map((p) => [p[0] * S, (p[1] - lo) * S, p[2] * S]);
  const deltas = morphs.map((k) => { const d = new Float64Array(v.length); for (const [i, x, y, z] of target(`${root}/faceunits/targets/faceunits/${FU[k]}.target`)) { d[i * 3] = x * S; d[i * 3 + 1] = y * S; d[i * 3 + 2] = z * S; } return d; });
  const bone = new Float64Array((v.length / 3) * BONES.length); for (const [i, l] of per) for (const [b, w] of l) bone[i * BONES.length + b] += w;
  const kept = (i) => { let s = 0; for (let b = 0; b < BONES.length; b++) if (keep.test(BONES[b][0])) s += bone[i * BONES.length + b]; return s; };
  const parts = [], out = { name: 'elder', at, morphs, parts, pos: [], nor: [], uv: [], si: [], sw: [], idx: [], tri: [], morph: morphs.map(() => []) };
  function add(mesh, info, lv) {
    let q = mesh; for (let k = 0; k < lv; k++) q = refine(q);
    const id = parts.push(info) - 1, seen = new Map(), nb = BONES.length;
    const vert = (a, t) => { const key = a + '_' + t[0].toFixed(5) + '_' + t[1].toFixed(5); let r = seen.get(key); if (r !== undefined) return r; r = out.pos.length / 3; seen.set(key, r);
      out.pos.push(q.pos[a * 3], q.pos[a * 3 + 1], q.pos[a * 3 + 2]); out.uv.push(t[0], 1 - t[1]);
      const W = q.chans[0].a, e = []; for (let b = 0; b < nb; b++) if (W[a * nb + b] > 0.004) e.push([b, W[a * nb + b]]); e.sort((x, y) => y[1] - x[1]); e.length = Math.min(4, e.length); const s = e.reduce((x, y) => x + y[1], 0) || 1; for (let k = 0; k < 4; k++) { out.si.push(e[k]?.[0] ?? (e.length ? 0 : BI.head)); out.sw.push(e[k] ? e[k][1] / s : e.length || k ? 0 : 1); }
      deltas.forEach((_, k) => { const D = q.chans[k + 1].a; out.morph[k].push(D[a * 3], D[a * 3 + 1], D[a * 3 + 2]); }); return r; };
    for (const f of q.faces) { const r = f.v.map((a, k) => vert(a, f.t[k])); for (let k = 2; k < r.length; k++) { out.idx.push(r[0], r[k - 1], r[k]); out.tri.push(id); } }
  }
  const compact = (faces, pos, B2, D) => { const m = new Map(), id = (i) => { if (!m.has(i)) m.set(i, m.size); return m.get(i); }; const fs2 = faces.map((f) => ({ v: f.v.map(id), t: f.t })); const pick = (a, d) => { const o = new Float64Array(m.size * d); for (const [i, j] of m) for (let k = 0; k < d; k++) o[j * d + k] = a[i * d + k]; return o; };
    return { pos: pick(pos, 3), faces: fs2, chans: [{ a: pick(B2, BONES.length), d: BONES.length, smooth: false }, ...D.map((d) => ({ a: pick(d, 3), d: 3, smooth: true }))] }; };
  const body = B.faces.filter(([g, f]) => g === 'body' && f.every(([i]) => kept(i) > cover)).map(([, f]) => ({ v: f.map((x) => x[0]), t: f.map((x) => [B.vt[x[1] * 2], B.vt[x[1] * 2 + 1]]) }));
  add(compact(body, v, bone, deltas), { kind: 'head', color: skin }, levels);
  const ride = (file, info, lv, only) => {
    const p = proxy(root, file, v0), n = p.pos.length / 3, pos = fix(Float64Array.from(p.pos)), W = new Float64Array(n * BONES.length), D = deltas.map(() => new Float64Array(n * 3));
    p.from.forEach((r, i) => { for (const [q, w] of r) { if (only) continue; for (let b = 0; b < BONES.length; b++) W[i * BONES.length + b] += bone[q * BONES.length + b] * w; deltas.forEach((d, k) => { for (let c = 0; c < 3; c++) D[k][i * 3 + c] += d[q * 3 + c] * w; }); } if (only) W[i * BONES.length + BI[pos[i * 3] > 0 ? 'eyeL' : 'eyeR']] = 1; });
    const faces = p.faces.map((f) => ({ v: f.map((x) => x[0]), t: f.map((x) => [p.vt[x[1] * 2], p.vt[x[1] * 2 + 1]]) }));
    add(compact(faces, pos, W, D), info, lv); return p;
  };
  ride(`${root}/sys/eyes/high-poly/high-poly.mhclo`, { kind: 'eye', color: eye }, 0, true);
  if (lash) ride(`${root}/sys/eyelashes/${lash}/${lash}.mhclo`, { kind: 'lash', color: fs.readdirSync(`${root}/sys/eyelashes/${lash}`).filter((f) => f.endsWith('.png')).map((f) => `${root}/sys/eyelashes/${lash}/${f}`)[0] }, 0);
  if (brow) ride(`${root}/sys/eyebrows/${brow}/${brow}.mhclo`, { kind: 'brow', color: fs.readdirSync(`${root}/sys/eyebrows/${brow}`).filter((f) => f.endsWith('.png')).map((f) => `${root}/sys/eyebrows/${brow}/${f}`)[0] }, 0);
  return finish(out);
}
export { group };
