// Which way of drawing each browser gets, and what happens when it fails. BASE=http://localhost:4173 node tools/devices.mjs [names|full|shader|error|throw|crash|both|still|sound|lines|specks|pace|lost|down|again|closed|reload ...]
import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { counter } from './memory.mjs';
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
// The sound: Silent mode on iPhones, a call, a locked screen, Mute, and silence before the tap. The level is measured just before the speaker, the place from the browser's own start calls
if (on('sound')) {
  const b = await open([...GPU, '--autoplay-policy=user-gesture-required']);
  const start = async (ua, session, phone = true) => {
    const p = await named(b, ['', ua, 5], phone); p.on('pageerror', (e) => ok('no page error', false, e.message));
    await p.addInitScript((session) => {
      window.__log = []; let type = 'auto'; if (session) Object.defineProperty(navigator, 'audioSession', { value: { get type() { return type; }, set type(v) { type = v; __log.push('session ' + v); } } });
      const N = AudioNode.prototype, link = N.connect, S = AudioBufferSourceNode.prototype, go = S.start, A = AudioContext;
      window.AudioContext = class extends A { constructor(...a) { super(...a); __log.push('sound opened'); window.__ctx = this; this.block = false; } resume() { return this.block ? Promise.reject(new DOMException('in a call', 'InvalidStateError')) : super.resume(); } };
      N.connect = function (to, ...r) { if (window.__ctx && to === __ctx.destination) { window.__ear = __ctx.createAnalyser(); __ear.fftSize = 8192; link.call(this, __ear); } return link.call(this, to, ...r); };
      S.start = function (when = 0, at = 0) { if (window.__ctx && this.context === __ctx) { window.__src = { when, at }; __log.push('plays'); } return go.call(this, when, at); };
      window.__loud = () => { if (!window.__ear) return 0; const v = new Float32Array(8192); __ear.getFloatTimeDomainData(v); return Math.hypot(...v.filter((_, i) => i % 8 === 0)); };
      // How far the sound is ahead of the picture, in seconds
      window.__off = () => __src.at + (__ctx.currentTime - __src.when) - __info.clock;
    }, session);
    await p.goto(`${BASE}/?level=7`); await done(p); await p.waitForTimeout(1500); return p;
  };
  const loud = async (p) => { let m = 0; for (let i = 0; i < 6; i++) { m = Math.max(m, await p.evaluate('__loud()')); await p.waitForTimeout(120); } return m; }, clock = (p) => p.evaluate('__info.clock'), off = (p) => p.evaluate('__off()'), near = (v) => Math.abs(v) < 0.2;
  const phone = `${ios}Version/26.0 Mobile/15E148 Safari/604.1`, note = (p) => p.evaluate(() => { const e = document.querySelector('.note'); return e ? +getComputedStyle(e).opacity : 0; });
  let p = await start(phone, true);
  ok('nothing plays or opens before the tap', (await p.evaluate('__log.length')) === 0); await p.click('.play'); await p.waitForFunction('__info.mode === "film"'); await p.waitForTimeout(2500);
  const log = await p.evaluate('__log'); ok('Silent mode: the page says it plays a film before any sound opens', log[0] === 'session playback' && log.indexOf('sound opened') > 0, log.join(', ')); ok('the sound starts once, from its beginning', log.filter((x) => x === 'plays').length === 1); ok('no note where the phone can be told', (await note(p)) === 0);
  ok('the film is heard', (await loud(p)) > 0.01); ok('sound and picture together', near(await off(p)), (await off(p)).toFixed(2));
  // A call while the picture stays on the screen: the sound may not start again until it ends
  let was = await clock(p); await p.evaluate(() => { __ctx.block = true; return __ctx.suspend(); }); await p.waitForTimeout(3000); const during = await clock(p); await p.evaluate(() => { __ctx.block = false; }); await p.waitForTimeout(1800);
  ok('after a call the sound comes back by itself', (await p.evaluate('__ctx.state')) === 'running' && (await loud(p)) > 0.01); ok('after a call: together again', near(await off(p)), (await off(p)).toFixed(2)); ok('after a call: the picture never went back', during > was + 1.5 && (await clock(p)) > during, `${was.toFixed(1)} > ${during.toFixed(1)} > ${(await clock(p)).toFixed(1)}`);
  // The clock of the sound stands still although the phone says it plays
  await p.evaluate(() => { const stuck = __ctx.currentTime, own = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, 'currentTime').get, rest = __ctx.suspend; Object.defineProperty(__ctx, 'currentTime', { configurable: true, get: () => stuck }); __ctx.suspend = function () { delete __ctx.currentTime; delete __ctx.suspend; void own; return rest.call(this); }; }); was = await clock(p); await p.waitForTimeout(2500);
  ok('a sound that got stuck is started again', !(await p.evaluate(() => Object.hasOwn(__ctx, 'currentTime'))) && (await loud(p)) > 0.01 && near(await off(p)) && (await clock(p)) > was + 1.5, (await off(p)).toFixed(2));
  // Locked screen or another app: the page is hidden, and the sound is allowed again a little late
  const hide = (v) => p.evaluate((v) => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => v }); document.dispatchEvent(new Event('visibilitychange')); }, v);
  await hide(true); await p.waitForTimeout(400); was = await clock(p); const quiet = await p.evaluate('__ctx.state'); await p.waitForTimeout(1500); const still = await clock(p); await p.evaluate(() => { __ctx.block = true; }); await hide(false); await p.waitForTimeout(900); await p.evaluate(() => { __ctx.block = false; }); await p.waitForTimeout(1800);
  ok('locked: sound and picture both wait', quiet === 'suspended' && still - was < 0.1, quiet); ok('unlocked: heard again and together', (await loud(p)) > 0.01 && near(await off(p)), (await off(p)).toFixed(2));
  await p.click('[data-go=mute]'); await p.waitForTimeout(900); ok('Mute is silent', (await loud(p)) < 0.001); await p.evaluate(() => { __ctx.block = true; return __ctx.suspend(); }); await p.waitForTimeout(1200); await p.evaluate(() => { __ctx.block = false; }); await p.waitForTimeout(1800); ok('still muted after a call', (await loud(p)) < 0.001); await p.click('[data-go=mute]'); await p.waitForTimeout(900); ok('Sound on is heard, together', (await loud(p)) > 0.01 && near(await off(p)), (await off(p)).toFixed(2));
  await p.click('[data-go=skip]'); await p.waitForTimeout(1800); await p.mouse.click(5, 300); await p.waitForTimeout(500); ok('silent after Exit', (await loud(p)) < 0.001); await p.context().close();
  p = await start(phone, false); await p.click('.play'); await p.waitForFunction('__info.mode === "film"'); await p.waitForTimeout(1800);
  const fits = await p.evaluate(() => { const n = document.querySelector('.note')?.getBoundingClientRect(), t = document.querySelector('.tools').getBoundingClientRect(); return !!n && n.left > 0 && n.right < innerWidth && n.top >= t.bottom; }); ok('an older iPhone shows the Silent mode note', (await note(p)) > 0.9 && fits, await p.evaluate(() => document.querySelector('.note')?.textContent ?? 'none')); await p.screenshot({ path: `${S}/silent_note.png` }); await p.waitForTimeout(6000); ok('the note goes away', (await note(p)) === 0); await p.context().close();
  p = await start(win, false, false); await p.click('.play'); await p.waitForFunction('__info.mode === "film"'); await p.waitForTimeout(1500); ok('no note on a computer', (await note(p)) === 0); ok('heard on a computer', (await loud(p)) > 0.01 && near(await off(p)), (await off(p)).toFixed(2)); await b.close();
}
// The street is copied in rectangles behind the moving things. Drawn in software, where neighbouring pixels leak into each other, those rectangles may leave no line: the picture must match one with a single rectangle over the whole screen
if (on('lines')) {
  const b = await open(['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']), p = await (await b.newContext({ viewport: { width: 960, height: 415 } })).newPage(); p.setDefaultTimeout(400000);
  await p.goto(`${BASE}/?webgl&level=6&t=0`); await p.waitForFunction('window.__ready||window.__err', null, { timeout: 400000 });
  const r = await p.evaluate(() => {
    const { post, drawScene, finish, none } = __r, c = document.querySelector('canvas'), x = Object.assign(document.createElement('canvas'), { width: c.width, height: c.height }).getContext('2d', { willReadFrequently: true });
    post.forget(); for (const t of [4.93, 4.97, 5]) { drawScene(t, t); finish(t, t, none, 0, 0); }
    const shot = () => { post.fresh = false; finish(5, 5, none, 0, 0); x.drawImage(c, 0, 0); return x.getImageData(0, 0, c.width, c.height).data; }, a = shot(), n = post.back.geometry.instanceCount, own = post.box;
    post.box = function (...v) { own.apply(this, v); this.boxes[0].set(-0.01, -0.01, 1.01, 1.01); this.back.geometry.instanceCount = 1; }; const z = shot(); delete post.box;
    let bad = 0; for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - z[i]) > 40) bad++; return { n, bad };
  });
  ok('no lines around moving things, drawn in software', r.n > 1 && r.bad === 0, `${r.n} rectangles, ${r.bad} wrong values`); await b.close();
}
// Single bright dots on the walking woman, and light and dark dots where her shadow ends. A speck is a pixel far brighter, or far darker, than nearly all of its neighbours
if (on('specks')) {
  const b = await open(), p = await (await b.newContext({ ...PHONE, viewport: { width: 428, height: 781 }, deviceScaleFactor: 3 })).newPage(); await p.goto(`${BASE}/?webgl&level=6&t=0`); await done(p);
  const r = await p.evaluate(async () => {
    const T = 29.7, c = document.querySelector('canvas'), v = __r.cam.position.clone(), W = c.width, H = c.height; __film.at(T - 0.5); for (let i = 20; i >= 0; i--) { await new Promise(requestAnimationFrame); __r.render(T - i / 40); }
    const x = Object.assign(document.createElement('canvas'), { width: W, height: H }).getContext('2d', { willReadFrequently: true }); x.drawImage(c, 0, 0);
    const at = v.setFromMatrixPosition(__r.cast.all[4].by.hips.matrixWorld).project(__r.cam), X = (at.x / 2 + 0.5) * W, Y = (0.5 - at.y / 2) * H, count = (x0, y0, w, h) => { const d = x.getImageData(Math.round(x0), Math.round(y0), w, h).data, l = (i, j) => { const k = (j * w + i) * 4; return d[k] * 0.3 + d[k + 1] * 0.6 + d[k + 2] * 0.1; }; let n = 0; for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { const near = []; for (let a = -1; a < 2; a++) for (let e = -1; e < 2; e++) if (a || e) near.push(l(i + a, j + e)); near.sort((p, q) => p - q); if (l(i, j) > near[5] + 32 || l(i, j) < near[2] - 32) n++; } return n; };
    return { clothes: count(X - 35, Y - 150, 75, 135), shoes: count(X - 5, Y + 165, 45, 50), shadow: count(X - 150, Y + 235, 110, 40) };
  });
  ok('no specks on the walking woman or at the end of her shadow', r.clothes < 12 && r.shoes < 3 && r.shadow < 6, JSON.stringify(r)); await b.close();
}
// Devices of different speed. The time a frame takes is pretended (milliseconds for levels 0 to 7), the page's own choice of level and pace is real
const IPHONE = [44, 40, 35, 31, 27, 22, 20, 18], SLOW = [120, 105, 90, 80, 70, 48, 45, 42];
const PACE = {
  fast: { cost: Array(8).fill(7), level: [0, 1], fps: 60 },
  iphone: { cost: IPHONE, level: [1, 2, 3], fps: 30 },
  slow: { cost: SLOW, level: [5, 6, 7], fps: 20 },
  saving_power: { cost: IPHONE, empty: 33.4, level: [1, 2, 3], fps: 30 },
  slow_moment: { cost: Array(8).fill(9), busy: [6, 11], level: [0, 1, 2], fps: 60, dips: true },
  new_condition: { cost: Array(8).fill(9), change: true, level: [0, 1, 2], fps: 60 },
  film_floor: { cost: Array(8).fill(130), film: true, level: [7] },
};
for (const [k, c] of Object.entries(PACE)) if (on('pace') || on(k)) for (const [who, opt, size] of [['phone', { ...PHONE, viewport: { width: 200, height: 434 } }, 400], ['computer', { viewport: { width: 480, height: 208 }, deviceScaleFactor: 1.5 }, 720]]) {
  const b = await open([...GPU, '--disable-frame-rate-limit', '--disable-gpu-vsync']), p = await (await b.newContext(opt)).newPage(), empty = c.empty ?? 16.7;
  await p.addInitScript(([cost, empty, busy]) => {
    const r = requestAnimationFrame.bind(window); let t = 0, was = 0, drawn = 0, seen = 0; window.__log = []; window.__drawn = 0;
    window.requestAnimationFrame = (g) => r((n) => {
      if (n !== was) { was = n; let ms = empty; if (window.__ready) { if (!__r.own) { const own = (__r.own = __r.post.render).bind(__r.post); __r.post.render = (...a) => { window.__drawn++; return own(...a); }; window.__t0 = t; }
        if (__drawn !== seen) { seen = __drawn; const s = (t - __t0) / 1000, w = window.__hitch-- > 0 ? 90 : cost[__info.level] * (busy && s > busy[0] && s < busy[1] ? 5 : 1); ms = Math.ceil(w / empty) * empty; __log.push([s, __info.level, document.querySelector('canvas').width]); } }
        t += ms; window.__s = window.__ready ? (t - __t0) / 1000 : 0; } g(t); });
  }, [c.cost, empty, c.busy]);
  await p.goto(`${BASE}/?${who === 'phone' ? 'webgl' : ''}&info=1`); await done(p); const until = (s) => p.waitForFunction((s) => window.__s > s, s, { timeout: 90000 });
  await p.click(c.film ? '.play' : '.open .link'); if (c.film) await p.waitForFunction('__info.mode === "film"', null, { timeout: 60000 }); const from = c.film ? await p.evaluate('window.__s') : 0;
  if (c.change) for (const [i, n] of ['myopia', 'glaucoma', 'cataract', 'macula'].entries()) { await until(4 + i * 2); await p.evaluate((n) => { document.querySelector(`[data-c=${n}]`).click(); window.__hitch = 8; }, n); }
  const LONG = c.film ? from + 20 : c.busy ? 46 : 34; await until(LONG); const log = await p.evaluate('__log'), last = log.filter((x) => x[0] > LONG - 6), end = last.at(-1)[1], fps = last.length / (last.at(-1)[0] - last[0][0]), least = Math.min(...log.filter((x) => x[0] > from + 1).map((x) => x[2])), steps = log.filter((x, i) => i && x[1] !== log[i - 1][1]).length, at = (s) => log.findLast((x) => x[0] < s)[1], deep = Math.max(...log.filter((x) => x[0] > 4 && (!c.change || x[0] < 12)).map((x) => x[1])), text = `level ${end}, ${fps.toFixed(0)} fps, ${steps} changes, lowest level after 4 s ${deep}, narrowest picture ${least} of ${size}`;
  ok(`${k}, ${who}`, c.level.includes(end) && (!c.fps || Math.abs(fps - c.fps) < c.fps * 0.12) && steps < 24 && (c.film ? least >= size * 0.79 && least < size : least >= size - 1) && (!c.dips || deep > 4) && (!c.change || deep <= at(4)), text); await b.close();
}
// Phones only: the 3D is lost, the browser closed the page, the page is reloaded again and again
const SMALL = { viewport: { width: 428, height: 781 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true };
const small = async (b) => { const p = await (await b.newContext(SMALL)).newPage(); p.on('pageerror', (e) => ok('no page error', false, e.message)); await p.addInitScript(counter);
  // The page's own context, to lose it; and a page that is closed without a goodbye
  await p.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...r) { const x = g.call(this, k, ...r); if (k === 'webgl2' && this.isConnected) window.__gl = x; return x; }; for (const k of ['pagehide', 'visibilitychange']) addEventListener(k, (e) => { if (window.__dying) e.stopImmediatePropagation(); }, true); }); return p; };
