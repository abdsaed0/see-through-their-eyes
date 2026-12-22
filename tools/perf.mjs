// Dev helper: whole-frame cost at each quality level. node tools/perf.mjs "query" WxH levels times
import { chromium } from 'playwright-core';
const [, , query = '', size = '1920x1080', levels = '0,2,4,6', times = '2,18,24,38,56'] = process.argv;
const [w, h] = size.split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--enable-unsafe-webgpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: w, height: h } });
p.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 400)); });
await p.goto(`http://localhost:5199/?t=0&${query}`);
await p.waitForFunction('window.__ready||window.__err', null, { timeout: 60000 });
console.log(await p.evaluate(`window.__err || (__info.backend + ' load ' + __info.ms)`));
for (const l of levels.split(',').map(Number)) console.log('level', l, JSON.stringify(await p.evaluate(async ([l, ts]) => {
  const { setLevel, render, idle, post } = window.__r, out = {};
  setLevel(l); out.px = [post.rt.width, post.rt.height].join('x');
  for (const t of ts) { render(t); render(t); await idle(); const a = performance.now(); for (let i = 0; i < 10; i++) render(t + i * 0.016); const c = performance.now(); await idle(); out[t] = +((performance.now() - a) / 10).toFixed(1); out.cpu = +((c - a) / 10).toFixed(1); }
  return out;
}, [l, times.split(',').map(Number)])));
await b.close();
