// Dev helper: node tools/look.mjs out.png "query" WxH "px,py,pz>tx,ty,tz>fov>time>js" ...
import { chromium } from 'playwright-core';
const [, , out, query = '', size = '1280x720', ...views] = process.argv;
const [w, h] = size.split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--enable-unsafe-webgpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: w, height: h } });
const seen = new Set();
p.on('console', (m) => { const t = m.text().slice(0, 900); if (m.type() !== 'debug' && !seen.has(t) && seen.size < 12) { seen.add(t); console.log(`[${m.type()}]`, t); } });
p.on('pageerror', (e) => console.log('[pageerror]', e.message));
p.on('response', (r) => { if (r.status() >= 500) { console.log('server error', r.url()); process.exit(1); } });
await p.goto(`http://localhost:5199/?t=0&level=0&${query}`);
await p.waitForFunction('window.__ready||window.__err', null, { timeout: 50000 }).catch(() => console.log('timeout'));
console.log(JSON.stringify(await p.evaluate('window.__err||window.__info')));
if (await p.evaluate('!window.__ready')) process.exit(1);
let i = 0;
for (const v of views.length ? views : [null]) {
  if (v) await p.evaluate((v) => { const [a, t, f, tm, js] = v.split('>'); if (js) (0, eval)(js); const G = [window.__r.cast.gran.root.position.x, window.__r.cast.gran.root.position.y + 1.43, -55.2], rel = a[0] === '@';
    const A = a.replace('@', '').split(',').map(Number), B = t.split(',').map(Number);
    if (rel) { const ry = window.__r.cast.gran.root.rotation.y, c = Math.cos(ry), s = Math.sin(ry); for (const v of [A, B]) { const [x, y, z] = v; v[0] = G[0] + x * c + z * s; v[1] = G[1] + y; v[2] = G[2] - x * s + z * c; } }
    window.__look(A, B, Number(tm || 1), Number(f || 32.3));  }, v);
  await p.waitForTimeout(250);
  await p.screenshot({ path: views.length > 1 ? out.replace('.png', `${i++}.png`) : out });
}
await b.close();
