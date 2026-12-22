// Shapes MakeHuman's CC0 base mesh from its CC0 targets
import fs from 'fs';
import { BI, BONES } from './model.mjs';
let B;
export function base(root) {
  if (B) return B;
  const v = [], vt = [], faces = []; let g = '';
  for (const l of fs.readFileSync(`${root}/base/3dobjs/base.obj`, 'utf8').split('\n')) {
    const p = l.trim().split(/\s+/);
    if (p[0] === 'v') v.push(+p[1], +p[2], +p[3]); else if (p[0] === 'vt') vt.push(+p[1], +p[2]); else if (p[0] === 'g') g = p[1];
    else if (p[0] === 'f') faces.push([g, p.slice(1).map((q) => q.split('/').map((x) => +x - 1))]);
  }
  return (B = { v: Float64Array.from(v), vt, faces });
}
const cache = new Map();
export function target(file) {
  if (cache.has(file)) return cache.get(file);
  const r = []; for (const l of fs.readFileSync(file, 'utf8').split('\n')) { if (!l || l[0] === '#') continue; const p = l.trim().split(/\s+/).map(Number); if (p.length >= 4) r.push(p); }
  cache.set(file, r); return r;
}
export function shape(root, list) {
  const v = base(root).v.slice();
  for (const [f, w] of list) { if (!w) continue; const p = `${root}/base/targets/${f}.target`; if (!fs.existsSync(p)) { console.log('missing', f); continue; } for (const [i, x, y, z] of target(p)) { v[i * 3] += x * w; v[i * 3 + 1] += y * w; v[i * 3 + 2] += z * w; } }
  return v;
}
// Age, race and build blended the way MakeHuman blends them
export function person({ sex = 'female', ages = { old: 1 }, race = { caucasian: 1 }, weight = 0, extra = [] }) {
  const l = [];
  for (const [a, wa] of Object.entries(ages)) {
    for (const [r, wr] of Object.entries(race)) l.push([`macrodetails/${r}-${sex}-${a}`, wa * wr]);
    const u = (w) => `macrodetails/universal-${sex}-${a}-averagemuscle-${w}weight`;
    l.push([u('average'), wa * (1 - Math.abs(weight))], [u(weight > 0 ? 'max' : 'min'), wa * Math.abs(weight)]);
  }
  return l.concat(extra);
}
const FOLD = (n) => {
  const s = n.endsWith('.L') ? 'L' : n.endsWith('.R') ? 'R' : '', b = n.replace(/\.[LR]$/, '');
  if (/^(root|spine05|pelvis)$/.test(b)) return 'hips';
  if (/^spine0[34]$/.test(b)) return 'spine';
  if (b === 'spine02') return 'chest';
  if (/^(spine01|breast)$/.test(b)) return 'chest2';
  if (/^neck/.test(b)) return 'neck';
  if (/^(clavicle|shoulder01)$/.test(b)) return 'clav' + s;
  if (/^upperarm/.test(b)) return 'arm' + s;
  if (/^lowerarm/.test(b)) return 'fore' + s;
  if (/^(wrist|metacarpal)/.test(b)) return 'hand' + s;
  const f = b.match(/^finger(\d)-(\d)/); if (f) return `f${f[1] - 1}${f[2]}${s}`;
  if (/^upperleg/.test(b)) return 'thigh' + s;
  if (/^lowerleg/.test(b)) return 'calf' + s;
  if (b === 'foot') return 'foot' + s;
  if (/^toe/.test(b)) return 'toe' + s;
  if (b === 'eye') return 'eye' + s;
  return 'head';
};
const HEAD = { hips: 'root', spine: 'spine04', chest: 'spine02', chest2: 'spine01', neck: 'neck01', head: 'head' };
const src = (n) => { if (HEAD[n]) return HEAD[n]; const s = n.at(-1), b = n.slice(0, -1); const f = b.match(/^f(\d)(\d)$/); if (f) return `finger${+f[1] + 1}-${f[2]}.${s}`; return { clav: 'clavicle', arm: 'upperarm01', fore: 'lowerarm01', hand: 'wrist', thigh: 'upperleg01', calf: 'lowerleg01', foot: 'foot', toe: 'toe1-1', eye: 'eye' }[b] + '.' + s; };
export function rig(root, v) {
  const s = JSON.parse(fs.readFileSync(`${root}/base/rigs/default.mhskel`)), w = JSON.parse(fs.readFileSync(`${root}/base/rigs/default_weights.mhw`)).weights;
  const joint = (n) => { const l = s.joints[n], c = [0, 0, 0]; for (const i of l) for (let k = 0; k < 3; k++) c[k] += v[i * 3 + k] / l.length; return c; };
  const at = BONES.map(([n]) => joint(s.bones[src(n)].head)), per = new Map();
  for (const [b, l] of Object.entries(w)) for (const [i, x] of l) { if (!per.has(i)) per.set(i, []); per.get(i).push([BI[FOLD(b)], x]); }
  return { at, per };
}
// A garment, eye or lash that rides on the base mesh
export function proxy(root, file, v) {
  const L = fs.readFileSync(file, 'utf8').split('\n'), dir = file.replace(/[^/]*$/, ''), scale = [1, 1, 1], ref = []; let obj = '', on = false, mat = '';
  for (const l of L) {
    const p = l.trim().split(/\s+/);
    if (p[0] === 'obj_file') obj = p[1]; else if (p[0] === 'material') mat = p[1];
    else if (/^[xyz]_scale$/.test(p[0])) { const k = 'xyz'.indexOf(p[0][0]); scale[k] = Math.abs(v[p[1] * 3 + k] - v[p[2] * 3 + k]) / +p[3]; }
    else if (p[0] === 'verts') on = true; else if (/^[a-z]/i.test(p[0] ?? '') || !p[0]) { if (ref.length) on = false; }
    else if (on) ref.push(p.map(Number));
  }
  const pos = [], from = ref.map((r) => (r.length === 1 ? [[r[0], 1]] : [[r[0], r[3]], [r[1], r[4]], [r[2], r[5]]]));
  ref.forEach((r, i) => { const c = [0, 0, 0]; for (const [q, w] of from[i]) for (let k = 0; k < 3; k++) c[k] += v[q * 3 + k] * w; if (r.length > 6) for (let k = 0; k < 3; k++) c[k] += r[6 + k] * scale[k]; pos.push(...c); });
  const vt = [], faces = []; for (const l of fs.readFileSync(dir + obj, 'utf8').split('\n')) { const p = l.trim().split(/\s+/); if (p[0] === 'vt') vt.push(+p[1], +p[2]); else if (p[0] === 'f') faces.push(p.slice(1).map((q) => q.split('/').map((x) => +x - 1))); }
  return { pos, vt, faces, from, dir, mat };
}
