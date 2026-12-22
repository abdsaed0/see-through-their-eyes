// One neutral character: centimetres, y up, facing +z, every bone at rest with no rotation
import fs from 'fs';
import path from 'path';
import { loadFbx, THREE } from './fbx.mjs';

const side = (s) => [
  ['clav' + s, 'chest2'], ['arm' + s, 'clav' + s], ['fore' + s, 'arm' + s], ['hand' + s, 'fore' + s],
  ...[0, 1, 2, 3, 4].flatMap((f) => [1, 2, 3].map((k) => [`f${f}${k}${s}`, k === 1 ? 'hand' + s : `f${f}${k - 1}${s}`])),
];
export const BONES = [
  ['hips', null], ['spine', 'hips'], ['chest', 'spine'], ['chest2', 'chest'], ['neck', 'chest2'], ['head', 'neck'], ['eyeL', 'head'], ['eyeR', 'head'],
  ...side('L'), ...side('R'),
  ...['L', 'R'].flatMap((s) => [['thigh' + s, 'hips'], ['calf' + s, 'thigh' + s], ['foot' + s, 'calf' + s], ['toe' + s, 'foot' + s]]),
];
export const BI = Object.fromEntries(BONES.map(([n], i) => [n, i]));
export const PARENT = BONES.map(([, p]) => (p ? BI[p] : -1));

const rbName = (n) => {
  const b = n.replace(/^Bip01_?/, '');
  const base = { '': 'hips', Pelvis: 'hips', Spine: 'spine', Spine1: 'chest', Spine2: 'chest2', Neck: 'neck', Head: 'head', LEye: 'eyeL', REye: 'eyeR' }[b];
  if (base) return base;
  const m = b.match(/^([LR])_(.*)$/);
  if (!m) return 'head';
  const f = m[2].match(/^Finger(\d)(\d?)/);
  if (f) return `f${f[1]}${Number(f[2] || 0) + 1}${m[1]}`;
  const l = { Clavicle: 'clav', UpperArm: 'arm', Forearm: 'fore', Hand: 'hand', Thigh: 'thigh', Calf: 'calf', Foot: 'foot', Toe0: 'toe' }[m[2].replace(/Nub$/, '')];
  return l ? l + m[1] : m[2].startsWith('Toe') ? 'toe' + m[1] : 'head';
};
export { rbName };

// Four strongest influences after folding small bones into ours
function pack(list, si, sw, i) {
  const m = new Map(); for (const [b, w] of list) if (w > 0) m.set(b, (m.get(b) ?? 0) + w);
  const e = [...m].sort((a, b) => b[1] - a[1]).slice(0, 4), t = e.reduce((s, x) => s + x[1], 0) || 1;
  if (!e.length) e.push([0, 1]);
  e.forEach(([b, w], k) => { si[i * 4 + k] = b; sw[i * 4 + k] = w / t; });
}

export const AK = { smileL: 'AK_44_MouthSmileLeft', smileR: 'AK_45_MouthSmileRight', cheekL: 'AK_07_CheekSquintLeft', cheekR: 'AK_08_CheekSquintRight', squintL: 'AK_19_EyeSquintLeft', squintR: 'AK_20_EyeSquintRight', blinkL: 'AK_09_EyeBlinkLeft', blinkR: 'AK_10_EyeBlinkRight', browUp: 'AK_03_BrowInnerUp', browL: 'AK_01_BrowDownLeft', browR: 'AK_02_BrowDownRight', jaw: 'AK_25_JawOpen' };
const EASE = { frownL: 'MouthFrownLeft', frownR: 'MouthFrownRight', shrug: 'MouthShrugLower', rollU: 'MouthRollUpper', rollL: 'MouthRollLower', wideL: 'EyeWideLeft', wideR: 'EyeWideRight', outL: 'BrowOuterUpLeft', outR: 'BrowOuterUpRight' };
// Changes the resting face itself: a scan that frowns can be made calm
export function settle(m, dir, mix) { const x = rocketbox(dir, [...Object.keys(EASE), ...Object.keys(AK)]); if (x.pos.length !== m.pos.length) throw new Error('settle'); for (const [k, w] of Object.entries(mix)) { const d = x.morph[x.morphs.indexOf(k)]; for (let i = 0; i < m.pos.length; i++) m.pos[i] += d[i] * w; } return m; }

