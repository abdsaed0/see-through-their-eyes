import * as THREE from 'three/webgpu';
import type { person } from './body';
import { Rig, sharedCloth, skinPart } from './rig';

export class Person extends Rig {
  head = new THREE.Group();
  constructor(d: ReturnType<typeof person>) {
    super(d.bones);
    this.wear(d.cloth, sharedCloth()); this.flesh(d.skin);
    this.head.add(skinPart(d.head));
    this.attach(this.head, 'chest', d.headAt, d.bones);
    d.hands.forEach((h, i) => this.attach(skinPart(h), i ? 'foreL' : 'foreR', d.bones[i ? 5 : 3].to, d.bones));
  }
}
