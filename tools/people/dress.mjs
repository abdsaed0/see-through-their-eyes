// Texture conversion and the per-point material mask (skin, eye, hair, shade)
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { BI, BONES, group, morphNormals } from './model.mjs';
export const raw = (file, n = 512) => execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `scale=${n}:${n}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 });
export function webp(src, out, n, q = 88, vf = '') { fs.mkdirSync(path.dirname(out), { recursive: true }); execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', src, '-vf', `scale=${n}:${n}:flags=lanczos${vf}`, '-c:v', 'libwebp', '-quality', String(q), '-compression_level', '4', out]); }
export function mask(m) {
  const n = m.pos.length / 3, kind = new Uint8Array(n * 4), partOf = new Uint8Array(n); m.idx.forEach((v, i) => { partOf[v] = m.tri[(i / 3) | 0]; });
  const img = m.parts.map((p) => (p.color ? raw(p.color, 512) : null)), S = 512, flip = m.vUp !== false;
  const at = (i) => { const b = img[partOf[i]]; if (!b) return [0, 0, 0]; const u = m.uv[i * 2] - Math.floor(m.uv[i * 2]), v0 = m.uv[i * 2 + 1], v = flip ? 1 - (v0 - Math.floor(v0)) : v0 - Math.floor(v0), x = Math.min(S - 1, (u * S) | 0), y = Math.min(S - 1, (v * S) | 0), o = (y * S + x) * 3; return [b[o], b[o + 1], b[o + 2]]; };
  const W = (i, re) => { let s = 0; for (let k = 0; k < 4; k++) if (re.test(BONES[m.si[i * 4 + k]][0])) s += m.sw[i * 4 + k]; return s; };
  const mean = [0, 0, 0]; let c = 0;
  for (let i = 0; i < n; i++) if (m.parts[partOf[i]].kind === 'body' && W(i, /^(hand|f\d)/) > 0.9) { const q = at(i); mean.forEach((_, k) => (mean[k] += q[k])); c++; }
  mean.forEach((_, k) => (mean[k] /= c || 1));
  for (let i = 0; i < n; i++) {
    const p = m.parts[partOf[i]].kind, q = at(i), hand = W(i, /^(hand|f\d)/), eye = W(i, /^eye/);
    const l = (a) => (a[0] + a[1] + a[2]) / 3 + 1, d = Math.hypot(...q.map((x, k) => x / l(q) - mean[k] / l(mean)));
    kind[i * 4] = p === 'head' ? 255 : p === 'body' ? (hand > 0.5 || (d < 0.12 && Math.abs(l(q) - l(mean)) < 60 && W(i, /^(fore|calf|neck|head|arm|toe|foot|chest2)/) > 0.5) ? 255 : 0) : 0;
    kind[i * 4 + 1] = eye > 0.5 ? 255 : 0; kind[i * 4 + 3] = 255;
  }
  m.kind = kind; return m;
}
export function flipV(m) { for (let i = 1; i < m.uv.length; i += 2) m.uv[i] = 1 - m.uv[i]; m.vUp = false; return m; }
export function ready(m) { group(m); morphNormals(m); return m; }
export { BI };
