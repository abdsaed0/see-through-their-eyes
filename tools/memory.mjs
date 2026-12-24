// Counts the memory of the film: graphics (textures, buffers, targets) and the page (with helpers and open pictures)
// BASE=http://localhost:4173 node tools/memory.mjs [load,film,explore,sixes,films] ; SIZE=428x781x3 LEVEL=1 SOFT=1 (drawn in software) LIST=1 (the largest pieces) Q=...
// sixes goes through all six conditions ten times, films plays the film three times: neither may grow
import { chromium } from 'playwright-core';
const parts = (process.argv[2] ?? 'load,film,explore').split(','), on = (k) => parts.includes(k), BASE = process.env.BASE ?? 'http://localhost:5199', [W, H, DPR] = (process.env.SIZE ?? '428x781x3').split('x').map(Number), LEVEL = process.env.LEVEL ?? '1', Q = process.env.Q ?? 'webgl';
const GPU = process.env.SOFT ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--enable-gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist'];

// Runs in the page before anything else
export function counter() {
  const P = WebGL2RenderingContext.prototype, G = P, all = new Map(), pics = new Set(), M = (window.__mem = { peak: 0, at: 0, top: [] });
  const BYTES = { [G.RGBA8]: 4, [G.SRGB8_ALPHA8]: 4, [G.RGBA]: 4, [G.RGB8]: 3, [G.SRGB8]: 3, [G.RG8]: 2, [G.R8]: 1, [G.RGBA16F]: 8, [G.RG16F]: 4, [G.R16F]: 2, [G.RGBA32F]: 16, [G.RG32F]: 8, [G.R32F]: 4, [G.R11F_G11F_B10F]: 4, [G.RGBA32UI]: 16, [G.RGBA16UI]: 8, [G.R32UI]: 4, [G.DEPTH_COMPONENT16]: 2, [G.DEPTH_COMPONENT24]: 4, [G.DEPTH_COMPONENT32F]: 4, [G.DEPTH24_STENCIL8]: 4 }, NAME = Object.fromEntries(['RGBA8', 'SRGB8_ALPHA8', 'RG8', 'R8', 'RGBA16F', 'RGBA32F', 'DEPTH_COMPONENT16', 'DEPTH_COMPONENT24', 'DEPTH_COMPONENT32F'].map((k) => [G[k], k.replace('DEPTH_COMPONENT', 'DEPTH')]));
  // Compressed ones come in blocks of 4 x 4 dots: a block of one channel takes 8 bytes, of two channels 16
  const BLOCK = { 0x9270: 8, 0x9271: 8, 0x9272: 16, 0x9273: 16, 0x8dbb: 8, 0x8dbc: 8, 0x8dbd: 16, 0x8dbe: 16 }; for (const [f, n] of [['EAC R', 0x9270], ['EAC RG', 0x9272], ['RGTC R', 0x8dbb], ['RGTC RG', 0x8dbd]]) NAME[n] = f;
  const unknown = (M.unknown = []), of = (gl) => { let c = all.get(gl); if (!c) all.set(gl, (c = { things: new Map(), gl })); return c; };
  const canvas = (gl) => { const a = gl.getContextAttributes(), c = gl.canvas; return a ? c.width * c.height * (4 + (a.depth ? 4 : 0)) : 0; };
  const sum = () => { let n = 0; for (const [gl, c] of all) if (!gl.isContextLost()) { n += canvas(gl); for (const t of c.things.values()) n += t.n; } return n; };
  const list = () => { const o = {}; for (const [gl, c] of all) if (!gl.isContextLost()) { (o.canvas ??= [0, 0])[0]++; o.canvas[1] += canvas(gl); for (const t of c.things.values()) { const q = (o[t.k] ??= [0, 0]); q[0]++; q[1] += t.n; } } return Object.entries(o).sort((a, b) => b[1][1] - a[1][1]); };
  const put = (gl, key, k, n) => { of(gl).things.set(key, { k, n }); const s = sum(); if (s > M.peak) { M.peak = s; M.at = performance.now(); M.top = list(); } };
  const wrap = (name, f) => { const own = P[name]; P[name] = function (...a) { const r = own.apply(this, a); f(this, a); return r; }; };
  const mips = (w, h, d, levels, flat, f) => { let n = 0; for (let i = 0; i < levels; i++) { const x = Math.max(1, w >> i), y = Math.max(1, h >> i), z = flat ? d : Math.max(1, d >> i); n += BLOCK[f] ? Math.ceil(x / 4) * Math.ceil(y / 4) * z * BLOCK[f] : x * y * z * size(f); } return n; }, size = (f) => { if (!(f in BYTES)) unknown.push(f); return BYTES[f] ?? 4; };
  const bound = (gl, t) => gl.getParameter({ [G.TEXTURE_2D]: G.TEXTURE_BINDING_2D, [G.TEXTURE_2D_ARRAY]: G.TEXTURE_BINDING_2D_ARRAY, [G.TEXTURE_3D]: G.TEXTURE_BINDING_3D }[t] ?? G.TEXTURE_BINDING_CUBE_MAP);
  wrap('texStorage2D', (gl, [t, l, f, w, h]) => put(gl, bound(gl, t), `texture ${w}x${h} ${NAME[f] ?? f}${l > 1 ? ' with mips' : ''}`, mips(w, h, 1, l, false, f)));
  wrap('texStorage3D', (gl, [t, l, f, w, h, d]) => put(gl, bound(gl, t), `texture ${w}x${h}x${d} ${NAME[f] ?? f}${l > 1 ? ' with mips' : ''}`, mips(w, h, d, l, t === G.TEXTURE_2D_ARRAY, f)));
  wrap('texImage2D', (gl, a) => { if (a.length > 6 && !a[1]) put(gl, bound(gl, a[0]), `texture ${a[3]}x${a[4]} ${NAME[a[2]] ?? a[2]}`, a[3] * a[4] * size(a[2])); });
  wrap('renderbufferStorage', (gl, [, f, w, h]) => put(gl, gl.getParameter(G.RENDERBUFFER_BINDING), `buffer to draw in ${w}x${h} ${NAME[f] ?? f}`, w * h * size(f)));
  wrap('renderbufferStorageMultisample', (gl, [, s, f, w, h]) => put(gl, gl.getParameter(G.RENDERBUFFER_BINDING), `buffer to draw in ${w}x${h} ${NAME[f] ?? f} times ${s}`, Math.max(1, s) * w * h * size(f)));
  const slot = { [G.ARRAY_BUFFER]: G.ARRAY_BUFFER_BINDING, [G.ELEMENT_ARRAY_BUFFER]: G.ELEMENT_ARRAY_BUFFER_BINDING, [G.UNIFORM_BUFFER]: G.UNIFORM_BUFFER_BINDING, [G.COPY_WRITE_BUFFER]: G.COPY_WRITE_BUFFER_BINDING, [G.PIXEL_PACK_BUFFER]: G.PIXEL_PACK_BUFFER_BINDING, [G.TRANSFORM_FEEDBACK_BUFFER]: G.TRANSFORM_FEEDBACK_BUFFER_BINDING };
  wrap('bufferData', (gl, [t, d]) => put(gl, gl.getParameter(slot[t]), { [G.ARRAY_BUFFER]: 'mesh points', [G.ELEMENT_ARRAY_BUFFER]: 'mesh indices' }[t] ?? 'other buffers', typeof d === 'number' ? d : (d?.byteLength ?? 0)));
  for (const k of ['deleteTexture', 'deleteBuffer', 'deleteRenderbuffer']) wrap(k, (gl, [o]) => of(gl).things.delete(o));
  // Pictures that were decoded and not closed yet
  const make = window.createImageBitmap; window.createImageBitmap = async (...a) => { const b = await make(...a); const r = { ref: new WeakRef(b), n: b.width * b.height * 4 }; pics.add(r); const own = b.close; b.close = () => { pics.delete(r); own.call(b); }; return b; };
  // Unpacked sound, which the browser leaves out of its own count
  const sounds = new Set(), P2 = BaseAudioContext.prototype, unpack = P2.decodeAudioData; P2.decodeAudioData = async function (...a) { const r = await unpack.apply(this, a); sounds.add({ ref: new WeakRef(r), n: r.length * r.numberOfChannels * 4 }); return r; };
  M.sound = () => { let n = 0; for (const s of sounds) if (s.ref.deref()) n += s.n; return n; };
  // The helpers say what they have open, and take it with them when they are closed
  let theirs = 0; const end = Worker.prototype.terminate; Worker.prototype.terminate = function () { end.call(this); theirs = 0; }; new BroadcastChannel('pics').onmessage = (e) => { theirs += e.data; };
  M.now = () => sum(); M.list = list; M.pics = () => { let n = theirs; for (const p of pics) if (p.ref.deref()) n += p.n; else pics.delete(p); return n; };
}
// The same for pictures opened in a helper
const inside = `{ const c = new BroadcastChannel('pics'), make = self.createImageBitmap; self.createImageBitmap = async (...a) => { const b = await make(...a), n = b.width * b.height * 4, own = b.close; c.postMessage(n); b.close = () => { c.postMessage(-n); own.call(b); }; return b; }; }\n`;
const mb = (n) => (n / 1e6).toFixed(0).padStart(4) + ' MB';
async function open(b, q = '') {
  const c = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR, hasTouch: true, isMobile: true }), p = await c.newPage();
  p.on('pageerror', (e) => console.log(e.message)); await p.addInitScript(counter);
  // Together these two let the browser measure the page with its workers
  await p.route('**/*', async (r) => { const x = await r.fetch().catch(() => null); if (!x) return r.abort(); await r.fulfill({ response: x, ...(/worker[^/]*\.(js|ts)/.test(r.request().url()) && { body: inside + (await x.text()) }), headers: { ...x.headers(), 'cross-origin-opener-policy': 'same-origin', 'cross-origin-embedder-policy': 'require-corp', 'cross-origin-resource-policy': 'same-origin' } }); });
  p.go = () => p.goto(`${BASE}/?${Q}&level=${LEVEL}&${q}`); return p;
}
// Alive right now, after a clean-up. The screen itself is counted with the graphics
const page = (p) => p.evaluate(async () => { const m = await performance.measureUserAgentSpecificMemory(); return m.breakdown.reduce((n, x) => n + (x.types.includes('Canvas') ? 0 : x.bytes), 0) + __mem.pics() + __mem.sound(); }), cards = (p) => p.evaluate('__mem.now()');
async function tell(p, name) { const g = await cards(p), j = await page(p); console.log(name.padEnd(34), 'graphics', mb(g), '  page', mb(j)); return [g, j]; }
const ready = (p) => p.waitForFunction('window.__ready||window.__err', null, { timeout: 600000 }), top = async (p, js = '__mem.list()') => { if (process.env.LIST) for (const [k, [n, s]] of (await p.evaluate(js)).slice(0, 26)) console.log('     ', mb(s), `${n} x`.padStart(6), k); };

