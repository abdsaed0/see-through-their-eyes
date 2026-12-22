import * as THREE from 'three/webgpu';
import { rng } from '../gen/noise';
import { U, T } from '../render/env';
import { Fn, attribute, cameraPosition, cameraViewMatrix, dot, float, fract, length, max, min, mix, normalWorldGeometry, normalize, pow, sin, smoothstep, texture, varying, vec2, vec3, vec4, positionWorld } from '../render/tsl';
import { dist, haze, sat } from '../render/light';
import { blend, flat } from './scene';

// Dust that only shows where the sun reaches it
export function dust(n = 420) {
  const r = rng(9), c: number[] = [], s: number[] = [], ix: number[] = [];
  for (let i = 0; i < n; i++) {
    const q = [r(), r(), r(), r()];
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.push(x, y, 0); s.push(...q); }
    ix.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(c, 3)); g.setAttribute('seed', new THREE.Float32BufferAttribute(s, 4)); g.setIndex(ix);
  const box = vec3(5.0, 3.0, 7.0), sd = attribute('seed', 'vec4'), t = U.time;
  const mid = Fn(() => {
    const drift = vec3(t.mul(0.03).add(sin(t.mul(0.31).add(sd.w.mul(40))).mul(0.12)), t.mul(-0.012).add(sin(t.mul(0.43).add(sd.w.mul(70))).mul(0.06)), t.mul(0.02)), o = cameraPosition.add(vec3(0, 0.1, -2.2));
    return fract(sd.xyz.add(drift.sub(o).div(box))).sub(0.5).mul(box).add(o);
  });
  const pos = Fn(() => {
    const m = mid(), right = vec3(cameraViewMatrix[0].x, cameraViewMatrix[1].x, cameraViewMatrix[2].x), up = vec3(cameraViewMatrix[0].y, cameraViewMatrix[1].y, cameraViewMatrix[2].y), k = sd.w.mul(0.0022).add(0.0011);
    return m.add(right.mul(attribute('position', 'vec3').x.mul(k))).add(up.mul(attribute('position', 'vec3').y.mul(k)));
  })();
  const at = varying(mid()), lit = Fn(() => { const m = at, q = U.shadowM.mul(vec4(m, 1)).xyz, d = length(m.sub(cameraPosition)); return texture(T.shadow, q.xy).compare(q.z.sub(0.0005)).level(0).mul(smoothstep(0.45, 1.0, d)).mul(smoothstep(4.2, 2.6, d)); })();
  const col = Fn(() => {
    const e = varying(attribute('position', 'vec3').xy), V = normalize(positionWorld.sub(cameraPosition)), mu = max(dot(V, U.sunDir), 0);
    return vec4(vec3(1, 0.85, 0.62).mul(mix(0.7, 1.7, pow(mu, 3))), smoothstep(1.0, 0.1, length(e)).mul(min(lit, 1)).mul(0.4));
  })();
  const m = new THREE.Mesh(g, flat(col, { ...blend, positionNode: pos, side: THREE.DoubleSide }));
  m.frustumCulled = false; m.renderOrder = 9;
  return m;
}

export class Gulls {
  group = new THREE.Group(); private birds: { g: THREE.Group; l: THREE.Mesh; r: THREE.Mesh; l2: THREE.Mesh; r2: THREE.Mesh; k: number[] }[] = [];
  constructor() {
    const mat = flat(Fn(() => {
      const n = normalize(normalWorldGeometry), c = vec3(attribute('shade', 'float')), l = sat(dot(n, U.sunDir)).mul(1.6).add(sat(dot(n, U.sunDir).negate()).mul(0.55)).add(0.62);
      return vec4(haze(c.mul(l).mul(vec3(1, 0.94, 0.85)), positionWorld), dist());
    })(), { side: THREE.DoubleSide });
    const geo = (p: number[], sh: number[], ix: number[]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('shade', new THREE.Float32BufferAttribute(sh, 1)); g.setIndex(ix); g.computeVertexNormals(); return g; };
    const wing = (s: number) => geo([0, 0, 0.1, 0, 0.012, 0, 0, 0, -0.1, s * 0.3, 0, 0.13, s * 0.3, 0.014, 0.03, s * 0.3, 0, -0.07], [0.7, 0.6, 0.6, 0.7, 0.5, 0.55], [0, 3, 1, 3, 4, 1, 1, 4, 2, 4, 5, 2]);
    const tip = (s: number) => geo([0, 0, 0.13, 0, 0.014, 0.03, 0, 0, -0.07, s * 0.36, 0, -0.06, s * 0.3, 0, -0.1], [0.7, 0.5, 0.55, 0.05, 0.08], [0, 3, 1, 1, 3, 4, 1, 4, 2]);
    const body = new THREE.SphereGeometry(1, 10, 8).scale(0.062, 0.058, 0.23); body.setAttribute('shade', new THREE.Float32BufferAttribute(new Array(body.attributes.position.count).fill(0.75), 1));
    [[0, 9, 60, 11, 0.21], [2.1, 11, 74, 15, 0.17], [4.0, 7.5, 66, 9, 0.24], [5.2, 14, 82, 19, 0.14]].forEach((k) => {
      const g = new THREE.Group(), l = new THREE.Mesh(wing(-1), mat), r = new THREE.Mesh(wing(1), mat), l2 = new THREE.Mesh(tip(-1), mat), r2 = new THREE.Mesh(tip(1), mat);
      l2.position.x = -0.3; r2.position.x = 0.3; l.add(l2); r.add(r2); g.add(l, r, new THREE.Mesh(body, mat)); g.scale.setScalar(1.25); g.rotation.order = 'YXZ';
      this.group.add(g); this.birds.push({ g, l, r, l2, r2, k });
    });
  }
  pose(t: number) {
    for (const { g, l, r, l2, r2, k: [ph, h, z, R, w] } of this.birds) {
      const a = ph + t * w, glide = 0.5 + 0.5 * Math.sin(t * 0.5 + ph * 3), f = Math.sin(t * 7.5 + ph) * 0.42 * glide * glide;
      g.position.set(Math.cos(a) * R + 3, h + Math.sin(t * 0.4 + ph) * 0.9, -z + Math.sin(a) * R * 0.7);
      g.rotation.set(0.05, Math.atan2(-Math.sin(a), Math.cos(a) * 0.7), 0.42);
      r.rotation.z = 0.16 + f; l.rotation.z = -0.16 - f; r2.rotation.z = -0.24 + f * 0.8; l2.rotation.z = 0.24 - f * 0.8;
    }
  }
}
export { float, vec2 };
