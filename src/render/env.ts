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
  // Turns the stored distance below zero while the moving things are drawn
  who: uniform(1),
  shadowTexel: uniform(1 / 4096),
  heroTexel: uniform(1 / 1024),
};
export { atmosphere };

export interface Tex {
  surf: THREE.DataArrayTexture; surf2?: THREE.DataArrayTexture; macro: THREE.DataTexture; field: THREE.DataTexture; sky: THREE.DataTexture;
  volA: THREE.Data3DTexture; volB: THREE.Data3DTexture; shadow: THREE.DepthTexture; hero: THREE.DepthTexture;
}
export const T = {} as Tex;

export function makeTextures(layers: Uint8Array[], aniso: number) {
  const all = new Uint8Array(TEX * TEX * 4 * LAYERS);
  layers.forEach((l, i) => all.set(l, i * TEX * TEX * 4));
  const s = new THREE.DataArrayTexture(all, TEX, TEX, LAYERS);
  s.wrapS = s.wrapT = THREE.RepeatWrapping;
  s.minFilter = THREE.LinearMipmapLinearFilter; s.magFilter = THREE.LinearFilter;
  s.generateMipmaps = true; s.anisotropy = aniso; s.needsUpdate = true;
  T.surf = s;
}

export function makeSkyMap(sky: Uint16Array) {
  const k = new THREE.DataTexture(sky as any, SKY_W, SKY_H, THREE.RGBAFormat, THREE.HalfFloatType);
  k.wrapS = THREE.RepeatWrapping; k.minFilter = THREE.LinearMipmapLinearFilter; k.magFilter = THREE.LinearFilter;
  k.generateMipmaps = true; k.needsUpdate = true;
  T.sky = k;
}

export function makeMacroMap(macro: Uint8Array) {
  const m = new THREE.DataTexture(macro, 512, 512);
  m.wrapS = m.wrapT = THREE.RepeatWrapping;
  m.minFilter = THREE.LinearMipmapLinearFilter; m.magFilter = THREE.LinearFilter;
  m.generateMipmaps = true; m.needsUpdate = true;
  T.macro = m;
}

export function plain(d: Uint8Array, n: number) {
  const t = new THREE.DataTexture(d, n, n);
  t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
  t.generateMipmaps = true; t.needsUpdate = true;
  return t;
}

export function makeVolume(A: Uint16Array, B: Uint16Array) {
  const mk = (d: Uint16Array) => {
    const t = new THREE.Data3DTexture(d as any, VOL.nx, VOL.ny, VOL.nz);
    t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType;
    t.minFilter = t.magFilter = THREE.LinearFilter;
    t.unpackAlignment = 1; t.needsUpdate = true;
    return t;
  };
  T.volA = mk(A); T.volB = mk(B);
}
