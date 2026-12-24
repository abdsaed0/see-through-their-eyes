import '@fontsource/brygada-1918/latin-400.css';
import '@fontsource/brygada-1918/latin-400-italic.css';
import '@fontsource/brygada-1918/latin-500.css';
import '@fontsource/brygada-1918/latin-600.css';
import '@fontsource/karla/latin-400.css';
import '@fontsource/karla/latin-600.css';
import './app.css';
import * as THREE from 'three/webgpu';
import { Cast, PEOPLE, castTasks } from './film/cast';
import { CUT, EXPLORE, FILM, GRAN, HOME, SEGS, camera, type Shot, ease, gazeAt, gazeLag, rest, shot } from './film/timeline';
import { EYE } from './gen/eyes';
import { clamp, smooth } from './gen/noise';
import { Pool } from './gen/pool';
import { Sound, silentNote } from './sound';
import { startAgain, watch, webgl } from './backend';
import { loadBaked } from './baked';
import { Shadows } from './render/core';
import { pickLods } from './render/lod';
import { T, U, makeMacroMap, makeSkyMap, makeTextures, makeVolume, plain } from './render/env';
import { COND, Post, sceneTarget, type Cond } from './render/post';
import { VEIL } from './render/veil';
import { UI } from './ui';
import { Gulls, dust } from './world/air';
import { ground } from './world/layout';
import { loadFruit } from './world/fruit';
import { buildScene } from './world/scene';

const q = new URLSearchParams(location.search), record = q.get('record') === '1', studio = record && q.get('export') === '1', cutMode = q.get('cut') === '30', calm = matchMedia('(prefers-reduced-motion: reduce)').matches && !record;
// Touch screens, as parts of the screen's own sharpness: the finished picture in the film, the finished picture where the view stands still, and the street behind it.
// Shifted frames gather into the finished picture, so that size is the sharpness people see; the street's own size only decides how fast it gets there
const HAND = matchMedia('(pointer: coarse)').matches && !studio, TOUCH = [[1, 1, 0.75], [1, 1, 0.66], [1, 1, 0.58], [1, 1, 0.5], [1, 1, 0.42], [0.82, 1, 0.37], [0.66, 0.85, 0.3], [0.5, 0.66, 0.23]];
// Scene size, finished size; the first two smooth edges by brute force, the rest over time
const LEVELS = [[1, 1], [0.84, 0.84], [0.72, 1], [0.6, 1], [0.5, 1], [0.42, 0.86], [0.36, 0.72], [0.3, 0.58]];
type Mode = 'open' | 'film' | 'explore' | 'end';
let dead = () => {};

