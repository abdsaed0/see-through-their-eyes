import * as THREE from 'three/webgpu';
import { float, fract, dot, max, pow, screenCoordinate, screenUV, texture, uniform, vec2, vec3, vec4 } from '../render/tsl';
import type { Post } from '../render/post';
import { type Shadows, leanSun } from '../render/core';
import { toSRGB } from '../render/post';

const hal = (i: number, b: number) => { let f = 1, v = 0; while (i > 0) { f /= b; v += f * (i % b); i = Math.floor(i / b); } return v; };
const SHUTTER = 1 / 60;
// Averages many exact pictures into one film frame: soft edges, soft shadows and natural motion blur
export function exporter(r: THREE.WebGPURenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera, post: Post, shadows: Shadows, frame: (t: number) => void, join: (t: number) => (() => void) | null) {
  const make = () => { const t = new THREE.RenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false }); t.texture.minFilter = t.texture.magFilter = THREE.NearestFilter; return t; };
  const one = make(), sum = make(), k = uniform(1), quad = (n: any, add = false) => { const m = new THREE.NodeMaterial(); m.fragmentNode = n; m.depthTest = m.depthWrite = false; if (add) { m.transparent = true; m.blending = THREE.CustomBlending; m.blendSrc = m.blendDst = m.blendSrcAlpha = m.blendDstAlpha = THREE.OneFactor; } return new THREE.QuadMesh(m); };
  const add = quad(vec4(pow(max(texture(one.texture, screenUV).rgb, 0), vec3(2.2)).mul(k), k), true);
  const noise = fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189)).sub(0.5);
  const show = quad(vec4(toSRGB(texture(sum.texture, screenUV).rgb).add(noise.mul(float(1 / 255))), 1));
  const gpu = () => (r.backend as any).device.queue.onSubmittedWorkDone();
  async function gather(n: number, draw: (u: number) => void) {
    one.setSize(post.outW, post.outH); sum.setSize(post.outW, post.outH); post.out = one; k.value = 1 / n;
    for (let i = 0; i < n; i++) {
      const a = 2 * Math.PI * hal(i + 1, 5), q = Math.sqrt((i + 0.5) / n);
      post.nudge = [hal(i + 1, 2) - 0.5, hal(i + 1, 3) - 0.5]; post.spin.value = (i * 5.588238) % 64;
      leanSun(Math.cos(a) * q, Math.sin(a) * q); if (i % 2 === 0) shadows.bake(r, scene);
      draw((i + 0.5) / n);
      r.setRenderTarget(sum); r.autoClear = i === 0; add.render(r); r.autoClear = true; r.setRenderTarget(null);
      // Let the graphics chip catch up, so the computer stays usable
      if (i % 2) await gpu();
    }
    leanSun(0, 0); post.out = null;
  }
  return async (t: number, n: number) => {
    const old = join(t);
    if (old) { await gather(n, old); r.setRenderTarget(post.past); show.render(r); r.setRenderTarget(null); }
    await gather(n, (u) => frame(t + u * SHUTTER)); show.render(r); await gpu();
  };
}
