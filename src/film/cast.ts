import * as THREE from 'three/webgpu';
import type { Pool } from '../gen/pool';
import { clamp, smooth } from '../gen/noise';
import { Geo, hex } from '../gen/geo';
import { Grandma, grandmaTasks } from '../people/grandma';
import { Person } from '../people/person';
import { aim, hero } from '../people/rig';
import { owned } from '../render/lod';
import { LAYER_HERO } from '../render/core';
import { Fn, abs, float, length, max, mix, positionWorld, smoothstep, uv, vec2, vec3, vec4 } from '../render/tsl';
import { SUN } from '../gen/sky';
import { contactNode, haze, sunShadow, surfaceNode } from '../render/light';
import { apple } from '../world/stall';
import { ground, groundXZ } from '../world/layout';
import { blend, flat, lift, toGeometry } from '../world/scene';
import { rng } from '../gen/noise';
import { GRAN, camera } from './timeline';

export const castTasks = (p: Pool) => Promise.all([grandmaTasks(p), Promise.all((['seller', 'child', 'walkerA', 'walkerC'] as const).map((k) => p.run('person', k)))]);
const KICK = 22.25, BR = 0.125;

export class Cast {
  gran: Grandma; seller: Person; child: Person; far: Person[]; ball: THREE.Mesh; held: THREE.Mesh; shade: THREE.Mesh[] = []; touch: THREE.Mesh[] = [];
  constructor(scene: THREE.Scene, [g, ppl]: Awaited<ReturnType<typeof castTasks>>) {
    const mat = flat(surfaceNode()), one = (f: (q: Geo) => void) => { const q = new Geo(); f(q); return hero(new THREE.Mesh(toGeometry(q.data()), mat)); };
    this.gran = new Grandma(g);
    this.gran.root.position.set(GRAN.x, groundXZ(GRAN.x, -GRAN.d) + 0.005, -GRAN.d); this.gran.root.rotation.y = GRAN.ry;
    const [a, b, ...c] = ppl.map((d) => new Person(d));
    this.seller = a; this.child = b; this.far = c;
    scene.add(this.gran.root, ...[a, b, ...c].map((x) => x.root));
    [this.gran, a, b, ...c].forEach((q) => owned(q.root));
    // Straw hat, worn low
    a.head.add(one((q) => {
      q.at(0, 6.4, -1.2, 0, 0.1, 0.03, 100).mat('straw', hex(0xc2a164), 0.9, 0.25);
      q.lathe([[0.205, -0.016], [0.17, 0.002], [0.12, 0.008], [0.1, 0.012], [0.098, 0.05], [0.088, 0.095], [0.06, 0.112], [0, 0.115]], 30, 0.018, 2);
      q.lathe([[0, 0.1], [0.092, 0.04], [0.098, 0.005], [0.12, 0.002], [0.2, -0.021], [0.205, -0.016]], 30, 0.018, 2);
      q.mat('cloth', hex(0x3a3f45), 0.9, 0.1).lathe([[0.101, 0.011], [0.1015, 0.034]], 30, 0.018, 2);
    }));
    a.root.position.set(-2.62, ground(20) + 0.08, -20.05); a.root.rotation.y = 1.42;
    this.held = one((q) => apple(q, rng(3), 0.038, true));
    this.held.scale.setScalar(100); a.attach(this.held, 'foreL', [8.6, 121.2, 36], ppl[0].bones);
    this.ball = hero(new THREE.Mesh(toGeometry(ballGeo()), mat));
    scene.add(this.ball);
    // Child's feet, ball, and the hem of her skirt
    this.touch = [0.15, 0.15, 0.13, 0.36].map((R, i) => { const g = new THREE.PlaneGeometry(R * 2, R * 2).rotateX(-Math.PI / 2), q = g.attributes.uv; for (let k = 0; k < q.count; k++) q.setXY(k, q.getX(k) * 2 - 1, q.getY(k) * 2 - 1); const m = new THREE.Mesh(g, flat(contactNode(float([0.8, 0.8, 0.75, 0.6][i])), { ...blend, ...lift, side: THREE.DoubleSide })); m.renderOrder = 3; scene.add(m); return m; });
    this.far.forEach((f, i) => { f.root.traverse((o) => o.layers.disable(LAYER_HERO)); this.shade[i] = groundShade(); scene.add(this.shade[i]); });
  }

  ballAt(t: number): [number, number, number, number] {
    const s = Math.max(0, t - KICK), run = 3.2 * (1 - Math.exp(-s * 0.62)) / 0.93 * (s < 4.3 ? 1 : 1), k = Math.min(1.02, run / 3.2), x = -1.12 + 3.15 * k, d = 29.5 + 0.5 * k;
    const hop = s < 1.3 ? Math.abs(Math.sin(s * 5.2)) * 0.13 * Math.exp(-s * 2.2) : 0;
    return [x, groundXZ(x, -d) + BR + hop + 0.004, -d, run / BR];
  }

