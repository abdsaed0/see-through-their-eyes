import { clamp, rng, smooth } from '../gen/noise';
import { SEGS, camera, shot, steps, walked } from '../film/timeline';
import { BOUNCES, HIT, ROLLING, STOP, ballAt, paceAt } from '../film/ball';
import { DRIBBLE } from '../film/dribble';
import { THUDS, TOUCHES } from '../film/juggle';
import { DOOR, KNOCKS } from '../film/life';

const R = rng(314), B = rng(1849);

// Struck string: stretched partials, each fading at its own rate, plus felt noise
function note(ctx: BaseAudioContext, midi: number, soft: number) {
  const f0 = 440 * Math.pow(2, (midi - 69) / 12), sr = ctx.sampleRate, len = Math.floor(sr * 7), b = ctx.createBuffer(2, len, sr), B = 0.00035 * Math.pow(2, (midi - 60) / 18);
  for (let ch = 0; ch < 2; ch++) {
    const o = b.getChannelData(ch);
    for (let k = 1; k <= 14; k++) {
      const f = f0 * k * Math.sqrt(1 + B * k * k);
      if (f > 9000) break;
      const amp = (Math.pow(k, -1.25 - soft * 0.9) * Math.abs(Math.sin(Math.PI * k * 0.127))) / 0.4, t1 = (3.4 * Math.pow(261 / f0, 0.45)) / (1 + 0.32 * (k - 1)), t2 = t1 * 0.22;
      for (const det of [-0.35, 0.3]) {
        const w = (2 * Math.PI * (f + det * (ch ? 1 : 0.8) * Math.sqrt(k) * 0.5)) / sr, c = 2 * Math.cos(w), p = R() * 6.28;
        let a = Math.sin(p), z = Math.sin(p - w), e1 = 0.45, e2 = 0.55;
        const d1 = Math.exp(-1 / (t1 * sr)), d2 = Math.exp(-1 / (t2 * sr));
        for (let i = 0; i < len; i++) { const y = c * a - z; z = a; a = y; o[i] += y * amp * 0.09 * (e1 + e2); e1 *= d1; e2 *= d2; }
      }
    }
    let lp = 0;
    for (let i = 0; i < sr * 0.05; i++) { lp += 0.06 * (R() * 2 - 1 - lp); o[i] += lp * 0.35 * Math.exp(-i / (sr * 0.009)); }
    const at = sr * (0.004 + soft * 0.006);
    for (let i = 0; i < at; i++) o[i] *= i / at;
    for (let i = 0; i < sr; i++) o[len - 1 - i] *= i / sr;
  }
  return b;
}

function room(ctx: BaseAudioContext, sec: number) {
  const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const o = b.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < n; i++) { const t = i / n, k = 0.55 - 0.47 * Math.sqrt(t); lp += k * (R() * 2 - 1 - lp); o[i] = lp * Math.pow(1 - t, 2.6) * (i < 700 ? i / 700 : 1) * 0.5; }
    for (let e = 0; e < 7; e++) { const at = Math.floor(ctx.sampleRate * (0.011 + e * 0.0083 + R() * 0.005)); o[at] += (R() < 0.5 ? -1 : 1) * 0.35 * Math.pow(0.72, e); }
  }
  return b;
}

function noise(ctx: BaseAudioContext, sec: number, brown: number) {
  const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate), X = Math.floor(ctx.sampleRate * 0.6);
  for (let ch = 0; ch < 2; ch++) {
    const o = b.getChannelData(ch), raw = new Float32Array(n + X);
    let a = 0;
    for (let i = 0; i < n + X; i++) { a += brown * (R() * 2 - 1 - a); raw[i] = a / Math.sqrt(brown); }
    // Crossfade the ends so the loop has no seam
    for (let i = 0; i < n; i++) o[i] = i < X ? raw[i] * Math.sqrt(i / X) + raw[n + i] * Math.sqrt(1 - i / X) : raw[i];
  }
  return b;
}

