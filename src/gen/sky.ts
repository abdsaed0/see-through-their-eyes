import { clamp } from './noise';

export type V3 = [number, number, number];
export const norm = (a: V3): V3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// Sun sits to the right of the sea end, morning height
export const SUN_AZ = (23 * Math.PI) / 180, SUN_EL = (24 * Math.PI) / 180;
export const SUN: V3 = [Math.sin(SUN_AZ) * Math.cos(SUN_EL), Math.sin(SUN_EL), -Math.cos(SUN_AZ) * Math.cos(SUN_EL)];
export const SKY_W = 256, SKY_H = 128;

const Re = 6360e3, Ra = 6420e3, Hr = 7994, Hm = 1200;
const bR: V3 = [5.8e-6, 13.5e-6, 33.1e-6], bM = 26e-6;

function exit(o: V3, d: V3) {
  const b = o[0] * d[0] + o[1] * d[1] + o[2] * d[2];
  const c = o[0] ** 2 + o[1] ** 2 + o[2] ** 2 - Ra * Ra;
  return -b + Math.sqrt(Math.max(0, b * b - c));
}

// Single-scattering atmosphere
export function atmosphere(dir: V3): V3 {
  const d = norm([dir[0], Math.max(dir[1], 0.012), dir[2]]);
  const o: V3 = [0, Re + 60, 0], L = exit(o, d), N = 20, ds = L / N;
  const mu = d[0] * SUN[0] + d[1] * SUN[1] + d[2] * SUN[2];
  const g = 0.76, pR = (3 / (16 * Math.PI)) * (1 + mu * mu);
  const pM = ((3 / (8 * Math.PI)) * (1 - g * g) * (1 + mu * mu)) / ((2 + g * g) * Math.pow(1 + g * g - 2 * g * mu, 1.5));
  let odR = 0, odM = 0;
  const sR: V3 = [0, 0, 0], sM: V3 = [0, 0, 0];
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) * ds, p: V3 = [d[0] * t, o[1] + d[1] * t, d[2] * t];
    const h = Math.hypot(...p) - Re, hr = Math.exp(-h / Hr) * ds, hm = Math.exp(-h / Hm) * ds;
    odR += hr; odM += hm;
    const dl = exit(p, SUN) / 8;
    let lR = 0, lM = 0;
    for (let j = 0; j < 8; j++) {
      const s = (j + 0.5) * dl, hh = Math.hypot(p[0] + SUN[0] * s, p[1] + SUN[1] * s, p[2] + SUN[2] * s) - Re;
      lR += Math.exp(-hh / Hr) * dl; lM += Math.exp(-hh / Hm) * dl;
    }
    for (let c = 0; c < 3; c++) {
      const a = Math.exp(-(bR[c] * (odR + lR) + bM * 1.1 * (odM + lM)));
      sR[c] += a * hr; sM[c] += a * hm;
    }
  }
  const tone = [0.92, 1.0, 1.16];
  return [0, 1, 2].map((c) => 24 * tone[c] * (sR[c] * bR[c] * pR + sM[c] * bM * pM)) as V3;
}

export function makeSky() {
  const out = new Float32Array(SKY_W * SKY_H * 4);
  for (let y = 0; y < SKY_H; y++) for (let x = 0; x < SKY_W; x++) {
    const th = ((y + 0.5) / SKY_H) * Math.PI, ph = ((x + 0.5) / SKY_W - 0.5) * 2 * Math.PI;
    const d: V3 = [Math.sin(ph) * Math.sin(th), Math.cos(th), Math.cos(ph) * Math.sin(th)];
    const c = atmosphere(d), i = (y * SKY_W + x) * 4;
    // Below the horizon: soft reflected light off stone and sea
    const k = clamp(-d[1] * 5);
    out[i] = c[0] * (1 - k) + 0.33 * k;
    out[i + 1] = c[1] * (1 - k) + 0.29 * k;
    out[i + 2] = c[2] * (1 - k) + 0.25 * k;
    out[i + 3] = 1;
  }
  return out;
}

export function sampleSky(sky: Float32Array, d: V3): V3 {
  const u = Math.atan2(d[0], d[2]) / (2 * Math.PI) + 0.5, v = Math.acos(clamp(d[1], -1, 1)) / Math.PI;
  const x = Math.min(SKY_W - 1, Math.floor(u * SKY_W)), y = Math.min(SKY_H - 1, Math.floor(v * SKY_H));
  const i = (y * SKY_W + x) * 4;
  return [sky[i], sky[i + 1], sky[i + 2]];
}
