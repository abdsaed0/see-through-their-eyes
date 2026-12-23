// Which way of drawing each browser gets, and what happens when it fails. BASE=http://localhost:4173 node tools/devices.mjs [names|full|shader|error|throw|crash|both|still ...]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const parts = process.argv.slice(2), all = !parts.length, on = (k) => all || parts.includes(k), BASE = process.env.BASE ?? 'http://localhost:5199', S = 'screenshots/devices';
fs.mkdirSync(S, { recursive: true });
const GPU = ['--enable-gpu', '--enable-unsafe-webgpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'], PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true };
let bad = 0;
const ok = (name, v, extra = '') => { if (!v) bad++; console.log(v ? 'ok   ' : 'FAIL ', name, extra); };
const open = (args = GPU, channel = 'chrome') => chromium.launch({ channel, headless: true, args });
const done = (p) => p.waitForFunction('window.__ready||window.__err', null, { timeout: 90000 });
const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/', win = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36', ios = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) ';
// Name, what the browser calls itself, fingers it can feel, address, expected way of drawing; the starred ones are also loaded to the end
const NAMES = [
  ['* iPhone Safari', `${ios}Version/26.0 Mobile/15E148 Safari/604.1`, 5, '', 'webgl2'],
  ['  iPhone Chrome', `${ios}CriOS/149.0.0.0 Mobile/15E148 Safari/604.1`, 5, '', 'webgl2'],
  ['  iPhone Firefox', `${ios}FxiOS/149.0 Mobile/15E148 Safari/605.1.15`, 5, '', 'webgl2'],
  ['  iPhone Edge', `${ios}EdgiOS/149.0.0.0 Version/18.0 Mobile/15E148 Safari/604.1`, 5, '', 'webgl2'],
  ['  iPad by name', 'Mozilla/5.0 (iPad; CPU OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1', 5, '', 'webgl2'],
  ['* iPad as a Mac', `${mac}605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15`, 5, '', 'webgl2'],
  ['  iPad Chrome as a Mac', `${mac}605.1.15 (KHTML, like Gecko) CriOS/149 Version/11.1.1 Safari/605.1.15`, 5, '', 'webgl2'],
  ['* Mac Safari', `${mac}605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15`, 0, '', 'webgl2'],
  ['  Mac Chrome', `${mac}537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36`, 0, '', 'webgpu'],
  ['  Mac Edge', `${mac}537.36 (KHTML, like Gecko) Chrome/149.0.0.0 Safari/537.36 Edg/149.0.0.0`, 0, '', 'webgpu'],
  ['* Windows Chrome', win, 0, '', 'webgpu'],
  ['  Windows Edge', `${win} Edg/149.0.0.0`, 0, '', 'webgpu'],
  ['  Windows Chrome, touch screen', win, 10, '', 'webgpu'],
  ['  iPhone with ?webgpu', `${ios}Version/26.0 Mobile/15E148 Safari/604.1`, 5, 'webgpu', 'webgpu'],
  ['  Windows with ?webgl', win, 0, 'webgl', 'webgl2'],
  ['  both asked for', win, 0, 'webgpu&webgl', 'webgl2'],
];
async function named(b, [, ua, touch], phone) {
  const c = await b.newContext({ ...(phone ? PHONE : { viewport: { width: 640, height: 360 } }), userAgent: ua }), p = await c.newPage();
  // Note the first way of drawing the page asks for
  await p.addInitScript((n) => { Object.defineProperty(navigator, 'maxTouchPoints', { get: () => n }); const g = HTMLCanvasElement.prototype.getContext, a = navigator.gpu?.requestAdapter; HTMLCanvasElement.prototype.getContext = function (k, ...r) { if (/^webgl/.test(k)) window.__asked ??= k; return g.call(this, k, ...r); }; if (a) navigator.gpu.requestAdapter = function (...r) { window.__asked ??= 'webgpu'; return a.apply(this, r); }; }, touch);
  return p;
}
if (on('names')) {
  const b = await open();
  for (const n of NAMES) { const p = await named(b, n, false); await p.goto(`${BASE}/?${n[3]}`); await p.waitForFunction('window.__asked', null, { timeout: 30000 }); const got = await p.evaluate('window.__asked'); ok(n[0].slice(2), got === n[4], got); await p.context().close(); }
  await b.close();
}
if (on('full')) {
  const b = await open();
  for (const n of NAMES.filter((n) => n[0][0] === '*')) { const p = await named(b, n, n[2] > 0); await p.goto(`${BASE}/?level=6&${n[3]}`); await done(p); const got = await p.evaluate('window.__err || __info.backend'); ok(`${n[0].slice(2)}, loaded`, got === n[4], got); await p.waitForTimeout(1600); await p.screenshot({ path: `${S}/${n[0].slice(2).replace(/ /g, '_')}.png` }); await p.context().close(); }
  await b.close();
}
// Real WebGPU failures while the page loads
const BREAK = {
  shader: () => { const P = GPUDevice.prototype, f = P.createShaderModule; let n = 0; P.createShaderModule = function (d) { return f.call(this, ++n === 30 ? { ...d, code: d.code + '\nfn broken( {' } : d); }; },
  error: () => { const P = GPUAdapter.prototype, f = P.requestDevice; P.requestDevice = async function (...a) { const d = await f.apply(this, a); setTimeout(() => d.createBuffer({ size: 16, usage: 0 }), 1200); return d; }; },
  throw: () => { GPUQueue.prototype.onSubmittedWorkDone = () => Promise.reject(new Error('forced')); },
  crash: null,
  both: () => { const P = GPUAdapter.prototype, f = P.requestDevice, g = HTMLCanvasElement.prototype.getContext; P.requestDevice = async function (...a) { const d = await f.apply(this, a); setTimeout(() => d.createBuffer({ size: 16, usage: 0 }), 1200); return d; }; HTMLCanvasElement.prototype.getContext = function (k, ...r) { return /^webgl/.test(k) ? null : g.call(this, k, ...r); }; },
};
for (const [k, js] of Object.entries(BREAK)) if (on(k)) {
  const b = await open(), c = await b.newContext({ viewport: { width: 960, height: 540 } }), p = await c.newPage(), seen = [], said = [];
  p.on('framenavigated', (f) => { if (f === p.mainFrame()) seen.push(f.url().replace(BASE, '')); }); p.on('console', (m) => { if (m.type() === 'error') said.push(m.text().replace(/\s+/g, ' ').slice(0, 110)); });
  if (js) await p.addInitScript(js);
  await p.goto(`${BASE}/?cut=30&webgpu&level=6#here`);
  if (k === 'crash') { await p.waitForTimeout(2500); await (await b.newBrowserCDPSession()).send('Browser.crashGpuProcess').catch(() => {}); }
  await p.waitForURL(/[?&]webgl/, { timeout: 25000 }).catch(() => {}); await done(p); await p.waitForTimeout(3000);
  ok(`${k}: loads twice, never more`, seen.length === 2, seen.join('  then  ')); ok(`${k}: keeps the rest of the address`, seen.at(-1) === '/?cut=30&level=6&webgl#here');
  if (k === 'both') ok('both: ends on the still', await p.evaluate(() => !!document.querySelector('.still')), String(await p.evaluate('window.__err')).split('\n')[0]); else ok(`${k}: the film is ready with WebGL 2`, (await p.evaluate('window.__ready && __info.backend')) === 'webgl2');
  console.log('      first error:', said[0] ?? 'none'); await p.screenshot({ path: `${S}/net_${k}.png` }); await b.close();
}
// No WebGPU and no WebGL at all
if (on('still')) {
  const b = await open(['--disable-3d-apis', '--disable-gpu', '--disable-software-rasterizer']);
  for (const [k, opt] of [['laptop', { viewport: { width: 1536, height: 864 } }], ['phone', PHONE], ['phone_side', { ...PHONE, viewport: { width: 844, height: 390 } }]]) {
    const p = await (await b.newContext(opt)).newPage(); let loads = 0; p.on('framenavigated', () => { loads++; }); await p.goto(BASE); await done(p); await p.waitForTimeout(900);
    const r = await p.evaluate(() => { const im = document.querySelector('.still img'), seen = (e) => { const c = e && getComputedStyle(e), q = e?.getBoundingClientRect(); return !!e && c.visibility !== 'hidden' && c.display !== 'none' && +c.opacity > 0.05 && q.width > 0; }; return { still: !!im?.naturalWidth && seen(im), words: document.querySelector('.sorry')?.textContent ?? '', buttons: [...document.querySelectorAll('button')].filter((e) => seen(e) && seen(e.closest('.layer,.tools,dialog'))).map((e) => e.textContent), over: document.documentElement.scrollWidth > innerWidth || document.querySelector('.open h1').getBoundingClientRect().top < 0 }; });
    ok(`no 3D, ${k}: a still`, r.still); ok(`no 3D, ${k}: a message`, r.words.length > 20, r.words); ok(`no 3D, ${k}: no buttons`, !r.buttons.length, r.buttons.join()); ok(`no 3D, ${k}: everything fits`, !r.over); ok(`no 3D, ${k}: loads once`, loads === 1, String(loads)); await p.screenshot({ path: `${S}/still_${k}.png` }); await p.context().close();
  }
  await b.close();
}
// Phones of different speed: frame times are pretended, the page's own choice of level is real. "keeps" is what ?info=1 should end on
const PACE = { fast: ['16.7', [0, 1]], middling: ['l <= 2 ? 26 : 16.7', [3]], weak: ['l <= 5 ? 34 : 16.7', [6]], saving_power: ['33.4', [0, 1], 33.4], saving_power_later: ['33.4', [4, 5]] };
for (const [k, [ms, want, empty = 16.7]] of Object.entries(PACE)) if (on('pace') || on(k)) {
  const b = await open(), p = await (await b.newContext({ ...PHONE, viewport: { width: 200, height: 434 } })).newPage();
  await p.addInitScript(([ms, empty]) => { const r = requestAnimationFrame.bind(window), f = new Function('l', `return ${ms}`); let t = 0, was = 0; window.__n = 0; window.requestAnimationFrame = (g) => r((n) => { if (n !== was) { was = n; t += window.__ready ? f(window.__info.level) : empty; window.__n++; } g(t); }); }, [ms, empty]);
  await p.goto(`${BASE}/?webgl&info=1`); await done(p); const first = await p.evaluate('__info.level'), seen = [first];
  for (let i = 0; i < 60 && (await p.evaluate('window.__n')) < 1300; i++) { await p.waitForTimeout(400); const l = await p.evaluate('__info.level'); if (l !== seen.at(-1)) seen.push(l); }
  const end = await p.evaluate('__info.level'), text = await p.textContent('.info'); ok(`${k} phone settles`, want.includes(end) && (k !== 'saving_power_later' || end === first), `levels ${seen.join(' > ')}   label: ${text}`); await b.close();
}
console.log(bad ? `${bad} failed` : 'all passed');
