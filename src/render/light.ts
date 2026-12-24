import {
  Fn, If, log2, modelWorldMatrix, float, vec2, vec3, vec4, uv, attribute, positionWorld, positionLocal, positionGeometry, normalWorldGeometry, cameraPosition, texture, texture3D, mix, smoothstep, dFdx, dFdy,
  cross, dot, normalize, reflect, max, min, pow, exp, clamp, sqrt, abs, int, uniformArray, faceDirection, varying, atan, acos, sin, cos, floor, fract, sign, select, length, step,
} from './tsl';
import * as THREE from 'three/webgpu';
import { T, U } from './env';
import { lean } from '../lean';
import { VOL } from '../world/layout';

type N = any;
export const sat = (x: N) => clamp(x, 0, 1);
export const lum = (c: N) => dot(c, vec3(0.2126, 0.7152, 0.0722));

// On phones a picture is held as its brightness and its colour, and a surface or a slope as two numbers
export const mixed = (y: N, c: N) => { const b = c.sub(0.50196).toVar(); return max(vec3(b.y.mul(1.402).add(y), y.sub(b.x.mul(0.344136)).sub(b.y.mul(0.714136)), b.x.mul(1.772).add(y)), 0); };
export const toLinear = (c: N) => mix(pow(c.mul(0.9478672986).add(0.0521327014), vec3(2.4)), c.mul(0.0773993808), step(c, vec3(0.04045)));
export const upright = (xy: N) => { const q = xy.mul(2).sub(1).toVar(); return vec3(q, sqrt(max(float(1).sub(dot(q, q)), 0.0001))); };
export const skyUV = (d: N) => vec2(atan(d.x, d.z).mul(0.1591549).add(0.5), acos(clamp(d.y, -1, 1)).mul(0.3183099));
export const skyLod = (d: N, lod: N) => texture(T.sky, skyUV(d)).level(lod).rgb;

// Same curve as ground() in layout.ts
const groundN = (z: N) => {
  const t = clamp(z.negate(), -8, 58);
  return t.mul(-0.02).sub(smoothstep(4, 54, t).mul(1.55)).add(sin(t.mul(0.42)).mul(0.035));
};
// Bends a flat sheet along the street, wherever it lies
export const alongGround = () => {
  const h = (x: N, z: N) => { const p = modelWorldMatrix.mul(vec4(x, 0, z, 1)); return groundN(p.z).sub(cos(p.x.mul(1.1)).mul(0.03)); }, q = positionGeometry;
  return vec3(q.x, h(q.x, q.z).sub(h(float(0), float(0))), q.z);
};
const volUV = (p: N) => vec3(
  p.x.sub(VOL.x0).div(VOL.sx), p.y.sub(groundN(p.z)).sub(VOL.y0).div(VOL.sy), p.z.sub(VOL.z0).div(VOL.sz),
);
export const volA = (p: N) => texture3D(T.volA, volUV(p)).level(0);
export const volB = (p: N) => texture3D(T.volB, volUV(p)).level(0);

const pcf = (tex: THREE.DepthTexture, m: N, p: N, texel: N, bias: N, soft: N) => {
  const c: N = m.mul(vec4(p, 1)).xyz.toVar();
  const s = texel.mul(soft), z = c.z.sub(bias);
  const tap = (x: number, y: number) => texture(tex, c.xy.add(vec2(x, y).mul(s))).compare(z).level(0) as N;
  const sum = tap(0, 0).mul(2).add(tap(-0.9, -0.4)).add(tap(0.9, 0.4)).add(tap(-0.4, 0.9)).add(tap(0.4, -0.9)).div(6);
  const e = step(0.002, c.x).mul(step(c.x, 0.998)).mul(step(0.002, c.y)).mul(step(c.y, 0.998)).mul(step(0.0, c.z)).mul(step(c.z, 1));
  return mix(float(1), sum, e);
};
export const sunShadow = (p: N, n: N, o = 0.03) => pcf(T.shadow, U.shadowM, p.add(n.mul(o)), U.shadowTexel, 0.0004, 1.5);
export const heroShadow = (p: N, n: N, o = 0.006) => mix(float(1), pcf(T.hero, U.heroM, p.add(n.mul(o)), U.heroTexel, 0.0012, 1.7), U.heroOn);

