// Functional checks in a real browser. BASE=http://localhost:4173 BROWSER=msedge Q=webgl SIZE=phone node tools/check.mjs [part]
import { chromium } from 'playwright-core';
import fs from 'node:fs';
const part = process.argv[2] ?? 'all', BASE = process.env.BASE ?? 'http://localhost:5199', S = 'screenshots/checks';
// Q goes into the address, such as webgl; SIZE=phone is a large iPhone held upright, with touch
const Q = process.env.Q ?? '', PHONE = process.env.SIZE === 'phone', SCREEN = PHONE ? { viewport: { width: 428, height: 926 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true } : { viewport: { width: 1280, height: 720 } }, WIDE = SCREEN.viewport.width, TAG = `${Q || 'webgpu'}_${PHONE ? 'phone' : 'laptop'}_`;
fs.mkdirSync(S, { recursive: true });
const b = await chromium.launch({ channel: process.env.BROWSER ?? 'chrome', headless: true, args: ['--enable-gpu', '--enable-unsafe-webgpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });
let bad = 0;
const ok = (name, v, extra = '') => { if (!v) bad++; console.log(v ? 'ok   ' : 'FAIL ', name, extra); };
async function page(q, opt = {}) {
  const c = await b.newContext({ ...SCREEN, ...opt }), p = await c.newPage(); p.errs = [];
  p.on('console', (m) => { if (['error', 'warning'].includes(m.type())) p.errs.push(m.text().slice(0, 160)); }); p.on('pageerror', (e) => p.errs.push(e.message));
  await p.goto(`${BASE}/?${Q}&${q}`); await p.waitForFunction('window.__ready||window.__err', null, { timeout: 60000 }); await p.waitForTimeout(400);
  const got = await p.evaluate('window.__info?.backend'), want = Q === 'webgl' ? 'webgl2' : 'webgpu'; ok(`draws with ${want}`, got === want, String(got)); return p;
}
const shown = (p, s) => p.evaluate((s) => { const e = document.querySelector(s); if (!e) return false; const c = getComputedStyle(e); return c.visibility !== 'hidden' && c.display !== 'none' && +c.opacity > 0.05; }, s);
if (part === 'all' || part === 'film') {
  const p = await page('level=6');
  ok('opening shows title, play, explore', (await shown(p, '.open h1')) && (await shown(p, '.play')) && (await shown(p, '.open .link')));
  await p.screenshot({ path: `${S}/${TAG}opening.png` });
  await p.click('.play'); await p.waitForTimeout(1600);
  const a = await p.evaluate('__info.clock'); ok('film runs', a > 0.8, a.toFixed(2)); ok('mode film', (await p.evaluate('__info.mode')) === 'film');
  await p.click('[data-go=mute]'); ok('mute button', (await p.textContent('[data-go=mute]')) === 'Sound on'); await p.keyboard.press('m'); ok('m key unmutes', (await p.textContent('[data-go=mute]')) === 'Mute');
  // Hidden tab pauses
  const cdp = await p.evaluate(async () => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); await new Promise((r) => setTimeout(r, 300)); const x = __info.clock; await new Promise((r) => setTimeout(r, 900)); const y = __info.clock; Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); await new Promise((r) => setTimeout(r, 900)); return [x, y, __info.clock]; });
  ok('hidden tab pauses, then resumes', cdp[1] - cdp[0] < 0.05 && cdp[2] > cdp[1] + 0.2 && cdp[2] < cdp[1] + 1.6, cdp.map((x) => x.toFixed(2)).join(' '));
  await p.keyboard.press('Escape'); ok('escape returns home', (await p.evaluate('__info.mode')) === 'open');
  ok('no console errors', !p.errs.length, p.errs.join(' | ')); await p.context().close();
}
if (part === 'all' || part === 'explore') {
  const p = await page('level=5'); await p.click('.open .link'); await p.waitForTimeout(500);
  for (const c of ['myopia', 'colour', 'glaucoma', 'retina', 'cataract', 'macula']) { await p.click(`[data-c=${c}]`); await p.waitForTimeout(1300); ok(`pick ${c}`, (await p.getAttribute(`[data-c=${c}]`, 'aria-pressed')) === 'true'); await p.screenshot({ path: `${S}/${TAG}explore_${c}.png` }); }
  const at = () => p.evaluate(() => Number(document.querySelector('.bar').getAttribute('aria-valuenow')));
  await p.mouse.move(WIDE / 2, 300); await p.mouse.down(); await p.mouse.move(WIDE / 4, 300, { steps: 5 }); await p.mouse.up(); ok('mouse drag', Math.abs((await at()) - 25) < 2, String(await at()));
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); ok('arrow keys move line', (await at()) === 29, String(await at()));
  await p.keyboard.press('ArrowDown'); ok('down key changes condition', (await p.getAttribute('[data-c=myopia]', 'aria-pressed')) === 'true');
  ok('no console errors', !p.errs.length, p.errs.join(' | ')); await p.context().close();
}
if (part === 'all' || part === 'touch') {
  const p = await page('level=6', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  await p.screenshot({ path: `${S}/${TAG}phone_opening.png` }); await p.tap('.open .link'); await p.waitForTimeout(500); await p.tap('[data-c=colour]');
  const c = await p.context().newCDPSession(p), T = (type, x) => c.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 300 }] });
  await T('touchStart', 195); await T('touchMove', 240); await T('touchMove', 293); await T('touchEnd'); await p.waitForTimeout(700);
  const v = await p.evaluate(() => Number(document.querySelector('.bar').getAttribute('aria-valuenow'))); ok('touch drag', Math.abs(v - 75) < 3, String(v)); await p.screenshot({ path: `${S}/${TAG}phone_explore.png` });
  ok('no console errors', !p.errs.length, p.errs.join(' | ')); await p.context().close();
}
if (part === 'all' || part === 'modes') {
  let p = await page('level=6&record=1'); await p.waitForFunction('__info.mode === "film"', null, { timeout: 10000 }).catch(() => {}); await p.waitForTimeout(1500); ok('record hides controls', !(await shown(p, '.tools')) && !(await shown(p, '.open')) && (await p.evaluate(() => getComputedStyle(document.body).cursor)) === 'none'); ok('record starts by itself', (await p.evaluate('__info.mode')) === 'film'); await p.context().close();
  p = await page('level=6&cut=30'); await p.click('.play'); await p.waitForTimeout(1200); ok('cut length 30', (await p.evaluate('__film.length')) === 30); await p.context().close();
  p = await page('level=6', { reducedMotion: 'reduce' }); const d = await p.evaluate(() => { const y = []; for (let i = 0; i < 20; i++) y.push(__film.camera(4 + i * 0.05, true).p[0]); return Math.max(...y) - Math.min(...y); }); ok('reduced motion stills the sway', d < 0.02, d.toFixed(4)); await p.context().close();
}
console.log(bad ? `${bad} failed` : 'all passed'); await b.close();
