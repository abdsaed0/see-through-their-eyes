import * as THREE from 'three/webgpu';
import { T } from './env';
import { min, mix, screenUV, step, texture, uniform, vec2 } from './tsl';

// What the eye has lost is never drawn, so only the bare street behind it is left to soften
export const VEIL = { gaze: uniform(new THREE.Vector2(0.5, 0.5)), aspect: uniform(1.78), split: uniform(-1), on: uniform(0) };
export const gone = () => {
  const g = screenUV.sub(VEIL.gaze).mul(vec2(VEIL.aspect, 1)).div(min(VEIL.aspect, 1)), q = g.mul(vec2(mix(0.75, 0.56, step(1, VEIL.aspect)), 0.62)).add(0.5);
  return texture(T.field, q).level(0).y.mul(VEIL.on).mul(step(VEIL.split, screenUV.x));
};