const take = (p) => p.evaluate(() => { window.__old = window.__info; __gl.getExtension('WEBGL_lose_context').loseContext(); }), back = (p) => p.waitForFunction('window.__info !== window.__old && !document.querySelector(".load")', null, { timeout: 90000 });
const state = (p) => p.evaluate(() => ({ mode: __info.mode, clock: __info.clock, cond: __info.cond, split: __info.split, light: __info.light, canvases: document.querySelectorAll('canvas').length, still: !!document.querySelector('.still'), button: document.querySelector('.sorry button')?.textContent ?? '', mb: Math.round(__mem.now() / 1e6) }));
if (on('lost')) {
  const b = await open([...GPU, '--autoplay-policy=no-user-gesture-required']);
  await Promise.all([async () => {
    const p = await small(b); await p.goto(`${BASE}/?webgl&level=1`); await done(p); const first = await state(p); await p.click('.play'); await p.waitForFunction('__info.clock > 9', null, { timeout: 60000 });
    const at = (await state(p)).clock; await take(p); await p.evaluate('__mem.peak = 0'); await p.waitForTimeout(1500); const w = await p.evaluate(() => ({ still: !!document.querySelector('.still'), bar: !!document.querySelector('.load b') })); await p.screenshot({ path: `${S}/lost_film.png` });
    ok('lost in the film: the still and a bar stand in', w.still && w.bar); await back(p); await p.waitForTimeout(500); const r = await state(p), most = await p.evaluate('__mem.peak / 1e6');
    ok('lost in the film: the old street is freed before the new one comes', most < r.mb + 25, `${most.toFixed(0)} MB at most`);
    ok('lost in the film: goes on where it was', r.mode === 'film' && r.clock - at > -0.5 && r.clock - at < 3, `from ${at.toFixed(1)} s, now ${r.clock.toFixed(1)} s`); ok('lost in the film: lighter', r.light === first.light + 1 && r.mb < first.mb * 0.7, `${first.mb} MB, now ${r.mb} MB`);
    const c0 = r.clock; await p.waitForTimeout(2500); const e = await state(p), sound = await p.evaluate('__info.clock'); ok('lost in the film: it plays on, on one canvas', e.clock - c0 > 1.5 && e.canvases === 1 && !e.still, `${(sound - c0).toFixed(1)} s later`); await p.screenshot({ path: `${S}/lost_film_back.png` }); await p.context().close();
  }, async () => {
    const p = await small(b); await p.goto(`${BASE}/?webgl&level=1`); await done(p); await p.click('.open .link'); await p.click('[data-c=glaucoma]'); await p.waitForTimeout(1200); await p.click('[data-c=cataract]'); await p.waitForTimeout(1200); const a = await state(p);
    await take(p); await back(p); await p.waitForTimeout(1500); const r = await state(p); ok('lost in Explore: the same place comes back', r.mode === 'explore' && r.cond === a.cond && r.split === a.split && r.light === 1, JSON.stringify(r)); await p.screenshot({ path: `${S}/lost_explore_back.png` });
    await p.click('[data-c=macula]'); await p.waitForTimeout(800); ok('lost in Explore: the buttons work', (await state(p)).cond === 'macula'); await p.context().close();
  }].map((f) => f())); await b.close();
}
// The browser's whole graphics process goes down in the middle of the film
if (on('down')) for (const way of ['webgl', 'webgpu']) {
  const b = await open([...GPU, '--autoplay-policy=no-user-gesture-required']), p = await small(b); await p.goto(`${BASE}/?${way}&level=6`); await done(p); await p.click('.play'); await p.waitForFunction('__info.clock > 4', null, { timeout: 60000 }); const at = (await state(p)).clock;
  await p.evaluate(() => { window.__old = window.__info; }); await (await b.newBrowserCDPSession()).send('Browser.crashGpuProcess').catch(() => {}); await back(p).catch(() => {}); await p.waitForTimeout(1500); const r = await state(p);
  ok(`graphics crash, ${way}: the film goes on`, r.mode === 'film' && r.light === 1 && r.clock - at > 0 && r.clock - at < 4 && r.canvases === 1, `from ${at.toFixed(1)} s, now ${r.clock.toFixed(1)} s`); await p.screenshot({ path: `${S}/down_${way}.png` }); await b.close();
}
if (on('again')) {
  const b = await open(), p = await small(b); await p.goto(`${BASE}/?webgl&level=1`); await done(p); await p.click('.open .link'); await p.click('[data-c=retina]'); await p.waitForTimeout(800); await take(p); await back(p); await p.waitForTimeout(500);
  await take(p); await p.waitForSelector('.sorry button', { timeout: 5000 }).catch(() => {}); let s = await state(p); ok('lost twice: the still with a button', s.still && s.button === 'Try again', s.button); await p.waitForTimeout(700); await p.screenshot({ path: `${S}/lost_twice.png` });
  // The first try finds no 3D at all, the second does
  await p.evaluate(() => { const P = HTMLCanvasElement.prototype, g = P.getContext; P.getContext = function (k, ...r) { return /^webgl/.test(k) ? null : g.call(this, k, ...r); }; window.__mend = () => { P.getContext = g; }; });
  await p.click('.sorry button'); await p.waitForTimeout(300); await p.waitForSelector('.sorry button', { timeout: 60000 }).catch(() => {}); s = await state(p); ok('Try again without any 3D: the button stays', s.still && s.button === 'Try again');
  await p.evaluate('__mend()'); await p.click('.sorry button'); await back(p); await p.waitForTimeout(2200); s = await state(p); ok('Try again: the same place comes back', s.mode === 'explore' && s.cond === 'retina' && !s.still && !s.button && s.canvases === 1, JSON.stringify(s)); await p.screenshot({ path: `${S}/lost_twice_back.png` }); await b.close();
}
if (on('closed')) {
  const b = await open(), p = await small(b), go = async () => { await p.goto(`${BASE}/?webgl&level=1`); await done(p); return (await state(p)).light; }; ok('first visit: the full version', (await go()) === 0); await p.reload(); await done(p); ok('reloaded: still the full version', (await state(p)).light === 0);
  const die = () => p.evaluate(() => { window.__dying = true; });
  await die(); const one = await go(); ok('the browser closed the page: a lighter version', one === 1, String(one)); await p.reload(); await done(p); ok('reloaded after that: stays lighter', (await state(p)).light === 1); await die(); const two = await go(); ok('closed again: the lightest', two === 2, String(two));
  const q = await small(b); await q.goto(`${BASE}/?webgl&level=1`); await done(q); ok('a new tab: the full version', (await state(q)).light === 0); await b.close();
}
// Ten reloads, half of them in the middle of loading, with the memory of the browser's own graphics process
if (on('reload')) {
  const b = await open(), p = await small(b), cdp = await b.newBrowserCDPSession(), real = async () => { const id = (await cdp.send('SystemInfo.getProcessInfo')).processInfo.find((x) => x.type === 'GPU').id; return Number(execFileSync('powershell', ['-NoProfile', '-Command', `(Get-Process -Id ${id}).PrivateMemorySize64`]).toString()) / 1e6; };
  await p.goto(`${BASE}/?webgl&level=1`); await done(p); await p.waitForTimeout(1500); const rows = [await real()];
  for (let i = 1; i <= 10; i++) { await p.reload(); if (i % 2) await p.waitForTimeout(1000 + i * 250); else { await done(p); await p.waitForTimeout(1500); rows.push(await real()); } }
  const e = await state(p); ok('ten reloads: the film is ready, in the full version', e.light === 0 && !(await p.evaluate('window.__err')), `${e.mb} MB counted`); ok('ten reloads: the graphics process does not grow', rows.at(-1) - rows[1] < 80, rows.map((x) => x.toFixed(0)).join(', ') + ' MB'); await b.close();
}
console.log(bad ? `${bad} failed` : 'all passed');