async function boot() {
  if (record) document.body.classList.add('record');
  const t0 = performance.now(), canvas = document.createElement('canvas'), audio = new Sound();
  document.body.prepend(canvas);
  const ui = new UI(go, pick, (x) => setSplit(x));
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: false, forceWebGL: webgl });
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  let paused = false;
  const loaded = watch(renderer, () => dead());
  const pool = new Pool(), baked = loadBaked(pool), fixed = record || q.has('level') || q.has('t'), TOTAL = 27 + PEOPLE + 4;
  let extra = 0;
  const tick = () => ui.progress(Math.min(1, (pool.done + extra) / TOTAL));
  pool.onStep = tick;

  const marks: Record<string, number> = {}, mark = (n: string) => { marks[n] = Math.round(performance.now() - t0); };
  let mixMs = 0, mixP: Promise<unknown> = Promise.resolve();
  // Start small so slow machines are ready soon; fast ones climb
  const rt = sceneTarget(4, 4, 4), cam = new THREE.PerspectiveCamera(32.3, 1, 0.06, 2000); let post!: Post, shadows!: Shadows;
  let level = fixed ? Number(q.get('level') ?? 0) : HAND ? 4 : 5, mode: Mode = 'open', cond: Cond = 'colour', split = 0.5, clock = 0, amb = 0, joinDone = -1, W = 0, H = 0;
  // Nothing can be drawn, or no longer
  dead = () => { paused = true; mode = 'open'; pool.close(); audio.stop(); ui.fail(); };
  function size() {
    const tall = innerHeight > innerWidth, a = innerWidth / innerHeight;
    cam.aspect = a; cam.fov = tall ? clamp(27 / a, 44, 56) : clamp(32.3 * Math.pow(16 / 9 / a, 0.35), 28, 42); cam.updateProjectionMatrix();
    if (HAND) {
      const own = Math.min(devicePixelRatio || 1, 3, Math.sqrt(3.9e6 / (innerWidth * innerHeight))), [film, still, street] = TOUCH[level], k = own * (mode === 'film' || mode === 'end' ? film : still);
      W = Math.round(innerWidth * k); H = Math.round(innerHeight * k); renderer.setPixelRatio(1); renderer.setSize(W, H, false);
      // The conditions are blurred at one size whatever the level, so quality never changes how strong they are
      post.resize(Math.round(innerWidth * own * street), Math.round(innerHeight * own * street), W, H, true, Math.sqrt(257e3 / (W * H))); return;
    }
    const dpr = Math.min(devicePixelRatio || 1, 2), w = innerWidth, h = innerHeight, cap = level > 2 && !record ? (level > 5 ? 0.66e6 : level > 4 ? 0.8e6 : 1.0e6) : 2.1e6, k = Math.min(dpr, Math.sqrt(cap / (w * h)));
    W = Math.round(w * k); H = Math.round(h * k);
    renderer.setPixelRatio(1); renderer.setSize(W, H, false);
    const s = studio ? 1 : Math.min(1, Math.sqrt(1.75e6 / (W * H))), px = (v: number, i: number) => Math.max(64, Math.round(v * s * LEVELS[level][i]));
    post.resize(px(W, 0), px(H, 0), px(W, 1), px(H, 1), level > 1);
  }

  // The eye passes need little, so their shaders are asked for while the street is still unpacking
  const eyes = Promise.all([baked.macro, baked.floaters, baked.field, renderer.init()]).then(([macro, floaters, field]) => {
    makeMacroMap(macro); shadows = new Shadows(studio ? 8192 : 4096, studio ? 3072 : 1024); T.field = plain(field, 512); post = new Post(rt, plain(floaters, EYE), T.field, HAND); size(); mark('eyes'); return [post.compile(renderer)];
  });
  // The largest files go first
  const streetP = baked.street(), scene = new THREE.Scene(), lit = Promise.all([baked.light, eyes]).then(([l]) => { makeSkyMap(l.sky); makeVolume(l.A, l.B); });
  const early: Promise<unknown>[] = [], castP = castTasks(baked, lit, (p) => { extra++; tick(); p.root.traverse((o) => { o.frustumCulled = false; }); renderer.setRenderTarget(rt); early.push(renderer.compileAsync(p.root, cam, scene)); renderer.setRenderTarget(null); });
  const [layers, street, signIm, people, [asked]] = await Promise.all([baked.layers(), streetP, baked.sign, castP, eyes, loadFruit(), lit]);
  pool.close(); mark('unpacked');
  const sign = new THREE.Texture(signIm); sign.flipY = false; sign.generateMipmaps = true; sign.minFilter = THREE.LinearMipmapLinearFilter; sign.anisotropy = 4; sign.needsUpdate = true;
  makeTextures(layers, 4);
  buildScene(street, sign, scene); const cast = new Cast(scene, people, sign), gulls = new Gulls();
  scene.add(gulls.group, dust());
    const at3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  post.movers = [{ o: cast.gran.by.foreR, c: at3(-10, -2, 0), r: 0.17 }, { o: cast.gran.by.handR, c: at3(-8, -2, 0), r: 0.135 }, { o: cast.ball, c: at3(0, 0, 0), r: 0.135 }, { o: cast.child.by.hips, c: at3(0, -4, 0), r: 0.68 }, { o: cast.seller.by.handR, c: at3(-8, -2, 0), r: 0.16 }, { o: cast.seller.by.foreR, c: at3(-12, -2, 0), r: 0.18 }, { o: cast.far[0].by.hips, c: at3(0, 0, 0), r: 0.95 }, { o: cast.far[1].by.hips, c: at3(0, 0, 0), r: 0.95 }, { o: cast.far[2].by.hips, c: at3(0, 0, 0), r: 0.95 }, { o: cast.seller.by.handL, c: at3(8, -2, 0), r: 0.16 }];
  cam.rotation.order = 'YXZ';

  const v = new THREE.Vector3(), dir = new THREE.Vector3();
  let aside = 0, seg = -1;
  function place(t: number) {
    const c = camera(t, calm, innerHeight > innerWidth);
    cam.position.set(...c.p);
    const at = rest(t, seg); if (at !== t) { const g = camera(at, calm, innerHeight > innerWidth); c.yaw = g.yaw; c.pitch = g.pitch; if (seg === 0) cam.position.set(...g.p); }
    // Make room for the closing words beside her
    if (innerWidth >= innerHeight) c.yaw -= aside * 0.25;
    dir.set(Math.sin(c.yaw) * Math.cos(c.pitch), Math.sin(c.pitch), -Math.cos(c.yaw) * Math.cos(c.pitch));
    cam.up.set(0, 1, 0); cam.lookAt(v.copy(cam.position).add(dir)); cam.rotateZ(c.roll); cam.updateMatrixWorld(true);
  }
  function drawScene(t: number, am: number, act = t, lost = 0) {
    VEIL.on.value = lost; VEIL.gaze.value.set(...gazeAt(act, H > W)); VEIL.aspect.value = W / H; VEIL.split.value = post.split.value;
    U.time.value = am; U.wind.value = calm ? 0.35 : 1;
    place(t); cast.pose(t, am, act); gulls.pose(am);
    pickLods(cam.position, studio ? 1e6 : (HAND ? Math.min(post.outH, 1852) : post.outH) * (innerHeight > innerWidth ? 0.6 : 1));
    const [f, s] = cast.focus(t);
    shadows.focus(renderer, scene, f, s);
    post.jitter(cam);
    renderer.setRenderTarget(rt); renderer.render(scene, cam);
    cam.updateProjectionMatrix();
  }
  function finish(t: number, am: number, w: Record<Cond, number>, dissolve: number, end: number, act = t) {
    for (const k of COND) post.w[k].value = w[k];
    // Attention rests on her face when the centre goes missing
    v.setFromMatrixPosition(cast.face.matrixWorld); v.y -= 0.02;
    const d = v.distanceTo(cam.position); v.project(cam);
    const g = smooth(41, 43.6, t);
    const [ex, ey] = gazeAt(act, H > W); post.gaze.value.set(ex + (v.x * 0.5) * g, ey - (v.y * 0.5) * g);
    const [lx, ly] = gazeLag(t, calm); post.lag.value.set(0.5 + lx, 0.5 + ly);
    post.seed.value = am;
    const near = smooth(44, 53, t);
    post.focus.value = near > 0 ? d - 0.08 : 30; post.aperture.value = near * 0.014;
    post.exposure.value = 1.2 - 0.17 * near + 0.1 * smooth(13, 16, t) * smooth(22, 20, t);
    post.fade.value = 1 - 0.1 * end; post.dissolve.value = dissolve;
    post.render(renderer, cam);
  }
  // The last picture before a cut
  function before(s: Shot) { aside = 0; seg = s.seg - 1; drawScene(s.prev, s.prev, s.prev, s.weights.glaucoma); finish(s.prev, s.prev, s.weights, 0, 0); }
  // One film frame from playback time alone
  function filmFrame(time: number, cut: boolean) {
    const s = shot(time, cut);
    if (s.joinAt >= 0 && joinDone !== s.joinAt) { post.hold(renderer, () => before(s)); joinDone = s.joinAt; }
    aside = ease(clamp(s.end)); seg = s.seg;
    drawScene(s.t, s.t + (s.t >= 60 ? time - (cut ? CUT : FILM) : 0), s.t, s.weights.glaucoma);
    finish(s.t, s.t + Math.max(0, time - (cut ? 200 : FILM)), s.weights, s.dissolve, s.end);
    ui.caption(s);
    return s;
  }
  let loopAt = 0, loopK = 0;
  const only = () => Object.fromEntries(COND.map((c) => [c, c === cond ? 1 : 0])) as Record<Cond, number>;
  // Life goes on in a window of time and melts into its own beginning
  function exploreFrame(dt: number, e: { cam: number; act?: [number, number] }, w: Record<Cond, number>) {
    aside = 0; seg = -1;
    let act = e.cam;
    if (e.act) {
      loopAt += dt;
      if (e.act[0] + loopAt > e.act[1]) { post.hold(renderer, () => { drawScene(e.cam, amb, e.act![1], w.glaucoma); finish(e.cam, amb, w, 0, 0, e.act![1]); }); loopAt = 0; loopK = 1; }
      act = e.act[0] + loopAt; loopK = Math.max(0, loopK - dt / 0.8);
    } else loopK = 0;
    drawScene(e.cam, amb, act, w.glaucoma);
    finish(e.cam, amb, w, loopK, 0, act);
  }

  function setSplit(x: number) { split = clamp(x, 0.02, 0.98); ui.split(split); if (mode === 'explore') post.split.value = split; }
  function pick(c: Cond) { cond = c; loopAt = 0; loopK = 0; ui.condition(c); }
  let turn = 0;
  function go(a: string) {
    if (a === 'credits') { void ui.openCredits(); return; }
    if (a === 'closecredits') { ui.credits.close(); return; }
    if (a === 'mute') { audio.mute(!audio.muted); const b = ui.tools.querySelector<HTMLElement>('[data-go=mute]')!; b.textContent = audio.muted ? 'Sound on' : 'Mute'; b.setAttribute('aria-pressed', String(audio.muted)); return; }
    const exit = ui.tools.querySelector<HTMLElement>('[data-go=skip]')!; post.split.value = -1; joinDone = -1; const mine = ++turn;
    if (a === 'play' || a === 'again') { audio.wake(); void mixP.then(() => { if (mine !== turn) return; mode = 'film'; clock = 0; audio.start(); if (silentNote() && !audio.muted) ui.note(); ui.show(ui.film); exit.hidden = false; ui.tools.classList.add('on'); loopAt = 0; }); return; } else if (a === 'explore') { mode = 'explore'; audio.stop(); ui.show(ui.exp); pick(cond); setSplit(split); } else { mode = 'open'; loopAt = loopK = 0; audio.stop(); ui.show(ui.open); }
    exit.hidden = true; ui.tools.classList.remove('on');
  }
  addEventListener('keydown', (e) => {
    if (ui.credits.open) return;
    if (mode === 'explore') {
      const i = COND.indexOf(cond);
      if (e.key === 'ArrowLeft') setSplit(split - 0.02); else if (e.key === 'ArrowRight') setSplit(split + 0.02);
      else if (e.key === 'ArrowUp') pick(COND[(i + 5) % 6]); else if (e.key === 'ArrowDown') pick(COND[(i + 1) % 6]); else if (e.key === 'Escape') go('home'); else return;
      e.preventDefault();
    } else if (e.key === 'm') go('mute'); else if (e.key === 'Escape' && mode !== 'open') go('home');
  });
  document.addEventListener('visibilitychange', () => { audio.pause(document.hidden); last = performance.now(); });
  // On a touch screen a new size waits for the next frame, so the picture never blinks
  let due = false; addEventListener('resize', () => { if (HAND) due = true; else size(); });

  tick(); extra++; mark('built');
  cast.pose(0, 0);
  await Promise.all([programs(), asked, ...early, cutMode && post.compileHold(renderer)]); people.forEach((p) => p.root.traverse((o) => { o.frustumCulled = true; })); shadows.bake(renderer, scene); extra++; tick();
  const none = Object.fromEntries(COND.map((c) => [c, 0])) as Record<Cond, number>;
  mark('compiled');
  // Warm every pass once so nothing compiles during the walk
  for (const t of [18, 24, 32, 38, 47, 56]) { drawScene(t, t); finish(t, t, { ...none, myopia: 1 }, 0, 0); }
  await idle(); mark('warm'); extra++; tick();
  // The sound is read last, away from the page; Play waits for it if someone is quicker. Without sound the film still runs on its own clock
  const m0 = performance.now(); mixP = audio.prepare(cutMode).then(() => { mixMs = performance.now() - m0; mark('sound'); }, () => {});

  // Build every shader side by side, also for things outside the first view
  async function programs() {
    const seen: THREE.Object3D[] = []; scene.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; seen.push(o); } });
    place(0); const a = shadows.compile(renderer, scene); renderer.setRenderTarget(rt); const b = renderer.compileAsync(scene, cam); renderer.setRenderTarget(null);
    mark('asked'); await Promise.all([a, b]); seen.forEach((o) => { o.frustumCulled = true; });
  }
  async function idle() { const b = renderer.backend as any; if (b.device) await b.device.queue.onSubmittedWorkDone(); else { const px = new Uint8Array(4); b.gl.readPixels(0, 0, 1, 1, b.gl.RGBA, b.gl.UNSIGNED_BYTE, px); } }
  // Measure real frame cost and choose the sharpest level that holds the frame rate
  async function cost() { const N = 4, a = performance.now(); for (let i = 0; i < N; i++) { drawScene(10 + i * 0.1, 10); finish(10, 10, { ...none, myopia: 1 }, 0, 0); } await idle(); return (performance.now() - a) / N; }
  if (!fixed && HAND) {
    // Only a first guess, and never less than the screen's full sharpness: this clock also counts waiting. The frames themselves decide later
    const quick = async () => { size(); drawScene(10, 10); finish(10, 10, none, 0, 0); await idle(); return (await cost()) < 16; };
    if (await quick()) { while (level > 1) { level--; if (!(await quick())) { level++; break; } } }
    size();
  } else if (!fixed) {
    // Climb while frames stay quick; the two sharpest levels need their own shaders
    const quick = async () => { size(); return (await cost()) < 14.5; };
    if (await quick()) { while (level > 2) { level--; if (!(await quick())) { level++; break; } } if (level === 2 && (await cost()) < 8) { level = 0; size(); await programs(); while (level < 2 && !(await quick())) level++; } } else while (level < LEVELS.length - 1) { level++; if (level === LEVELS.length - 1 || (await quick())) break; }
    size();
  }
  mark('levelled');
  size();

  let last = performance.now(), slow = 0, seen = 0;
  // Touch screens: how long frames take, the sharpest level still allowed, and the step being tried
  let beat = 1 / 60, pace = beat, best = 0, trial: { from: number; pace: number; left: number; up: boolean } | null = null, still = true;
  // The screen's own pace, from frames with nothing to draw: a phone saving power shows 30 a second whatever is asked of it
  async function listen() { const v: number[] = []; let was = await new Promise(requestAnimationFrame); for (let i = 0; i < 9; i++) { const n = await new Promise(requestAnimationFrame); v.push((n - was) / 1000); was = n; } pace = beat = clamp(v.sort((a, b) => a - b)[4], 1 / 60, 1 / 28); }
  function pacing(raw: number) {
    slow = raw > beat * 1.29 ? slow + 1 : Math.max(0, slow - 0.6);
    pace += (Math.min(raw, 0.1) - pace) * 0.06; seen++;
    const to = (l: number) => { level = l; slow = seen = 0; due = true; };
    if (trial && --trial.left < 0) {
      const t = trial; trial = null;
      // A sharper level that holds stays; one that does not goes back and is not asked for again
      if (t.up) { if (pace > beat * 1.11) { best = t.from; to(t.from); } }
      // Drawing less must help. If three steps do not, something else sets the pace, such as a phone saving power, so the sharpness comes back
      else if (pace > t.pace * 0.92) { if (level - t.from < 3 && level < TOUCH.length - 1) { to(level + 1); trial = { ...t, left: 50 }; } else { to(t.from); best = level; slow = -1e9; } }
    } else if (!trial && slow > 45 && level < TOUCH.length - 1) { trial = { from: level, pace, left: 50, up: false }; best = level + 1; to(level + 1); }
    else if (!trial && still && seen > 70 && pace < beat * 1.05 && level > best) { trial = { from: level, pace, left: 45, up: true }; to(level - 1); }
  }
  const label = q.get('info') === '1' ? ui.info() : null; let tick0 = 0, shown = 0;
  function loop(now: number) {
    requestAnimationFrame(loop);
    if (document.hidden || paused) { last = now; return; }
    const raw = (now - last) / 1000, dt = Math.min(raw, 0.1);
    last = now; amb += dt;
    if (HAND && still !== (mode === 'open' || mode === 'explore')) { still = !still; due = true; }
    if (due) { due = false; size(); }
    if (label && (shown++, now - tick0 > 500)) { label.textContent = `level ${level} · street ${post.rt.width}×${post.rt.height} · picture ${W}×${H} · ${Math.round((shown * 1000) / (now - tick0))} fps · ${gpu()}`; tick0 = now; shown = 0; }
    if (mode === 'film' || mode === 'end') {
      const a = audio.time(), wait = a === null && !record && audio.coming;
      // Follow the sound gently so frames stay evenly spaced
      const off = a === null ? 0 : a - clock;
      // Sound that comes back after a call joins the picture where it is now
      if (off < -0.4 && !record) { audio.join(clock + dt); clock += dt; }
      else if (!wait) clock += Math.abs(off) > 0.4 && a! > 0 ? off : dt * (1 + clamp(off * 0.8, -0.12, 0.12));
      const s = filmFrame(Math.max(0, clock), cutMode);
      if (s.end > 0.25 && mode === 'film') { mode = 'end'; ui.show(ui.end); ui.tools.querySelector<HTMLElement>('[data-go=skip]')!.hidden = true; }
    } else exploreFrame(dt, mode === 'explore' ? EXPLORE[cond] : HOME, mode === 'explore' ? only() : none);
    // Step down only when slow for a while; never step up mid-film
    if (HAND) { if (!fixed) pacing(raw); return; }
    slow = raw > 0.0215 ? slow + 1 : Math.max(0, slow - 0.6);
    seen++;
    if (!record && seen > 60 && slow > 45 && level < LEVELS.length - 1) { level++; slow = 0; seen = 0; size(); }
  }
  if (HAND && !fixed) await listen();
  if (!loaded()) return;
  const gpu = () => ((renderer.backend as any).isWebGPUBackend ? 'webgpu' : 'webgl2');
  ui.ready();
  if (!cutMode) void post.compileHold(renderer);
  const at = (time: number, cut = cutMode) => {
    paused = true; mode = 'film'; joinDone = -1; ui.show(ui.film); if (HAND) size();
    if (post.temporal) { post.forget(); for (let i = 0; i < 16; i++) filmFrame(time, cut); }
    const s = filmFrame(time, cut);
    if (s.end > 0.25) ui.show(ui.end);
  };
  Object.assign(window, {
    __film: { ground, at, camera, shot, SEGS, GRAN, length: cutMode ? CUT : FILM },
    __info: { ms: Math.round(performance.now() - t0), ends: pool.ends, timings: { ...pool.timings, mix: Math.round(mixMs) }, marks, backend: gpu(), get level() { return level; }, get mode() { return mode; }, get clock() { return clock; } },
    __r: { T, renderer, scene, cam, post, cast, U, drawScene, finish, none, idle, size, setLevel: (l: number) => { level = l; size(); }, render: (t = 10) => { drawScene(t, t); finish(t, t, shot(t, false).weights, 0, 0); } }, __look: (a: number[], b: number[], t: number, f: number) => { paused = true; ui.show(); size(); cast.pose(t, t); const [fc, fs] = cast.focus(t); shadows.focus(renderer, scene, fc, fs); U.time.value = t; cam.fov = f; cam.updateProjectionMatrix(); cam.position.set(a[0], a[1], a[2]); cam.up.set(0, 1, 0); cam.lookAt(b[0], b[1], b[2]); cam.updateMatrixWorld(true); pickLods(cam.position, 1080); renderer.setRenderTarget(rt); renderer.render(scene, cam); for (const k of COND) post.w[k].value = 0; post.focus.value = 30; post.aperture.value = 0; post.exposure.value = 1.05; post.dissolve.value = 0; post.fade.value = 1; post.render(renderer, cam); }, __ready: true,
  });
  if (studio) {
    paused = true; const [{ exporter }] = await Promise.all([import('./film/export'), mixP]), take = exporter(renderer, scene, cam, post, shadows, (t) => { filmFrame(t, cutMode); }, (t) => { const s = shot(t, cutMode); if (s.joinAt < 0 || joinDone === s.joinAt) return null; joinDone = s.joinAt; return () => before(s); }), E = (cutMode ? 25 : FILM) + 0.52;
    for (const l of [ui.film, ui.end]) l.style.transition = 'none';
    ui.show(ui.film, ui.end); mode = 'film';
    Object.assign(window, { __take: async (t: number, n: number) => { await take(t, n); const s = shot(t, cutMode), e = ease(clamp((t - E) / 1.8)); ui.caption(s); ui.end.style.opacity = String(e); if (e) ui.film.style.opacity = '0'; } });
  } else if (q.has('t')) at(Number(q.get('t')));
  else if (record) go('play');
  requestAnimationFrame((n) => { last = n; loop(n); });
}
boot().catch((e) => { console.error(e); if (navigator.onLine && startAgain()) return; (window as any).__err = String(e.stack ?? e); dead(); });
