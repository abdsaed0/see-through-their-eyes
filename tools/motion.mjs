// Dev helper: plays the film like a viewer and grabs frames. node tools/motion.mjs outPrefix "query" WxH from fps count
import { chromium } from 'playwright-core';
const [, , out, query = '', size = '1280x720', from = '0', fps = '30', count = '9', each = '4'] = process.argv;
const [w, h] = size.split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--enable-unsafe-webgpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: w, height: h } });
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 500)); });
p.on('pageerror', (e) => console.log(e.message));
await p.goto(`http://localhost:5199/?t=0&${query}`);
await p.waitForFunction('window.__ready||window.__err', null, { timeout: 60000 });
await p.waitForTimeout(1500);
let n = 0;
for (let i = 0; i < Number(count); i++) {
  await p.evaluate(([a, k, d]) => { const R = window.__r; for (let j = 0; j < k; j++) R.render(a + j * d); }, [Number(from) + (i * Number(each)) / Number(fps), Number(each), 1 / Number(fps)]);
  await p.waitForTimeout(40);
  await p.screenshot({ path: `${out}${String(n++).padStart(2, '0')}.png` });
}
await b.close();
