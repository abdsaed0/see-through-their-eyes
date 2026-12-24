import * as THREE from 'three/webgpu';
import type { MeshData } from '../gen/geo';
import { toGeometry } from '../world/scene';
import type { StreetData } from '../world/street';
import { hand } from './index';

type Street = Omit<StreetData, 'boxes'>;
// The order in which buildScene puts the meshes into the street
const KEYS = ['chunks', 'ground', 'cloth', 'foliage', 'signs', 'stains', 'contact', 'glass'] as const;
const empty = (): MeshData => ({ pos: new Float32Array(9), nor: new Float32Array(9), uv: new Float32Array(6), col: new Uint8Array(12), surf: new Uint8Array(12), idx: new Uint32Array(3) });

// The street is built from empty stand-ins. The real meshes take their places afterwards
export class StandIns {
  private real: Partial<Record<(typeof KEYS)[number], THREE.BufferGeometry[]>> = {}; street = { fruit: [] } as unknown as Street;
  take(group: Record<string, any>) {
    for (const [k, v] of Object.entries(group)) {
      if (k === 'fruit') { this.street.fruit = v; continue; }
      const list = (Array.isArray(v) ? v : [v]) as MeshData[], one = !/^(chunks|ground|cloth|foliage)$/.test(k);
      this.real[k as (typeof KEYS)[number]] = list.filter((m) => m.idx.length).map((m) => { const g = toGeometry(m); g.setAttribute('normal', new THREE.BufferAttribute(m.nor, 4, true)); return hand(g); });
      const s = list.map((m) => (m.idx.length ? empty() : { ...empty(), idx: new Uint32Array(0) })); (this.street as any)[k] = one ? s[0] : s;
    }
  }
  swap(scene: THREE.Scene) {
    const all = KEYS.flatMap((k) => this.real[k] ?? []), put = (scene.children as THREE.Mesh[]).filter((o) => o.isMesh && !(o as any).isInstancedMesh);
    all.forEach((g, i) => { put[i].geometry.dispose(); put[i].geometry = g; }); this.real = {};
  }
}