if (process.argv[1].replace(/\\/g, '/').endsWith('tools/memory.mjs')) {
  const b = await chromium.launch({ channel: 'chrome', headless: true, args: [...GPU, '--enable-blink-features=ForceEagerMeasureMemory', '--autoplay-policy=no-user-gesture-required'] }), SIX = ['myopia', 'colour', 'glaucoma', 'retina', 'cataract', 'macula'];
  const begin = async () => { const p = await open(b); await p.go(); return p; }, up = async (p) => { await ready(p); const err = await p.evaluate('window.__err'); if (err) throw new Error(err); await p.waitForTimeout(3000); };
  const most = async (p, name) => console.log(name.padEnd(34), 'graphics', mb(await p.evaluate('__mem.peak'))), fresh = (p) => p.evaluate('__mem.peak = 0'), over = async (p) => { const odd = await p.evaluate('[...new Set(__mem.unknown)]'); if (odd.length) console.log('formats counted as 4 bytes a dot:', odd.join()); await p.context().close(); };
  let bad = 0; const still = (name, rows, i, room) => { const d = rows.at(-1)[i] - rows[0][i]; if (d > room) bad++; console.log(d > room ? 'FAIL ' : 'ok   ', name, `${(d / 1e6).toFixed(2)} MB`); }, both = (name, rows) => { still(`graphics memory ${name}`, rows, 0, 1e6); still(`page memory ${name}`, rows, 1, 2e6); };
  if (on('load')) {
    const p = await begin(), t0 = Date.now(); let top1 = 0, when = 0;
    while (!(await p.evaluate('!!(window.__ready||window.__err)'))) { const j = await page(p).catch(() => 0); if (j > top1) { top1 = j; when = Date.now() - t0; } await p.waitForTimeout(40); }
    console.log('while loading, at most'.padEnd(34), 'graphics', mb(await p.evaluate('__mem.peak')), '  page', mb(top1), `  (page at ${(when / 1000).toFixed(1)} s, ready at ${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    await up(p); await tell(p, 'first screen'); await top(p); await over(p);
  }
  if (on('explore')) { const p = await begin(); await up(p); await fresh(p); await p.click('.open .link'); for (const c of SIX) { await p.click(`[data-c=${c}]`); await p.waitForTimeout(3500); await tell(p, `Explore, ${c}`); } await most(p, 'Explore, at most'); await over(p); }
  if (on('film')) { const p = await begin(); await up(p); await fresh(p); await p.click('.play'); await p.waitForFunction('__info.mode === "film"'); for (const t of [2, 18, 30, 45, 58]) { await p.waitForFunction((t) => __info.clock > t, t, { timeout: 400000 }); await tell(p, `film, ${t} s`); } await top(p); await most(p, 'film, at most'); await over(p); }
  if (on('sixes')) {
    const p = await begin(), rows = []; await up(p); await p.click('.open .link');
    for (let r = 1; r <= 10; r++) { for (const c of SIX) { await p.click(`[data-c=${c}]`); await p.waitForTimeout(900); } rows.push(await tell(p, `six conditions, round ${r}`)); }
    both('from round 2 to 10', rows.slice(1)); await most(p, 'six conditions, at most'); await over(p);
  }
  if (on('films')) {
    const p = await begin(), rows = []; await up(p);
    for (let r = 1; r <= 3; r++) { await p.click(r === 1 ? '.play' : '[data-go=again]'); await p.waitForFunction('__info.mode === "film"'); await p.waitForFunction('__info.mode === "end"', null, { timeout: 400000 }); await p.waitForTimeout(1500); rows.push(await tell(p, `film to the end, time ${r}`)); }
    both('from film 1 to 3', rows); await most(p, 'films, at most'); await over(p);
  }
  await b.close(); process.exitCode = bad ? 1 : 0;
}
