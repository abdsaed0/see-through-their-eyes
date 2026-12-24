import * as THREE from 'three/webgpu';
import type { Code, Level } from './blocks';
import type { Task } from './worker';

// The film in little memory, for phones and tablets. light: 0 is full, 1 and 2 are smaller
export const lean = { on: false, light: 0, code: 'raw' as Code, print: null as Two | null, fruit: null as { color: Two; xy: THREE.Texture; z: THREE.Texture } | null };
// A colour picture as its brightness and its colour
export interface Two { y: THREE.Texture; c: THREE.Texture }

let r: THREE.WebGPURenderer | null = null;
const inner = () => r as any as { _textures: any; _attributes: any; backend: any };

// Tries a compressed texture, and uses plain ones if anything is wrong with it
function pickCode(): Code {
  const b = inner().backend;
  if (b.device) return b.device.features.has('texture-compression-etc2') ? 'eac' : b.device.features.has('texture-compression-bc') ? 'rgtc' : 'raw';
  const gl = b.gl as WebGL2RenderingContext, etc = gl.getExtension('WEBGL_compressed_texture_etc'), bc = gl.getExtension('EXT_texture_compression_rgtc');
  while (gl.getError() && !gl.isContextLost());
  for (const [code, f] of [['eac', etc?.COMPRESSED_RG11_EAC], ['rgtc', bc?.COMPRESSED_RED_GREEN_RGTC2_EXT]] as const) if (f) {
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, f, 4, 4); gl.compressedTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 4, 4, f, new Uint8Array(16)); const ok = !gl.getError(); gl.bindTexture(gl.TEXTURE_2D, null); gl.deleteTexture(t); b.state.reset?.(); if (ok) return code;
  }
  return 'raw';
}
// Until done() is called, every texture leaves the page once the graphics side has it
export function begin(renderer: THREE.WebGPURenderer) {
  r = renderer; lean.code = pickCode();
  // The screen has no depth here, but most programs are prepared for targets that do
  const ask = renderer.compileAsync; renderer.compileAsync = function (...a) { renderer.depth = this.getRenderTarget()?.depthBuffer ?? false; try { return ask.apply(this, a); } finally { renderer.depth = false; } };
  const tx = inner()._textures, own = tx.updateTexture;
  tx.updateTexture = function (t: THREE.Texture, o?: unknown) {
    const fresh = t.version > 0 && !t.isRenderTargetTexture && !(t as any).isDepthTexture && this.get(t).version !== t.version;
    // Faces move by numbers that need half the room
    if (fresh && t.type === THREE.FloatType && (t as any).isDataArrayTexture) { const f = (t.image as any).data as Float32Array, h = new Uint16Array(f.length); for (let i = 0; i < f.length; i++) if (f[i]) h[i] = THREE.DataUtils.toHalfFloat(f[i]); (t.image as any).data = h; t.type = THREE.HalfFloatType; }
    const g = own.call(this, t, o); if (fresh) forget(t); return g;
  };
}
export function done() { if (r) delete inner()._textures.updateTexture; }
function forget(t: THREE.Texture) {
  // Bones move all the time and keep their numbers
  const im = t.image as any; if (!im || im.width * im.height < 64 || t.type === THREE.FloatType) return;
  const { width, height, depth = 1 } = im; im.close?.(); t.source.data = { width, height, depth, data: null } as any; for (const m of (t.mipmaps ?? []) as any[]) m.data = null;
}

const FORMAT = { eac: [THREE.R11_EAC_Format, THREE.RG11_EAC_Format], rgtc: [THREE.RED_RGTC1_Format, THREE.RED_GREEN_RGTC2_Format], raw: [THREE.RedFormat, THREE.RGFormat] };
const dress = (t: THREE.Texture, aniso: number) => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.flipY = false; t.generateMipmaps = false; t.unpackAlignment = 1; t.needsUpdate = true; return t; };
export function send(l: Level[], channels: 1 | 2, aniso: number) {
  const f = FORMAT[lean.code][channels - 1] as any, { width, height, data } = l[0];
  const t = lean.code === 'raw' ? new THREE.DataTexture(data, width, height, f) : new THREE.CompressedTexture(l as any, width, height, f); t.mipmaps = l as any;
  dress(t, aniso); r!.initTexture(t); return t;
}
export const two = ([y, c]: Level[][], aniso: number): Two => ({ y: send(y, 1, aniso), c: send(c, 2, aniso) });
// All surfaces of the street as one stack
export function stack(all: Level[][], aniso: number) {
  const f = FORMAT[lean.code][1] as any, { width, height } = all[0][0], mips = all[0].map((m, i) => { const n = m.data.length, d = new Uint8Array(n * all.length); all.forEach((l, k) => { d.set(l[i].data, n * k); (l[i] as any).data = null; }); return { data: d, width: m.width, height: m.height }; });
  if (lean.code !== 'raw') { const t = dress(new THREE.CompressedArrayTexture(mips as any, width, height, all.length, f), aniso); r!.initTexture(t); return t; }
  const t = dress(new THREE.DataArrayTexture(mips[0].data, width, height, all.length), aniso); t.format = f; t.generateMipmaps = true; r!.initTexture(t); return t;
}
export const upload = (t: THREE.Texture) => { r!.initTexture(t); return t; };