// Film-time events mapped to playback time
const mapped = (t: number, cut: boolean): number[] => {
  if (!cut) return [t];
  return SEGS.flatMap(([c, f], i) => { const e = i < SEGS.length - 1 ? SEGS[i + 1][0] : 30, at = c + t - f; return at >= c && at < e ? [at] : []; });
};

type Note = [time: number, midi: number, level: number];
const SCORE: Note[] = [[1.2, 57, 0.5], [2.9, 64, 0.42], [5.0, 69, 0.36], [8.4, 62, 0.34], [11.0, 66, 0.28], [15.2, 55, 0.36], [17.8, 62, 0.26], [22.9, 52, 0.3], [26.0, 59, 0.24], [30.3, 50, 0.32], [33.0, 57, 0.2], [37.2, 55, 0.3], [39.6, 66, 0.2], [44.0, 47, 0.32], [47.4, 54, 0.22],
  [51.6, 50, 0.5], [51.9, 57, 0.42], [53.3, 66, 0.5], [54.9, 69, 0.42], [56.6, 73, 0.34], [58.3, 74, 0.38], [58.5, 62, 0.3], [61.2, 57, 0.28], [62.0, 66, 0.24], [64.4, 50, 0.24]];
const SCORE_CUT: Note[] = [[0.3, 57, 0.46], [1.9, 64, 0.36], [5.6, 55, 0.34], [9.4, 52, 0.32], [13.4, 50, 0.32], [17.3, 47, 0.34], [19.6, 54, 0.24], [22.3, 50, 0.48], [22.5, 57, 0.42], [23.6, 66, 0.48], [25.2, 69, 0.4], [26.8, 74, 0.36], [28.6, 62, 0.28], [31, 57, 0.24]];

