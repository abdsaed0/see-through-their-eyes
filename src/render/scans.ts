import stone from '../baked/scan_stone.webp';
import plaster from '../baked/scan_plaster.webp';
import wood from '../baked/scan_wood.webp';
import metal from '../baked/scan_metal.webp';
import { LAYER, TEX } from '../gen/surfaces';

// Four grey planes per sheet become the four channels of one surface layer
export async function loadScans() {
  const out: Record<number, Uint8Array<ArrayBuffer>> = {};
  await Promise.all(Object.entries({ stone, plaster, wood, metal }).map(async ([k, u]) => {
    const im = await createImageBitmap(await (await fetch(u)).blob(), { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }), c = new OffscreenCanvas(TEX, TEX * 4), x = c.getContext('2d', { willReadFrequently: true })!;
    x.drawImage(im, 0, 0); const d = new Uint32Array(x.getImageData(0, 0, TEX, TEX * 4).data.buffer), a = new Uint8Array(TEX * TEX * 4), n = TEX * TEX;
    for (let i = 0; i < n; i++) { a[i * 4] = d[i]; a[i * 4 + 1] = d[n + i]; a[i * 4 + 2] = d[2 * n + i]; a[i * 4 + 3] = d[3 * n + i]; }
    out[LAYER[k as keyof typeof LAYER]] = a;
  }));
  return out;
}
