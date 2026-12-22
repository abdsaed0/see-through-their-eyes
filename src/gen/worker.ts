import { buildStreet } from '../world/street';
import type { Box } from '../world/layout';
import { makeLayer, makeMacro } from './surfaces';
import { makeField, makeFloaters } from './eyes';
import { elderHair, elderHead, faceMaps, tearLine } from '../people/elder';
import { elderBody, hand, person, type Kind } from '../people/body';
import { elderScarf, printPattern } from '../people/scarf';
import { makeSky, type V3 } from './sky';
import { withLods } from './lod';
import { bakeVolume } from './volume';

const tasks = {
  layer: (n: number) => makeLayer(n),
  macro: () => makeMacro(),
  floaters: () => makeFloaters(),
  field: () => makeField(),
  elderHead: () => elderHead(),
  elderHair: () => ({ strands: elderHair(), tear: tearLine() }),
  faceMaps: () => faceMaps(),
  elderScarf: () => elderScarf(),
  elderBody: () => elderBody(),
  hand: (a: { age: number; curl: number; tone: V3; step?: number }) => hand(a.age, a.curl, a.tone, a.step),
  person: (k: Kind) => person(k),
  print: () => printPattern(),
  sky: () => makeSky(),
  street: () => buildStreet(),
  volume: (a: { boxes: Box[]; sky: Float32Array; sun: V3; k0: number; k1: number }) => bakeVolume(a.boxes, a.sky, a.sun, a.k0, a.k1),
};
export type Tasks = typeof tasks;

// Every sizeable mesh leaves the worker with coarser versions for distance
function lods(o: any, unit: number) {
  if (Array.isArray(o)) o.forEach((v) => lods(v, unit));
  else if (o && typeof o === 'object' && !ArrayBuffer.isView(o)) { if (o.pos && o.nor && o.idx instanceof Uint32Array) { if (o.idx.length > 6000) withLods(o, unit); } else Object.values(o).forEach((v) => lods(v, unit)); }
}

function buffers(o: unknown, out: Set<ArrayBuffer>) {
  if (ArrayBuffer.isView(o)) out.add(o.buffer as ArrayBuffer);
  else if (Array.isArray(o)) { if (typeof o[0] === 'object') o.forEach((v) => buffers(v, out)); } else if (o && typeof o === 'object') Object.values(o).forEach((v) => buffers(v, out));
  return out;
}

self.onmessage = (e: MessageEvent) => {
  const { id, task, arg } = e.data;
  try {
    const t0 = performance.now(), res = (tasks as any)[task](arg);
    if (task === 'street') lods(res, 1); else if (/elder|hand|person/.test(task)) lods(res, 100);
    (self as any).postMessage({ id, res, ms: performance.now() - t0 }, [...buffers(res, new Set())]);
  } catch (err) {
    self.postMessage({ id, err: String((err as Error)?.stack ?? err) });
  }
};
