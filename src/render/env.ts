import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import { LAYERS, TEX } from '../gen/surfaces';
import { SKY_H, SKY_W, SUN, atmosphere } from '../gen/sky';
import { VOL } from '../world/layout';

// Shared inputs for every material
export const U: Record<string, any> = {
  time: uniform(0),
  wind: uniform(1),
  sunDir: uniform(new THREE.Vector3(...SUN)),
  sunCol: uniform(new THREE.Vector3(...[10.5, 8.5, 6.1])),
  shadowM: uniform(new THREE.Matrix4()),
  heroM: uniform(new THREE.Matrix4()),
  heroOn: uniform(0),
  mip: uniform(0),
  shadowTexel: uniform(1 / 4096),
  heroTexel: uniform(1 / 1024),
};
export const SUN_E: [number, number, number] = [10.5, 8.5, 6.1];
export { atmosphere };

export interface Tex {
  surf: THREE.DataArrayTexture; macro: THREE.DataTexture; sky: THREE.DataTexture;
  volA: THREE.Data3DTexture; volB: THREE.Data3DTexture; shadow: THREE.DepthTexture; hero: THREE.DepthTexture;
}
export const T = {} as Tex;

export function makeTextures(layers: Uint8Array[], macro: Uint8Array, sky: Float32Array, aniso: number) {
  const all = new Uint8Array(TEX * TEX * 4 * LAYERS);
  layers.forEach((l, i) => all.set(l, i * TEX * TEX * 4));
  const s = new THREE.DataArrayTexture(all, TEX, TEX, LAYERS);
  s.wrapS = s.wrapT = THREE.RepeatWrapping;
  s.minFilter = THREE.LinearMipmapLinearFilter; s.magFilter = THREE.LinearFilter;
  s.generateMipmaps = true; s.anisotropy = aniso; s.needsUpdate = true;
  T.surf = s;
  const m = new THREE.DataTexture(macro, 512, 512);
  m.wrapS = m.wrapT = THREE.RepeatWrapping;
  m.minFilter = THREE.LinearMipmapLinearFilter; m.magFilter = THREE.LinearFilter;
  m.generateMipmaps = true; m.needsUpdate = true;
  T.macro = m;
  const k = new THREE.DataTexture(toHalf(sky), SKY_W, SKY_H, THREE.RGBAFormat, THREE.HalfFloatType);
  k.wrapS = THREE.RepeatWrapping; k.minFilter = THREE.LinearMipmapLinearFilter; k.magFilter = THREE.LinearFilter;
  k.generateMipmaps = true; k.needsUpdate = true;
  T.sky = k;
}

export function plain(d: Uint8Array, n: number) {
  const t = new THREE.DataTexture(d, n, n);
  t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

export function makeVolume(A: Float32Array, B: Float32Array) {
  const mk = (d: Float32Array) => {
    const t = new THREE.Data3DTexture(toHalf(d) as any, VOL.nx, VOL.ny, VOL.nz);
    t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.unpackAlignment = 1; t.needsUpdate = true;
    return t;
  };
  T.volA = mk(A); T.volB = mk(B);
}

function toHalf(a: Float32Array) {
  const o = new Uint16Array(a.length);
  for (let i = 0; i < a.length; i++) o[i] = THREE.DataUtils.toHalfFloat(Math.max(-60000, Math.min(60000, a[i])));
  return o;
}