// Warm haze toward the sun, thicker with distance
export const haze = (col: N, p: N) => {
  const v = p.sub(cameraPosition), d = length(v), dir = v.div(max(d, 0.001));
  const mu = sat(dot(dir, U.sunDir));
  const f = float(1).sub(exp(max(d.sub(2), 0).mul(-0.0055)));
  const glow = vec3(0.62, 0.68, 0.74).mul(0.62).add(vec3(1.0, 0.76, 0.48).mul(pow(mu, 6).mul(1.15))).add(vec3(1.0, 0.8, 0.55).mul(pow(mu, 48).mul(1.4)));
  return mix(col, glow, f.mul(0.92));
};

export const dist = () => length(positionWorld.sub(cameraPosition)).mul(U.who);

export interface ShadeIn { P: N; N: N; Ng: N; V: N; albedo: N; rough: N; f0?: N; ao: N; trans?: N; hero?: boolean; soft?: N; spec?: N; shadowOffset?: number }
export const shade = (i: ShadeIn) => {
  const L = U.sunDir, ndl: N = dot(i.N, L).toVar(), ndv = max(dot(i.N, i.V), 0.02).toVar();
  // Surfaces turned from the sun need no shadow lookup
  const vis: N = float(0).toVar();
  If(ndl.greaterThan(i.soft ? -0.4 : 0), () => {
    vis.assign(sunShadow(i.P, i.Ng, i.shadowOffset ?? 0.03));
    if (i.hero !== false) {
      const hc = abs(U.heroM.mul(vec4(i.P, 1)).xyz.sub(0.5));
      If(U.heroOn.greaterThan(0.5).and(max(hc.x, hc.y).lessThan(0.51)).and(vis.greaterThan(0.01)), () => { vis.mulAssign(heroShadow(i.P, i.Ng)); });
    }
  });
  const f0 = i.f0 ?? float(0.04), a = max(i.rough.mul(i.rough), 0.004);
  const H = normalize(L.add(i.V)), ndh = sat(dot(i.N, H)), vdh = sat(dot(i.V, H));
  const D = a.mul(a).div(pow(ndh.mul(ndh).mul(a.mul(a).sub(1)).add(1), 2)).mul(0.318);
  const Vis = float(0.5).div(mix(sat(ndl).mul(ndv).mul(2), sat(ndl).add(ndv), a).add(0.02));
  const F = f0.add(float(1).sub(f0).mul(pow(float(1).sub(vdh), 5)));
  const direct = i.soft ? sat(ndl.add(i.soft).div(i.soft.add(1))) : vec3(sat(ndl));
  let col: N = i.albedo.mul(direct).mul(0.318).mul(U.sunCol).mul(vis);
  col = col.add(U.sunCol.mul(D.mul(Vis).mul(F).mul(sat(ndl)).mul(vis).min(12)).mul(i.spec ?? 1));
  // Baked ambient and bounce
  const q = i.P.add(i.Ng.mul(0.26)), A: N = volA(q).toVar(), B: N = volB(q).toVar();
  const irr = A.rgb.mul(max(float(1).add(dot(B.xyz, i.N).mul(2.1)), 0.12));
  col = col.add(i.albedo.mul(irr).mul(i.ao));
  // Rough reflections of the sky and lit surroundings
  // Very rough surfaces reflect about what already falls on them
  const env: N = A.rgb.mul(1.1).toVar(), shiny: N = smoothstep(0.86, 0.72, i.rough).toVar();
  If(shiny.greaterThan(0.01), () => {
    const R = reflect(i.V.negate(), i.N), A2: N = volA(i.P.add(i.Ng.mul(0.2)).add(R.mul(1.3))).toVar();
    env.assign(mix(env, mix(A2.rgb.mul(1.1), skyLod(R, i.rough.mul(6)), smoothstep(0.12, 0.62, A2.a).mul(smoothstep(-0.12, 0.12, R.y))), shiny));
  });
  const k = float(1).sub(i.rough), fr = pow(float(1).sub(ndv), 5).mul(k.mul(k)).mul(max(k, f0).sub(f0).add(0.2)).add(f0.mul(mix(float(0.55), float(1), k)));
  col = col.add(env.mul(fr).mul(i.ao).mul(i.spec ?? 1));
  if (i.trans) {
    const back = sat(dot(i.Ng, L).negate()).mul(0.85).add(0.15);
    const open: N = float(0).toVar();
    If(dot(i.Ng, L).lessThan(0), () => { open.assign(pcf(T.shadow, U.shadowM, i.P.add(L.mul(0.14)), U.shadowTexel, 0.0006, 2.5)); });
    col = col.add(pow(i.albedo, vec3(1.25)).mul(U.sunCol).mul(0.3).mul(i.trans).mul(back).mul(open));
  }
  return col;
};

