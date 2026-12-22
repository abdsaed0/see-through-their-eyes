// What people hold, carry and open
import * as THREE from 'three/webgpu';
import { FRUIT } from '../baked/fruit';
import { Geo, hex, tint } from '../gen/geo';
import { rng } from '../gen/noise';
import { hero } from '../people/actor';
import type { Player } from '../people/player';
import { surfaceNode } from '../render/light';
import { texture, uv } from '../render/tsl';
import { doorLeaf } from '../world/build';
import { fruitMesh } from '../world/fruit';
import { ground } from '../world/layout';
import { blend, flat, toGeometry } from '../world/scene';
import { HAND, TAG, type Fruit, bin, crate, lay, leafAt, priceTag } from '../world/stall';
import { DOOR, SEA, doorAt } from './life';

const ease = (a: number, b: number, x: number) => { const u = Math.max(0, Math.min(1, (x - a) / (b - a))); return u * u * u * (u * (u * 6 - 15) + 10); };
const HEMP = hex(0x9c8a68), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), A = V(), B = V(), C = V(), D = V(), M = new THREE.Matrix4(), Q = new THREE.Quaternion();

// A length of rope whose shape is given anew every frame
class Rope {
  mesh: THREE.Mesh; private n: number; private p: THREE.BufferAttribute; private q: THREE.BufferAttribute;
  constructor(mat: THREE.Material, n: number, readonly r = 0.0085) {
    const g = new Geo(); this.n = n; g.mat('cloth', HEMP, 0.95, 0).grid((u, v) => [Math.cos(u * 6.2832) * r, v, Math.sin(u * 6.2832) * r], 7, n, (u, v) => [u * 0.05, v * 1.2]); const geo = toGeometry(g.data()); this.p = geo.attributes.position as THREE.BufferAttribute; this.q = geo.attributes.normal as THREE.BufferAttribute;
    // Packed values become plain ones that may change
    for (const k of ['position', 'normal'] as const) { const a = geo.attributes[k], f = new THREE.BufferAttribute(new Float32Array(a.count * 3), 3); f.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, f); if (k === 'position') this.p = f; else this.q = f; }
    this.mesh = new THREE.Mesh(geo, mat); this.mesh.frustumCulled = false;
  }
  lie(at: (v: number, o: THREE.Vector3) => THREE.Vector3) {
    const W = 8; for (let j = 0; j <= this.n; j++) { const v = j / this.n; at(v, A); at(Math.min(1, v + 0.01), B).sub(at(Math.max(0, v - 0.01), C)).normalize(); C.set(1, 0.02, 0.3).cross(B).normalize(); D.crossVectors(B, C); for (let i = 0; i < W; i++) { const a = (i / 7) * 6.2832, x = Math.cos(a), y = Math.sin(a), k = j * W + i; this.q.setXYZ(k, C.x * x + D.x * y, C.y * x + D.y * y, C.z * x + D.z * y); this.p.setXYZ(k, A.x + this.q.getX(k) * this.r, A.y + this.q.getY(k) * this.r, A.z + this.q.getZ(k) * this.r); } } this.p.needsUpdate = this.q.needsUpdate = true;
  }
}
const sag = (a: THREE.Vector3, b: THREE.Vector3, d: number) => (v: number, o: THREE.Vector3) => { o.lerpVectors(a, b, v); o.y -= d * 4 * v * (1 - v); return o; };

