import fs from 'fs';
import * as THREE from 'three';
// The loader asks for a page only when it builds textures
globalThis.window ??= globalThis; globalThis.self ??= globalThis;
globalThis.document ??= { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(v) {} }) };
const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js');
export function loadFbx(file) {
  const b = fs.readFileSync(file), w = console.warn; console.warn = () => {};
  try { return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ''); } finally { console.warn = w; }
}
export { THREE };
