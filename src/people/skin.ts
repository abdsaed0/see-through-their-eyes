import * as THREE from 'three/webgpu';
import { Fn, attribute, cameraPosition, clamp, cross, dot, exp, float, length, max, mix, modelWorldMatrix, normalWorldGeometry, normalize, positionGeometry, positionWorld, pow, reflect, smoothstep, texture, uniform, uv, varying, vec2, vec3, vec4, abs, atan, cos, fract, sin, select } from '../render/tsl';
import { bumped, dist, haze, lum, sat, shade, layerScale } from '../render/light';
import { T, U } from '../render/env';
import { levels } from '../render/lod';
import { flat } from '../world/scene';
import type { SkinMesh } from './elder';
import type { ClothMesh } from './scarf';

export const FACE = { smile: uniform(0), blink: uniform(0), up: uniform(new THREE.Vector3(0, 1, 0)) };
export interface FaceTex { relief: THREE.Texture; smile: THREE.Texture; color: THREE.Texture }

export function skinGeometry(d: SkinMesh) {
  const g = new THREE.BufferGeometry(), n = d.pos.length / 3;
  g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(d.nor, 3));
  g.setAttribute('tone', new THREE.BufferAttribute(d.col, 4, true));
  for (const k of ['smile', 'smileN', 'blink'] as const) g.setAttribute(k, new THREE.BufferAttribute(d[k] ?? new Float32Array(n * 3), 3));
  g.setIndex(new THREE.BufferAttribute(d.idx, 1));
  return levels(g, d as { lod?: number[] });
}
const posed = () => attribute('position', 'vec3').add(attribute('smile', 'vec3').mul(FACE.smile)).add(attribute('blink', 'vec3').mul(FACE.blink));
const toWorld = (n: any) => normalize(modelWorldMatrix.mul(vec4(n, 0)).xyz);

export function faceMaterial(t: FaceTex) {
  const node = Fn(() => {
    const p0 = varying(attribute('position', 'vec3')), tone = attribute('tone', 'vec4');
    const n0: any = normalize(varying(attribute('normal', 'vec3').add(attribute('smileN', 'vec3').mul(FACE.smile)))).toVar();
    const st = vec2(p0.x.div(16).add(0.5), p0.y.add(12.6).div(19)), front = smoothstep(0.05, 0.5, n0.z);
    const a = texture(t.relief, st).bias(U.mip), b = texture(t.smile, st).bias(U.mip), c = texture(t.color, st).bias(U.mip);
    const g = a.xy.sub(0.5).mul(2).add(b.xy.sub(0.5).mul(2).mul(FACE.smile)).mul(front).mul(2.2);
    const gv = vec3(g, 0), n1 = normalize(n0.sub(gv.sub(n0.mul(dot(gv, n0)))));
    const N: any = toWorld(n1).toVar(), Ng = toWorld(n0).toVar(), P = positionWorld, V = normalize(cameraPosition.sub(P));
    const alb: any = c.rgb.mul(c.rgb).toVar(), wet = float(1).sub(tone.g);
    alb.assign(mix(alb, vec3(0.27, 0.11, 0.08), wet.mul(0.6)));
    const rough = mix(c.a.add(0.08), 0.42, wet), ao = tone.a.mul(mix(1, a.z, 0.5)).mul(mix(1, b.z, FACE.smile.mul(0.5)));
    // Red light travels furthest under skin, so shadows warm at the edge
    const col: any = shade({ P, N: normalize(mix(N, Ng, 0.08)), Ng, V, albedo: alb, rough, f0: float(0.028), ao, soft: vec3(0.2, 0.095, 0.06), spec: ao.mul(mix(0.35, 0.85, a.z)), shadowOffset: 0.012 }).toVar();
    const rim = pow(float(1).sub(sat(dot(N, V))), 4);
    col.addAssign(alb.mul(rim).mul(0.18).mul(ao));
    // Occluded skin glows red, not grey
    col.mulAssign(mix(vec3(1.16, 0.93, 0.86), vec3(1), smoothstep(0.2, 0.8, ao)));
    return vec4(haze(col, P), dist());
  })();
  return flat(node, { positionNode: posed() });
}

