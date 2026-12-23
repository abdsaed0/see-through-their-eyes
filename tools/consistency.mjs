// One street: the picture under every condition must match the clear one bit for bit, and no quality level may drop an object
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--enable-unsafe-webgpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] });
// node tools/consistency.mjs [webgl] [phone]
const p = await (await b.newContext(process.argv.includes('phone') ? { viewport: { width: 428, height: 926 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true } : { viewport: { width: 960, height: 540 } })).newPage();
p.on('pageerror', (e) => console.log(e.message));
await p.goto(`${process.env.BASE ?? 'http://localhost:5199'}/?t=0&level=2&${process.argv.includes('webgl') ? 'webgl' : ''}`);
await p.waitForFunction('window.__ready||window.__err', null, { timeout: 60000 });
const res = await p.evaluate(async () => {
  const R = window.__r, { renderer, post, cast, scene } = R, names = Object.keys(post.w), out = [], stray = [];
  const hash = async () => {
    const t = post.rt, a = await renderer.readRenderTargetPixelsAsync(t, 0, 0, t.width, t.height);
    return new Uint16Array(a.buffer.slice(a.byteOffset, a.byteOffset + a.byteLength));
  };
  const none = Object.fromEntries(names.map((n) => [n, 0]));
  // Same sub-pixel shift for every render, so only the eyesight can differ
  const draw = (t) => { post.forget(); post.frame = 0; R.drawScene(t, t); };
  for (const l of [1, 5]) { R.setLevel(l); for (const t of [10, 17, 24, 32, 38, 46]) {
    // The clear picture must repeat itself before anything is compared with it
    const plain = async () => { draw(t); R.finish(t, t, none, 0, 0); return hash(); }, row = {}; let clear = await plain();
    for (let r = 0; r < 6; r++) { const y = await plain(); if (y.every((v, i) => v === clear[i])) break; stray.push(`clear t=${t}`); clear = y; }
    for (const n of names) { draw(t); R.finish(t, t, { ...none, [n]: 1 }, 0, 0); const x = await hash(); let d = []; for (let i = 0; i < x.length; i++) if (x[i] !== clear[i]) d.push(i);
      // About 1 draw in 100 has a few stray pixels on this chip, clear or not: only a difference that repeats counts
      if (d.length) { stray.push(`${n} t=${t}: ${d.length}`); for (let r = 0; r < 3 && d.length; r++) { draw(t); R.finish(t, t, { ...none, [n]: 1 }, 0, 0); const y = await hash(); d = d.filter((i) => y[i] !== clear[i]); } }
      row[n] = d.length; }
    out.push({ l, t, n: clear.length, same: Object.values(row).every((k) => !k), row });
  } }
  const list = () => { const a = []; scene.traverse((o) => { if (o.isMesh) a.push([o.visible, o.geometry.uuid, o.matrixWorld.elements.map((e) => e.toFixed(4)).join()].join('|')); }); return a.join('\n'); };
  const lv = []; for (let l = 0; l < 8; l++) { R.setLevel(l); R.drawScene(24, 24); lv.push(list()); }
  post.forget();
  return { out, stray, meshes: lv[0].split('\n').length, levels: lv.every((x) => x === lv[0]) };
});
for (const o of res.out) console.log(`level ${o.l} t=${o.t}  ${o.n} values  ${o.same ? 'identical under all six' : 'DIFFERS ' + JSON.stringify(o.row)}`);
console.log(`quality levels: ${res.meshes} meshes, ${res.levels ? 'same objects, geometry and places at all levels' : 'DIFFER'}`);
console.log(`stray pixels that did not repeat: ${res.stray.join(', ') || 'none'}`);
await b.close();
