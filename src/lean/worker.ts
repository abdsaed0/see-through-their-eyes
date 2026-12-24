import { type Code, halve, levels } from './blocks';
import { unpack } from './unpack';

const asIs = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' } as const, ROWS = 256;
// Reads a picture in strips, so its dots are never all in the page at once
async function read(file: Blob, begin: (w: number, h: number) => (d: Uint8ClampedArray, from: number, rows: number) => void) {
  const im = await createImageBitmap(file, asIs), w = im.width, h = im.height, x = new OffscreenCanvas(w, Math.min(h, ROWS)).getContext('2d', { willReadFrequently: true })!, each = begin(w, h);
  x.globalCompositeOperation = 'copy'; for (let y = 0; y < h; y += ROWS) { x.drawImage(im, 0, -y); each(x.getImageData(0, 0, w, Math.min(ROWS, h - y)).data, y, Math.min(ROWS, h - y)); }
  im.close(); x.canvas.width = x.canvas.height = 1; self.postMessage({ closed: true });
}
interface Sheet { d: Uint8Array<ArrayBuffer>; w: number; h: number; n: number; light?: boolean }
const shrink = (s: Sheet, size: number) => { while (Math.max(s.w, s.h) > size) { s.d = halve(s.d, s.w, s.h, s.n, !!s.light); s.w >>= 1; s.h >>= 1; } return s; };
const pack = (code: Code, ...all: Sheet[]) => all.map((s) => levels(s.d, s.w, s.h, s.n, code, s.light));
// Channels stored as grey planes under each other
const planes = async (file: Blob, use: number[][]): Promise<Sheet[]> => {
  let out: Sheet[] = [];
  await read(file, (w) => { out = use.map((l) => ({ d: new Uint8Array(w * w * l.length), w, h: w, n: l.length })); return (d, from, rows) => { for (let y = 0; y < rows; y++) { const p = Math.floor((from + y) / w), at = ((from + y) % w) * w; out.forEach((o, k) => { const c = use[k].indexOf(p); if (c >= 0) for (let x = 0; x < w; x++) o.d[(at + x) * o.n + c] = d[(y * w + x) * 4]; }); } }; });
  return out;
};
const wider = (s: Sheet, size: number): Sheet => { if (s.w >= size) return s; const k = size / s.w, d = new Uint8Array(size * size * s.n); for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) for (let c = 0; c < s.n; c++) d[(y * size + x) * s.n + c] = s.d[(Math.floor(y / k) * s.w + Math.floor(x / k)) * s.n + c]; return { ...s, d, w: size, h: size }; };
const Y = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b, CB = (r: number, g: number, b: number) => 128 - 0.168736 * r - 0.331264 * g + 0.5 * b, CR = (r: number, g: number, b: number) => 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;

const tasks = {
  mesh: (file: Blob) => unpack(file),
  // Only what a pack says about itself
  parts: async (file: Blob) => JSON.parse(await file.slice(4, 4 + new DataView(await file.slice(0, 4).arrayBuffer()).getUint32(0, true)).text()).info,
  // Four channels, as they are
  planes: async (file: Blob) => (await planes(file, [[0, 1, 2, 3]]))[0].d,
  // A surface: its slopes, then its height and hollows
  sheet: async (file: Blob, size: number, code: Code) => (await planes(file, [[0, 1], [2, 3]])).map((s) => pack(code, shrink(wider(s, 1024), size))[0]),
  // Brightness in full and colour at half the size, as in the files themselves
  color: async (file: Blob, size: number, code: Code) => {
    let y!: Sheet, c!: Sheet;
    await read(file, (w, h) => {
      const W = w >> 1; y = { d: new Uint8Array(w * h), w, h, n: 1, light: true }; c = { d: new Uint8Array(W * (h >> 1) * 2), w: W, h: h >> 1, n: 2 };
      return (d, from, rows) => {
        for (let i = 0, o = from * w; i < w * rows; i++) y.d[o + i] = Y(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]) + 0.5;
        for (let j = 0; j < rows >> 1; j++) for (let i = 0; i < W; i++) { let r = 0, g = 0, b = 0; for (const k of [0, 1, w, w + 1]) { const q = (j * 2 * w + i * 2 + k) * 4; r += d[q]; g += d[q + 1]; b += d[q + 2]; } const o = (((from >> 1) + j) * W + i) * 2; c.d[o] = CB(r / 4, g / 4, b / 4) + 0.5; c.d[o + 1] = CR(r / 4, g / 4, b / 4) + 0.5; }
      };
    });
    return pack(code, shrink(y, size), shrink(c, size >> 1));
  },
  // The scarf's print keeps its colour in full too
  print: async (file: Blob, size: number, code: Code) => {
    const [{ d, w }] = await planes(file, [[0, 1, 2]]), y = new Uint8Array(w * w), c = new Uint8Array(w * w * 2);
    for (let i = 0; i < w * w; i++) { const r = d[i * 3], g = d[i * 3 + 1], b = d[i * 3 + 2]; y[i] = Y(r, g, b) + 0.5; c[i * 2] = Math.min(255, CB(r, g, b) + 0.5); c[i * 2 + 1] = Math.min(255, CR(r, g, b) + 0.5); }
    return pack(code, shrink({ d: y, w, h: w, n: 1 }, size), shrink({ d: c, w, h: w, n: 2 }, size));
  },
  // A direction that may point anywhere needs all three numbers
  way: async (file: Blob, size: number, code: Code) => { let a!: Sheet, b!: Sheet; await read(file, (w, h) => { a = { d: new Uint8Array(w * h * 2), w, h, n: 2 }; b = { d: new Uint8Array(w * h), w, h, n: 1 }; return (d, from, rows) => { for (let i = 0, o = from * w; i < w * rows; i++) { a.d[(o + i) * 2] = d[i * 4]; a.d[(o + i) * 2 + 1] = d[i * 4 + 1]; b.d[o + i] = d[i * 4 + 2]; } }; }); return pack(code, shrink(a, size), shrink(b, size)); },
  slope: async (file: Blob, size: number, code: Code) => { let s!: Sheet; await read(file, (w, h) => { s = { d: new Uint8Array(w * h * 2), w, h, n: 2 }; return (d, from, rows) => { for (let i = 0, o = from * w; i < w * rows; i++) { s.d[(o + i) * 2] = d[i * 4]; s.d[(o + i) * 2 + 1] = d[i * 4 + 1]; } }; }); return pack(code, shrink(s, size)); },
  grey: async (file: Blob, size: number, code: Code) => { let s!: Sheet; await read(file, (w, h) => { s = { d: new Uint8Array(w * h), w, h, n: 1 }; return (d, from, rows) => { for (let i = 0, o = from * w; i < w * rows; i++) s.d[o + i] = d[i * 4]; }; }); return pack(code, shrink(s, size)); },
};
export type Task = keyof typeof tasks;
const buffers = (v: any): ArrayBuffer[] => (ArrayBuffer.isView(v) ? [v.buffer as ArrayBuffer] : Array.isArray(v) ? v.flatMap(buffers) : v && typeof v === 'object' ? Object.values(v).flatMap(buffers) : []);
self.onmessage = async (e: MessageEvent) => {
  const { id, task, file, size, code } = e.data, t0 = performance.now();
  try { const res = await tasks[task as Task](file, size, code); (self as any).postMessage({ id, res, ms: performance.now() - t0 }, [...new Set(buffers((res as any).a ?? res))]); } catch (err) { self.postMessage({ id, err: String((err as Error)?.stack ?? err) }); }
};
