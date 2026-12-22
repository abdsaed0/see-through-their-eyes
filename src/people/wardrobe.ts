import * as THREE from 'three/webgpu';
import { attribute, dot, float, mix, smoothstep, texture, vec3 } from '../render/tsl';
import { type Pack, type PartInfo, realMaterial } from './actor';

const lumen = (c: any) => dot(c, vec3(0.2126, 0.7152, 0.0722));
// Dyes the photographed cloth without losing its folds
const dye = (r: number, g: number, b: number, mid: number, k = 1) => (c: any) => mix(c, vec3(r, g, b).mul(lumen(c).div(mid)), k);
export function wardrobe(p: Pack, print?: THREE.Texture) {
  const boy = p.name === 'boy', kind = attribute('kind', 'vec4');
  return (q: PartInfo) => {
    // Sun-warmed skin that still reads in the shade; a mustard shirt, so the ball stays the only red
    if (boy) return realMaterial(p, q, { tint: (c) => { const shirt: any = q.kind === 'head' ? float(0) : smoothstep(0.26, 0.14, c.b.div(c.r.max(0.001))).mul(smoothstep(0.08, 0.15, c.r)); return mix(mix(c, vec3(0.5, 0.34, 0.09).mul(lumen(c).div(0.2)), shirt), c.mul(vec3(2.35, 2.25, 2.15)).add(vec3(0.012, 0.007, 0.004)), kind.x.mul(kind.y.oneMinus()).mul(shirt.oneMinus())); } });
    switch (q.kind) {
      case 'scarf': return realMaterial(p, q, { rough: 0.92, side: THREE.DoubleSide, tint: (c, st) => { const pr: any = print ? texture(print, st.mul(5.4)).rgb : vec3(0.75, 0.2, 0.16); return pr.mul(pr).mul(lumen(c).div(0.62).pow(1.25)); } });
      case 'fringe': return realMaterial(p, q, { rough: 0.95, alpha: true, tint: dye(0.42, 0.045, 0.035, 0.62) });
      case 'cardigan': return realMaterial(p, q, { rough: 0.95, side: THREE.DoubleSide, tint: (c) => { const l = lumen(c), knit = smoothstep(0.12, 0.05, c.r.sub(c.b).sub(0.012).abs()).mul(smoothstep(0.42, 0.22, l)).mul(smoothstep(0.012, 0.03, l)); return mix(c, vec3(0.075, 0.13, 0.075).mul(l.div(0.1)), knit); } });
      case 'skirt': return realMaterial(p, q, { rough: 0.96, side: THREE.DoubleSide, tint: dye(0.022, 0.026, 0.045, 0.62) });
      case 'hands': return realMaterial(p, q, { tint: (c) => mix(c, lumen(c).mul(vec3(1.16, 0.95, 0.8)), 0.5).mul(1.08) });
      case 'apron': return realMaterial(p, q, { rough: 0.95, side: THREE.DoubleSide });
      case 'hat': return realMaterial(p, q, { rough: 0.9, side: THREE.DoubleSide, tint: (c) => mix(c.mul(vec3(1.55, 1.42, 1.2)), vec3(0.62, 0.45, 0.22).mul(lumen(c).div(0.24)), 0.5) });
      case 'hatband': return realMaterial(p, q, { rough: 0.95, side: THREE.DoubleSide, tint: dye(0.035, 0.04, 0.05, 0.4) });
      default: return realMaterial(p, q, { alpha: /opacity|lash|hair/.test(q.kind) });
    }
  };
}
export { float };
