// node tools/people/clips.mjs kick|kick2|seller|walkers|wave|wave2 [step] [from] [to] ; films one performance frame by frame in the real street, 30 fps
import { chromium } from 'playwright-core'; import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const [, , name, step = 1, from, to] = process.argv, OUT = 'screenshots/people', dir = `.tmp/clip_${name}`; fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true }); fs.mkdirSync(OUT, { recursive: true });
// Camera: eye and target as [x, metres above ground, distance]; a second pair makes a slow move
const C = {
  kick: { t: [20.2, 27.6], a: [[0.9, 1.25, 25.4], [-0.75, 0.55, 29.6]], b: [[1.0, 1.25, 25.6], [1.6, 0.5, 29.7]], ease: [22.0, 25.6], fov: 36 },
  kick2: { t: [20.2, 29.6], a: [[1.25, 1.2, 25.3], [-0.75, 0.55, 29.6]], b: [[-0.1, 1.2, 27.2], [1.35, 0.42, 31.0]], ease: [21.9, 25.4], fov: 38 },
  seller: { t: [13.6, 23.6], a: [[-0.8, 1.62, 18.75], [-2.4, 1.33, 19.98]], b: [[-0.95, 1.6, 18.85], [-2.42, 1.35, 19.98]], ease: [15, 21], fov: 38 },
  walkers: { t: [21.5, 33.5], a: [[0.75, 1.3, 34.4], [0.35, 1.0, 43]], b: [[0.8, 1.35, 35.6], [1.25, 1.0, 45]], ease: [25.5, 31], fov: 30 },
  wave: { t: [36.8, 58.8], a: [[-0.05, 1.42, 52.7], [-1.86, 1.0, 55.2]], b: [[-0.93, 1.42, 54.3], [-1.72, 1.24, 55.15]], ease: [48.5, 54.5], fov: 30 },
  wave2: { t: [36.8, 59.8], a: [[-0.05, 1.42, 52.7], [-1.86, 1.0, 55.2]], b: [[-0.93, 1.42, 54.3], [-1.72, 1.24, 55.15]], ease: [48.5, 54.5], fov: 30 },
}[name];
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--enable-unsafe-webgpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1280, height: 720 } });
p.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 600)); }); p.on('pageerror', (e) => console.log(e.message));
await p.goto(`${process.env.BASE ?? 'http://localhost:5199'}/?t=0&level=0`); await p.waitForFunction('window.__ready||window.__err', null, { timeout: 80000 }); await p.waitForTimeout(700);
const [T0, T1] = [Number(from ?? C.t[0]), Number(to ?? C.t[1])], n = Math.round(((T1 - T0) * 30) / step) + 1;
for (let i = -6; i < n; i++) {
  const t = T0 + Math.max(0, i) * step / 30, u = Math.min(1, Math.max(0, (t - C.ease[0]) / (C.ease[1] - C.ease[0]))), k = u * u * u * (u * (u * 6 - 15) + 10), mix = (x, y) => x.map((v, j) => v + (y[j] - v) * k);
  await p.evaluate(([e, l, t, f]) => { const g = window.__film.ground; window.__look([e[0], g(e[2]) + e[1], -e[2]], [l[0], g(l[2]) + l[1], -l[2]], t, f); }, [mix(C.a[0], C.b[0]), mix(C.a[1], C.b[1]), t, C.fov]);
  if (i >= 0) await p.screenshot({ path: `${dir}/${String(i).padStart(4, '0')}.jpg`, type: 'jpeg', quality: 94 });
}
await b.close();
if (+step === 1 && !from) execFileSync('ffmpeg', ['-y', '-v', 'error', '-framerate', '30', '-i', `${dir}/%04d.jpg`, '-c:v', 'libx264', '-crf', '17', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${OUT}/${name}.mp4`]);
console.log(name, n, 'frames');
