import * as THREE from 'three/webgpu';
import type { Pool } from '../gen/pool';
import { smooth } from '../gen/noise';
import { vec3 } from '../render/tsl';
import { ELDER_BONES, ELDER_HEAD } from './body';
import { EYE_R, EYE_X, EYE_Z, FACE_N } from './elder';
import { Rig, hero, sharedCloth, skinPart } from './rig';
import { FACE, clothGeometry, eyeMaterial, fabric, faceMaterial, hairMaterial, skinGeometry, tearMaterial } from './skin';

export const grandmaTasks = (p: Pool) => Promise.all([p.run('elderHead'), p.run('elderHair'), p.run('faceMaps'), p.run('elderScarf'), p.run('print'), p.run('elderBody'), p.run('hand', { age: 1, curl: 0.13, tone: [0.225, 0.11, 0.063], step: 0.17 })]);
export function map(d: Uint8Array, n: number, repeat = false, aniso = 4) {
  const t = new THREE.DataTexture(d, n, n);
  t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true;
  return t;
}

export class Grandma extends Rig {
  head = new THREE.Group(); hand = new THREE.Group(); eyes: THREE.Mesh[] = [];
  private down = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0.1, 0.25).normalize(), 2.35);
  private q = new THREE.Quaternion(); private e = new THREE.Euler();

  constructor([headD, hair, maps, scarf, print, body, hd]: Awaited<ReturnType<typeof grandmaTasks>>) {
    super(ELDER_BONES);
    const pr = map(print, 1024, true, 8), put = (g: THREE.BufferGeometry, m: THREE.Material, cast = true) => { const o = hero(new THREE.Mesh(g, m), cast); this.head.add(o); return o; };
    put(skinGeometry(headD), faceMaterial({ relief: map(maps.relief, FACE_N), smile: map(maps.smile, FACE_N), color: map(maps.color, FACE_N) }));
    put(skinGeometry(hair.strands), hairMaterial(), false); put(skinGeometry(hair.tear), tearMaterial(), false);
    const cotton = fabric({ print: pr, tile: 17, sheen: 0.22, crease: 5, bump: 0.35 });
    put(clothGeometry(scarf.hood), cotton); put(clothGeometry(scarf.band), fabric({ color: vec3(0.05, 0.068, 0.09), sheen: 0.5 }));
    const eg = new THREE.SphereGeometry(EYE_R, 40, 28).rotateX(Math.PI / 2), em = eyeMaterial();
    for (const s of [1, -1]) { const e = put(eg, em, false); e.position.set(s * EYE_X, 0, EYE_Z); this.eyes.push(e); }
    this.attach(this.head, 'chest', ELDER_HEAD, ELDER_BONES);
    this.wear(body.body, sharedCloth());
    this.wear(body.shawl, cotton);
    const f = ELDER_BONES[3];
    this.hand.add(skinPart(hd));
    this.attach(this.hand, 'foreR', f.to, ELDER_BONES);
    this.attach(skinPart(body.left), 'foreL', ELDER_BONES[5].to, ELDER_BONES);
    this.pose(0, 0, 0, 0);
  }

  // Everything here is a pure function of time
  pose(t: number, raise: number, smile: number, turn: number, blinkOff = false) {
    const b = this.by, s = Math.sin, idle = s(t * 1.45) * 0.5 + 0.5;
    const wave = raise * s(t * 6.1), lagW = raise * s(t * 6.1 - 0.75);
    this.body.position.set(0.004 * s(t * 0.5), 0, 0);
    b.hips.rotation.set(0, turn * 0.12 + 0.012 * s(t * 0.43), 0.012 * s(t * 0.5));
    b.chest.rotation.set(0.05 + 0.008 * idle, turn * 0.23 + 0.01 * s(t * 0.61), -0.012 * s(t * 0.5) + 0.01 * wave);
    b.chest.position.copy(b.chest.userData.rest); b.chest.position.y += 0.22 * idle;
    b.armR.rotation.set(-0.12 * (1 - raise), 0, 0.02 + 0.04 * wave - 0.2 * raise + 0.34 * (1 - raise));
    this.q.setFromEuler(this.e.set(0, 0.12 * raise * wave, 0.24 * wave + 0.34));
    b.foreR.quaternion.copy(this.q).slerp(this.down, 1 - smooth(0, 1, raise));
    this.hand.rotation.set(-0.12 + 0.25 * (1 - raise), 0.1, -0.02 + 0.26 * lagW);
    b.armL.rotation.set(0.01 * idle, 0, 0.008 * idle);
    this.head.rotation.set(-0.045 + 0.014 * s(t * 0.7) + 0.03 * smile, turn * 0.65 + 0.02 * s(t * 0.37), 0.035 * s(t * 0.31 + 1) + 0.055 * smile);
    // Irregular blinks: quick close, slower open
    let k = 0;
    if (!blinkOff) for (const at of [1.7, 4.9, 6.2, 10.8, 14.1, 19.3, 24.6, 27.2, 33.1, 38.4, 43.9, 47.2, 51.25, 55.7, 61.9, 65.2]) { const d = t - at; if (d > -0.09 && d < 0.24) k = d < 0 ? 1 + d / 0.09 : Math.pow(1 - d / 0.24, 1.5); }
    FACE.blink.value = Math.min(1, k + 0.03 * smile);
    FACE.smile.value = smile;
  }
  look(x: number, y: number) { this.eyes.forEach((e, i) => e.rotation.set(-y, x + (i ? 0.02 : -0.02), 0)); }
  update() { this.root.updateMatrixWorld(true); FACE.up.value.set(0, 1, 0).transformDirection(this.head.matrixWorld); }
}