export const layerScale = [1.7, 0.95, 0.55, 0.2, 0.5, 0.26, 0.13, 0.12];
const scales = uniformArray(layerScale.map((s) => 1 / s), 'float');
const under = uniformArray([[0.36, 0.31, 0.25], [0.3, 0.27, 0.23], [0.27, 0.21, 0.155], [0.5, 0.46, 0.4], [0.17, 0.075, 0.035], [0.3, 0.2, 0.1], [0.3, 0.25, 0.2], [0.2, 0.12, 0.05]].map((c) => new THREE.Vector3(...c)), 'vec3');
const bump = uniformArray([0.62, 0.62, 1, 0.75, 0.7, 1, 0.35, 0.12], 'float');

export const bumped = (N0: N, P: N, st: N, xy: N) => {
  const q0 = dFdx(P), q1 = dFdy(P), s0 = dFdx(st), s1 = dFdy(st);
  const a = cross(q1, N0), b = cross(N0, q0);
  const t = a.mul(s0.x).add(b.mul(s1.x)), u = a.mul(s0.y).add(b.mul(s1.y));
  const m = max(dot(t, t), dot(u, u)), k = select(m.equal(0), float(0), float(1).div(sqrt(m)));
  return normalize(N0.add(t.mul(xy.x.mul(k))).add(u.mul(xy.y.mul(k))));
};

