import * as THREE from 'three/webgpu';
import { Fn, abs, attribute, cameraPosition, clamp, dot, float, max, mix, normalWorldGeometry, normalize, positionWorld, pow, sign, sin, smoothstep, texture, uv, vec2, vec3, vec4 } from '../render/tsl';
import { bumped, dist, haze, lum, sat, shade } from '../render/light';
import { T, U } from '../render/env';
import { flat } from '../world/scene';
import { LAYER_HERO } from '../render/core';

export const hero = <T extends THREE.Object3D>(o: T, cast = true) => { if (cast) o.layers.enable(LAYER_HERO); return o; };

export interface PartInfo { kind: string; color?: string; normal?: string; spec?: string }
export interface Pack { name: string; at: number[][]; bones: string[]; parent: number[]; groups: [number, number, number][]; parts: PartInfo[]; morphs: string[]; a: Record<string, any>; tex: Record<string, THREE.Texture> }
const TYPES: Record<string, any> = { Float32: Float32Array, Uint16: Uint16Array, Uint8: Uint8Array, Uint32: Uint32Array, Int16: Int16Array };

export async function loadPack(dir: string, name: string): Promise<Pack> {
  const b = await (await fetch(`${dir}/${name}.bin`)).arrayBuffer(), n = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
  const a: Record<string, any> = {}, tex: Record<string, THREE.Texture> = {};
  for (const [k, [t, off, len]] of Object.entries<any>(h.arrays)) a[k] = new TYPES[t](b, 4 + n + off, len);
  a.nor = Float32Array.from(a.nor, (x: number) => x / 32767);
  for (const m of h.morphs as string[]) { const X = a['x_' + m]; for (const [k, s] of [['m_', 2000], ['n_', 16000]] as const) { const full = new Float32Array(a.pos.length), v = a[k + m]; for (let i = 0; i < X.length; i++) for (let c = 0; c < 3; c++) full[X[i] * 3 + c] = v[i * 3 + c] / s; a[k + m] = full; } }
  const files = new Map<string, boolean>();
  for (const p of h.parts as PartInfo[]) { if (p.color) files.set(p.color, true); if (p.normal) files.set(p.normal, false); if (p.spec) files.set(p.spec, false); }
  await Promise.all([...files].map(async ([f, srgb]) => {
    const im = await createImageBitmap(await (await fetch(`${dir}/${f}`)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
    const t = new THREE.Texture(im); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; tex[f] = t;
  }));
  return { ...h, a, tex };
}

export interface Look { side?: THREE.Side; tint?: (c: any, st: any) => any; alpha?: boolean; rough?: number; bump?: number; cool?: boolean; hair?: boolean }
// Photographed skin, cloth and hair under the street's own light
export function realMaterial(p: Pack, part: PartInfo, o: Look = {}) {
  const C = p.tex[part.color!], Nt = part.normal ? p.tex[part.normal] : null, S = part.spec ? p.tex[part.spec] : null;
  const node = Fn(() => {
    const st = uv(), P = positionWorld, V = normalize(cameraPosition.sub(P)), Ng: any = normalize(normalWorldGeometry).toVar(), k = attribute('kind', 'vec4');
    if (o.alpha) Ng.mulAssign(sign(dot(Ng, V)));
    const c: any = texture(C, st).bias(U.mip).toVar(); let alb: any = c.rgb.toVar();
    if (o.alpha) c.a.lessThan(0.4).discard();
    if (o.tint) alb.assign(o.tint(alb, st));
    // Painted hair is dry and matt, not skin
    const hair: any = o.hair ? smoothstep(0.16, 0.085, lum(texture(C, st).bias(3).rgb)).mul(k.y.oneMinus()) : float(o.alpha ? 1 : 0), skin = k.x.mul(o.hair ? hair.oneMinus() : float(1)), eye = k.y, ao = mix(k.w, k.w.mul(0.62).add(0.38), skin).mul(k.z.mul(0.62).oneMinus());
    const n: any = Nt ? texture(Nt, st).bias(U.mip).xyz.mul(2).sub(1).toVar() : vec3(0, 0, 1);
    const N: any = bumped(Ng, P, st, n.xy.div(max(n.z, 0.3)).mul(vec2(1, 1)).mul(o.bump ?? 1)).toVar();
    N.assign(normalize(mix(N, Ng, eye)));
    const s = S ? texture(S, st).bias(U.mip).x : float(0.2);
    alb.mulAssign(mix(vec3(1), vec3(0.84, 0.77, 0.74), k.z));
    const rough = mix(mix(float(o.rough ?? 0.86).sub(s.mul(0.3)), clamp(float(0.6).sub(s.mul(0.35)), 0.34, 0.62), skin), 0.16, eye);
    const col: any = shade({ P, N, Ng, V, albedo: alb, rough, f0: mix(float(0.035), float(0.028), skin), ao, soft: mix(vec3(0.12), o.cool ? vec3(0.13, 0.112, 0.1) : vec3(0.165, 0.1, 0.075), skin), spec: ao.mul(mix(0.6, 1, skin)).mul(hair.mul(0.9).oneMinus()), shadowOffset: 0.012 }).toVar();
    // Light passes under skin, so its shade is warm and never black
    col.mulAssign(mix(vec3(1), mix(o.cool ? vec3(1.04, 0.98, 0.95) : vec3(1.14, 0.94, 0.88), vec3(1), smoothstep(0.35, 0.9, ao)), skin));
    col.addAssign(alb.mul(pow(float(1).sub(sat(dot(N, V))), 4)).mul(mix(mix(float(0.35), float(0.04), hair), 0.22, skin)).mul(ao));
    return vec4(haze(col, P), dist());
  })();
  return flat(node, { side: o.side ?? (o.alpha ? THREE.DoubleSide : THREE.FrontSide) });
}

export interface Motion { n: number; hips: Float32Array; q: Int16Array; [k: string]: any }
export async function loadMotion(url: string): Promise<Motion> {
  const b = await (await fetch(url)).arrayBuffer(), l = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, l)));
  return { ...h, hips: new Float32Array(b, 4 + l, h.n * 3), q: new Int16Array(b, 4 + l + h.n * 12) };
}
const qa = new THREE.Quaternion(), qb = new THREE.Quaternion();

