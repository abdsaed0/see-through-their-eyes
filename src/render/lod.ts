import * as THREE from 'three/webgpu';

const list: { g: THREE.BufferGeometry; near: number }[] = [];
export const levels = <T extends THREE.BufferGeometry>(g: T, d: { lod?: number[] }) => { if (d.lod) { g.userData.lod = d.lod; g.setDrawRange(0, d.lod[0]); list.push({ g, near: 0 }); } return g; };
// Switch only once the change is smaller than about a pixel and a half
export function pickLods(cam: THREE.Vector3, height: number) {
  for (const l of list) {
    const s: THREE.Sphere = l.g.userData.at ?? l.g.boundingSphere!, n: number[] = l.g.userData.lod;
    const d = s.center.distanceTo(cam) - s.radius, q = (d / height) * (l.g.userData.far ?? 1);
    let k = q > 0.06 ? 3 : q > 0.0275 ? 2 : q > 0.012 ? 1 : 0, at = 0;
    while (k && !n[k]) k--;
    for (let i = 0; i < k; i++) at += n[i];
    l.g.setDrawRange(at, n[k]);
  }
}
