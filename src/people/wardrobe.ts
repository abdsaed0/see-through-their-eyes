import * as THREE from 'three/webgpu';
import { attribute, dot, float, mix, smoothstep, vec2, vec3 } from '../render/tsl';
import { type Pack, type PartInfo, realMaterial } from './actor';

const lumen = (c: any) => dot(c, vec3(0.2126, 0.7152, 0.0722));
export function wardrobe(p: Pack, print?: THREE.Texture) {
  const boy = p.name === 'boy', kind = attribute('kind', 'vec4');
  return (q: PartInfo) => {
    // Sun-warmed skin that still reads in the shade; a mustard shirt, so the ball stays the only red
    if (boy) return realMaterial(p, q, { key: 'boy', mark: q.kind === 'head' ? 0 : 1, tint: (c, _, f) => { const shirt: any = smoothstep(0.26, 0.14, c.b.div(c.r.max(0.001))).mul(smoothstep(0.08, 0.15, c.r)).mul(f.mark); return mix(mix(c, vec3(0.5, 0.34, 0.09).mul(lumen(c).div(0.2)), shirt), c.mul(vec3(2.35, 2.25, 2.15)).add(vec3(0.012, 0.007, 0.004)), kind.x.mul(kind.y.oneMinus()).mul(shirt.oneMinus())); } });
    switch (q.kind) {
      case 'scarf': return realMaterial(p, q, { key: 'scarf', rough: 0.92, side: THREE.DoubleSide, tint: (c, st, f) => { const pr: any = f.extra.sample(st.mul(5.4)).rgb; return pr.mul(pr).mul(lumen(c).div(0.62).pow(1.25)); } }, print);
      case 'band': return realMaterial(p, q, { rough: 0.95, side: THREE.DoubleSide, dye: [0.4, 0.045, 0.035, 0.62] });
      case 'yarn': return realMaterial(p, q, { rough: 0.97, dye: [0.44, 0.05, 0.038, 0.62] });
      case 'cuff': return realMaterial(p, q, { rough: 0.97, side: THREE.DoubleSide, bump: 1.4, dye: [0.075, 0.125, 0.07, 0.62] });
      case 'cardigan': return realMaterial(p, q, { rough: 0.95, side: THREE.DoubleSide, key: 'cardigan', tint: (c, st, f) => { const l = lumen(c), w: any = f.color.sample(st).bias(4).rgb, wl = lumen(w), knit = smoothstep(0.12, 0.05, w.r.sub(w.b).sub(0.012).abs()).mul(smoothstep(0.24, 0.15, wl)).mul(smoothstep(0.012, 0.03, wl)); return mix(vec3(0.03, 0.033, 0.055).mul(wl.mul(0.4).add(0.45)), vec3(0.075, 0.13, 0.075).mul(l.div(0.1)), knit); } });
      case 'skirt': return realMaterial(p, q, { rough: 0.96, side: THREE.DoubleSide, dye: [0.022, 0.026, 0.045, 0.62] });
      case 'hands': return realMaterial(p, q, { cool: true });
      case 'face': return realMaterial(p, q, { cool: true });
      case 'apron': return realMaterial(p, q, { rough: 0.95, side: THREE.DoubleSide });
      case 'hat': return realMaterial(p, q, { rough: 0.9, side: THREE.DoubleSide, pre: [1.55, 1.42, 1.2], dye: [0.62, 0.45, 0.22, 0.24, 0.5] });
      case 'hatband': return realMaterial(p, q, { rough: 0.95, side: THREE.DoubleSide, dye: [0.035, 0.04, 0.05, 0.4] });
      default: return realMaterial(p, q, { alpha: /opacity|lash|hair/.test(q.kind), key: p.name === 'woman' && q.kind === 'head' ? 'fringe' : undefined, cool: p.name === 'woman', hair: p.name === 'woman' && q.kind === 'head', tint: p.name === 'woman' && q.kind === 'head' ? (c, st) => mix(c, c.mul(vec3(0.62, 0.42, 0.26)), smoothstep(0.019, 0.015, st.sub(vec2(0.263, 0.932)).length())) : undefined });
    }
  };
}
export { float };
