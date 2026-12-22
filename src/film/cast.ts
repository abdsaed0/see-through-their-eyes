import * as THREE from 'three/webgpu';
import type { Baked } from '../baked';
import { rng, smooth } from '../gen/noise';
import { Geo } from '../gen/geo';
import { hero } from '../people/actor';
import { Player, loadPerson } from '../people/player';
import { LAYER_HERO } from '../render/core';
import { Fn, abs, float, length, max, mix, positionWorld, smoothstep, uv, vec2, vec3, vec4 } from '../render/tsl';
import { SUN } from '../gen/sky';
import { contactNode, haze, sunShadow, surfaceNode } from '../render/light';
import { fruitMesh } from '../world/fruit';
import { FRUIT } from '../baked/fruit';
import { lay, bin } from '../world/stall';
import { ground, groundXZ } from '../world/layout';
import { blend, flat, lift, toGeometry } from '../world/scene';
import { BR, LINE, ballAt } from './ball';
import { ballMaterial } from './leather';
import { GRAN } from './timeline';

const NAMES = ['grandmother', 'seller', 'boy', 'man', 'woman', 'denim'] as const;
export const PEOPLE = NAMES.length;
// Each person joins as soon as their own files are ready
export const castTasks = (b: Baked, lit: Promise<unknown>, join: (p: Player) => void) => Promise.all(NAMES.map(async (n, i) => {
  const [d, print] = await Promise.all([loadPerson(import.meta.env.BASE_URL + 'people', n, b.unpack), i ? undefined : b.print, lit]), p = new Player(d, i * 1.7 + 0.6, print && printMap(print));
  join(p); return p;
}));
function printMap(d: Uint8Array) {
  const n = Math.round(Math.sqrt(d.length / 4)), t = new THREE.DataTexture(d as any, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 8; t.needsUpdate = true; return t;
}

export class Cast {
  gran: Player; seller: Player; child: Player; far: Player[]; all: Player[]; face = new THREE.Object3D(); ball: THREE.Mesh; held: THREE.Mesh; shade: THREE.Mesh[] = []; touch: THREE.Mesh[] = [];
  constructor(scene: THREE.Scene, people: Player[]) {
    const mat = flat(surfaceNode()), one = (f: (q: Geo) => void) => { const q = new Geo(); f(q); return hero(new THREE.Mesh(toGeometry(q.data()), mat)); };
    this.all = people;
    [this.gran, this.seller, this.child, ...this.far] = this.all;
    scene.add(...this.all.map((x) => x.root));
    // Middle of her face, where attention rests
    const g = this.gran.p, H = g.at[g.bones.indexOf('head')], E = g.at[g.bones.indexOf('eyeL')];
    this.face.position.set(0, E[1] - H[1] - 2, E[2] - H[2] + 1.5); this.gran.by.head.add(this.face);
    const own = bin(), stalk = one((q) => lay(own, q, rng(3), 'red', 0.0375, false, FRUIT.kinds.red[1])); this.held = hero(fruitMesh(FRUIT.kinds.red[1], new Float32Array(own[FRUIT.kinds.red[1]]), 1)!); this.held.add(stalk);
    this.ball = hero(new THREE.Mesh(new THREE.SphereGeometry(BR, 48, 32), ballMaterial())); this.ball.matrixAutoUpdate = false;
    scene.add(this.held, this.ball);
    // Ball, the hem of her skirt, and every walking foot
    this.touch = [0.1, 0.36, ...Array(8).fill(0.16)].map((R, i) => { const q = new THREE.PlaneGeometry(R * 2, R * 2).rotateX(-Math.PI / 2), a = q.attributes.uv; for (let k = 0; k < a.count; k++) a.setXY(k, a.getX(k) * 2 - 1, a.getY(k) * 2 - 1); const m = new THREE.Mesh(q, flat(contactNode(float([0.75, 0.6][i] ?? 0.8)), { ...blend, ...lift })); m.renderOrder = 2; scene.add(m); return m; });
    this.far.forEach((f, i) => { f.mesh.layers.disable(LAYER_HERO); this.shade[i] = groundShade(); scene.add(this.shade[i]); });
  }

  // t is film time, amb a clock that never stops, act the child's own time
  pose(t: number, amb: number, act = t) {
    this.gran.act(t, amb); this.seller.act(t, amb); this.child.act(act, act === t ? amb : act); this.far.forEach((f) => f.act(t, amb));
    const b = ballAt(act), a = this.seller.track('apple')!;
    // A squashed ball stays pressed to the foot or the stones and bulges sideways
    const k = b[4], w = 1 + (1 - k) * 0.45, n = b[5] ? KICK : UP, press = b[5] ? (1 - k) * BR : 0; SQ.set(w + (k - w) * n.x * n.x, (k - w) * n.x * n.y, (k - w) * n.x * n.z, b[0] - n.x * press, (k - w) * n.x * n.y, w + (k - w) * n.y * n.y, (k - w) * n.y * n.z, b[1] - (b[5] ? 0 : (1 - k) * BR), (k - w) * n.x * n.z, (k - w) * n.y * n.z, w + (k - w) * n.z * n.z, b[2] - n.z * press, 0, 0, 0, 1);
    this.ball.matrix.makeRotationAxis(ROLL, -b[3]).multiply(TILT).premultiply(SQ);
    this.held.position.set(a[0] / 100, a[1] / 100, a[2] / 100); this.held.quaternion.set(a[3], a[4], a[5], a[6]);
    this.all.forEach((p) => p.root.updateMatrixWorld(true));
    const put = (m: THREE.Mesh, x: number, y: number, z: number) => { const g = groundXZ(x, z), k = 1 - smooth(0.05, 0.2, y - g); m.position.set(x, g + 0.012, z); m.scale.setScalar(Math.max(0.01, k)); };
    put(this.touch[0], b[0], b[1] - BR, b[2]); put(this.touch[1], GRAN.x, groundXZ(GRAN.x, -GRAN.d), -GRAN.d);
    [this.child, ...this.far].forEach((p, i) => ['R', 'L'].forEach((s, k) => { P.setFromMatrixPosition(p.by['toe' + s].matrixWorld); Q.setFromMatrixPosition(p.by['foot' + s].matrixWorld); put(this.touch[2 + i * 2 + k], P.x * 0.6 + Q.x * 0.4, P.y - 0.02, P.z * 0.6 + Q.z * 0.4); }));
    this.shade.forEach((m, i) => { P.setFromMatrixPosition(this.far[i].by.hips.matrixWorld); m.position.set(P.x, groundXZ(P.x, P.z) + 0.012, P.z); });
  }

  // Region that deserves the fine moving shadow
  focus(t: number): [THREE.Vector3, number] {
    if (t < 21.15) return [new THREE.Vector3(-2.3, ground(20) + 1.0, -20), 2.4];
    if (t < 34) return [new THREE.Vector3(0.2, ground(29.6) + 0.4, -29.6), 4.4];
    const k = smooth(51, 56, t);
    return [new THREE.Vector3(GRAN.x, ground(GRAN.d) + 0.8 + 0.36 * k, -GRAN.d), 3.3 - 1.4 * k];
  }
}
const KICK = new THREE.Vector3(LINE[0], 0, LINE[1]), UP = new THREE.Vector3(0, 1, 0), ROLL = new THREE.Vector3(-LINE[1], 0, LINE[0]), SQ = new THREE.Matrix4(), TILT = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.5, 0.3, 0.7)), P = new THREE.Vector3(), Q = new THREE.Vector3();