// Hands and the faces of people seen from further away
export function plainSkin() {
  const node = Fn(() => {
    const t = attribute('tone', 'vec4'), p0 = varying(attribute('position', 'vec3')), P = positionWorld, V = normalize(cameraPosition.sub(P)), Ng = normalize(normalWorldGeometry).toVar();
    const q = mix(p0.xy, p0.zy, smoothstep(0.5, 0.8, abs(attribute('normal', 'vec3').x))).mul(0.13), a: any = (texture(T.surf, q) as any).depth(6).toVar(), b: any = (texture(T.surf, q.mul(3.1)) as any).depth(6);
    const N = bumped(Ng, P, q, a.xy.add(b.xy).sub(1).mul(1.1)), alb = t.rgb.mul(t.rgb).mul(mix(0.86, 1.1, a.z));
    const col: any = shade({ P, N, Ng, V, albedo: alb, rough: float(0.52), f0: float(0.032), ao: t.a, soft: vec3(0.32, 0.15, 0.09), spec: t.a, shadowOffset: 0.012 }).toVar();
    col.addAssign(alb.mul(pow(float(1).sub(sat(dot(N, V))), 4)).mul(0.35).mul(t.a));
    return vec4(haze(col, P), dist());
  })();
  return flat(node);
}

export function hairMaterial() {
  const node = Fn(() => {
    const t = attribute('tone', 'vec4'), P = positionWorld, V = normalize(cameraPosition.sub(P)), N = toWorld(attribute('normal', 'vec3'));
    return vec4(haze(shade({ P, N, Ng: N, V, albedo: t.rgb.mul(t.rgb), rough: float(0.55), ao: float(0.8), soft: vec3(0.3), spec: t.r.mul(0.5) }), P), dist());
  })();
  return flat(node, { side: THREE.DoubleSide, positionNode: posed() });
}
export function tearMaterial() {
  const node = Fn(() => {
    const P = positionWorld, V = normalize(cameraPosition.sub(P)), N = toWorld(attribute('normal', 'vec3'));
    return vec4(haze(shade({ P, N, Ng: N, V, albedo: vec3(0.2, 0.09, 0.065), rough: float(0.38), f0: float(0.03), ao: float(0.6), spec: float(0.2) }), P), dist());
  })();
  return flat(node, { positionNode: posed() });
}

export function eyeMaterial() {
  const node = Fn(() => {
    const p: any = normalize(varying(attribute('position', 'vec3'))).toVar(), P = positionWorld, V = normalize(cameraPosition.sub(P));
    const r = length(p.xy).toVar(), front = smoothstep(0, 0.2, p.z), a = atan(p.y, p.x);
    const n = texture(T.macro, vec2(a.mul(0.9), r.mul(0.5))).toVar(), v = texture(T.macro, p.xy.mul(0.7).add(0.2));
    const sc: any = vec3(0.47, 0.4, 0.325).toVar();
    sc.assign(mix(sc, vec3(0.5, 0.2, 0.14), smoothstep(0.72, 1, v.y).mul(0.4).add(smoothstep(0.62, 0.95, r).mul(0.45))));
    const iris = mix(vec3(0.05, 0.022, 0.01), vec3(0.17, 0.078, 0.03), smoothstep(0.2, 0.42, r).mul(n.z.mul(0.9).add(0.25)));
    // Pale ring many older eyes carry
    const ring = smoothstep(0.38, 0.45, r).mul(smoothstep(0.53, 0.46, r));
    const c: any = mix(iris, vec3(0.2, 0.19, 0.19), ring.mul(0.4)).toVar();
    c.assign(mix(c, vec3(0.004), smoothstep(0.205, 0.175, r)));
    c.assign(mix(c, vec3(0.02, 0.012, 0.01), smoothstep(0.44, 0.475, r).mul(0.75)));
    c.assign(mix(sc, c, smoothstep(0.51, 0.468, r).mul(front)));
    const N: any = toWorld(attribute('position', 'vec3')), up = dot(N, FACE.up);
    const ao = smoothstep(0.42, 0.0, up).mul(0.72).add(0.28).mul(smoothstep(-0.5, -0.12, up).mul(0.35).add(0.65)).mul(smoothstep(1.0, 0.62, r).mul(0.6).add(0.4));
    const col: any = shade({ P, N, Ng: N, V, albedo: c.mul(ao), rough: float(0.4), ao, soft: vec3(0.3, 0.2, 0.15), spec: float(0.2), shadowOffset: 0.004 }).toVar();
    // Clear wet cornea over the top: sharp sun glint and a sky reflection
    const H = normalize(U.sunDir.add(V)), nh = sat(dot(N, H)), R = reflect(V.negate(), N);
    col.addAssign(vec3(1, 0.9, 0.75).mul(smoothstep(0.9975, 0.999, nh).mul(2.2)).mul(smoothstep(0.5, 0.2, up)).mul(smoothstep(0.62, 0.45, r)));
    col.addAssign(texture(T.sky, vec2(atan(R.x, R.z).mul(0.1591549).add(0.5), 0.3)).level(2).rgb.mul(smoothstep(0.1, 0.75, R.y)).mul(0.025).mul(ao));
    // Open sky over the sea, caught in the eye
    const L2 = normalize(V.add(FACE.up.mul(0.62)).add(U.sunDir.mul(0.5)));
    col.addAssign(vec3(0.95, 0.93, 0.9).mul(smoothstep(0.9915, 0.9955, dot(N, normalize(L2.add(V)))).mul(1.5)));
    return vec4(haze(col, P), dist());
  })();
  return flat(node);
}