export interface SurfOpt { local?: boolean; ground?: boolean; cloth?: boolean; heroSelf?: boolean; albedoNode?: (a: N) => N; alpha?: N }
// One physically based surface for the whole street
export function surfaceNode(o: SurfOpt = {}) {
  return Fn(() => {
    const col: N = attribute('color', 'vec4'), sf: N = attribute('surf', 'vec4');
    const layer: N = int(floor(sf.x.mul(255).div(16))).toVar(), wear = sf.z, extra = sf.w;
    const P = positionWorld, V = normalize(cameraPosition.sub(P));
    let Ng: N = normalize(normalWorldGeometry);
    if (o.cloth) Ng = Ng.mul(faceDirection);
    const st: N = uv().mul(scales.element(layer)).toVar();
    const sheet = (t: THREE.Texture, q: N) => (texture(t, q) as N).depth(layer).bias(U.mip), read = (q: N) => (T.surf2 ? vec4(sheet(T.surf, q).xy, sheet(T.surf2, q).xy) : sheet(T.surf, q));
    const a: N = read(st).toVar(), b: N = read(st.mul(4.3).add(0.37)).toVar();
    const up = smoothstep(0.55, 0.8, abs(Ng.y));
    // Things that move keep their own marks
    const G: N = o.local ? positionLocal.add(vec3(1.7, 0.4, 2.3)) : P, mUV = mix(vec2(G.z.add(G.x.mul(0.8)), G.y.negate()), G.xz, up);
    const m: N = texture(T.macro, mUV.mul(0.19)).toVar(), m2: N = texture(T.macro, mUV.mul(0.83).add(0.31)).bias(U.mip).toVar();
    // Pits and pocks come in patches, never evenly
    const pits: N = select(layer.lessThan(2), smoothstep(0.38, 0.72, m.y.mul(0.5).add(m2.x.mul(0.55))).mul(0.85).add(0.15), float(1)).toVar();
    const h = a.z.mul(0.65).add(b.z.mul(0.35)), cav = a.w.mul(0.7).add(b.w.mul(0.3)).mul(pits);
    let alb: N = col.rgb.mul(col.rgb).toVar();
    // Large, medium and small tonal variation
    alb.mulAssign(mix(0.8, 1.16, m.x).mul(mix(0.86, 1.1, m2.x)).mul(mix(0.82, 1.12, h)));
    // Sun-faded and washed areas
    alb.assign(mix(alb, vec3(lum(alb)).mul(0.6).add(alb.mul(0.62)), smoothstep(0.42, 0.95, m.y.mul(0.55).add(m2.x.mul(0.5))).mul(wear)));
    alb.mulAssign(float(1).sub(m.z.mul(m2.z).mul(wear).mul(float(1).sub(up)).mul(0.5)));
    // Few large flakes with a crisp broken edge; the coat above throws a small shadow on what it uncovers
    const fk: N = select(layer.equal(2), float(1.05), float(0.21)), low = (q: N) => (texture(T.macro, q.mul(fk).add(0.13)) as N).level(max(float(2.4), U.mip.add(2.2))).x, edge: N = m2.x.sub(0.5).mul(0.3).add(m2.w.sub(0.5).mul(0.08)).add(h.sub(0.5).mul(0.05)), base: N = wear.mul(0.8).sub(select(layer.equal(2), float(0.75), float(0.6))).add(edge);
    // Cloth never peels
    const ff: N = base.add(low(mUV).sub(0.5).mul(1.3)).toVar(), chip: N = (o.cloth ? float(0) : smoothstep(0, max(float(0.012), dFdx(ff).abs().add(dFdy(ff).abs())), ff)).toVar(), sunward: N = normalize(U.sunDir.add(vec3(0, 0.7, 0))), thick: N = select(layer.equal(2), float(0.004), float(0.016));
    const lit2: N = base.add(low(mUV.add(vec2(sunward.z.add(sunward.x.mul(0.8)), sunward.y.negate()).mul(thick))).sub(0.5).mul(1.3)).toVar(), under2: N = chip.mul(smoothstep(0.012, -0.012, lit2)).mul(float(1).sub(up)).toVar();
    alb.assign(mix(alb, under.element(layer).mul(mix(0.78, 1.15, m2.w)), chip)); alb.mulAssign(float(1).sub(under2.mul(0.5)));
    alb.mulAssign(float(1).add(smoothstep(-0.03, -0.004, ff).mul(float(1).sub(chip)).mul(smoothstep(0, 0.02, lit2.sub(ff).negate()).mul(0.5)).mul(float(1).sub(up)).mul(select(layer.lessThan(2), float(0.3), float(0)))));
    // Paint chips leave a dark lip; paint also fills the grain
    if (!o.cloth && !o.ground) alb.mulAssign(float(1).sub(chip.mul(float(1).sub(chip)).mul(1.1)));
    alb.mulAssign(float(1).sub(cav.mul(0.42)));
    if (o.albedoNode) alb = o.albedoNode(alb);
    let rough: N = sat(sf.y.add(chip.mul(0.2)).add(h.sub(0.5).mul(0.22)).add(cav.mul(0.12))).toVar();
    let nxy: N = a.xy.mul(2).sub(1).add(b.xy.mul(2).sub(1).mul(0.6)).mul(bump.element(layer)).toVar();
    if (!o.ground && !o.cloth) nxy.mulAssign(float(1).sub(extra.mul(0.72).mul(float(1).sub(chip)).mul(select(layer.equal(2), float(1), float(0)))).mul(select(layer.greaterThan(5), float(1).sub(extra), float(1))).mul(select(layer.equal(0), pits.mul(0.55).add(0.45), float(1))));
    const f0: N = float(0.04).toVar();
    if (o.ground) {
      const damp: N = sat(extra.mul(1.25).add(m.x.sub(0.5).mul(1.1)).sub(h.mul(0.35)).add(cav.mul(0.25)).sub(0.12)).toVar();
      const wet = smoothstep(0.22, 0.55, damp), pool: N = smoothstep(0.46, 0.64, damp).toVar();
      alb.mulAssign(mix(1, 0.52, wet));
      rough.assign(mix(mix(rough, 0.42, wet), 0.07, pool));
      nxy.mulAssign(mix(mix(1, 0.7, wet), 0.05, pool));
      Ng = normalize(mix(Ng, vec3(0, 1, 0), pool.mul(0.75)));
      f0.assign(mix(0.04, 0.05, wet));
    }
    let Nn: N = bumped(Ng, P, uv(), nxy);
    if (!o.ground && !o.cloth) {
      // Flaked paint and plaster sit proud of what they cover
      const px = dFdx(P), py = dFdy(P), r1 = cross(py, Ng), r2 = cross(Ng, px), det = dot(px, r1), step0 = chip.mul(smoothstep(0.003, 0.001, max(length(px), length(py)))).mul(select(layer.equal(0), float(-0.0055), float(-0.0016)));
      const g = r1.mul(dFdx(step0)).add(r2.mul(dFdy(step0))).mul(sign(det)), cap = length(g).div(max(abs(det), 1e-9));
      Nn = normalize(Nn.sub(g.div(max(abs(det), 1e-9)).mul(min(1, float(0.9).div(max(cap, 1e-4))))));
    }
    const c: N = shade({ P, N: Nn, Ng, V, albedo: alb, rough, f0, ao: col.w.mul(float(1).sub(cav.mul(0.35))), trans: o.cloth ? extra : undefined, shadowOffset: o.cloth ? 0.05 : 0.03, spec: col.w }).toVar();
    if (!o.ground && !o.cloth) If(layer.equal(4).and(extra.greaterThan(0.5)), () => {
      // Bare brass takes its colour from what it reflects
      const Rm = reflect(V.negate(), Nn), A: N = volA(P.add(Ng.mul(0.2)).add(Rm.mul(1.1))), e = mix(A.rgb.mul(1.3), skyLod(Rm, rough.mul(6)), smoothstep(0.12, 0.6, A.a).mul(smoothstep(-0.1, 0.15, Rm.y)));
      c.assign(c.mul(0.45).add(e.mul(alb).mul(1.5).mul(col.w)).add(U.sunCol.mul(alb).mul(pow(sat(dot(Nn, normalize(U.sunDir.add(V)))), float(8).div(rough.mul(rough))).mul(0.6)).mul(sunShadow(P, Ng))));
    });
    // Lettering keeps the detail of the finished picture, like every other surface
    const ink: N = o.alpha?.(); ink?.traverse((n: N) => { if (n.isTextureNode && n.value !== T.macro) n.biasNode = U.mip; });
    return vec4(haze(c, P), ink ?? dist());
  })();
}