export class Things {
  fruit: [string, THREE.Mesh][]; tag = new THREE.Group(); bag: THREE.Mesh; box: THREE.Mesh; coil: THREE.Mesh; door = new THREE.Group(); ropes: Rope[]; private loops: number;
  constructor(scene: THREE.Scene, private seller: Player, private woman: Player, private sea: Player, private man: Player, sign: THREE.Texture) {
    const mat = flat(surfaceNode({ local: true })), soft = flat(surfaceNode({ local: true, cloth: true }), { side: THREE.DoubleSide }), make = (f: (q: Geo) => void, m: THREE.Material = mat) => { const q = new Geo(); f(q); return new THREE.Mesh(toGeometry(q.data()), m); };
    this.fruit = (Object.entries(HAND) as [string, (typeof HAND)[keyof typeof HAND]][]).map(([k, h], i) => {
      const cell = FRUIT.kinds[h.kind as Fruit][h.cell], own = bin(), stalk = make((q) => { q.push(); if (k === 'pear') q.at(0, 0, 0, 0.7, 1.45, 0.2); if (k === 'bad') q.at(0, 0, 0, 2.2, 0.5, -0.3); lay(own, q, rng(3 + i * 4), h.kind as Fruit, h.s, false, cell); q.pop(); });
      // Bruised and dull, so there is a reason to take it out
      if (k === 'bad') { own[cell][9] = 0.66; own[cell][10] = 0.1; own[cell][11] = 0.7; } const m = hero(fruitMesh(cell, new Float32Array(own[cell]), 1)!); m.add(hero(stalk)); m.frustumCulled = false; scene.add(m); return [k, m] as [string, THREE.Mesh];
    });
    // One price tag that gets straightened by hand
    const signs = new Geo(), board = hero(make((q) => priceTag(q, signs, rng(61), 15))), ink = new THREE.Mesh(toGeometry(signs.data()), flat(surfaceNode({ local: true, alpha: () => texture(sign, uv()).r.mul(0.92) }), { ...blend })); ink.renderOrder = 1; this.tag.add(board, ink); this.tag.position.set(...(TAG.at as unknown as [number, number, number])); scene.add(this.tag);
    this.bag = make(straw, soft); scene.add(this.bag);
    // Two runners keep its floor off the wet stones
    this.box = make((q) => { crate(q, rng(88), 0.47, 0.25, 0.33, true); for (const z of [-1, 1]) q.push().at(0, -0.013, z * 0.142).mat('wood', hex(0x8a7152), 0.88, 0.3).box(0.46, 0.03, 0.028, 0.002, '', 0.004, rng(9)).pop(); }); scene.add(this.box);
    // Fourteen loops, no two alike; one more shows with every pull
    this.loops = 0; this.coil = make((q) => { const r = rng(17); for (let k = 0; k < 15; k++) { const a = r.range(0.085, 0.115), L = r.range(0.17, 0.22), z = (k - 7) * 0.0085, w = r.jit(0.22), n0 = q.idx.length; q.mat('cloth', tint(HEMP, r.range(0.86, 1.1)), 0.95, 0).tube(Array.from({ length: 21 }, (_, i) => { const t = (i / 20) * 6.2832, x = Math.sin(t) * a * (1 - 0.25 * Math.cos(t)), y = -L + Math.cos(t) * L; return [x * Math.cos(w) + z, y, z * 1.4 + x * Math.sin(w)] as [number, number, number]; }), 0.0085, 6); this.loops = q.idx.length - n0; } }); this.coil.frustumCulled = false; scene.add(this.coil);
    this.ropes = [new Rope(mat, 18), new Rope(mat, 26)]; scene.add(...this.ropes.map((r) => r.mesh));
    const leaf = make((q) => doorLeaf(q, DOOR.w - 0.106, DOOR.h - 0.05, hex(0x4a8385), rng(41))); leaf.position.z = -0.024; this.door.add(leaf); this.door.position.set(DOOR.leaf, ground(DOOR.d0 + DOOR.w / 2) + 0.128, -(DOOR.d0 + DOOR.w - 0.053)); scene.add(this.door);
    for (const m of [this.bag, this.box, this.coil]) m.matrixAutoUpdate = false;
  }

  pose(t: number) {
    for (const [k, m] of this.fruit) { const a = this.seller.track(k)!; m.position.set(a[0] / 100, a[1] / 100, a[2] / 100); m.quaternion.set(a[3], a[4], a[5], a[6]).normalize(); }
    const T = this.seller.m.tag as number[][]; let a = T[0][1]; for (let i = 0; i < T.length - 1; i++) if (t > T[i][0]) a = T[i][1] + (T[i + 1][1] - T[i][1]) * ease(T[i][0], T[i + 1][0], t);
    this.tag.rotation.set(-0.16, Math.PI / 2 + 0.05 + a, 0.02 + a * 0.35, 'YXZ');
    const b = this.woman.track('bag')!; this.bag.matrix.compose(A.set(b[0] / 100, b[1] / 100, b[2] / 100), Q.set(b[3], b[4], b[5], b[6]).normalize(), B.set(1, 1, 1));
    this.door.rotation.y = -Math.PI / 2 + doorAt(t); this.work(t);
  }