export class Actor {
  root = new THREE.Group(); body = new THREE.Group(); mesh: THREE.SkinnedMesh; by: Record<string, THREE.Bone> = {}; bones: THREE.Bone[];
  constructor(public p: Pack, mat: (part: PartInfo, i: number) => THREE.Material) {
    this.bones = p.bones.map((n) => { const b = new THREE.Bone(); b.name = n; return (this.by[n] = b); });
    p.bones.forEach((_, i) => { const q = p.parent[i], a = p.at[i], o = q < 0 ? [0, 0, 0] : p.at[q]; this.bones[i].position.set(a[0] - o[0], a[1] - o[1], a[2] - o[2]); this.bones[i].userData.rest = this.bones[i].position.clone(); (q < 0 ? this.body : this.bones[q]).add(this.bones[i]); });
    this.body.updateMatrixWorld(true);
    const skel = new THREE.Skeleton(this.bones), g = new THREE.BufferGeometry(), A = p.a;
    this.body.scale.setScalar(0.01); this.root.add(this.body);
    g.setAttribute('position', new THREE.BufferAttribute(A.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(A.nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(A.uv, 2));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(A.si), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(A.sw, 4, true)); g.setAttribute('kind', new THREE.BufferAttribute(A.kind, 4, true));
    g.setIndex(new THREE.BufferAttribute(A.idx, 1));
    if (p.morphs.length) { g.morphTargetsRelative = true; g.morphAttributes.position = p.morphs.map((m) => new THREE.BufferAttribute(A['m_' + m], 3)); g.morphAttributes.normal = p.morphs.map((m) => new THREE.BufferAttribute(A['n_' + m], 3)); }
    p.groups.forEach(([s, c, m]) => g.addGroup(s, c, m));
    this.mesh = hero(new THREE.SkinnedMesh(g, p.parts.map(mat)));
    this.body.add(this.mesh); this.mesh.bind(skel, new THREE.Matrix4());
    this.mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 90, 0), 160); 
  }
  // Thirty captured frames a second, blended between; f may fall anywhere in the clip
  play(m: Motion, f: number, k = 1) {
    const i = Math.max(0, Math.min(m.n - 1, Math.floor(f))), j = Math.min(m.n - 1, i + 1), u = Math.max(0, Math.min(1, f - i)), H = m.hips, N = this.bones.length, Q = m.q;
    const h = this.bones[0].position, x = [0, 1, 2].map((c) => H[i * 3 + c] + (H[j * 3 + c] - H[i * 3 + c]) * u);
    k === 1 ? h.set(x[0], x[1], x[2]) : h.set(h.x + (x[0] - h.x) * k, h.y + (x[1] - h.y) * k, h.z + (x[2] - h.z) * k);
    this.mesh.boundingSphere!.center.copy(h);
    for (let b = 0; b < N; b++) { const a = (i * N + b) * 4, c = (j * N + b) * 4; qa.set(Q[a], Q[a + 1], Q[a + 2], Q[a + 3]).normalize(); qb.set(Q[c], Q[c + 1], Q[c + 2], Q[c + 3]).normalize(); qa.slerp(qb, u); k === 1 ? this.bones[b].quaternion.copy(qa) : this.bones[b].quaternion.slerp(qa, k); }
  }
  face(m: Record<string, number>) { this.p.morphs.forEach((n, i) => { this.mesh.morphTargetInfluences![i] = m[n] ?? 0; }); }
}
export { abs, lum, sin, smoothstep, T };
