import * as THREE from 'three/webgpu';
import { Fn, positionWorld, cameraPosition, normalize, vec3, vec4, dot, pow, smoothstep, texture, vec2, mix, float, sin, max, length, reflect, attribute, uv } from '../render/tsl';
import type { MeshData } from '../gen/geo';
import type { StreetData } from './street';
import { T, U } from '../render/env';
import { contactNode, glassNode, haze, sat, skyLod, stainNode, surfaceNode, swayNode } from '../render/light';
import { LAYER_STATIC } from '../render/core';
import { levels } from '../render/lod';
import { fruitMesh } from './fruit';
import { SEA_Y } from './layout';

export function toGeometry(d: MeshData) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(d.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(d.nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(d.uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(d.col, 4, true));
  g.setAttribute('surf', new THREE.BufferAttribute(d.surf, 4, true));
  if (d.sway) g.setAttribute('sway', new THREE.BufferAttribute(d.sway, 2));
  g.setIndex(new THREE.BufferAttribute(d.idx, 1));
  g.computeBoundingSphere();
  return levels(g, d);
}

export function flat(node: any, o: Partial<THREE.NodeMaterial> = {}) {
  const m = new THREE.NodeMaterial();
  m.fragmentNode = node; m.fog = false; m.lights = false;
  return Object.assign(m, o);
}
// Transparent layers keep the distance already stored in alpha
export const blend = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;

export const lift = { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 } as const;

export function buildScene(d: Omit<StreetData, 'boxes'>, signTex: THREE.Texture, scene: THREE.Scene) {
  const put = (md: MeshData, m: THREE.Material, cast = true) => {
    const o = new THREE.Mesh(toGeometry(md), m);
    o.matrixAutoUpdate = false;
    if (cast) o.layers.enable(LAYER_STATIC);
    scene.add(o);
    return o;
  };
  const wall = flat(surfaceNode()), ground = flat(surfaceNode({ ground: true }));
  const cloth = flat(surfaceNode({ cloth: true }), { side: THREE.DoubleSide, positionNode: swayNode() });
  d.chunks.forEach((c) => put(c, wall));
  d.ground.forEach((c) => put(c, ground));
  put(d.cloth, cloth);
  if (d.foliage.idx.length) put(d.foliage, cloth);
  if (d.signs.idx.length) {
    const ink = flat(surfaceNode({ alpha: () => texture(signTex, uv()).r.mul(mix(1, smoothstep(0.3, 0.46, texture(T.macro, positionWorld.zy.mul(1.7)).w.add(0.12)), attribute('surf', 'vec4').z.greaterThan(0.1).select(0.85, 0.15))) }), { ...blend });
    put(d.signs, ink, false);
  }
  put(d.stains, flat(stainNode(), { ...blend }), false).renderOrder = 1;
  put(d.contact, flat(contactNode(), { ...blend, ...lift }), false).renderOrder = 1;
  put(d.glass, flat(glassNode(), { ...blend }), false).renderOrder = 2;
  d.fruit.forEach((a, cell) => a && [1, 2].forEach((step) => { const m = fruitMesh(cell, a, step, true); if (m) { m.layers.enable(LAYER_STATIC); scene.add(m); } }));
  scene.add(skyDome(), sea());
  return scene;
}

function skyDome() {
  const node = Fn(() => {
    const dir: any = normalize(positionWorld.sub(cameraPosition)).toVar();
    const c: any = skyLod(dir, float(0)).toVar(), mu = sat(dot(dir, U.sunDir));
    // Thin high cloud, stretched by the wind
    const q = dir.xz.div(max(dir.y, 0.03).add(0.12)), n1 = texture(T.macro, q.mul(vec2(0.05, 0.13)).add(U.time.mul(0.0006))).x, n2 = texture(T.macro, q.mul(vec2(0.17, 0.31)).add(0.4)).x;
    const cl = smoothstep(0.5, 0.86, n1.mul(0.72).add(n2.mul(0.36))).mul(smoothstep(0.02, 0.22, dir.y)).mul(0.55);
    c.assign(mix(c, vec3(1.0, 0.95, 0.9).mul(float(0.95).add(pow(mu, 5).mul(1.7))), cl));
    const hz = pow(sat(float(1).sub(max(dir.y, 0).mul(5.5))), 2);
    c.assign(mix(c, vec3(0.78, 0.8, 0.8).mul(0.86).add(vec3(1, 0.74, 0.46).mul(pow(mu, 8).mul(1.3))), hz.mul(0.8)));
    c.addAssign(vec3(1, 0.82, 0.58).mul(pow(mu, 220).mul(2.2).add(pow(mu, 32).mul(0.35))));
    c.addAssign(vec3(1, 0.9, 0.72).mul(smoothstep(0.99985, 0.99996, mu).mul(60)));
    return vec4(c, 400);
  })();
  const m = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 16), flat(node, { side: THREE.BackSide, depthWrite: false }));
  m.renderOrder = 5; m.frustumCulled = false;
  return m;
}

function sea() {
  const node = Fn(() => {
    const P = positionWorld, v = cameraPosition.sub(P), d: any = length(v).toVar(), V = v.div(d), t = U.time;
    const a = texture(T.macro, P.xz.mul(vec2(0.018, 0.03)).add(vec2(t.mul(0.004), t.mul(0.007)))), b = texture(T.macro, P.xz.mul(vec2(0.071, 0.11)).add(vec2(t.mul(-0.009), t.mul(0.012))));
    const e = texture(T.macro, P.xz.mul(vec2(0.31, 0.43)).add(vec2(t.mul(0.03), t.mul(0.02))));
    const far = float(1).div(d.mul(0.006).add(1));
    const n = normalize(vec3(a.x.sub(a.z).mul(0.22).add(b.x.sub(0.5).mul(0.3)).add(e.x.sub(0.5).mul(0.3).mul(far)), 1, a.w.sub(0.5).mul(0.16).add(b.w.sub(0.5).mul(0.34)).add(e.w.sub(0.5).mul(0.4).mul(far))));
    const R: any = reflect(V.negate(), n).toVar();
    R.y.assign(max(R.y, 0.02));
    const fr = float(0.02).add(pow(float(1).sub(sat(dot(V, n))), 5).mul(0.98)).mul(0.82);
    const c: any = mix(vec3(0.035, 0.12, 0.14).mul(b.x.mul(0.5).add(0.75)), skyLod(normalize(R), float(1.5)), fr).toVar();
    const s = sat(dot(normalize(R), U.sunDir));
    c.addAssign(U.sunCol.mul(pow(s, 260).mul(1.6).add(pow(s, 40).mul(0.05))));
    return vec4(haze(c, P), d);
  })();
  const g = new THREE.PlaneGeometry(1600, 900, 1, 1).rotateX(-Math.PI / 2).translate(0, SEA_Y, -64 - 450);
  const m = new THREE.Mesh(g, flat(node));
  m.frustumCulled = false;
  return m;
}
export { sin, attribute };