export function score(ctx: BaseAudioContext, out: AudioNode, t0: number, cut: boolean) {
  const len = cut ? 34 : 68, at = (t: number) => t0 + t;
  const tone = ctx.createBiquadFilter(); tone.type = 'lowpass'; tone.Q.value = 0.4;
  const bus = ctx.createGain(), wet = ctx.createConvolver(), wetG = ctx.createGain(), comp = ctx.createDynamicsCompressor();
  wet.buffer = room(ctx, 3.2); wetG.gain.value = 0.55;
  comp.threshold.value = -16; comp.ratio.value = 2.5; comp.attack.value = 0.02; comp.release.value = 0.3;
  bus.connect(tone); tone.connect(comp); wet.connect(wetG); wetG.connect(tone); const lift = ctx.createGain(); lift.gain.value = 2.3; comp.connect(lift); lift.connect(out);
  // The world closes in with each condition and opens when her face returns
  const N = len * 8, cv = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const w = shot((i / N) * len, cut, true).weights, m = Math.max(w.myopia * 0.55, w.colour * 0.35, w.glaucoma * 0.8, w.retina * 0.85, w.cataract * 0.9, w.macula);
    cv[i] = 15000 * Math.pow(480 / 15000, m);
  }
  tone.frequency.setValueCurveAtTime(cv, t0, len);

  const play = (buf: AudioBuffer, t: number, g: number, o: { pan?: number; wet?: number; f?: number; type?: BiquadFilterType; q?: number; rate?: number; dur?: number; decay?: number } = {}) => {
    const s = ctx.createBufferSource(), v = ctx.createGain(), p = ctx.createStereoPanner();
    s.buffer = buf; s.playbackRate.value = o.rate ?? 1; p.pan.value = o.pan ?? 0;
    let node: AudioNode = s;
    if (o.f) { const b = ctx.createBiquadFilter(); b.type = o.type ?? 'lowpass'; b.frequency.value = o.f; b.Q.value = o.q ?? 0.6; node.connect(b); node = b; }
    if (o.decay) { v.gain.setValueAtTime(0.0001, at(t)); v.gain.linearRampToValueAtTime(g, at(t) + 0.004); v.gain.setTargetAtTime(0.0001, at(t) + 0.005, o.decay); } else v.gain.value = g;
    node.connect(v); v.connect(p); p.connect(bus);
    if (o.wet) { const w = ctx.createGain(); w.gain.value = o.wet; p.connect(w); w.connect(wet); }
    s.start(at(t), o.dur ? R() * 3 : 0, o.dur);
    return v;
  };
  const white = noise(ctx, 5, 0.9), brown = noise(ctx, 11, 0.035);
  // Footsteps and rolling are hundreds of tiny bursts, so they are drawn straight into one track
  const SR = ctx.sampleRate, dry = ctx.createBuffer(2, len * SR, SR), echo = ctx.createBuffer(2, len * SR, SR), src = [white.getChannelData(0), white.getChannelData(1)], D = [dry.getChannelData(0), dry.getChannelData(1)], E = [echo.getChannelData(0), echo.getChannelData(1)];
  const burst = (t: number, g: number, o: { f: number; type?: 'bandpass'; q?: number; pan: number; wet: number; dur: number; decay: number }, r = R) => {
    const w = (2 * Math.PI * o.f) / SR, band = o.type === 'bandpass', Q = band ? o.q ?? 0.6 : Math.pow(10, (o.q ?? 0.6) / 20), al = Math.sin(w) / (2 * Q), cs = Math.cos(w), a0 = 1 + al, b0 = (band ? al : (1 - cs) / 2) / a0, b1 = band ? 0 : (1 - cs) / a0, b2 = band ? -b0 : b0, a1 = (-2 * cs) / a0, a2 = (1 - al) / a0;
    const from = Math.floor(r() * 3 * SR), i0 = Math.round(t * SR), n = Math.min(Math.floor(o.dur * SR), D[0].length - i0), z = [0, 0, 0, 0], th = o.pan > 0 ? o.pan * 1.5708 : (o.pan + 1) * 1.5708, c = Math.cos(th), s = Math.sin(th);
    for (let i = 0; i < n; i++) {
      const e = g * (i < 0.004 * SR ? i / (0.004 * SR) : Math.exp(-(i / SR - 0.005) / o.decay)), y = [0, 0];
      for (let k = 0; k < 2; k++) { const x = src[k][from + i], v = b0 * x + z[k * 2]; z[k * 2] = b1 * x - a1 * v + z[k * 2 + 1]; z[k * 2 + 1] = b2 * x - a2 * v; y[k] = v * e; }
      const L = o.pan > 0 ? y[0] * c : y[0] + y[1] * c, P = o.pan > 0 ? y[1] + y[0] * s : y[1] * s;
      D[0][i0 + i] += L; D[1][i0 + i] += P; E[0][i0 + i] += L * o.wet; E[1][i0 + i] += P * o.wet;
    }
  };

  // Sea: slow swells with a soft wash on each crest, nearer as we walk
  const bed = (f: number, q: number, type: BiquadFilterType, buf: AudioBuffer, amp: (t: number) => number, pan = 0, w = 0) => {
    const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(), p = ctx.createStereoPanner(), n = len * 10, c = new Float32Array(n);
    s.buffer = buf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; p.pan.value = pan;
    for (let i = 0; i < n; i++) { const t = (i / n) * len; c[i] = amp(t) * smooth(0, 2.5, t) * smooth(len, len - 6, t); }
    g.gain.setValueCurveAtTime(c, t0, len);
    s.connect(b); b.connect(g); g.connect(p); p.connect(bus);
    if (w) { const k = ctx.createGain(); k.gain.value = w; p.connect(k); k.connect(wet); }
    s.start(t0); s.stop(t0 + len);
  };
  const near = (t: number) => 0.25 + 0.75 * clamp(walked(Math.min(60, shot(t, cut, true).t)) / 54), swell = (t: number, p: number, per: number) => Math.pow(0.5 + 0.5 * Math.sin((t / per) * 6.283 + p), 2.2);
  bed(420, 0.3, 'lowpass', brown, (t) => near(t) * (0.05 + 0.075 * swell(t, 0, 7.6)));
  bed(1500, 0.35, 'bandpass', white, (t) => near(t) * near(t) * (0.0012 + 0.0085 * swell(t, -0.8, 7.6)), -0.15, 0.2);
  bed(2600, 0.4, 'bandpass', white, (t) => near(t) * near(t) * 0.0045 * swell(t, 2.1, 9.7), 0.3, 0.2);
  // Market murmur: far voices reduced to breath and cadence, mostly echo
  const people = (t: number) => { const d = walked(Math.min(60, shot(t, cut, true).t)); return 0.35 + 0.65 * smooth(26, 14, Math.abs(d - 18)); };
  for (const [f, p, s] of [[430, -0.5, 1], [620, 0.45, 2], [980, -0.1, 3]]) bed(f, 2.6, 'bandpass', brown, (t) => people(t) * 0.05 * Math.pow(Math.max(0, Math.sin(t * (2.3 + s * 0.41) + s) * Math.sin(t * (0.73 + s * 0.19) + s * 2) * 0.6 + 0.35 * Math.sin(t * 5.1 * (1 + s * 0.07))), 1.4) * (440 / f), p, 1.2);

  steps.flatMap((t) => mapped(t, cut)).forEach((t, i) => {
    const v = R.range(0.75, 1.1), side = i % 2 ? 0.09 : -0.09;
    burst(t, 0.055 * v, { f: R.range(260, 380), pan: side, wet: 0.16, dur: 0.2, decay: 0.028 });
    burst(t + 0.012, 0.012 * v, { f: R.range(1500, 2300), type: 'bandpass', q: 0.7, pan: side, wet: 0.14, dur: 0.2, decay: 0.034 });
    burst(t + R.range(0.1, 0.14), 0.0065 * v, { f: R.range(2200, 3400), type: 'bandpass', q: 0.8, pan: side, wet: 0.1, dur: 0.2, decay: 0.03 });
  });

  // Ball: a soft leather kick, small bounces, then rolling that carries on while unseen
  const thud = (t: number, g: number, f: number, pan: number) => {
    const o = ctx.createOscillator(), v = ctx.createGain(), p = ctx.createStereoPanner();
    o.frequency.setValueAtTime(f * 1.7, at(t)); o.frequency.exponentialRampToValueAtTime(f, at(t) + 0.05); p.pan.value = pan;
    v.gain.setValueAtTime(0.0001, at(t)); v.gain.linearRampToValueAtTime(g, at(t) + 0.003); v.gain.setTargetAtTime(0.0001, at(t) + 0.01, 0.045);
    o.connect(v); v.connect(p); p.connect(bus); const w = ctx.createGain(); w.gain.value = 0.35; p.connect(w); w.connect(wet);
    o.start(at(t)); o.stop(at(t) + 0.5);
    burst(t, g * 0.35, { f: 900, pan, wet: 0.3, dur: 0.1, decay: 0.014 }, B);
  };
  const panAt = (t: number, x: number, d: number) => clamp((Math.atan2(x - camera(t).p[0], d - walked(t)) - camera(t).yaw) * 1.4, -0.8, 0.8);
  // The ball has its own dice, and the shared ones move on as before, so every other sound stays put
  for (let i = cut ? 90 : 105; i--; ) R();
  const ballPan = (t: number) => { const b = ballAt(t); return panAt(t, b[0], -b[2]); };
  for (const [t, g, f] of [[HIT, 0.2, 105], ...BOUNCES.map((b, i) => [b.t, 0.2 * Math.sqrt(b.h), 125 + i * 5])]) for (const m of mapped(t, cut)) thud(m, g, f, ballPan(t));
  for (const m of mapped(ROLLING, cut)) for (let i = 0; ROLLING + i * 0.085 < STOP - 0.05; i++) {
    const s = i * 0.085, v = paceAt(ROLLING + s) / 1.3;
    if (!cut || m + s < 8.9) burst(m + s + B.jit(0.02), 0.012 * v * B.range(0.5, 1.2), { f: 260 + 420 * v, type: 'bandpass', q: 1.1, pan: ballPan(ROLLING + s), wet: 0.12, dur: 0.16, decay: 0.03 }, B);
  }

  // Small quiet lives: taps on the ball, knuckles on wood, a latch and a closing door; softer with distance
  const L = rng(77), away = (t: number, x: number, d: number) => { const c = camera(t).p; return 7 / (7 + Math.hypot(x - c[0], d - walked(t))); };
  const taps = [...TOUCHES.map((q) => [q.t, q.k === 'knee' ? 0.055 : q.k === 'sole' ? 0.035 : 0.075, q.k === 'knee' ? 92 : 128]), ...THUDS.map((q) => [q.t, 0.085 * Math.sqrt(Math.min(1, q.h)), 118]), ...DRIBBLE.map((q) => [q[0], 0.06, 122])];
  for (const [t, g, f] of taps) for (const m of mapped(t, cut)) { const b = ballAt(t); if (t > 0.1 && b[0] < 5) thud(m, g * away(t, b[0], -b[2]) * L.range(0.8, 1.1), f * L.range(0.95, 1.06), ballPan(t)); }
  const dd = DOOR.d0 + DOOR.w / 2, wood = (t: number, g: number, f: number, k = 1) => { for (const m of mapped(t, cut)) { const a = g * away(t, DOOR.leaf, dd), pan = panAt(t, DOOR.leaf, dd); thud(m, a, f, pan); burst(m, a * 0.5 * k, { f: f * 4.6, type: 'bandpass', q: 2.2, pan, wet: 0.4, dur: 0.14, decay: 0.02 }, L); } };
  KNOCKS.forEach((t, i) => wood(t, 0.075 * [0.85, 1, 0.9][i % 3], 185 + 9 * (i % 3)));
  for (const [t, g] of [[DOOR.open[0] - 0.1, 0.012], [DOOR.shut[1] + 0.02, 0.016]]) for (const m of mapped(t, cut)) burst(m, g * away(t, DOOR.leaf, dd) * 2, { f: 2300, type: 'bandpass', q: 3, pan: panAt(t, DOOR.leaf, dd), wet: 0.4, dur: 0.08, decay: 0.008 }, L);
  wood(DOOR.shut[1], 0.085, 96, 0.6);

  // Gulls: very far, almost all echo
  const gull = (t: number, f: number, pan: number, g: number) => {
    for (let i = 0; i < 3; i++) {
      const s = t + i * 0.36 + R.jit(0.04), o = ctx.createOscillator(), b = ctx.createBiquadFilter(), v = ctx.createGain(), p = ctx.createStereoPanner(), w = ctx.createGain();
      o.type = 'triangle'; b.type = 'bandpass'; b.frequency.value = f * 1.5; b.Q.value = 1.2; p.pan.value = pan; w.gain.value = 0.9;
      o.frequency.setValueAtTime(f * 0.86, at(s)); o.frequency.linearRampToValueAtTime(f * 1.12, at(s) + 0.07); o.frequency.exponentialRampToValueAtTime(f * 0.78, at(s) + 0.3);
      v.gain.setValueAtTime(0, at(s)); v.gain.linearRampToValueAtTime(g * (1 - i * 0.25), at(s) + 0.05); v.gain.linearRampToValueAtTime(0, at(s) + 0.3);
      o.connect(b); b.connect(v); v.connect(p); p.connect(w); w.connect(wet); o.start(at(s)); o.stop(at(s) + 0.35);
    }
  };
  if (cut) gull(23.4, 1250, 0.4, 0.022); else { gull(3.6, 1180, 0.35, 0.02); gull(40.9, 1320, 0.6, 0.014); gull(55.6, 1220, 0.45, 0.02); }

  const cache = new Map<string, AudioBuffer>();
  for (const [t, m, g] of cut ? SCORE_CUT : SCORE) { const soft = 1 - g, k = `${m}${soft > 0.6}`; if (!cache.has(k)) cache.set(k, note(ctx, m, soft > 0.6 ? 0.8 : 0.45)); play(cache.get(k)!, t, g * 0.5, { wet: 0.75, pan: (m - 60) * 0.012 }); }
  for (const [b, to] of [[dry, bus], [echo, wet]] as const) { const s = ctx.createBufferSource(); s.buffer = b; s.connect(to); s.start(t0); }
  return tone;
}