export function rocketbox(dir, morphs = Object.keys(AK)) {
  const name = path.basename(dir), r = loadFbx(`${dir}/${name}_facial.fbx`);
  r.updateMatrixWorld(true);
  let mesh; r.traverse((o) => { if (o.isSkinnedMesh && (!mesh || o.geometry.attributes.position.count > mesh.geometry.attributes.position.count)) mesh = o; });
  const g = mesh.geometry, mats = [].concat(mesh.material).map((m) => m.name), M = mesh.matrixWorld, NM = new THREE.Matrix3().getNormalMatrix(M);
  const at = BONES.map(() => null), v = new THREE.Vector3();
  r.traverse((o) => { if (o.isBone) { const k = BI[rbName(o.name)]; if (o.name !== 'Bip01' && at[k] === null && (rbName(o.name) !== 'head' || o.name === 'Bip01_Head')) at[k] = v.setFromMatrixPosition(o.matrixWorld).toArray(); } });
  const map = mesh.skeleton.bones.map((b) => BI[rbName(b.name)]);
  const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, SI = g.attributes.skinIndex, SW = g.attributes.skinWeight;
  const mt = morphs.map((k) => { const d = mesh.morphTargetDictionary ?? {}, key = Object.keys(d).find((x) => x.endsWith(AK[k] ?? EASE[k])); return key ? g.morphAttributes.position[d[key]] : null; });
  const seen = new Map(), out = { pos: [], nor: [], uv: [], si: [], sw: [], idx: [], tri: [], morph: morphs.map(() => []) };
  for (const gr of g.groups) for (let i = gr.start; i < gr.start + gr.count; i++) {
    const key = [gr.materialIndex, P.getX(i).toFixed(3), P.getY(i).toFixed(3), P.getZ(i).toFixed(3), U.getX(i).toFixed(5), U.getY(i).toFixed(5), N.getX(i).toFixed(1), N.getY(i).toFixed(1), N.getZ(i).toFixed(1)].join();
    let k = seen.get(key);
    if (k === undefined) {
      k = out.pos.length / 3; seen.set(key, k);
      out.pos.push(...v.fromBufferAttribute(P, i).applyMatrix4(M).toArray()); out.nor.push(...v.fromBufferAttribute(N, i).applyMatrix3(NM).normalize().toArray()); out.uv.push(U.getX(i), U.getY(i));
      const l = [0, 1, 2, 3].map((c) => [map[SI.getComponent(i, c)] ?? 0, SW.getComponent(i, c)]), a = [0, 0, 0, 0], w = [0, 0, 0, 0]; pack(l, a, w, 0); out.si.push(...a); out.sw.push(...w);
      mt.forEach((m, q) => { if (m) v.fromBufferAttribute(m, i).applyMatrix3(NM).multiplyScalar(1); else v.set(0, 0, 0); out.morph[q].push(v.x, v.y, v.z); });
    }
    out.idx.push(k); if (i % 3 === 0) out.tri.push(gr.materialIndex);
  }
  const files = fs.readdirSync(dir), tex = (part, kind) => { const f = files.find((x) => x.includes(`_${part}_${kind}.tga`)); return f && `${dir}/${f}`; };
  const parts = mats.map((m) => { const p = m.match(/_(body|head|opacity|[a-z0-9]+)$/i)?.[1] ?? m; return { kind: p, color: tex(p, 'color'), normal: tex(p, 'normal'), spec: tex(p, 'specular') }; });
  return finish({ name, at, parts, morphs, ...out });
}

export function finish(m) {
  for (const k of ['pos', 'nor', 'uv', 'sw']) m[k] = Float32Array.from(m[k]);
  m.si = Uint8Array.from(m.si); m.idx = Uint32Array.from(m.idx); m.tri = Uint8Array.from(m.tri); m.morph = m.morph.map((x) => Float32Array.from(x));
  return m;
}

