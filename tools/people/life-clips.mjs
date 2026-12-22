// node tools/people/life-clips.mjs film from to | seller|boy|door|sea|woman ; frames of the preview clips, 30 fps
import { chromium } from 'playwright-core'; import fs from 'node:fs';
const [, , name, from, to] = process.argv, CAM = {
  seller: { t: [8.5, 21.5], a: [[-0.55, 1.62, 18.55], [-2.38, 1.2, 19.95]], fov: 31 },
  boy: { t: [7, 29.5], k: [[7, [1.3, 1.2, 24.0], [-1.1, 0.8, 27.1]], [17, [1.3, 1.2, 24.0], [-0.95, 0.75, 27.4]], [21.4, [1.35, 1.2, 24.4], [-0.75, 0.65, 28.2]], [24.4, [0.4, 1.25, 27.4], [1.15, 0.6, 31.3]], [29.5, [0.3, 1.3, 34.4], [0.8, 0.65, 40]]], fov: 27 },
  kick: { t: [20.3, 23.5], k: [[20.3, [1.95, 0.85, 26.7], [-0.75, 0.52, 28.35]], [22.0, [1.95, 0.85, 26.7], [-0.6, 0.5, 28.5]], [23.5, [2.1, 0.9, 27.6], [0.45, 0.48, 30.2]]], fov: 34 },
  door: { t: [22, 36.2], k: [[22, [-0.3, 1.6, 38.5], [1.5, 1.05, 46]], [26, [-0.3, 1.6, 38.5], [1.75, 1.05, 43]], [28.2, [0.15, 1.6, 39.2], [2.45, 1.25, 41.8]], [31.8, [0.55, 1.62, 39.75], [2.6, 1.3, 41.8]], [34, [0.0, 1.6, 39.0], [2.5, 1.15, 41.8]], [36.2, [0.0, 1.6, 39.0], [2.5, 1.15, 41.8]]], fov: 34 },
  sea: { t: [19, 33.4], k: [[19, [3.1, 1.45, 59.6], [1.1, 0.95, 62.3]], [23.4, [3.1, 1.45, 59.6], [1.1, 0.9, 62.2]], [25.4, [2.75, 1.45, 60.1], [1.1, 0.5, 62.0]], [27.3, [2.75, 1.45, 60.1], [1.1, 0.5, 62.0]], [29, [3.1, 1.45, 59.4], [1.15, 0.9, 62.1]], [33.4, [3.4, 1.45, 57.0], [3.6, 0.95, 60.6]]], fov: 34 },
  woman: { t: [21.5, 29.4], k: [[21.5, [0.5, 1.4, 38.0], [-0.1, 0.95, 45.5]], [26, [0.5, 1.4, 35.8], [-0.45, 1.0, 41]], [29.4, [0.45, 1.4, 34.3], [-0.72, 1.05, 37.4]]], fov: 30 },
}[name], T0 = +(from ?? CAM.t[0]), T1 = +(to ?? CAM.t[1]), dir = `${process.env.DIR ?? '.tmp/life'}/${name}`; fs.mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--enable-unsafe-webgpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: process.env.TALL ? { width: 720, height: 1280 } : { width: +(process.env.W ?? 1280), height: (+(process.env.W ?? 1280) * 9) / 16 } });
p.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 300)); }); p.on('pageerror', (e) => console.log(e.message));
await p.goto(`${process.env.BASE ?? 'http://localhost:5199'}/?t=0&level=0${process.env.Q ?? ""}`); await p.waitForFunction('window.__ready||window.__err', null, { timeout: 80000 }); await p.waitForTimeout(600);
const s0 = Date.now(), lim = (Number(process.env.MINUTES) || 9) * 60000, ease = (u) => u * u * (3 - 2 * u); let made = 0;
for (let i = Math.round(T0 * 30); i <= Math.round(T1 * 30); i++) {
  const f = `${dir}/${String(i).padStart(5, '0')}.jpg`, t = i / 30; if (fs.existsSync(f)) continue; if (Date.now() - s0 > lim) { console.log('stopped at', i); break; }
  if (name === 'film') await p.evaluate((t) => window.__film.at(t), t); else { const K = CAM.k ?? [[T0, ...CAM.a], [T1, ...CAM.a]]; let j = 0; while (j < K.length - 2 && t > K[j + 1][0]) j++; const u = ease(Math.min(1, Math.max(0, (t - K[j][0]) / (K[j + 1][0] - K[j][0])))), mix = (n) => K[j][n].map((v, q) => v + (K[j + 1][n][q] - v) * u); const draw = () => p.evaluate(([e, l, t, f]) => { const g = window.__film.ground; window.__look([e[0], g(e[2]) + e[1], -e[2]], [l[0], g(l[2]) + l[1], -l[2]], t, f); }, [mix(1), mix(2), t, CAM.fov]); if (!made) for (let q = 0; q < 6; q++) await draw(); await draw(); }
  await p.screenshot({ path: f, type: 'jpeg', quality: 93 }); made++;
}
await b.close(); console.log(name, made, 'frames', ((Date.now() - s0) / 1000).toFixed(0), 's');
