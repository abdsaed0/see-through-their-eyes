import * as THREE from 'three/webgpu';
import { Actor, type Unpack, type Motion, type Pack, loadMotion, loadPack } from './actor';
import type { Lane } from '../lean';
import { wardrobe } from './wardrobe';

export type Raw = [Pack, Motion];
// On phones the textures come through a helper that makes them small
let lane: Lane | undefined;
export const through = (l?: Lane) => { lane = l; };
export const loadPerson = (dir: string, n: string, un: Unpack): Promise<Raw> => Promise.all([loadPack(dir, n, un, lane), loadMotion(`${dir}/${n}.motion.pack`, un)]);
const smooth = (x: number) => { const u = Math.max(0, Math.min(1, x)); return u * u * (3 - 2 * u); };
const rand = (i: number) => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// One person with one captured performance
export class Player extends Actor {
  m: Motion; seed: number; f = 0;
  constructor([p, m]: Raw, seed: number, print?: THREE.Texture) { super(p, wardrobe(p, print)); this.m = m; this.seed = seed; }
  private glad = 0;
  // Film time drives the acting; when it stands still, living loops carry on with the clock
  act(t: number, amb: number) {
    const m = this.m, L = m.loop as number | undefined, F = 0.7;
    if (L) { this.play(m, ((((amb - m.start) % L) + L) % L) * 30); this.f = ((((amb - m.start) % L) + L) % L) * 30; } else {
      const z = Math.abs(amb - t) < 1e-3 && t < 60 - 1e-4 ? null : (m.loops as number[][] | undefined)?.find(([a, b]) => t >= a && t <= b) ?? m.rest;
      if (z) {
        const [, , a, b] = z, n = b - a, s = a + ((((amb - a) % n) + n) % n);
        this.play(m, (s - m.start) * 30); this.f = (s - m.start) * 30;
        if (s > b - F && s - n >= m.start) this.play(m, (s - n - m.start) * 30, smooth((s - b + F) / F));
      } else { this.f = (t - m.start) * 30; this.play(m, this.f); }
    }
    const S = this.m.smile as number[][] | undefined; this.glad = 0; if (S) for (let i = 0; i < S.length - 1; i++) if (t >= S[i][0]) this.glad = S[i][1] + (S[i + 1][1] - S[i][1]) * smooth((t - S[i][0]) / (S[i + 1][0] - S[i][0]));
    this.blink(amb, m.face?.[Math.max(0, Math.min(m.n - 1, Math.round((t - m.start) * 30)))]);
  }
  private blink(t: number, face?: number[]) {
    const gap = 3.1 + 1.7 * rand(this.seed), i = Math.floor(t / gap), at = (i + 0.15 + 0.7 * rand(i * 3 + this.seed)) * gap, d = t - at, twice = rand(i * 7 + this.seed) > 0.78 ? 0.32 : 9;
    const one = (x: number) => (x < 0 ? 0 : x < 0.07 ? smooth(x / 0.07) : 1 - smooth((x - 0.09) / 0.16)), b = Math.max(one(d), one(d - twice)), [lift = 0, eyes = 0, mouth = 0, drape = 0, sway = 0] = face ?? [];
    // Lids at ease already cover a little of the iris
    const rest = face ? 0.05 : this.p.name === 'woman' ? 0.44 : this.p.name === 'seller' ? 0.02 : 0.19, warm = this.p.name === 'woman' ? 1 : this.p.name === 'seller' ? 0.75 : 0, breath = 0.04 * Math.sin(t * 0.9 + this.seed) + 0.03 * Math.sin(t * 2.3);
    this.face({ blinkL: Math.max(rest + 0.07 * this.glad, b * (1 - 0.25 * eyes)), blinkR: Math.max(rest + 0.07 * this.glad, b * (1 - 0.25 * eyes)), browUp: 0.05 * warm + (0.35 - 0.22 * warm) * this.glad + 0.55 * lift + Math.max(0, breath), joyEyes: eyes, joyMouth: mouth + (face ? breath * 0.4 : 0), drape, sway, smileL: face ? 0 : 0.12 + 0.2 * warm + breath + (1.55 - 0.15 * warm) * this.glad, smileR: face ? 0 : 0.1 + 0.2 * warm + breath + 1.45 * this.glad });
  }
  track(k: string): number[] | undefined { const a = this.m[k] as number[][] | undefined; return a?.[Math.max(0, Math.min(a.length - 1, Math.round(this.f)))]; }
}