// Smooth normals shared across seams that meet at one point
export function normals(pos, idx) {
  const n = pos.length / 3, key = new Map(), id = new Uint32Array(n), acc = new Float64Array(n * 3), out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const k = `${Math.round(pos[i * 3] * 200)},${Math.round(pos[i * 3 + 1] * 200)},${Math.round(pos[i * 3 + 2] * 200)}`; if (!key.has(k)) key.set(k, i); id[i] = key.get(k); }
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3], e = [0, 1, 2].map((k) => pos[b + k] - pos[a + k]), f = [0, 1, 2].map((k) => pos[c + k] - pos[a + k]);
    const x = e[1] * f[2] - e[2] * f[1], y = e[2] * f[0] - e[0] * f[2], z = e[0] * f[1] - e[1] * f[0];
    for (const q of [idx[t], idx[t + 1], idx[t + 2]]) { const i = id[q] * 3; acc[i] += x; acc[i + 1] += y; acc[i + 2] += z; }
  }
  for (let i = 0; i < n; i++) { const j = id[i] * 3, l = Math.hypot(acc[j], acc[j + 1], acc[j + 2]) || 1; for (let k = 0; k < 3; k++) out[i * 3 + k] = acc[j + k] / l; }
  return out;
}

// Header, then plain arrays the page can use without copying
export function save(m, file, extra = {}) {
  const arrays = { pos: m.pos, nor: m.nor, uv: m.uv, si: m.si, sw: Uint16Array.from(m.sw, (x) => Math.round(x * 65535)), idx: m.pos.length / 3 < 65536 ? Uint16Array.from(m.idx) : m.idx, ...(m.kind ? { kind: m.kind } : {}) };
  arrays.nor = Int16Array.from(m.nor, (x) => Math.round(Math.max(-1, Math.min(1, x)) * 32767));
  // Only the faces the film uses, and only the points that move
  const USE = m.morphs.includes('joyEyes') ? /^(blink|browUp|joy|drape|sway)/ : /^(blink|smile|browUp)/, use = m.morphs.filter((n) => USE.test(n));
  use.forEach((n) => { const d = m.morph[m.morphs.indexOf(n)], N = m.morphN?.[m.morphs.indexOf(n)], at = []; for (let v = 0; v < d.length / 3; v++) if (Math.abs(d[v * 3]) + Math.abs(d[v * 3 + 1]) + Math.abs(d[v * 3 + 2]) > 0.002 || (N && Math.abs(N[v * 3]) + Math.abs(N[v * 3 + 1]) + Math.abs(N[v * 3 + 2]) > 0.02)) at.push(v); arrays['x_' + n] = Uint32Array.from(at); arrays['m_' + n] = Int16Array.from(at.flatMap((v) => [0, 1, 2].map((k) => Math.round(d[v * 3 + k] * 2000)))); arrays['n_' + n] = Int16Array.from(at.flatMap((v) => [0, 1, 2].map((k) => Math.round((N ? N[v * 3 + k] : 0) * 16000)))); });
  const head = { name: m.name, at: m.at, groups: m.groups, parts: m.parts.map((p) => ({ ...p })), morphs: use, arrays: {}, ...extra }, chunks = []; let off = 0;
  for (const [k, a] of Object.entries(arrays)) { head.arrays[k] = [a.constructor.name.replace('Array', ''), off, a.length]; const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), pad = (4 - (b.length % 4)) % 4; chunks.push(b, Buffer.alloc(pad)); off += b.length + pad; }
  let j = Buffer.from(JSON.stringify(head)); j = Buffer.concat([j, Buffer.alloc((4 - (j.length % 4)) % 4, 32)]);
  const l = Buffer.alloc(4); l.writeUInt32LE(j.length);
  file = file.replace('public/people/', 'art/people/'); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, Buffer.concat([l, j, ...chunks]));
}
// Triangles sorted by material so each part draws once
export function group(m) {
  const o = [...m.tri.keys()].sort((a, b) => m.tri[a] - m.tri[b] || a - b), idx = new Uint32Array(m.idx.length); m.groups = [];
  o.forEach((t, i) => { for (let k = 0; k < 3; k++) idx[i * 3 + k] = m.idx[t * 3 + k]; const p = m.tri[t], g = m.groups.at(-1); if (g && g[2] === p) g[1] += 3; else m.groups.push([i * 3, 3, p]); });
  m.idx = idx; m.tri = m.tri.map((_, i) => m.tri[o[i]]); return m;
}
// Morphs carry their own normals so a smile is lit as a smile
export function morphNormals(m) {
  const a = normals(m.pos, m.idx);
  m.morphN = m.morph.map((d) => { const p = m.pos.map((x, i) => x + d[i]), b = normals(p, m.idx); return b.map((x, i) => (Math.abs(x - a[i]) < 1e-4 ? 0 : x - a[i])); });
  return m;
}