  // The line comes over the wall, through his hands, into the coil; the coil is laid in the crate and goes with it
  private work(t: number) {
    const m = this.sea.m, c = m.crate as { from: number; at: number[][] }, f = t * 30, row = (a: number[][], x: number) => { const i = Math.max(0, Math.min(a.length - 1, x)), n = Math.min(a.length - 1, Math.floor(i) + 1), u = i - Math.floor(i), p = a[Math.floor(i)]; return p.map((v, k) => v + (a[n][k] - v) * u); }, b = row(c.at, f - c.from + 1), times = m.coil as number[], W0 = m.wound as number, L1 = m.lay as { from: number; at: number[][] };
    this.box.matrix.makeRotationY(b[3]).setPosition(b[0] / 100, b[1] / 100, b[2] / 100);
    const grip = (s: string, o: THREE.Vector3) => { const g = this.sea.by, p = V(); o.setFromMatrixPosition(g['f21' + s].matrixWorld).add(p.setFromMatrixPosition(g['f41' + s].matrixWorld)).add(p.setFromMatrixPosition(g['f23' + s].matrixWorld)).add(p.setFromMatrixPosition(g['f33' + s].matrixWorld)).multiplyScalar(0.25); return o; };
    const L = grip('L', V()), R = grip('R', V()), done = 3 + times.filter((x) => x <= t).length, n = f - L1.from - 1;
    (this.coil.geometry as THREE.BufferGeometry).setDrawRange(0, this.loops * Math.min(15, done));
    // It hangs from the hand, is lowered over the rim, and from then on belongs to the crate
    Q.setFromAxisAngle(UP, SEA.h + 1.2); D.copy(L); let k = 0, j = 0;
    if (n >= 0) { const r = row(L1.at, n); D.set(r[0] / 100, r[1] / 100, r[2] / 100); Q.set(r[3], r[4], r[5], r[6]).normalize(); k = r[7]; j = r[8]; if (n > L1.at.length - 1) { const z = c.at[0]; M.makeRotationY(z[3]).setPosition(z[0] / 100, z[1] / 100, z[2] / 100).invert().premultiply(this.box.matrix); D.applyMatrix4(M); Q.premultiply(new THREE.Quaternion().setFromAxisAngle(UP, b[3] - z[3])); } }
    this.coil.matrix.compose(D, Q, B.set(1 - 0.3 * k, 1 - 0.07 * k, 1 + 0.18 * j));
    // The last end is wound on before he bends down
    const end = ease(W0 - 1.7, W0 - 0.75, t), gone = ease(W0 - 0.75, W0 - 0.05, t), on = t < W0 - 0.04; this.ropes.forEach((r) => { r.mesh.visible = on; }); if (!on) return;
    R.lerp(L, gone); const d = L.distanceTo(R); this.ropes[0].lie(sag(L, R, Math.max(0.02, 0.3 - d * 0.28) * (1 - gone)));
    const W = V(SEA.wall[0], ground(63) + SEA.wall[2], -SEA.wall[1]), tail = R.clone().add(V(0.02, -0.42, 0.03).multiplyScalar(1 - gone)), over = W.clone().add(V(-0.1, -0.7, -0.45)); W.lerp(R.clone().lerp(tail, 0.55), end); over.lerp(tail, end);
    this.ropes[1].lie((v, o) => (v < 0.72 ? sag(R, W, 0.07 * (1 - end))(v / 0.72, o) : o.lerpVectors(W, over, (v - 0.72) / 0.28)));
  }
  // Nothing of him is left outside once the door has closed
  inside(t: number) { return t > ((this.man.m.gone as number) ?? 1e9); }
}

// Woven tote on two rope handles; bread and greens look out
function straw(g: Geo) {
  const r = rng(23), top = -0.23, H = 0.29, ring = (y: number, k = 1): [number, number] => { const u = (top - y) / H; return [(0.078 - 0.012 * u) * k, (0.195 - 0.03 * u * u) * k]; }, side = (inn: number) => g.grid((u, v) => { const y = top - v * H, w = ring(y, inn), a = (inn < 1 ? -1 : 1) * u * 6.2832, e = 1 - 0.55 * Math.pow(v, 9), f = (x: number) => Math.sign(x) * Math.pow(Math.abs(x), 0.75); return [f(Math.cos(a)) * w[0] * e, y + 0.012 * Math.sin(a * 2 + 1) * (1 - v), f(Math.sin(a)) * w[1] * e]; }, 28, 9, (u, v) => [u * 1.1, v * 0.62], { ao: (_, v) => (inn < 1 ? 0.5 * (1 - v) : 1 - 0.35 * v) });
  g.mat('straw', hex(0xc9a468), 0.92, 0.05); side(1); side(0.965);
  g.grid((u, v) => [(u - 0.5) * 0.09, top - H + 0.004, (v - 0.5) * 0.26], 2, 2, (u, v) => [u * 0.2, v * 0.4], { ao: () => 0.4 });
  // A darker bound edge, two handles meeting in her fingers
  g.mat('straw', hex(0x8d6236), 0.9, 0).tube(Array.from({ length: 29 }, (_, i) => { const a = (i / 28) * 6.2832, w = ring(top, 1.01), f = (x: number) => Math.sign(x) * Math.pow(Math.abs(x), 0.75); return [f(Math.cos(a)) * w[0], top + 0.012 * Math.sin(a * 2 + 1), f(Math.sin(a)) * w[1]] as [number, number, number]; }), 0.0065, 6);
  for (const s of [-1, 1]) g.tube(Array.from({ length: 15 }, (_, i) => { const a = (i / 14) * 2 - 1, k = 1 - Math.pow(Math.abs(a), 2.6); return [s * (0.076 * (1 - k) + 0.006), top - 0.05 + (0.05 - top) * k, a * 0.1 * (1 - 0.45 * k)] as [number, number, number]; }), 0.006, 6);
  g.mat('skin', hex(0xc88a45), 0.72, 0).push().at(0.012, top - 0.12, 0.07, 0.4, 0.5, 0.12).lathe([[0, -0.04], [0.03, 0], [0.034, 0.1], [0.033, 0.2], [0.024, 0.25], [0, 0.268]], 12).pop();
  g.push().at(-0.02, top - 0.14, 0.04, 1.2, 0.36, -0.14).lathe([[0, -0.04], [0.03, 0], [0.034, 0.1], [0.032, 0.19], [0.022, 0.235], [0, 0.25]], 12).pop();
  for (let i = 0; i < 16; i++) leafAt(g, g, r, [r.jit(0.045), top + r.range(-0.01, 0.055), -0.07 + r.jit(0.075)], 0.045);
}
