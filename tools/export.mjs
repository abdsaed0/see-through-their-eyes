// Films the walk frame by frame. BASE=http://localhost:4173 node tools/export.mjs <film|cut|cut_tall> [from] [to] [samples] ; finished frames are kept, so it can stop and go on
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import os from 'node:os';
const [name = 'film', a = '0', b = '', n = '16'] = process.argv.slice(2), BASE = process.env.BASE ?? 'http://localhost:4173', FPS = 30;
const tall = name === 'cut_tall', cut = name !== 'film', last = b === '' ? (cut ? 30 : 66) : Number(b), dir = process.env.OUT ?? `${process.env.FRAMES ?? '.tmp/frames'}/${name}`;
fs.mkdirSync(dir, { recursive: true });
const file = (i) => `${dir}/${String(i).padStart(5, '0')}.png`, todo = []; for (let i = Math.round(a * FPS); i < Math.round(last * FPS); i += Number(process.env.STEP ?? 1)) if (!fs.existsSync(file(i))) todo.push(i);
const br = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--enable-unsafe-webgpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
const p = await br.newPage({ viewport: tall ? { width: 540, height: 960 } : { width: 1280, height: 720 }, deviceScaleFactor: tall ? 2 : 1.5 });
p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.text().slice(0, 300)); }); p.on('pageerror', (e) => console.log(e.message));
await p.goto(`${BASE}/?record=1&export=1&level=0${cut ? '&cut=30' : ''}`); await p.waitForFunction('window.__take||window.__err', null, { timeout: 180000 });
const err = await p.evaluate('window.__err'); if (err) throw new Error(err);
const cdp = await p.context().newCDPSession(p), t0 = Date.now(); let done = 0;
await p.waitForTimeout(1600);
if (process.env.AT) { todo.length = 0; for (const t of process.env.AT.split(',')) todo.push(Math.round(t * FPS)); }
for (const i of todo) {
  // Leaves room for other programs, and ends after MINUTES so memory is given back
  for (let k = 0; os.freemem() < 7e8 && k < 20; k++) await new Promise((r) => setTimeout(r, 3000));
  if (os.freemem() < 7e8) { console.log('Stopped: too little memory is free'); process.exitCode = 3; break; }
  if (process.env.MINUTES && Date.now() - t0 > process.env.MINUTES * 60000) { console.log(`${name}: ${todo.length - done} frames left`); process.exitCode = 4; break; }
  await p.evaluate(([t, n]) => window.__take(t, n), [i / FPS, Number(n)]);
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true, clip: tall ? { x: 0, y: 0, width: 540, height: 960, scale: 2 } : { x: 0, y: 0, width: 1280, height: 720, scale: 1.5 } });
  fs.writeFileSync(file(i) + '.part', Buffer.from(data, 'base64')); fs.renameSync(file(i) + '.part', file(i));
  if (++done % 120 === 0 || done === todo.length) console.log(`${name} ${done}/${todo.length}  ${((Date.now() - t0) / done / 1000).toFixed(2)} s a frame`);
}
await br.close();
