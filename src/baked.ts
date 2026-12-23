import field from './baked/field.webp';
import floaters from './baked/floaters.webp';
import ground from './baked/ground.pack?url';
import houses from './baked/houses.pack?url';
import light from './baked/light.pack?url';
import macro from './baked/macro.webp';
import cloth from './baked/made_cloth.webp';
import skin from './baked/made_skin.webp';
import straw from './baked/made_straw.webp';
import print from './baked/print.webp';
import metal from './baked/scan_metal.webp';
import plaster from './baked/scan_plaster.webp';
import stone from './baked/scan_stone.webp';
import wood from './baked/scan_wood.webp';
import sign from './baked/sign.webp';
import things from './baked/things.pack?url';
import type { MeshData } from './gen/geo';
import type { Pool } from './gen/pool';
import { LAYER, LAYERS, TEX } from './gen/surfaces';
import type { Unpack } from './people/actor';
import type { StreetData } from './world/street';

const here = (u: string) => new URL(u, location.href).href;
// Everything heavy was made at build time (tools/bake.mjs); here it is only unpacked
export function loadBaked(pool: Pool) {
  const unpack: Unpack = (u) => pool.run('pack', here(u)), planes = (u: string): Promise<Uint8Array<ArrayBuffer>> => pool.run('planes', here(u));
  const meshes = async (u: string) => {
    const { info, a } = await unpack(u), out: Record<string, any> = {};
    for (const [g, list] of Object.entries<any[]>(info)) out[g] = list.map((o, i) => { const m: any = { lod: o.lod }; for (const k of ['pos', 'nor', 'uv', 'col', 'surf', 'idx', 'sway']) if (a[`${g}.${i}.${k}`]) m[k] = a[`${g}.${i}.${k}`]; return m as MeshData; });
    out.fruit = Object.entries(a).filter(([k]) => k.startsWith('fruit')).reduce((all, [k, v]) => { all[+k.slice(6)] = v; return all; }, [] as Float32Array[]); return out;
  };
  const sheets = { stone, plaster, wood, metal, cloth, straw, skin };
  return {
    unpack, print: planes(print), macro: planes(macro), floaters: planes(floaters), field: planes(field), light: unpack(light).then((r) => r.a as { sky: Uint16Array; A: Uint16Array; B: Uint16Array }),
    street: () => Promise.all([houses, ground, things].map(meshes)).then(([h, g, t]) => ({ chunks: h.chunks, ground: g.ground, ...Object.fromEntries(Object.entries(t).map(([k, v]) => [k, /^(fruit|cloth|foliage)$/.test(k) ? v : v[0]])) }) as Omit<StreetData, 'boxes'>),
    layers: () => Promise.all(Object.entries(sheets).map(async ([k, u]) => [LAYER[k as keyof typeof LAYER], await planes(`${u}#${TEX}`)] as const)).then((l) => { const o: Uint8Array<ArrayBuffer>[] = Array(LAYERS); l.forEach(([i, d]) => { o[i] = d; }); return o; }),
    sign: fetch(sign).then((r) => r.blob()).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })),
  };
}
export type Baked = ReturnType<typeof loadBaked>;
