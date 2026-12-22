// Dev helper: plays the real page for a while and reports frame pacing. node tools/play.mjs "query" WxH seconds [action]
import { chromium } from 'playwright-core';
const [, , query = '', size = '1536x864', secs = '30', action = 'play'] = process.argv;
const [w, h] = size.split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--enable-unsafe-webgpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: w, height: h } });
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(`[${m.type()}]`, m.text().slice(0, 300)); });
p.on('pageerror', (e) => console.log(e.message));
await p.goto((process.env.BASE ?? 'http://localhost:5199') + `/?${query}`);
await p.waitForFunction('window.__ready||window.__err', null, { timeout: 60000 });
console.log(await p.evaluate(`window.__err || (__info.backend + ' load ' + __info.ms + ' start level ' + __info.level)`));
await p.click(`[data-go=${action}]`);
console.log(JSON.stringify(await p.evaluate((s) => new Promise((ok) => {
  const f = []; let last = performance.now(); const t0 = last;
  const tick = (n) => { f.push([n - last, window.__info.level, window.__info.clock]); last = n; if (n - t0 < s * 1000) requestAnimationFrame(tick); else {
    const out = []; for (let i = 0; i < s; i += 5) { let t = 0; const seg = f.filter(([d]) => { t += d; return t >= i * 1000 && t < (i + 5) * 1000; }), ds = seg.map((x) => x[0]).sort((a, b) => a - b); if (ds.length) out.push({ at: i, fps: +(1000 / (ds.reduce((a, b) => a + b, 0) / ds.length)).toFixed(1), p95: +ds[Math.floor(ds.length * 0.95)].toFixed(1), level: seg.at(-1)[1], clock: +seg.at(-1)[2].toFixed(1) }); }
    ok(out); } };
  requestAnimationFrame(tick);
}), Number(secs)), null, 0).replace(/},/g, '},\n'));
await b.close();
