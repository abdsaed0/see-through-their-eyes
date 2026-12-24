// Pictures as the live page shows them at one fixed level (level=5): a large iPhone (428x926 at 3x, WebGL 2), or with SIZE=laptop a window of 1920x830 at 150%. SIZE=laptop Q=webgl node tools/live.mjs outPrefix "query" home,film,myopia,colour,glaucoma,retina,cataract,macula
import { chromium } from 'playwright-core';
const [, , out = '.tmp/iphone/now_', query = '', parts = 'home,film,myopia,colour,glaucoma,retina,cataract,macula', times = '1,5,14.3,58'] = process.argv, on = parts.split(','), LAP = process.env.SIZE === 'laptop', Q = process.env.Q ?? (LAP ? '' : 'webgl');
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--enable-unsafe-webgpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext(LAP ? { viewport: { width: 1280, height: 553 }, deviceScaleFactor: 1.5 } : { viewport: { width: 428, height: 926 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true })).newPage();
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(`[${m.type()}]`, m.text().slice(0, 300)); }); p.on('pageerror', (e) => console.log(e.message));
await p.addInitScript(() => { const r = requestAnimationFrame.bind(window); let t = 0, was = 0; window.__frames = 0; window.requestAnimationFrame = (f) => r((n) => { if (n !== was) { was = n; t += 1000 / 60; window.__frames++; } f(t); }); });
await p.goto(`${process.env.BASE ?? 'http://localhost:5199'}/?${Q}&${query}`); await p.waitForFunction('window.__ready||window.__err', null, { timeout: 90000 });
const frames = async (n) => { const a = await p.evaluate('window.__frames'); await p.waitForFunction((x) => window.__frames > x, a + n, { timeout: 60000 }); }, shoot = (n) => p.screenshot({ path: `${out}${n}.png` });
console.log(await p.evaluate(() => { if (window.__err) return window.__err; const q = __r.post, c = document.querySelector('canvas'); return `level ${__info.level}  street ${q.rt.width}x${q.rt.height}  finished ${q.outW}x${q.outH}  canvas ${c.width}x${c.height}`; }));
if (on.includes('home')) { await frames(50); await p.waitForTimeout(1500); await shoot('first_screen'); }
const conds = on.filter((x) => !['home', 'film'].includes(x));
if (conds.length) { await p.click('.open .link'); for (const c of conds) { await p.click(`[data-c=${c}]`); await p.waitForTimeout(1000); await frames(50); await shoot(`explore_${c}`); } }
// The film walks up to each moment at 30 frames a second, as it does when it plays on a slow computer
if (on.includes('film')) for (const t of times.split(',')) { await p.evaluate(async (t) => { __film.at(Math.max(0, t - 0.8)); for (let i = 24; i >= 0; i--) { await new Promise(requestAnimationFrame); __r.render(Math.max(0, t - i / 30)); } }, +t); await shoot(`film_${t}s`); }
await b.close();
