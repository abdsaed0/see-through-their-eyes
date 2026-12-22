import * as THREE from 'three/webgpu';
import { rng, type Rng } from '../gen/noise';

const NAMES = ['Morrow Bakery', 'Salt & Thread', 'Tidewell Fish', 'Olander Books', 'Pennywort Herbs', 'Harrow Lamps', 'Larkin Tea', 'Sunday Fruit'];
const CARDS = ['3', '80', '95', '70', '85', '60', '40', '55'], HOUSE = ['12', '14', '7', '9', '3', '21', '18'];
// Pen paths for digits on a 0..1 square, drawn the way a hand would
const PEN: Record<string, [number, number][][]> = {
  0: [[[0.55, 0.04], [0.2, 0.2], [0.14, 0.62], [0.42, 0.97], [0.8, 0.75], [0.84, 0.3], [0.55, 0.05], [0.42, 0.1]]], 1: [[[0.3, 0.24], [0.56, 0.03], [0.52, 0.98]]], 2: [[[0.16, 0.26], [0.45, 0.02], [0.8, 0.22], [0.6, 0.58], [0.12, 0.95], [0.5, 0.9], [0.92, 0.97]]],
  3: [[[0.18, 0.12], [0.55, 0.02], [0.8, 0.22], [0.42, 0.46], [0.84, 0.66], [0.6, 0.97], [0.12, 0.88]]], 4: [[[0.62, 0.02], [0.1, 0.62], [0.92, 0.6]], [[0.66, 0.34], [0.6, 1.0]]], 5: [[[0.82, 0.05], [0.28, 0.06], [0.2, 0.44], [0.6, 0.4], [0.84, 0.68], [0.55, 0.97], [0.12, 0.88]]],
  6: [[[0.74, 0.04], [0.3, 0.34], [0.16, 0.74], [0.48, 0.98], [0.8, 0.74], [0.52, 0.5], [0.2, 0.68]]], 7: [[[0.12, 0.08], [0.88, 0.05], [0.42, 0.98]], [[0.28, 0.52], [0.72, 0.48]]], 8: [[[0.76, 0.16], [0.42, 0.02], [0.22, 0.24], [0.74, 0.62], [0.6, 0.96], [0.2, 0.86], [0.26, 0.58], [0.76, 0.22]]], 9: [[[0.8, 0.26], [0.45, 0.04], [0.18, 0.3], [0.46, 0.52], [0.8, 0.28], [0.72, 0.7], [0.46, 0.99]]],
};
function chalk(x: CanvasRenderingContext2D, text: string, cx: number, cy: number, w: number, h: number, r: Rng) {
  const dw = Math.min(w / text.length, h * 0.66), paths: [number, number][][] = [];
  [...text].forEach((ch, i) => PEN[ch].forEach((s) => { const jx = r.jit(4), jy = r.jit(6), k = r.range(0.9, 1.08), sl = r.jit(0.12); paths.push(s.map(([a, b]) => [cx + (i - text.length / 2) * dw * 1.08 + a * dw * 0.92 * k + jx + (0.5 - b) * h * sl, cy + (b - 0.5) * h * k + jy])); }));
  // A quick underline
  paths.push([[cx - w * 0.36, cy + h * 0.66 + r.jit(3)], [cx, cy + h * 0.62], [cx + w * 0.34, cy + h * 0.68 + r.jit(4)]]);
  const dots = (off: number, a: number, wide: number, dens: number) => {
    for (const p of paths) for (let i = 0; i < p.length - 1; i++) {
      const g = (k: number) => p[Math.max(0, Math.min(p.length - 1, k))], [A, B, C, D] = [g(i - 1), g(i), g(i + 1), g(i + 2)], n = Math.ceil(Math.hypot(C[0] - B[0], C[1] - B[1]) * dens), press = r.range(0.7, 1.15);
      for (let k = 0; k < n; k++) {
        const t = k / n, f = (j: 0 | 1) => 0.5 * (2 * B[j] + (C[j] - A[j]) * t + (2 * A[j] - 5 * B[j] + 4 * C[j] - D[j]) * t * t + (3 * B[j] - A[j] - 3 * C[j] + D[j]) * t * t * t), q = r.jit(1);
        x.globalAlpha = a * press * r.range(0.15, 1) * (1 - 0.6 * q * q); const s = r.range(0.4, 1.3);
        x.fillRect(f(0) + q * wide + off, f(1) + r.jit(wide) + off * 0.5, s, s);
      }
    }
  };
  x.fillStyle = '#fff';
  // Smudge from a sleeve, then the stroke gone over twice
  for (let i = 0; i < 1500; i++) { x.globalAlpha = r() * 0.05; x.fillRect(cx + r.jit(w * 0.55) * r(), cy + r.jit(h * 0.6), r.range(3, 16), r.range(1, 3)); }
  dots(4, 0.05, 6, 3); dots(0, 0.42, 2.3, 16); dots(0.8, 0.4, 1.3, 10);
  x.globalAlpha = 1;
}

export async function signAtlas() {
  await Promise.all(['600 80px "Brygada 1918"', 'italic 400 80px "Brygada 1918"'].map((f) => document.fonts.load(f)));
  const c = document.createElement('canvas');
  c.width = 2048; c.height = 2560;
  const x = c.getContext('2d')!;
  x.scale(2, 2);
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  NAMES.forEach((n, i) => {
    let s = 100;
    x.font = `600 ${s}px "Brygada 1918"`;
    s = Math.min(100, (s * 960) / x.measureText(n).width);
    x.font = `${i % 3 === 1 ? 'italic 400' : '600'} ${s}px "Brygada 1918"`;
    x.fillText(n, 512, i * 128 + 68, 980);
  });
  const r = rng(404);
  CARDS.forEach((n, i) => { x.save(); x.beginPath(); x.rect(i * 128 + 2, 1026, 124, 124); x.clip(); chalk(x, n, i * 128 + 64, 1024 + 56, 106, 80, r); x.restore(); });
  // Scale dial
  x.save(); x.translate(64, 1216); x.strokeStyle = '#fff'; x.lineCap = 'butt';
  for (let k = 0; k <= 50; k++) { const a = -2.36 + (k / 50) * 4.71, L = k % 10 ? (k % 5 ? 5 : 8) : 11; x.lineWidth = k % 10 ? 1.1 : 2.4; x.beginPath(); x.moveTo(Math.sin(a) * 59, -Math.cos(a) * 59); x.lineTo(Math.sin(a) * (59 - L), -Math.cos(a) * (59 - L)); x.stroke(); }
  x.font = '600 17px "Brygada 1918"'; for (let k = 0; k <= 5; k++) { const a = -2.36 + (k / 5) * 4.71; x.fillText(String(k), Math.sin(a) * 38, -Math.cos(a) * 38 + 1); }
  x.restore();
  HOUSE.forEach((n, i) => { x.font = '600 84px "Brygada 1918"'; x.fillText(n, (i + 1) * 128 + 64, 1152 + 68, 104); });
  const t = new THREE.CanvasTexture(c);
  t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4;
  return t;
}
