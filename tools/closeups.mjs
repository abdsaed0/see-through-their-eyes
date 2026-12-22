// Dev helper: node tools/closeups.mjs outDir [names] ; fixed close-up cameras in street coordinates (x, height above ground, distance)
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const [, , out = 'screenshots/closeups', pick = '', query = ''] = process.argv;
const V = {
  apples: [[-0.55, 1.35, 18.6], [-1.35, 0.78, 19.15], 30, 17],
  tag: [[-0.72, 1.12, 19.0], [-1.18, 0.92, 19.35], 24, 17],
  oranges: [[-1.0, 1.35, 17.75], [-1.95, 0.85, 18.35], 30, 17],
  stall: [[0.4, 1.6, 16.6], [-1.5, 1.0, 19.6], 40, 17],
  door: [[-0.6, 1.4, 53.0], [-2.5, 1.15, 53.9], 44, 40],
  handle: [[-1.7, 1.15, 53.4], [-2.55, 1.02, 53.95], 24, 40],
  window: [[-1.1, 1.75, 11.2], [-2.6, 1.75, 12.2], 40, 10],
  paving: [[0.2, 1.0, 14.6], [0.1, 0, 16.4], 40, 14],
  seller: [[-0.5, 1.6, 18.1], [-2.5, 1.25, 20.0], 34, 17], sellerfilm: [[-0.05, 1.6, 17.4], [-1.5, 0.98, 19.5], 34, 17],
  run: [[0.1, 0.8, 27.6], [-1.1, 0.35, 29.5], 30, 25.0], child: [[0.2, 1.3, 26.6], [-1.0, 0.65, 29.6], 26, 23.6],
  wave: [[0.1, 1.55, 52.4], [-1.72, 1.0, 55.2], 36, 47],
  grandmother: [[-1.0, 1.42, 54.2], [-1.72, 1.32, 55.2], 32, 57],
  endclose: [[-1.02, 1.5, 54.28], [-1.70, 1.4, 55.2], 32, 57], endmid: [[-0.57, 1.55, 53.69], [-1.62, 1.3, 55.2], 32, 57], endwide: [[0.22, 1.58, 52.65], [-1.55, 1.12, 55.2], 32, 57], walkfeet: [[0.6, 1.6, 40], [1.9, 0.5, 52.5], 14, 32], contact: [[0.6, 1.5, 24.6], [2.2, 0.15, 28.2], 40, 25],
  scale: [[-0.6, 1.62, 18.0], [-1.5, 1.6, 18.45], 24, 17], bake: [[0.9, 1.55, 6.0], [2.5, 0.95, 7.6], 40, 6],
  hoodR: [[-1.75, 1.45, 54.4], [-1.72, 1.4, 55.2], 26, 58], hoodL: [[-0.95, 1.45, 55.0], [-1.72, 1.4, 55.2], 26, 58],
  hand: [[-1.2, 1.4, 53.9], [-1.95, 1.4, 54.9], 24, 47],
  walkers: [[0.3, 1.6, 27], [0.6, 1.2, 60], 16, 25],
  wide: [[0.35, 1.6, 1.2], [0.0, 1.5, 40], 38, 3],
};
const names = pick ? pick.split(',') : Object.keys(V);
fs.mkdirSync(out, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--enable-unsafe-webgpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: 1280, height: 800 } });

p.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 600)); });
p.on('pageerror', (e) => console.log(e.message));
await p.goto(`http://localhost:5199/?t=0&level=0&${query}`);
await p.waitForFunction('window.__ready||window.__err', null, { timeout: 80000 });
console.log(await p.evaluate(`window.__err || ('load ' + __info.ms)`));
await p.waitForTimeout(1600);
for (const n of names) { const v = V[n]; await p.evaluate(([a, t, f, tm]) => { const g = window.__film.ground, q = (c) => [c[0], g(c[2]) + c[1], -c[2]]; window.__look(q(a), q(t), tm, f); window.__look(q(a), q(t), tm, f); }, v); await p.waitForTimeout(200); await p.screenshot({ path: `${out}/${n}.png` }); }
await b.close();
