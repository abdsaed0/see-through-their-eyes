import * as THREE from 'three/webgpu';
import field from './baked/field.webp';
import floaters from './baked/floaters.webp';
import fruitColor from './baked/fruit_color.webp';
import fruitNormal from './baked/fruit_normal.webp';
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
import { type Lane, lean, send, stack, two } from './lean';
import { StandIns } from './lean/street';
import type { Unpack } from './people/actor';
import { T } from './render/env';
import type { StreetData } from './world/street';

const here = (u: string) => new URL(u, location.href).href;
const sheets = { stone, plaster, wood, metal, cloth, straw, skin };
// What one mesh file holds, by group
const groups = ({ info, a }: Awaited<ReturnType<Unpack>>) => {
  const out: Record<string, any> = {};
  for (const [g, list] of Object.entries<any[]>(info)) out[g] = list.map((o, i) => { const m: any = { lod: o.lod }; for (const k of ['pos', 'nor', 'uv', 'col', 'surf', 'idx', 'sway']) if (a[`${g}.${i}.${k}`]) m[k] = a[`${g}.${i}.${k}`]; return m as MeshData; });
  out.fruit = Object.entries(a).filter(([k]) => k.startsWith('fruit')).reduce((all, [k, v]) => { all[+k.slice(6)] = v; return all; }, [] as Float32Array[]); return out;
};
const single = (t: Record<string, any>) => Object.fromEntries(Object.entries(t).map(([k, v]) => [k, /^(fruit|cloth|foliage)$/.test(k) ? v : v[0]]));
// Everything heavy was made at build time (tools/bake.mjs); here it is only unpacked
export function loadBaked(pool: Pool) {
  const unpack: Unpack = (u) => pool.run('pack', here(u)), planes = (u: string): Promise<Uint8Array<ArrayBuffer>> => pool.run('planes', here(u));
  const meshes = async (u: string) => groups(await unpack(u));
  return {
    unpack, print: planes(print), macro: planes(macro), floaters: planes(floaters), field: planes(field), light: unpack(light).then((r) => r.a as { sky: Uint16Array; A: Uint16Array; B: Uint16Array }),
    street: () => Promise.all([houses, ground, things].map(meshes)).then(([h, g, t]) => ({ chunks: h.chunks, ground: g.ground, ...single(t) }) as Omit<StreetData, 'boxes'>),
    layers: () => Promise.all(Object.entries(sheets).map(async ([k, u]) => [LAYER[k as keyof typeof LAYER], await planes(`${u}#${TEX}`)] as const)).then((l) => { const o: Uint8Array<ArrayBuffer>[] = Array(LAYERS); l.forEach(([i, d]) => { o[i] = d; }); return o; }),
    sign: fetch(sign).then((r) => r.blob()).then((b) => createImageBitmap(b, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' })),
  };
}
export type Baked = Pick<ReturnType<typeof loadBaked>, 'unpack' | 'print'>;
// The same for phones: every piece is made small on its way in
export function loadLean(lane: Lane) {
  const unpack: Unpack = (u) => lane.run('mesh', here(u)), planes = (u: string): Promise<Uint8Array<ArrayBuffer>> => lane.run('planes', here(u)), cut = (n: number) => n >> lean.light, stand = new StandIns();
  const eyes = { macro: planes(macro), floaters: planes(floaters), field: planes(field) }, sky = unpack(light).then((r) => r.a as { sky: Uint16Array; A: Uint16Array; B: Uint16Array });
  const street = async () => {
    await Promise.all([unpack(things).then((r) => { const { fruit, ...rest } = groups(r); stand.take({ ...single(rest), fruit }); }), unpack(houses).then((r) => stand.take({ chunks: groups(r).chunks })), unpack(ground).then((r) => stand.take({ ground: groups(r).ground }))]);
    return stand;
  };
  const surfaces = async () => { const l: any[] = Array(LAYERS); await Promise.all(Object.entries(sheets).map(async ([k, u]) => { l[LAYER[k as keyof typeof LAYER]] = await lane.run('sheet', here(u), cut(TEX)); })); T.surf = stack(l.map((x) => x[0]), 4) as any; T.surf2 = stack(l.map((x) => x[1]), 4) as any; };
  const fruit = async () => { const [c, n] = await Promise.all([lane.run('color', here(fruitColor), cut(1280)), lane.run('way', here(fruitNormal), cut(1280))]); lean.fruit = { color: two(c, 1), xy: send(n[0], 2, 1), z: send(n[1], 1, 1) }; };
  return {
    ...eyes, light: sky, unpack, street, surfaces, fruit,
    // The scarf reads its print from there; nobody needs the plain one
    print: lane.run('print', here(print), cut(1024)).then((l) => { lean.print = two(l, 8); return new Uint8Array(4).fill(255) as Uint8Array<ArrayBuffer>; }),
    sign: async () => send((await lane.run('grey', here(sign), Math.max(1280, cut(2560))))[0], 1, 4) as THREE.Texture,
  };
}