export function clothGeometry(d: ClothMesh) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(d.nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2));
  g.setAttribute('occ', new THREE.BufferAttribute(d.ao, 1));
  g.setIndex(new THREE.BufferAttribute(d.idx, 1));
  return levels(g, d as { lod?: number[] });
}
export interface FabricOpt { crease?: number; knit?: boolean; color?: any; print?: THREE.Texture; tile?: number; weave?: number; layer?: number; sheen?: number; rough?: number; bump?: number; vary?: boolean }
// Garments measured in centimetres
export function fabric(o: FabricOpt) {
  const node = Fn(() => {
    const P = positionWorld, V = normalize(cameraPosition.sub(P)), Ng = normalize(normalWorldGeometry).toVar(), q = uv(), occ = attribute('occ', 'float');
    const w: any = (texture(T.surf, q.mul(o.weave ?? 0.09)) as any).depth(o.layer ?? 3).bias(U.mip).toVar(), m = texture(T.macro, q.mul(0.021)).toVar(), m2 = texture(T.macro, q.mul(0.09)).toVar();
    const base: any = (o.print ? texture(o.print, q.mul(1 / (o.tile ?? 13))).bias(U.mip).rgb : (o.color ?? vec3(0.5))).toVar();
    if (o.print) base.assign(base.mul(base));
    if (o.vary) base.mulAssign(attribute('dye', 'vec4').rgb.mul(attribute('dye', 'vec4').rgb));
    base.mulAssign(mix(0.82, 1.14, m.x).mul(mix(0.78, 1.14, w.z)).mul(mix(0.92, 1.06, m2.w)));
    base.assign(mix(base, vec3(lum(base)).mul(0.9).add(base.mul(0.3)), smoothstep(0.55, 0.95, m.y).mul(0.28)));
    let nxy: any = w.xy.mul(2).sub(1).mul(o.bump ?? 0.5).add(vec2(m2.x.sub(0.5), m2.w.sub(0.5)).mul(0.25));
    if (o.crease) {
      // Small creases that run and fork like slept-in cotton
      const cq = q.mul(vec2(0.034, 0.021)), ch = (d: any) => { const s = texture(T.macro, cq.add(d)).bias(1.2); return pow(s.y, 1.6).mul(0.7).add(s.x.mul(0.6)); }, e = 0.0035, h0 = ch(vec2(0, 0));
      nxy = nxy.add(vec2(h0.sub(ch(vec2(e, 0))), h0.sub(ch(vec2(0, e)))).mul(o.crease));
    }
    if (o.vary) {
      // Knitted stitches: small chevrons in columns, faded before they shimmer
      const kn = float(1).sub(attribute('dye', 'vec4').a).mul(smoothstep(3.6, 1.6, length(cameraPosition.sub(P)))), cx = q.x.mul(1.35), cy = q.y.mul(1.9).add(abs(fract(cx).sub(0.5)).mul(1.5));
      nxy = nxy.add(vec2(cos(cx.mul(6.2832)).mul(0.55), cos(cy.mul(6.2832)).mul(0.4)).mul(kn));
      base.mulAssign(float(1).sub(kn.mul(0.42).mul(smoothstep(0.2, -0.9, sin(cx.mul(6.2832)).add(sin(cy.mul(6.2832)).mul(0.5))))));
    }
    const N = bumped(Ng, P, q, nxy);
    const col: any = shade({ P, N, Ng, V, albedo: base, rough: float(o.rough ?? 0.88), ao: occ, soft: vec3(0.16), spec: occ, shadowOffset: 0.014 }).toVar();
    col.addAssign(base.add(0.02).mul(pow(float(1).sub(sat(dot(N, V))), 3)).mul(o.sheen ?? 0.5).mul(occ));
    return vec4(haze(col, P), dist());
  })();
  return flat(node, { side: THREE.DoubleSide });
}
export { abs, clamp, cross, exp, max, positionGeometry, select, sin, layerScale };
