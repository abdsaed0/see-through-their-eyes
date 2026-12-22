import * as THREE from 'three/webgpu';
import { LAYER_HERO } from '../render/core';
import type { Bone, Garb, P3 } from './body';
import type { SkinMesh } from './elder';
import { clothGeometry, fabric, plainSkin, skinGeometry } from './skin';

export const hero = <T extends THREE.Object3D>(o: T, cast = true) => { if (cast) o.layers.enable(LAYER_HERO); return o; };

// Skeleton in centimetres inside a group scaled to metres
export class Rig {
  root = new THREE.Group(); body = new THREE.Group();
  bones: THREE.Bone[]; by: Record<string, THREE.Bone> = {};
  private skel: THREE.Skeleton;
  constructor(def: Bone[]) {
    this.bones = def.map((d) => { const b = new THREE.Bone(); b.name = d.name; this.by[d.name] = b; return b; });
    def.forEach((d, i) => {
      const p = d.parent >= 0 ? def[d.parent].at : [0, 0, 0];
      this.bones[i].position.set(d.at[0] - p[0], d.at[1] - p[1], d.at[2] - p[2]);
      this.bones[i].userData.rest = this.bones[i].position.clone();
      d.parent >= 0 ? this.bones[d.parent].add(this.bones[i]) : this.body.add(this.bones[i]);
    });
    this.body.updateMatrixWorld(true);
    this.skel = new THREE.Skeleton(this.bones);
    this.body.scale.setScalar(0.01);
    this.root.add(this.body);
  }
  wear(g: Garb, m: THREE.Material, skin = false) {
    const geo = clothGeometry(g);
    geo.setAttribute('dye', new THREE.BufferAttribute(g.dye, 4, true));
    if (skin) { const t = Uint8Array.from(g.dye); for (let i = 0; i < g.ao.length; i++) t[i * 4 + 3] = g.ao[i] * 255; geo.setAttribute('tone', new THREE.BufferAttribute(t, 4, true)); }
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(Uint16Array.from(g.bi), 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(g.bw, 4));
    const o = hero(new THREE.SkinnedMesh(geo, m));
    this.body.add(o);
    o.bind(this.skel, new THREE.Matrix4());
    // Generous reach so a raised arm never vanishes
    o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 85, 0), 135);
    return o;
  }
  flesh(g: Garb) { return this.wear(g, skinMat(), true); }
  // Place an object given in body space so it follows a bone
  attach(o: THREE.Object3D, bone: string, at: P3, def: Bone[]) {
    const b = def.find((d) => d.name === bone)!;
    o.position.set(at[0] - b.at[0], at[1] - b.at[1], at[2] - b.at[2]);
    this.by[bone].add(o);
    return o;
  }
}

const skinMat = () => (skinMat.m ??= plainSkin()); skinMat.m = null as THREE.Material | null;
const clothMat = () => (clothMat.m ??= fabric({ vary: true, sheen: 0.3, weave: 0.075 })); clothMat.m = null as THREE.Material | null;
export const skinPart = (d: SkinMesh) => hero(new THREE.Mesh(skinGeometry(d), skinMat()));
export const sharedCloth = () => clothMat();
export const aim = (from: P3, to: P3) => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize());
