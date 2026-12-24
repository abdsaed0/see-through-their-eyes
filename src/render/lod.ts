import * as THREE from 'three/webgpu';

const list: { g: THREE.BufferGeometry; near: number }[] = [];
export const levels = <T extends THREE.BufferGeometry>(g: T, d: { lod?: number[] }) => { if (d.lod) { g.userData.lod = d.lod; g.setDrawRange(0, d.lod[0]); list.push({ g, near: 0 }); } return g; };
type Group = { start: number; count: number; materialIndex: number };
const crowd: { g: THREE.BufferGeometry; sets: Group[][]; o: THREE.Object3D }[] = [];
// A film that starts again begins with an empty street
export const clear = () => { list.length = crowd.length = 0; };
export const people = (g: THREE.BufferGeometry, sets: Group[][], o: THREE.Object3D) => { g.groups = sets[0]; crowd.push({ g, sets, o }); };
const at3 = new THREE.Vector3();
// Switch only once the change is smaller than about a pixel and a half. People have thin layers, and coarse ones open small holes: they wait until it is under a pixel of their own picture
export function pickLods(cam: THREE.Vector3, height: number, theirs = height) {
  for (const c of crowd) { const d = at3.setFromMatrixPosition(c.o.children[0].children[0].matrixWorld).distanceTo(cam) - 0.6, q = d / theirs; c.g.groups = c.sets[q > 0.055 ? 2 : q > 0.0275 ? 1 : 0]; }
  for (const l of list) {
    const s: THREE.Sphere = l.g.userData.at ?? l.g.boundingSphere!, n: number[] = l.g.userData.lod;
    const d = s.center.distanceTo(cam) - s.radius, q = (d / height) * (l.g.userData.far ?? 1);
    let k = q > 0.06 ? 3 : q > 0.0275 ? 2 : q > 0.012 ? 1 : 0, at = 0;
    while (k && !n[k]) k--;
    for (let i = 0; i < k; i++) at += n[i];
    l.g.setDrawRange(at, n[k]);
  }
}
