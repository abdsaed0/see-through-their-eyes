// node tools/bake.mjs [--if-stale] ; makes every heavy piece of the street once and packs it small into src/baked and public/people
import { createHash } from 'node:crypto'; import { execFileSync } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib'; import { fileURLToPath } from 'node:url'; import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import './people/street.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), OUT = path.join(ROOT, 'src/baked'), PPL = path.join(ROOT, 'public/people'), src = (f) => import(new URL(`../src/${f}`, import.meta.url));

if (!isMainThread) {
  const [{ buildStreet }, S, E, { printPattern }, { makeSky, SUN }, { withLods }, { bakeVolume }] = await Promise.all(['world/street.ts', 'gen/surfaces.ts', 'gen/eyes.ts', 'people/print.ts', 'gen/sky.ts', 'gen/lod.ts', 'gen/volume.ts'].map(src));
  const lods = (o) => { if (Array.isArray(o)) o.forEach(lods); else if (o && typeof o === 'object' && !ArrayBuffer.isView(o)) { if (o.pos && o.nor && o.idx instanceof Uint32Array) { if (o.idx.length > 6000) withLods(o, 1); } else Object.values(o).forEach(lods); } return o; };
  const tasks = { layer: S.makeLayer, macro: S.makeMacro, floaters: E.makeFloaters, field: E.makeField, print: printPattern, sky: makeSky, street: () => lods(buildStreet()), volume: (a) => bakeVolume(a.boxes, a.sky, a.sun, a.k0, a.k1) }; void SUN;
  parentPort.on('message', ({ id, task, arg }) => { const t = performance.now(), res = tasks[task](arg); parentPort.postMessage({ id, res, ms: Math.round(performance.now() - t) }); });
} else {
  const files = (d) => fs.readdirSync(path.join(ROOT, d), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${d}/${e.name}`) : /\.(ts|mjs|bin)$/.test(e.name) ? [`${d}/${e.name}`] : []));
  const h = createHash('sha1'); for (const f of ['tools/bake.mjs', ...files('src/world'), ...files('src/gen'), ...files('src/audio'), ...files('src/film'), 'src/people/print.ts', ...files('art')]) { const b = fs.readFileSync(path.join(ROOT, f)); h.update(f).update(f.endsWith('.bin') ? b : b.toString().replace(/\r/g, '')); }
  const stamp = h.digest('hex'), sf = path.join(OUT, 'stamp.json');
  if (process.argv.includes('--if-stale') && fs.existsSync(sf) && JSON.parse(fs.readFileSync(sf)).stamp === stamp) console.log('The packed street is up to date.'); else await main(stamp, sf);
}

async function main(stamp, sf) {
  const t0 = performance.now(), only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(','), on = (k) => !only || only.includes(k); fs.mkdirSync(OUT, { recursive: true });
  const { encode } = await src('gen/pack.ts'), { LAYER } = await src('gen/surfaces.ts'), { SKY_W } = await src('gen/sky.ts'), { VOL } = await src('world/layout.ts'), { coarser } = await src('gen/lod.ts'), defl = (b, level) => zlib.deflateRawSync(b, { level });
  const free = [], queue = [], wait = new Map(); let n = 0; const pump = () => { while (free.length && queue.length) free.pop().postMessage(queue.shift()); };
  const pool = Array.from({ length: 5 }, () => { const w = new Worker(fileURLToPath(import.meta.url)); w.on('message', (m) => { wait.get(m.id)(m.res); free.push(w); pump(); }); w.on('error', (e) => { console.error(e); process.exit(1); }); free.push(w); return w; });
  const run = (task, arg) => new Promise((ok) => { const id = ++n; wait.set(id, ok); queue.push({ id, task, arg }); pump(); }), sizes = {}, put = (dir, f, b) => { fs.writeFileSync(path.join(dir, f), b); sizes[f] = b.length; };
  // Half floats with the last two bits cleared: finer than any screen shows, half the size
  const f32 = new Float32Array(1), u32 = new Uint32Array(f32.buffer), half = (a) => Uint16Array.from(a, (x) => { f32[0] = Math.max(-60000, Math.min(60000, x)); const u = u32[0], s = (u >>> 16) & 0x8000, e = ((u >>> 23) & 255) - 112, m = u & 0x7fffff; if (e <= 0) return e < -10 ? s : s | ((m | 0x800000) >> (14 - e)); return Math.min(0xfbff, ((e << 10) | (m >> 13)) + ((m >> 12) & 1)) & 0xfffc | s; });
  // Four channels under each other as one grey picture
  const planes = (d, w, name, q) => { const N = d.length / 4, b = Buffer.alloc(d.length); for (let c = 0; c < 4; c++) for (let i = 0; i < N; i++) b[c * N + i] = d[i * 4 + c]; const f = path.join(OUT, name + '.webp'); execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${w}x${(N / w) * 4}`, '-i', '-', '-c:v', 'libwebp', ...(q ? ['-quality', String(q)] : ['-lossless', '1']), f], { input: b, maxBuffer: 1 << 28 }); sizes[name] = fs.statSync(f).size; };
  const jobs = [];
  if (on('street')) jobs.push(Promise.all([run('street'), run('sky')]).then(async ([st, sky]) => {
    const { boxes, fruit, ...m } = st, spec = { pos: { s: 3, q: 16, d: [0, 3, 6] }, nor: { s: 3, q: 12, d: [0, 3] }, uv: { s: 2, q: 16, d: [0, 2, 4] }, col: { d: [0, 4] }, surf: { d: [0, 4] }, idx: { d: [1, 3, 6] }, sway: { s: 2, q: 16, d: [0, 2] } };
    const packUp = (name, groups, more = {}) => { const arrays = {}, sp = {}, info = {}; for (const [g, list] of Object.entries(groups)) info[g] = [].concat(list).map((o, i) => { for (const k of Object.keys(spec)) if (o[k]) { const key = `${g}.${i}.${k}`; arrays[key] = o[k]; sp[key] = { ...spec[k] }; if (k === 'pos') { let lo = Infinity, hi = -Infinity; for (let q = 2; q < o.pos.length; q += 3) { lo = Math.min(lo, o.pos[q]); hi = Math.max(hi, o.pos[q]); } if (hi - lo > 12) sp[key].q = 20; } } return { lod: o.lod }; }); for (const [k, a] of Object.entries(more)) { arrays[k] = a; sp[k] = { s: 12, q: 16, d: [0, 12] }; } put(OUT, name + '.pack', encode(arrays, sp, info, defl)); };
    const { chunks, ground, ...rest } = m; packUp('houses', { chunks }); packUp('ground', { ground }); packUp('things', rest, Object.fromEntries(fruit.map((a, i) => [`fruit.${i}`, a]).filter(([, a]) => a.length)));
    const K = 5, parts = await Promise.all(Array.from({ length: K }, (_, i) => run('volume', { boxes, sky, sun: [10.5, 8.5, 6.1], k0: Math.round((i * VOL.nz) / K), k1: Math.round(((i + 1) * VOL.nz) / K) }))), cells = VOL.nx * VOL.ny * 4, A = new Float32Array(cells * VOL.nz), B = new Float32Array(cells * VOL.nz); for (const p of parts) { A.set(p.A, p.k0 * cells); B.set(p.B, p.k0 * cells); }
    put(OUT, 'light.pack', encode({ sky: half(sky), A: half(A), B: half(B) }, { sky: { d: [4, SKY_W * 4] }, A: { d: [0, 4, VOL.nx * 4] }, B: { d: [0, 4, VOL.nx * 4] } }, null, defl));
  }));
  if (on('maps')) { for (const k of ['cloth', 'straw', 'skin']) jobs.push(run('layer', LAYER[k]).then((d) => planes(d, 512, `made_${k}`, 86))); jobs.push(run('macro').then((d) => planes(d, 512, 'macro', 95)), run('floaters').then((d) => planes(d, 768, 'floaters', 0)), run('field').then((d) => planes(d, 512, 'field', 0)), run('print').then((d) => planes(d, 1024, 'print', 92))); }
  if (on('people')) for (const f of fs.readdirSync(path.join(ROOT, 'art/people'))) {
    const b = fs.readFileSync(path.join(ROOT, 'art/people', f)), l = b.readUInt32LE(0), { arrays: heads, ...info } = JSON.parse(b.subarray(4, 4 + l)), T = { Float32: Float32Array, Uint16: Uint16Array, Uint8: Uint8Array, Uint32: Uint32Array, Int16: Int16Array }, name = f.replace(/\.bin$/, '.pack');
    const cut = (t, off, len) => new T[t](b.buffer.slice(b.byteOffset + 4 + l + off, b.byteOffset + 4 + l + off + len * T[t].BYTES_PER_ELEMENT));
    if (f.endsWith('.motion.bin')) { const q = cut('Int16', info.n * 12, (b.length - 4 - l - info.n * 12) / 2), nb = q.length / info.n; put(PPL, name, encode({ hips: cut('Float32', 0, info.n * 3), q }, { hips: { s: 3, q: 20, d: [3] }, q: { d: [nb] } }, info, defl)); continue; }
    const a = Object.fromEntries(Object.entries(heads).map(([k, [t, off, len]]) => [k, cut(t, off, len)])); a.nor = Float32Array.from(a.nor, (x) => x / 32767);
    // Simpler versions of each person for a distance; the picture position keeps seams apart
    const tag = new Uint8Array(a.pos.length / 3 * 4); for (let i = 0; i < tag.length / 4; i++) tag[i * 4] = (Math.floor(a.uv[i * 2] * 16) & 15) | ((Math.floor(a.uv[i * 2 + 1] * 16) & 15) << 4);
    const lists = [a.idx]; let at = a.idx.length; info.far = [1.1, 2.6].map((cell) => info.groups.map(([s, c, m]) => { const l = coarser(a.pos, a.nor, Uint32Array.from(a.idx.subarray(s, s + c)), cell, tag), g = [at, l.length, m]; lists.push(l); at += l.length; return g; }));
    const idx = new a.idx.constructor(at); let o = 0; for (const l of lists) { idx.set(l, o); o += l.length; } a.idx = idx;
    put(PPL, name, encode(a, { pos: { s: 3, q: 18, d: [0, 3] }, nor: { s: 3, q: 12, d: [0, 3] }, uv: { s: 2, q: 16, d: [0, 2] }, si: { d: [0, 4] }, sw: { d: [0, 4] }, kind: { d: [0, 4] }, idx: { d: [1, 3] }, '*': { d: [0, 1, 3] } }, info, defl));
  }
  if (on('page')) jobs.push(page(sizes));
  await Promise.all(jobs); pool.forEach((w) => w.terminate());
  if (!only) fs.writeFileSync(sf, JSON.stringify({ stamp }));
  console.log(Object.entries(sizes).map(([k, v]) => `${k} ${(v / 1024).toFixed(0)}`).join(', ')); console.log('total KB', Object.values(sizes).reduce((a, b) => a + b, 0) >> 10, ' made in', ((performance.now() - t0) / 1000).toFixed(1), 's');
}

