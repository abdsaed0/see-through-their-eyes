// Dev helper: exact film frames. node tools/film.mjs outPrefix "query" WxH t1,t2,...
import { chromium } from 'playwright-core';
const [, , out, query = '', size = '1280x720', times = '3,10,17,25,32,38,46,54'] = process.argv;
const [w, h] = size.split('x').map(Number);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--enable-unsafe-webgpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: w, height: h } }), seen = new Set();
p.on('console', (m) => { const t = m.text().slice(0, 700); if (['error', 'warning'].includes(m.type()) && !seen.has(t) && seen.size < 10) { seen.add(t); console.log(`[${m.type()}]`, t); } });
p.on('pageerror', (e) => { console.log('[pageerror]', e.message); });
await p.goto(`http://localhost:5199/?t=0&${query.includes('level') ? '' : 'level=0&'}${query}`);
await p.waitForFunction('window.__ready||window.__err', null, { timeout: 60000 }).catch(() => console.log('timeout'));
if (await p.evaluate('window.__err||""')) { console.log(await p.evaluate('window.__err')); process.exit(1); }
console.log(JSON.stringify(await p.evaluate('window.__info')));
await p.waitForTimeout(1500);
for (const t of times.split(',')) { await p.evaluate((t) => window.__film.at(t), Number(t)); await p.waitForTimeout(120); await p.screenshot({ path: `${out}${t.padStart(2, '0')}.png` }); }
await b.close();