  pose(t: number, amb: number, act = t) {
    const sin = Math.sin;
    // Grandmother: lifts her hand, waves, lets it fall, smiles
    const raise = smooth(39.8, 41.6, t) * smooth(51.3, 49.6, t), smile = 0.12 + 0.2 * smooth(43, 46, t) + 0.68 * smooth(52.3, 55.4, t);
    const eye = camera(t, true).p, G = this.gran.root.position, to = Math.atan2(eye[0] - G.x, eye[2] - G.z) - GRAN.ry, seen = smooth(34, 40, t), turn = clamp(to * 0.5, -0.36, 0.2) * seen;
    this.gran.pose(amb, raise, smile * smooth(30, 40, t), turn);
    this.gran.look(clamp(to * seen - turn, -0.3, 0.3) + 0.018 * sin(amb * 0.7) * (t < 50 ? 1 : 0.5), 0.05 + 0.012 * sin(amb * 0.53));

    // Seller works in the shade of his shop, eyes on the fruit
    const s = this.seller.by, reach = 0.5 + 0.5 * sin(amb * 0.62), weigh = sin(amb * 1.5);
    s.hips.rotation.set(0.05, 0.03 * sin(amb * 0.31), 0.03);
    s.chest.rotation.set(0.24 + 0.05 * reach + 0.008 * sin(amb * 1.5), -0.1 + 0.12 * reach, -0.03);
    s.armR.rotation.set(-0.16 * reach, 0.1 * reach, 0.04 * reach); s.foreR.rotation.set(0.1 - 0.16 * reach, 0.05 * sin(amb * 2.1), 0);
    s.armL.rotation.set(0.02 * weigh, 0, 0); s.foreL.rotation.set(0.035 * weigh, 0.06 * sin(amb * 0.9), 0);
    this.seller.head.rotation.set(0.3 + 0.05 * sin(amb * 0.5), 0.22 - 0.42 * smooth(0.35, 0.75, 0.5 + 0.5 * sin(amb * 0.42)), 0.05 * sin(amb * 0.3));

    // Child: run-up, kick, a few steps after it, then searching
    const c = this.child.by, k = act - KICK, go = smooth(0.35, 2.4, k), runUp = smooth(-1.1, -0.1, k);
    const x = -1.85 + 0.5 * runUp + 0.55 * go, d = 29.36 + 0.16 * runUp + 0.3 * go, w = (clamp(k + 1.1, 0, 1.0) + 2.3 * go) * 5.2, wk = Math.max(smooth(-1.1, -0.8, k) * smooth(-0.1, -0.35, k), smooth(0.3, 0.7, k) * smooth(2.5, 1.9, k));
    this.child.root.position.set(x, groundXZ(x, -d) - 0.01, -d);
    this.child.root.rotation.y = 2.05 - 0.3 * smooth(2, 3.4, k);
    const kick = -0.55 * Math.exp(-(((k + 0.3) / 0.16) ** 2)) + 1.15 * Math.exp(-(((k - 0.06) / 0.17) ** 2)), L = sin(w) * 0.5 * wk;
    c.legR.rotation.x = -L - kick; c.shinR.rotation.x = 0.1 + 0.55 * wk * Math.max(0, sin(w + 1.2)) + 0.9 * Math.exp(-(((k + 0.26) / 0.15) ** 2));
    c.legL.rotation.x = L + 0.14 * Math.abs(kick); c.shinL.rotation.x = 0.1 + 0.55 * wk * Math.max(0, -sin(w + 1.2)) + 0.22 * Math.abs(kick);
    c.armR.rotation.set(L * 0.9 + 0.5 * kick, 0, -0.12 - 0.3 * Math.abs(kick)); c.armL.rotation.set(-L * 0.9 - 0.5 * kick, 0, 0.12 + 0.35 * Math.abs(kick));
    c.foreR.rotation.x = c.foreL.rotation.x = -0.35 - 0.5 * wk;
    c.chest.rotation.set(0.08 + 0.1 * wk - 0.12 * kick + 0.008 * sin(amb * 1.9), 0.2 * kick, 0.05 * smooth(2.2, 3, k)); c.hips.rotation.z = -0.06 * smooth(2.2, 3, k); c.shinL.rotation.x += 0.12 * smooth(2.2, 3, k); plant(this.child, 126);
    this.child.head.rotation.set(0.16, -0.2 * smooth(0.2, 1.4, k) + 0.3 * smooth(3.0, 4.2, k) + 0.12 * sin(amb * 0.9), 0);
    const [bx, by, bz, roll] = this.ballAt(act);
    this.ball.position.set(bx, by, bz); this.ball.quaternion.setFromAxisAngle(new THREE.Vector3(0.17, 0, 0.985).normalize(), -roll);

    // Distant people
    const [A, C] = this.far, walk = (p: Person, ph: number, amp: number) => {
      const q = p.by, l = sin(ph) * amp;
      q.legR.rotation.x = l; q.legL.rotation.x = -l; q.shinR.rotation.x = Math.max(0, sin(ph - 1.1)) * amp * 1.3; q.shinL.rotation.x = Math.max(0, -sin(ph - 1.1)) * amp * 1.3;
      q.armR.rotation.set(-l * 0.7, 0, -0.04); q.armL.rotation.set(l * 0.7, 0, 0.04); q.foreR.rotation.x = q.foreL.rotation.x = -0.2; plant(p, 174);
    };
    const ad = Math.min(60.8, 33 + t * 0.62), ax = 1.25 + 2.6 * smooth(50, 60, ad);
    A.root.position.set(ax, groundXZ(ax, -ad) + 0.004, -ad); A.root.rotation.y = Math.PI - 0.5 * smooth(52, 60, ad); walk(A, (ad / 0.64) * Math.PI, 0.32 * smooth(60.8, 60, ad));
    C.root.position.set(5.5, groundXZ(5.5, -62.1) + 0.004, -62.1); C.root.rotation.y = 3.5; walk(C, 0.4, 0.04); C.by.armR.rotation.x = -0.5; C.by.armL.rotation.x = -0.42; C.by.foreR.rotation.x = -0.5; C.by.foreL.rotation.x = -0.6; C.head.rotation.set(0.05 * sin(amb * 1.1), 0.1 * sin(amb * 0.5), 0);
    this.child.root.updateMatrixWorld(true);
    const rest = (m: THREE.Mesh, x: number, z: number) => m.position.set(x, groundXZ(x, z) + 0.012, z), foot = new THREE.Vector3();
    ['footR', 'footL'].forEach((n, i) => { c[n].localToWorld(foot.set(0, -6, 3)); rest(this.touch[i], foot.x, foot.z); });
    rest(this.touch[2], bx, bz); rest(this.touch[3], GRAN.x, -GRAN.d);
    this.shade.forEach((m, i) => { const q = this.far[i].root.position; m.position.set(q.x, q.y + 0.012, q.z); });
    this.gran.update();
  }

