import * as THREE from 'three/webgpu';
import { T, U } from './env';
import { SUN } from '../gen/sky';

export const LAYER_STATIC = 1, LAYER_HERO = 2, LAYER_LIVE = 3;
const sun = new THREE.Vector3(...SUN);

// A phone keeps only the depth itself, in two bytes: steps of 2 mm along the sun
function shadowTarget(size: number, small: boolean, tall = size) {
  const rt = new THREE.RenderTarget(size, tall, small ? { count: 0, generateMipmaps: false } : { format: THREE.RedFormat, type: THREE.UnsignedByteType, generateMipmaps: false });
  const d = new THREE.DepthTexture(size, tall, small ? THREE.UnsignedShortType : THREE.FloatType);
  d.compareFunction = THREE.LessEqualCompare;
  d.minFilter = d.magFilter = THREE.LinearFilter;
  rt.depthTexture = d;
  return rt;
}

// The sun is a small disc; the film export samples all of it
const lean = sun.clone(), sideA = new THREE.Vector3(0, 1, 0).cross(sun).normalize(), sideB = sun.clone().cross(sideA);
const wide = new THREE.Vector2();
export const leanSun = (x: number, y: number) => { wide.set(x, y); lean.copy(sun).addScaledVector(sideA, x * 0.0047).addScaledVector(sideB, y * 0.0047).normalize(); };
export class Shadows {
  still: THREE.RenderTarget; hero: THREE.RenderTarget;
  private cam = new THREE.OrthographicCamera(); private hcam = new THREE.OrthographicCamera();
  private mat = new THREE.MeshBasicNodeMaterial({ side: THREE.DoubleSide, blending: THREE.NoBlending });

  constructor(size: number, heroSize: number, private small = false) {
    this.still = shadowTarget(size, small, small ? size * 1.125 : size); this.hero = shadowTarget(heroSize, small);
    T.shadow = this.still.depthTexture!; T.hero = this.hero.depthTexture!;
    U.shadowTexel.value = 1 / size; U.heroTexel.value = 1 / heroSize;
    this.cam.layers.set(LAYER_STATIC); this.hcam.layers.set(LAYER_HERO);
  }
  private aim(cam: THREE.OrthographicCamera, c: THREE.Vector3, w: number, h: number, depth: number, out: { value: THREE.Matrix4 }, right = 0, up = 0) {
    cam.left = -w / 2; cam.right = w / 2; cam.top = h / 2; cam.bottom = -h / 2; cam.near = 0; cam.far = depth;
    cam.position.copy(c).addScaledVector(lean, depth / 2);
    cam.lookAt(c); cam.translateX(right); cam.translateY(up); cam.updateMatrixWorld(true); cam.updateProjectionMatrix();
    // Own matrix to 0..1 so both backends agree
    const p = new THREE.Matrix4().set(1 / w, 0, 0, 0.5, 0, -1 / h, 0, 0.5, 0, 0, -1 / depth, 0, 0, 0, 0, 1);
    out.value.multiplyMatrices(p, cam.matrixWorldInverse);
  }
  private draw(r: THREE.WebGPURenderer, s: THREE.Scene, cam: THREE.Camera, rt: THREE.RenderTarget) {
    const o = s.overrideMaterial, bg = s.background;
    s.overrideMaterial = this.mat; s.background = null;
    r.setRenderTarget(rt); r.render(s, cam); r.setRenderTarget(null);
    s.overrideMaterial = o; s.background = bg;
  }
  // Ask for both shadow programs without waiting for them
  compile(r: THREE.WebGPURenderer, s: THREE.Scene) {
    const o = s.overrideMaterial; s.overrideMaterial = this.mat;
    const all = [[this.cam, this.still], [this.hcam, this.hero]].map(([c, t]) => { r.setRenderTarget(t as THREE.RenderTarget); return r.compileAsync(s, c as THREE.Camera); });
    r.setRenderTarget(null); s.overrideMaterial = o; return Promise.all(all);
  }
  bake(r: THREE.WebGPURenderer, s: THREE.Scene) {
    // A cut-out of the full window on the same grid, or thin cables lose their shadows
    const c = new THREE.Vector3(0, 0.5, -29); const X = 50 / 4096, Y = 42 / 4096; if (this.small) this.aim(this.cam, c, 3072 * X, 3456 * Y, 130, U.shadowM, (635 - 512) * X, 0); else this.aim(this.cam, c, 50, 42, 130, U.shadowM);
    this.draw(r, s, this.cam, this.still);
  }
  focus(r: THREE.WebGPURenderer, s: THREE.Scene, c: THREE.Vector3 | null, size: number) {
    U.heroOn.value = c ? 1 : 0;
    if (!c) return;
    this.aim(this.hcam, c, size, size, 12, U.heroM);
    // About 1 cm of softness on faces and hands
    const e = U.heroM.value.elements; e[12] += (wide.x * 0.009) / size; e[13] += (wide.y * 0.009) / size;
    this.draw(r, s, this.hcam, this.hero);
  }
}