// Hands a mesh to the graphics side. The page keeps only its size
export function hand(g: THREE.BufferGeometry) {
  if (!g.boundingSphere) g.computeBoundingSphere();
  const go = (a: THREE.BufferAttribute, kind: number) => { inner()._attributes.update(a, kind); a.array = new (a.array.constructor as any)(0); };
  for (const a of Object.values(g.attributes)) go(a as THREE.BufferAttribute, 1); if (g.index) go(g.index, 2); return g;
}
// Movements of a face touch few of a person's points, so only those are listed
export class Few {
  itemSize = 3; isBufferAttribute = true; name = ''; private at: Uint16Array;
  constructor(points: ArrayLike<number>, private v: ArrayLike<number>, private scale: number, public count: number) { this.at = new Uint16Array(count); for (let i = 0; i < points.length; i++) this.at[points[i]] = i + 1; }
  private get(i: number, c: number) { const k = this.at[i]; return k ? this.v[(k - 1) * 3 + c] / this.scale : 0; }
  getX(i: number) { return this.get(i, 0); } getY(i: number) { return this.get(i, 1); } getZ(i: number) { return this.get(i, 2); } getW() { return 0; }
}

// Textures no larger than they are ever seen on a phone. The others keep their size
const SIZE: Record<string, number> = { seller_head: 1024, linen: 512, straw: 512, boy_head: 512, man_head: 512, denim_head: 512, denim_body: 512 };
export const sizeOf = (file: string) => Math.max(128, (SIZE[file.replace(/_(color|normal|spec)\b.*/, '')] ?? 2048) >> lean.light);

// The room a file takes once it is open, read from the first bytes of a picture
async function room(f: Blob, task: Task) {
  if (task === 'mesh') return f.size * 6; if (task === 'parts') return 0;
  const d = new DataView(await f.slice(0, 30).arrayBuffer()), kind = d.getUint8(15), k = kind === 88 ? [d.getUint32(24, true) & 0xffffff, d.getUint32(26, true) >>> 8].map((n) => n + 1) : kind === 76 ? [d.getUint32(21, true) & 0x3fff, (d.getUint32(21, true) >>> 14) & 0x3fff].map((n) => n + 1) : [d.getUint16(26, true) & 0x3fff, d.getUint16(28, true) & 0x3fff];
  return k[0] * k[1] * 4;
}
// Works through the files with three helpers, which never open two large ones at once
const MOST = 25e6;
export class Lane {
  done = 0; ends: [string, number, number][] = []; timings: Record<string, number> = {}; onStep: () => void = () => {};
  private free: Worker[] = []; private all: Worker[] = []; private queue: { id: number; size: number; msg: any }[] = []; private wait = new Map<number, { ok: (v: any) => void; no: (e: Error) => void; name: string; size: number }>(); private at = new Map<Worker, number>(); private n = 0; private open = 0; private shut = false;
  constructor(private ready: Promise<unknown>) {
    for (let i = 0; i < 3; i++) {
      const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }); this.free.push(w); this.all.push(w);
      w.onmessage = (e) => {
        // The picture itself is closed, and only its numbers are left to squeeze
        const { id, res, err, ms, closed } = e.data; if (closed) { const p = this.wait.get(this.at.get(w)!)!; this.open -= p.size / 2; p.size /= 2; return this.pump(); }
        const p = this.wait.get(id)!; this.wait.delete(id); this.free.push(w); this.open -= p.size; this.timings[p.name] = Math.round(ms); this.ends.push([p.name, Math.round(performance.now() - ms), Math.round(performance.now())]); this.done++; if (err) p.no(new Error(err)); else p.ok(res); this.onStep(); this.pump();
      };
    }
  }
  // Files are fetched side by side and kept packed until it is their turn
  async run(task: Task, url: string, size = 0): Promise<any> {
    const got = fetch(url).then((a) => { if (!a.ok) throw new Error(`${a.status} ${url}`); return a.blob(); }), id = ++this.n; got.catch(() => {}); await this.ready; const file = await got, open = await room(file, task);
    return new Promise((ok, no) => { this.wait.set(id, { ok, no, name: `${task} ${url.split('/').pop()}`, size: open }); this.queue.push({ id, size: open, msg: { id, task, file, size, code: lean.code } }); this.queue.sort((a, b) => a.id - b.id); this.pump(); });
  }
  private pump() { while (this.free.length && !this.shut) { const i = this.queue.findIndex((q) => !this.open || this.open + q.size <= MOST); if (i < 0) return; const [q] = this.queue.splice(i, 1); this.open += q.size; const w = this.free.pop()!; this.at.set(w, q.id); w.postMessage(q.msg); } }
  close() { this.shut = true; this.all.forEach((w) => w.terminate()); }
}
