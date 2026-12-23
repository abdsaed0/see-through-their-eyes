// node tools/people/portrait.mjs out.png who time bone "side,up,front" "lookSide,lookUp" fov [w h] ... ; metres around a joint, facing the body; more pictures after "+"
import { chromium } from 'playwright-core';
const jobs = []; let j = []; for (const a of process.argv.slice(2)) if (a === '+') { jobs.push(j); j = []; } else j.push(a); jobs.push(j);
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu', '--enable-unsafe-webgpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'] }), p = await b.newPage({ viewport: { width: 1000, height: 1000 } });
p.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 600)); }); p.on('pageerror', (e) => console.log(e.message));
await p.goto(`${process.env.BASE ?? 'http://localhost:5199'}/?t=0&level=0`); await p.waitForFunction('window.__ready||window.__err', null, { timeout: 80000 });
await p.waitForTimeout(700);
jobs.unshift(jobs[0]);
for (const [out, who, t, bone, eye, look, fov, w = 900, h = 900] of jobs) {
  await p.setViewportSize({ width: +w, height: +h });
  await p.evaluate(([who, t, bone, e, l, fov]) => {
    const c = window.__r.cast, a = { gran: c.gran, seller: c.seller, boy: c.child, man: c.far[0], woman: c.far[1], denim: c.far[2] }[who]; c.pose(t, t);
    const m = a.by[bone].matrixWorld.elements, y = a.by.chest.matrixWorld.elements, s = Math.hypot(y[8], y[10]), f = [y[8] / s, y[10] / s], at = (q) => [m[12] - f[1] * q[0] * -1 + f[0] * (q[2] ?? 0), m[13] + q[1], m[14] - f[0] * q[0] + f[1] * (q[2] ?? 0)];
    for (let i = 0; i < 3; i++) window.__look(at(e), at(l), t, fov);
  }, [who, +t, bone, eye.split(',').map(Number), look.split(',').map(Number), +fov]);
  await p.waitForTimeout(250); await p.screenshot({ path: out });
}
await b.close();
