// Real aged skin fitted onto the grandmother's face, feature by feature
import { execFileSync } from 'child_process';
import fs from 'fs';
const N = 2048, OX = 570, OY = 330;
const read = (f) => execFileSync('ffmpeg', ['-v', 'error', '-i', f, '-vf', `scale=${N}:${N}`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 });
// Same feature on the older man's sheet and on hers
export const MARKS = [[260, 252, 256, 256], [312, 228, 312, 226], [378, 254, 366, 252], [308, 274, 312, 280], [524, 254, 542, 252], [598, 228, 596, 226], [648, 252, 652, 256], [598, 274, 598, 280], [228, 200, 232, 196], [300, 172, 310, 170], [392, 186, 406, 188], [520, 186, 496, 186], [600, 170, 588, 170], [690, 204, 680, 204], [424, 394, 424, 394], [488, 394, 484, 396], [376, 380, 376, 386], [536, 380, 530, 386], [452, 380, 452, 384], [452, 215, 452, 215], [336, 500, 346, 504], [566, 502, 560, 502], [450, 474, 452, 468], [450, 497, 452, 498], [450, 526, 452, 538], [450, 660, 450, 645], [200, 650, 200, 650], [700, 650, 700, 650], [450, 60, 450, 60], [150, 400, 150, 400], [750, 400, 750, 400], [0, 0, 0, 0], [900, 0, 900, 0], [0, 900, 0, 900], [900, 900, 900, 900], [450, 820, 450, 820]];
const blur = (a, r) => { const t = new Float32Array(a.length), o = Float32Array.from(a); for (let p = 0; p < 3; p++) { for (const [st, ln] of [[1, N], [N, 1]]) { t.set(o); for (let l = 0; l < N; l++) { let s = 0; const b = l * ln; for (let i = -r; i <= r; i++) s += t[b + Math.min(N - 1, Math.max(0, i)) * st]; for (let i = 0; i < N; i++) { o[b + i * st] = s / (2 * r + 1); s += t[b + Math.min(N - 1, i + r + 1) * st] - t[b + Math.max(0, i - r) * st]; } } } } return o; };
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function warp() {
  // Radial-basis fit of the feature offsets
  const P = MARKS.map((m) => [m[2], m[3]]), n = P.length, phi = (r) => Math.sqrt(r * r + 60 * 60), A = P.map((p) => P.map((q) => phi(Math.hypot(p[0] - q[0], p[1] - q[1]))));
  const solve = (b) => { const M = A.map((r, i) => [...r, b[i]]); for (let i = 0; i < n; i++) { let p = i; for (let k = i; k < n; k++) if (Math.abs(M[k][i]) > Math.abs(M[p][i])) p = k; [M[i], M[p]] = [M[p], M[i]]; for (let k = 0; k < n; k++) if (k !== i) { const f = M[k][i] / M[i][i]; for (let c = i; c <= n; c++) M[k][c] -= f * M[i][c]; } } return M.map((r, i) => r[n] / r[i]); };
  const X = solve(MARKS.map((m) => m[0] - m[2])), Y = solve(MARKS.map((m) => m[1] - m[3]));
  return (x, y) => { let a = x, b = y; for (let i = 0; i < n; i++) { const f = phi(Math.hypot(x - P[i][0], y - P[i][1])); a += X[i] * f; b += Y[i] * f; } return [a, b]; };
}
let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
// Wrinkles as grooves with soft raised lips: [points, width px, depth]
function groove(H, pts, w, d) {
  const len = pts.slice(1).reduce((s, p, i) => s + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0), n = Math.ceil(len / 1.2), ph = rnd() * 9;
  const at = (t) => { const u = t * (pts.length - 1), i = Math.min(pts.length - 2, u | 0), f = u - i, g = (k) => pts[Math.max(0, Math.min(pts.length - 1, k))]; return [0, 1].map((c) => { const [a, b, e, h] = [g(i - 1)[c], g(i)[c], g(i + 1)[c], g(i + 2)[c]]; return 0.5 * (2 * b + (e - a) * f + (2 * a - 5 * b + 4 * e - h) * f * f + (3 * b - a - 3 * e + h) * f ** 3); }); };
  for (let k = 0; k <= n; k++) {
    const t = k / n, [x, y] = at(t), a = Math.pow(Math.sin(Math.PI * Math.min(0.999, Math.max(0.001, t))), 0.6) * d * (0.75 + 0.25 * Math.sin(t * 11 + ph)), px = x + OX + Math.sin(t * 17 + ph) * 0.8, py = y + OY + Math.cos(t * 13 + ph) * 0.8, R = Math.ceil(w * 3);
    for (let j = -R; j <= R; j++) for (let i = -R; i <= R; i++) { const X = Math.round(px) + i, Y = Math.round(py) + j; if (X < 0 || Y < 0 || X >= N || Y >= N) continue; const r2 = ((X - px) ** 2 + (Y - py) ** 2) / (w * w), v = -a * Math.exp(-r2), q = Y * N + X; if (v < H[q]) H[q] = v; }
  }
}
export function oldSkin(her, old, out) {
  const [fc, fn, mc, mn] = [her.color, her.normal, old.color, old.normal].map(read), W = warp(), chan = (b, k) => { const o = new Float32Array(N * N); for (let i = 0; i < N * N; i++) o[i] = b[i * 3 + k]; return o; };
  const mcW = [0, 1, 2].map(() => new Float32Array(N * N)), mnW = [0, 1, 2].map(() => new Float32Array(N * N)), mask = new Float32Array(N * N);
  const samp = (b, x, y, k) => { x = Math.min(N - 2, Math.max(0, x)); y = Math.min(N - 2, Math.max(0, y)); const i = x | 0, j = y | 0, f = x - i, g = y - j, o = (j * N + i) * 3 + k; return (b[o] * (1 - f) + b[o + 3] * f) * (1 - g) + (b[o + N * 3] * (1 - f) + b[o + N * 3 + 3] * f) * g; };
  for (let y = 0; y < 1500; y++) for (let x = 440; x < 1600; x++) {
    const q = y * N + x, [a, b] = W(x - OX, y - OY); for (let k = 0; k < 3; k++) { mcW[k][q] = samp(mc, a + OX, b + OY, k); mnW[k][q] = samp(mn, a + OX, b + OY, k); }
    const u = (x - OX - 450) / 372, v = (y - OY - 400) / (y - OY < 400 ? 400 : 470); mask[q] = ss(1, 0.8, Math.hypot(u, v));
  }
  const fcC = [0, 1, 2].map((k) => chan(fc, k)), fl = fcC.map((c) => blur(c, 14)), ml = mcW.map((c) => blur(c, 14)), wide = fcC.map((c) => blur(c, 40)), mw = mcW.map((c) => blur(c, 40));
  const tone = [0, 1, 2].map((k) => { let a = 0, c = 0; for (let y = 700; y < 860; y += 4) for (let x = 760; x < 1300; x += 4) { a += wide[k][y * N + x]; c++; } return a / c; });
  const H = new Float32Array(N * N), L = (p, w, d) => groove(H, p, w, d);
  for (const s of [-1, 1]) {
    const X = (x) => 452 + s * (x - 452), cr = [[656, 250], [690, 236], [728, 214]];
    for (let i = 0; i < 9; i++) { const a = -0.62 + i * 0.17 + rnd() * 0.05, r0 = 10 + rnd() * 12, r1 = 62 + rnd() * 50; L([0, 0.4, 0.75, 1].map((t) => { const r = r0 + (r1 - r0) * t; return [X(cr[0][0] + Math.cos(a) * r), cr[0][1] + 6 + Math.sin(a) * r + 14 * t * t]; }), 2.1 + rnd(), 0.5 + 0.4 * rnd()); }
    // Under the eye: bag rim and crepe
    L([[X(536), 276], [X(566), 304], [X(610), 314], [X(652), 300]], 3.6, 0.95); L([[X(530), 292], [X(562), 326], [X(604), 340], [X(650), 330], [X(680), 306]], 3.2, 0.62);
    for (let i = 0; i < 11; i++) { const x = 548 + i * 11, y = 288 + rnd() * 14; L([[X(x), y], [X(x + 10), y + 11], [X(x + 24), y + 17 + rnd() * 6]], 1.4, 0.3 + rnd() * 0.25); }
    // Nose to mouth, mouth to jaw, and cheek folds beside them
    L([[X(532), 372], [X(556), 412], [X(582), 458], [X(592), 506]], 5.2, 1.35); L([[X(564), 506], [X(584), 546], [X(592), 590], [X(584), 630]], 4.6, 1.15); L([[X(600), 442], [X(622), 492], [X(632), 548], [X(624), 602]], 3.4, 0.7); L([[X(640), 440], [X(664), 500], [X(668), 562]], 3, 0.45); L([[X(676), 420], [X(700), 480], [X(700), 545]], 2.6, 0.35);
    for (let i = 0; i < 26; i++) { const x = 600 + rnd() * 120, y = 350 + rnd() * 230, a = 1.1 + rnd() * 0.7, l = 20 + rnd() * 34; L([[X(x), y], [X(x + Math.cos(a) * l * 0.5 + 3), y + Math.sin(a) * l * 0.5], [X(x + Math.cos(a) * l), y + Math.sin(a) * l]], 1.3 + rnd() * 0.6, 0.18 + rnd() * 0.22); }
    // Lid creases and brow root
    L([[X(536), 236], [X(566), 212], [X(604), 206], [X(650), 226], [X(676), 246]], 2.6, 0.7); L([[X(476), 170], [X(480), 192], [X(474), 214]], 2.8, 0.45);
    for (let i = 0; i < 7; i++) { const x = 458 + i * 13; L([[X(x), 474 - i * 1.2 - 16 - rnd() * 28], [X(x + 1.5), 474 - i * 1.4]], 1.9, 0.26 + rnd() * 0.3); L([[X(x), 534 - i * 1.5], [X(x + 2), 534 - i * 1.5 + 18 + rnd() * 14]], 1.9, 0.16 + rnd() * 0.25); }
  }
  for (const [y, d, a, b] of [[140, 0.3, 300, 420], [136, 0.35, 480, 640], [114, 0.5, 280, 610], [88, 0.55, 330, 470], [82, 0.5, 450, 640], [58, 0.45, 290, 560], [30, 0.35, 350, 620]]) { const j = () => rnd() * 11 - 5.5, x = (t) => a + (b - a) * t; L([0, 0.25, 0.5, 0.75, 1].map((t) => [x(t), y + j() + 14 * ((x(t) - 452) / 170) ** 2]), 2.6 + rnd(), d); }
  L([[418, 236], [452, 242], [486, 236]], 2.2, 0.5); L([[414, 652], [452, 640], [492, 652]], 3.4, 0.6); for (const y of [720, 762, 806, 850]) L([[230, y - 26], [340, y + 6], [452, y + 14], [566, y + 6], [676, y - 26]], 4, 0.75);
  const Hs = H, col = Buffer.alloc(N * N * 3), nor = Buffer.alloc(N * N * 3), soft = blur(H, 5);
  const inn = (x, y, cx, cy, rx, ry) => ss(1, 0.6, Math.hypot((x - cx) / rx, (y - cy) / ry));
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const q = y * N + x, m = mask[q], cx = x - OX, cy = y - OY, o = q * 3;
    const hers = (k) => { const w = wide[k][q]; return fc[o + k] * (1 + (tone[k] * 0.9 / Math.max(tone[k] * 0.6, w) - 1) * sideOn); }, sideOn = cx > -140 && cx < 1040 && fc[o] - fc[o + 2] > 24 ? ss(980, 560, cy) * ss(-320, -60, cy) : 0;
    if (m <= 0) { for (let k = 0; k < 3; k++) { col[o + k] = Math.min(255, hers(k)); nor[o + k] = fn[o + k]; } if (!(cx > -140 && cx < 1040 && cy < 1000)) continue; }
    // Eyes and brows follow the older face; lips keep a little of her colour; no beard
    const eye = Math.max(inn(cx, cy, 310, 236, 128, 92), inn(cx, cy, 596, 236, 128, 92)), lip = inn(cx, cy, 452, 502, 130, 52), low = ss(360, 470, cy);
    const bw = Math.max(inn(cx, cy, 312, 180, 112, 30), inn(cx, cy, 594, 180, 112, 30)) * 0.55, hs = Hs[q], groovy = Math.min(0, hs - soft[q] * 0.4);
    for (let k = 0; k < 3; k++) {
      const skin = wide[k][q] * 0.62 + (mw[k][q] * [0.98, 1.08, 1.04][k]) * 0.38, base = (skin * (1 - eye) + ml[k][q] * [0.97, 1.06, 1.04][k] * eye) * (1 - lip * 0.75) + (fl[k][q] * 0.45 + ml[k][q] * 0.55) * lip * 0.75;
      const fine = mcW[k][q] / Math.max(12, ml[k][q]), keep = 1 - low * 0.45 * (1 - lip), spots = 1;
      let v = (base * (1 - bw) + skin * bw) * (1 + (fine - 1) * (1.1 * keep) * (1 - bw * 0.4)) * spots * (1 + groovy * [0.07, 0.12, 0.14][k]);
      // No beard shadow above the lip or at the corners
      const lipUp = Math.max(inn(cx, cy, 452, 440, 150, 62), 0.7 * inn(cx, cy, 340, 500, 60, 60), 0.7 * inn(cx, cy, 564, 500, 60, 60)) * (1 - lip) * 0.75; v *= 1 + (Math.max(1, (tone[k] * [1.0, 0.99, 0.97][k]) / Math.max(20, wide[k][q])) - 1) * lipUp;
      col[o + k] = Math.max(0, Math.min(255, v * m + hers(k) * (1 - m)));
    }
    const hx = (Hs[q + 1] ?? 0) - (Hs[q - 1] ?? 0), hy = (Hs[q + N] ?? 0) - (Hs[q - N] ?? 0), s = 1 - low * 0.35, dec = (b, i) => b[i] / 127.5 - 1;
    const nx = ((mnW[0][q] / 127.5 - 1) * s * 0.95 + dec(fn, o) * 0.3) * m + dec(fn, o) * (1 - m) - hx * 1.5, ny = ((mnW[1][q] / 127.5 - 1) * s * 0.95 + dec(fn, o + 1) * 0.3) * m + dec(fn, o + 1) * (1 - m) + hy * 1.5, l = Math.hypot(nx, ny, 1);
    nor[o] = (nx / l * 0.5 + 0.5) * 255; nor[o + 1] = (ny / l * 0.5 + 0.5) * 255; nor[o + 2] = (1 / l * 0.5 + 0.5) * 255;
  }
  const write = (b, f, q) => execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${N}x${N}`, '-i', '-', '-c:v', 'libwebp', '-quality', String(q), f], { input: b, maxBuffer: 1 << 28 });
  fs.mkdirSync(out.replace(/[^/]*$/, ''), { recursive: true }); write(col, out + '_color.webp', 92); write(nor, out + '_normal.webp', 92);
}
