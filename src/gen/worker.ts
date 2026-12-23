import { decode } from './pack';

const buffers = (a: Record<string, any>) => Object.values(a).map((x) => x.buffer);
const get = async (u: string) => { const r = await fetch(u); if (!r.ok) throw new Error(`${r.status} ${u}`); return r; };
const tasks = {
  pack: async (u: string) => { const r = await decode(await (await get(u)).arrayBuffer()); return [r, buffers(r.a)] as const; },
  // Channels stored as grey planes under each other
  planes: async (u: string) => {
    // "#1024" asks for a sheet that size, whatever was stored
    const want = Number(u.split('#')[1] ?? 0);
    const im = await createImageBitmap(await (await get(u)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), w = im.width, h = im.height / 4, x = new OffscreenCanvas(w, im.height).getContext('2d', { willReadFrequently: true })!;
    x.drawImage(im, 0, 0); const d = new Uint32Array(x.getImageData(0, 0, w, h * 4).data.buffer), n = w * h; let o = new Uint32Array(n);
    for (let i = 0; i < n; i++) o[i] = (d[i] & 255) | ((d[n + i] & 255) << 8) | ((d[2 * n + i] & 255) << 16) | (d[3 * n + i] << 24);
    if (want > w) { const k = want / w, b = new Uint32Array(want * want); for (let y = 0; y < want; y++) { const r = Math.floor(y / k) * w; for (let x = 0; x < want; x++) b[y * want + x] = o[r + Math.floor(x / k)]; } o = b; }
    return [new Uint8Array(o.buffer), [o.buffer]] as const;
  },
};
self.onmessage = async (e: MessageEvent) => {
  const { id, task, arg } = e.data, t0 = performance.now();
  try { const [res, move] = await (tasks as any)[task](arg); (self as any).postMessage({ id, res, ms: performance.now() - t0 }, move); } catch (err) { self.postMessage({ id, err: String((err as Error)?.stack ?? err) }); }
};