// Scanned fruit: real skin colour and relief, lit softly and without a plastic shine
export function fruitNode(tc: THREE.Texture, tn: THREE.Texture, size: number) {
  const small = lean.on ? lean.fruit : null; if (small) for (const t of [tc, tn]) (t.image as ImageBitmap).close();
  return Fn(() => {
    const P = positionWorld, V = normalize(cameraPosition.sub(P)), q: N = attribute('fq', 'vec4'), k: N = attribute('fi', 'vec4'), st = uv();
    const turn = (v: N) => normalize(modelWorldMatrix.mul(vec4(v.add(cross(q.xyz, cross(q.xyz, v).add(v.mul(q.w))).mul(2)), 0)).xyz);
    // Stay inside each scan's own square, however far away
    const lod = clamp(log2(max(length(dFdx(st)), length(dFdy(st))).mul(size)).sub(0.4), 0, 3.4);
    const at = (t: THREE.Texture, l: N) => texture(t, st).level(l) as N, c: N = small ? toLinear(mixed(at(small.color.y, lod).x, at(small.color.c, max(lod.sub(1), 0)).xy)) : at(tc, lod).rgb, Nn: N = turn((small ? vec3(at(small.xy, lod).xy, at(small.z, lod).x) : at(tn, lod).xyz).mul(2).sub(1)).toVar(), Ng: N = turn(attribute('normal', 'vec3')).toVar();
    const alb = c.mul(k.y).mul(vec3(k.z.add(1), 1, float(1).sub(k.z))), ao = k.x.mul(mix(0.4, 1, smoothstep(-0.8, 0.35, Nn.y))), bloom = float(1).sub(lum(c)).mul(0.08);
    return vec4(haze(shade({ P, N: Nn, Ng, V, albedo: alb, rough: sat(k.w.add(bloom)), f0: float(0.035), ao, soft: float(0.1), spec: ao.mul(0.8), shadowOffset: 0.012 }), P), dist());
  })();
}

