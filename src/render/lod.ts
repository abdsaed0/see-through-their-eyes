import * as THREE from 'three/webgpu';

const list: { g: THREE.BufferGeometry; o?: THREE.Object3D; near: number }[] = [], p = new THREE.Vector3();
export const levels = <T extends THREE.BufferGeometry>(g: T, d: { lod?: number[] }) => { if (d.lod) { g.userData.lod = d.lod; g.setDrawRange(0, d.lod[0]); list.push({ g, near: 0 }); } return g; };
// Moving things measure distance from their own root
export const owned = (root: THREE.Object3D) => root.traverse((m) => { const e = list.find((l) => l.g === (m as THREE.Mesh).geometry); if (e) e.o = root; });
// Switch only once the change is smaller than about a pixel and a half
export function pickLods(cam: THREE.Vector3, height: number) {
  for (const l of list) {
    const s = l.g.boundingSphere!, n: number[] = l.g.userData.lod;
    const d = l.o ? l.o.getWorldPosition(p).distanceTo(cam) - 0.5 : s.center.distanceTo(cam) - s.radius, q = d / height;
    let k = q > 0.06 ? 3 : q > 0.0275 ? 2 : q > 0.012 ? 1 : 0, at = 0;
    while (k && !n[k]) k--;
    for (let i = 0; i < k; i++) at += n[i];
    l.g.setDrawRange(at, n[k]);
  }
}