// Soft long shadow for people too far away for the moving shadow map
function groundShade() {
  const g = new THREE.PlaneGeometry(1, 1, 2, 16), p = g.attributes.position, L = 3.9, sx = SUN[0], sz = SUN[2], l = Math.hypot(sx, sz), D = [-sx / l, -sz / l];
  for (let i = 0; i < p.count; i++) { const w = p.getX(i) * 1.3, s = (p.getY(i) + 0.5) * (L + 0.4) - 0.4, x = D[0] * s + D[1] * w, z = D[1] * s - D[0] * w; p.setXYZ(i, x, ground(56 - z) - ground(56), z); g.attributes.uv.setXY(i, w, s); }
  const node = Fn(() => {
    const q = uv(), s = q.y.div(L), w = abs(q.x), half = mix(0.12, 0.23, smoothstep(0.3, 0.55, s)).mul(smoothstep(1.02, 0.84, s).mul(0.62).add(0.38)), e = mix(0.03, 0.13, s);
    const cast = smoothstep(half.add(e), half.sub(e), w).mul(smoothstep(-0.03, 0.02, s)).mul(smoothstep(1.02, 0.9, s)).mul(sunShadow(positionWorld, vec3(0, 1, 0))).mul(mix(0.8, 0.5, s));
    const foot = smoothstep(0.34, 0.04, length(vec2(q.x, q.y.mul(1.1)))).mul(0.55);
    return vec4(haze(vec3(0.045, 0.05, 0.062), positionWorld), max(cast, foot));
  })();
  const m = new THREE.Mesh(g, flat(node, { ...blend, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }));
  m.renderOrder = 3; m.frustumCulled = false;
  return m;
}