// Old glass: slightly wavy, dusty, reflecting the sky and the houses opposite
export function glassNode() {
  return Fn(() => {
    const P = positionWorld, V = normalize(cameraPosition.sub(P)), Ng = normalize(normalWorldGeometry), q = uv(), sd = attribute('surf', 'vec4').z.mul(37);
    const w1 = texture(T.macro, q.mul(vec2(0.32, 0.21)).add(sd)), w2 = texture(T.macro, q.mul(vec2(0.9, 0.6)).add(sd.mul(1.7)));
    const n: N = normalize(Ng.add(vec3(0, w1.x.sub(0.5).mul(0.085).add(w2.x.sub(0.5).mul(0.03)), w1.w.sub(0.5).mul(0.02).add(w1.z.sub(0.5).mul(0.05)).add(w2.z.sub(0.5).mul(0.02))))).toVar();
    const R: N = reflect(V.negate(), n).toVar(), k = float(4.9).div(max(abs(R.x), 0.05)), hit: N = P.add(R.mul(min(k, 40))).toVar();
    const plot = floor(hit.z.div(7.6).add(hit.x.mul(3))), hs = fract(sin(plot.mul(12.99)).mul(4375.5)), top = hs.mul(1.6).add(5.6).add(groundN(hit.z));
    // Opposite facade: real baked light, rough window pattern
    const cell = fract(vec2(hit.z.mul(0.4), hit.y.sub(groundN(hit.z)).mul(0.36).add(0.1))), hole = smoothstep(0.2, 0.17, abs(cell.x.sub(0.5))).mul(smoothstep(0.27, 0.24, abs(cell.y.sub(0.5))));
    const wall = mix(vec3(0.62, 0.52, 0.4), vec3(0.5, 0.33, 0.27), hs).mul(volA(hit.sub(R.mul(0.6))).rgb.mul(1.1).add(0.12)).mul(float(1).sub(hole.mul(0.75)));
    const env = mix(wall, skyLod(R, float(2.5)), smoothstep(top.sub(0.12), top.add(0.12), hit.y));
    const F = float(0.055).add(pow(float(1).sub(sat(dot(n, V))), 5).mul(0.94)).mul(1.5);
    const dust = smoothstep(0.3, 1.1, w2.x.mul(0.5).add(w1.x.mul(0.5)).add(smoothstep(0.25, -0.6, q.y).mul(0.5))).mul(0.13).add(0.025);
    const lit = vec3(0.5, 0.48, 0.45).mul(volA(P.add(Ng.mul(0.25))).rgb.add(U.sunCol.mul(0.3).mul(sunShadow(P, Ng)).mul(sat(dot(Ng, U.sunDir)))));
    const A = sat(F.add(dust));
    return vec4(haze(env.mul(F).add(lit.mul(dust)).div(A), P), A);
  })();
}
// Water marks: soft vertical runs that thin out as they fall
export function stainNode() {
  return Fn(() => {
    const q = uv(), P = positionWorld, c = attribute('color', 'vec4').rgb, sd = attribute('surf', 'vec4').z.mul(23);
    const run = texture(T.macro, vec2(q.x.mul(0.31).add(sd), q.y.mul(0.05).add(sd))).z, br = texture(T.macro, q.mul(0.5).add(sd)).x;
    const a = smoothstep(0.3, 0.85, run.mul(0.75).add(br.mul(0.45))).mul(smoothstep(0.0, 0.05, q.y)).mul(pow(sat(float(1).sub(q.y)), 1.3)).mul(smoothstep(0, 0.3, attribute('surf', 'vec4').y.mul(float(1)))).mul(attribute('color', 'vec4').a);
    const N0 = normalize(normalWorldGeometry), irr = volA(P.add(N0.mul(0.26))).rgb.add(U.sunCol.mul(0.318).mul(sunShadow(P, N0)).mul(sat(dot(N0, U.sunDir))));
    return vec4(haze(c.mul(c).mul(irr), P), a);
  })();
}

// Light that cannot reach where an object rests
export function contactNode(k?: N) {
  return Fn(() => {
    const d = length(uv());
    return vec4(haze(vec3(0.02, 0.021, 0.026), positionWorld), pow(smoothstep(1, 0.35, d), 1.5).mul(k ?? attribute('color', 'vec4').a));
  })();
}

export function swayNode() {
  return Fn(() => {
    const p: N = attribute('position', 'vec3'), s: N = attribute('sway', 'vec2'), t = U.time;
    const w = sin(t.mul(1.3).add(s.y)).mul(0.6).add(sin(t.mul(2.9).add(s.y.mul(1.7)).add(p.z.mul(2))).mul(0.3)).add(sin(t.mul(0.47).add(p.z.mul(0.3))).mul(0.8));
    return p.add(vec3(0.75, 0.25, 0.6).mul(w.mul(s.x).mul(U.wind)));
  })();
}

export { varying, min };
