import { T } from '../render/env';
import { bumped, dist, haze, sat, shade } from '../render/light';
import { gone } from '../render/veil';
import { Discard, Fn, If, cameraPosition, clamp, cross, dot, float, fwidth, max, mix, normalWorldGeometry, normalize, positionLocal, positionWorld, pow, sin, smoothstep, texture, vec2, vec3, vec4 } from '../render/tsl';
import { flat } from '../world/scene';

// Panel middles of a classic football: twelve five-sided, twenty six-sided
const G = (1 + Math.sqrt(5)) / 2, FIVE: number[][] = [], SIX: number[][] = [];
for (const a of [-1, 1]) for (const b of [-G, G]) FIVE.push([0, a, b], [a, b, 0], [b, 0, a]);
for (const a of [-1, 1]) for (const b of [-1, 1]) { for (const c of [-1, 1]) SIX.push([a, b, c]); SIX.push([a / G, 0, b * G], [0, b * G, a / G], [b * G, a / G, 0]); }
const unit = (p: number[]) => { const l = Math.hypot(...p); return p.map((x) => x / l); };
export function ballMaterial() {
  const node = Fn(() => {
    If(gone().greaterThan(0.5), () => { Discard(); });
    const P = positionWorld, V = normalize(cameraPosition.sub(P)), Ng: any = normalize(normalWorldGeometry).toVar(), p: any = normalize(positionLocal).toVar();
    // Nearest and next panel: their difference is the distance to the seam
    const a = float(-1).toVar(), b = float(-1).toVar(), five = float(0).toVar(), mid = vec3(0, 1, 0).toVar();
    const see = (c: number[], k: number, tag: number) => { const q = vec3(...(unit(c) as [number, number, number])), d: any = dot(p, q).mul(k).toVar(), near = d.greaterThan(a); b.assign(near.select(a, max(b, d))); five.assign(near.select(float(tag), five)); mid.assign(near.select(q, mid)); a.assign(max(a, d)); };
    FIVE.forEach((c) => see(c, 0.9742, 1)); SIX.forEach((c) => see(c, 1, 0));
    const e: any = a.sub(b).toVar(), px: any = max(fwidth(e), 0.0005).toVar(), seam = smoothstep(float(0.016).add(px), float(0.004), e), puff = smoothstep(0, 0.16, e);
    // Stitches cross the seam in short pale dashes
    const run = sin(dot(p, cross(mid, vec3(0.31, 0.77, 0.55))).mul(150)), stitch = smoothstep(0.2, 0.7, run).mul(smoothstep(0.034, 0.026, e)).mul(smoothstep(0.012, 0.02, e)).mul(smoothstep(0.02, 0.006, px));
    const uv1 = vec2(p.x.add(p.z.mul(0.7)), p.y.sub(p.z.mul(0.4))), m1: any = texture(T.macro, uv1.mul(0.55)).toVar(), m2: any = texture(T.macro, uv1.mul(2.6).add(0.31)).toVar();
    const worn = smoothstep(0.52, 0.72, m1.x.mul(0.6).add(m2.y.mul(0.4))), scuff = smoothstep(0.6, 0.74, m2.x).mul(0.55);
    const alb: any = mix(vec3(0.74, 0.085, 0.055), vec3(0.88, 0.84, 0.76), five).toVar();
    alb.assign(mix(alb, mix(vec3(0.42, 0.15, 0.1), vec3(0.5, 0.45, 0.37), five), worn.mul(0.38)));
    alb.assign(mix(alb, vec3(0.4, 0.34, 0.27), scuff.mul(0.5))); alb.mulAssign(mix(float(1), m1.w.mul(0.3).add(0.85), 0.8));
    alb.assign(mix(alb, vec3(0.09, 0.06, 0.045), seam.mul(0.8))); alb.assign(mix(alb, vec3(0.62, 0.57, 0.48), stitch.mul(0.6)));
    // Each panel swells a little between its seams
    
    const N: any = normalize(Ng.add(vec3(m2.x.sub(0.5), m2.y.sub(0.5), m1.x.sub(0.5)).mul(0.12))).toVar();
    const lift = float(1).sub(puff).mul(0.55).add(seam.mul(0.35)); N.assign(normalize(bumped(N, P, uv1, vec2(lift.mul(run.mul(0.12)), lift.mul(0.1)))));
    const ao = mix(float(1), 0.62, seam).mul(mix(0.86, 1, puff));
    const col: any = shade({ P, N, Ng, V, albedo: alb, rough: clamp(float(0.62).add(worn.mul(0.2)).add(scuff.mul(0.2)), 0.4, 0.95), f0: float(0.035), ao, soft: vec3(0.06), spec: ao.mul(0.8), shadowOffset: 0.008 }).toVar();
    col.addAssign(alb.mul(pow(float(1).sub(sat(dot(N, V))), 4)).mul(0.12));
    return vec4(haze(col, P), dist());
  })();
  return flat(node, {});
}