// Lettering and the finished sound come out of a real browser
async function page(sizes) {
  const { createServer } = await import('vite'), { chromium } = await import('playwright-core'), v = await createServer({ root: ROOT, configFile: false, logLevel: 'error', server: { port: 5211, strictPort: true, hmr: false, watch: null }, cacheDir: path.join(ROOT, '.tmp/vite-bake') }); await v.listen();
  const b = await chromium.launch({ channel: 'chrome', headless: true }), p = await b.newPage(); p.on('pageerror', (e) => console.log(e.message)); await p.route('**/blank', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' })); await p.goto('http://localhost:5211/blank');
  const b64 = (js, arg) => p.evaluate(js, arg).then((s) => Buffer.from(s, 'base64')), cache = path.join(ROOT, '.tmp/cache'); fs.mkdirSync(cache, { recursive: true });
  const sign = await b64(async () => { for (const f of ['latin-600', 'latin-400-italic']) await import(`/node_modules/@fontsource/brygada-1918/${f}.css`); const { signAtlas } = await import('/src/world/signs.ts'), c = await signAtlas(), x = c.getContext('2d'), d = x.getImageData(0, 0, c.width, c.height).data, o = new Uint8Array(d.length / 4); for (let i = 0; i < o.length; i++) o[i] = d[i * 4 + 3]; let s = ''; for (let i = 0; i < o.length; i += 32768) s += String.fromCharCode(...o.subarray(i, i + 32768)); return btoa(s); });
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', '2048x2560', '-i', '-', '-c:v', 'libwebp', '-quality', '88', path.join(OUT, 'sign.webp')], { input: sign }); sizes.sign = fs.statSync(path.join(OUT, 'sign.webp')).size;
  for (const [name, cut] of [['film', false], ['cut', true]]) {
    const pcm = await b64(async (cut) => { const { score } = await import('/src/audio/score.ts'), c = new OfflineAudioContext(2, (cut ? 34 : 68) * 32000, 32000); score(c, c.destination, 0, cut); const B = await c.startRendering(), x = B.getChannelData(0), y = B.getChannelData(1), o = new Float32Array(x.length * 2); for (let i = 0; i < x.length; i++) { o[i * 2] = x[i]; o[i * 2 + 1] = y[i]; } const u = new Uint8Array(o.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }, cut);
    const raw = ['-f', 'f32le', '-ar', '32000', '-ac', '2', '-i', '-']; execFileSync('ffmpeg', ['-y', '-v', 'error', ...raw, '-c:a', 'pcm_f32le', path.join(cache, `${name}.wav`)], { input: pcm }); execFileSync('ffmpeg', ['-y', '-v', 'error', ...raw, '-c:a', 'libopus', '-b:a', '192k', path.join(OUT, `${name}.ogg`)], { input: pcm }); sizes[`${name}.ogg`] = fs.statSync(path.join(OUT, `${name}.ogg`)).size;
  }
  await b.close(); await v.close();
}
