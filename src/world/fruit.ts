import * as THREE from 'three/webgpu';
import { FRUIT } from '../baked/fruit';
import colorUrl from '../baked/fruit_color.webp';
import normalUrl from '../baked/fruit_normal.webp';
import { fruitNode } from '../render/light';
import { levels } from '../render/lod';

const N = FRUIT.n, W = N + 1;
let mat: THREE.NodeMaterial;
export async function loadFruit() {
  const [c, n] = await Promise.all([colorUrl, normalUrl].map(async (u, i) => {
    const t = new THREE.Texture(await createImageBitmap(await (await fetch(u)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
    t.flipY = false; t.colorSpace = i ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t;
  }));
  mat = new THREE.NodeMaterial(); mat.fragmentNode = fruitNode(c, n, FRUIT.cols * FRUIT.cell); mat.fog = false; mat.lights = false;
}

// The scanned shape on an octahedral grid, with lighter index lists over the same points
function shape(cell: number, steps: number[]) {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(W * W * 3), nor = new Float32Array(W * W * 3), uv = new Float32Array(W * W * 2), S = FRUIT.cell - FRUIT.pad * 2, X = (cell % FRUIT.cols) * FRUIT.cell + FRUIT.pad, Y = Math.floor(cell / FRUIT.cols) * FRUIT.cell + FRUIT.pad;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const u = (i / N) * 2 - 1, v = (j / N) * 2 - 1, k = j * W + i; let x = u, y = 1 - Math.abs(u) - Math.abs(v), z = v;
    if (y < 0) { x = (1 - Math.abs(v)) * (u < 0 ? -1 : 1); z = (1 - Math.abs(u)) * (v < 0 ? -1 : 1); }
    const l = 1 / Math.hypot(x, y, z), r = FRUIT.r[cell * W * W + k] * l;
    pos.set([x * r, y * r, z * r], k * 3); nor.set([x * l, y * l, z * l], k * 3);
    uv.set([(X + (i / N) * S) / (FRUIT.cols * FRUIT.cell), (Y + (j / N) * S) / (FRUIT.rows * FRUIT.cell)], k * 2);
  }
  const idx: number[] = [], lod: number[] = [];
  for (const s of steps) {
    const from = idx.length;
    for (let j = 0; j < N; j += s) for (let i = 0; i < N; i += s) {
      const a = j * W + i, b = a + s, d = a + s * W, c = d + s;
      // Diagonals follow the fold between top and bottom
      if ((i < N / 2) === (j < N / 2)) idx.push(a, d, b, b, d, c); else idx.push(a, d, c, a, c, b);
    }
    lod.push(idx.length - from);
  }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
  g.computeBoundingSphere(); g.userData.far = 3;
  // Round skins hide fewer corners, so they may simplify sooner
  g.userData.far = 4.5; return levels(g, { lod });
}

// Step 1 draws the fruit in sight, step 2 the ones buried in the pile
export function fruitMesh(cell: number, a: Float32Array, step: number, split = false) {
  const pick: number[] = []; for (let i = 0; i < a.length; i += 12) if (!split || (a[i + 8] < 0.75) === (step === 2)) pick.push(i);
  if (!pick.length) return null;
  const g = shape(cell, step === 2 ? [3, 4, 6, 6] : [1, 2, 3, 4]), m = new THREE.InstancedMesh(g, mat, pick.length), q = new Float32Array(pick.length * 4), k = new Float32Array(pick.length * 4), M = new THREE.Matrix4(), box = new THREE.Box3(), P = new THREE.Vector3();
  pick.forEach((o, i) => { q.set(a.subarray(o + 4, o + 8), i * 4); k.set(a.subarray(o + 8, o + 12), i * 4); M.compose(P.set(a[o], a[o + 1], a[o + 2]), new THREE.Quaternion(a[o + 4], a[o + 5], a[o + 6], a[o + 7]), new THREE.Vector3().setScalar(a[o + 3])); m.setMatrixAt(i, M); box.expandByPoint(P); });
  g.setAttribute('fq', new THREE.InstancedBufferAttribute(q, 4)); g.setAttribute('fi', new THREE.InstancedBufferAttribute(k, 4));
  m.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); m.boundingSphere.radius += 0.1; g.userData.at = split ? m.boundingSphere : new THREE.Sphere(new THREE.Vector3(-1.9, 0.4, -19.6), 0.3);
  return m;
}