  // Region that deserves the fine moving shadow
  focus(t: number): [THREE.Vector3, number] {
    if (t < 21.15) return [new THREE.Vector3(-2.3, ground(20) + 1.0, -20), 2.4];
    if (t < 34) return [new THREE.Vector3(0.2, ground(29.6) + 0.4, -29.6), 4.4];
    const k = smooth(51, 56, t);
    return [new THREE.Vector3(GRAN.x, this.gran.root.position.y + 0.8 + 0.36 * k, -GRAN.d), 3.3 - 1.4 * k];
  }
}

// Keep soles level and the lower foot on the ground
function plant(p: Person, h: number, lift = 0) {
  const q = p.by, k = h / 170, T = 40.03 * k, S = 40.1 * k;
  let low = 0;
  for (const s of ['R', 'L']) {
    const a = q['leg' + s].rotation.x, b = a + q['shin' + s].rotation.x, f = -b * (b > 0 ? 0.62 : 0.8), e = b + f;
    q['foot' + s].rotation.x = f;
    low = Math.max(low, T * Math.cos(a) + S * Math.cos(b) + 8 * k * Math.cos(e) + (e > 0 ? 15 : -6) * k * Math.sin(e));
  }
  q.hips.position.y = q.hips.userData.rest.y - (T + S + 8 * k - low) + lift;
}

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

function ballGeo() {
  const g = new Geo();
  g.mat('skin', hex(0xd9572f), 0.42, 0.0);
  g.grid((u, v) => { const a = u * 6.28318, b = (v - 0.5) * Math.PI; return [Math.sin(a) * Math.cos(b) * BR, Math.sin(b) * BR, Math.cos(a) * Math.cos(b) * BR]; }, 30, 18, (u, v) => [u * 0.8, v * 0.4], {
    col: (_, v) => (Math.abs(v - 0.5) < 0.1 ? hex(0xe9dfc8) : v > 0.88 || v < 0.12 ? hex(0x2f5c78) : hex(0xd4502b)),
  });
  return g.data();
}
export { aim };
