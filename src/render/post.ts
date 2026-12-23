import * as THREE from 'three/webgpu';
import { Fn, If, Loop, agxToneMapping, clamp, select, cos, dot, exp, float, floor, fract, int, length, max, min, mix, mod, normalize, pow, screenCoordinate, screenUV, sin, smoothstep, sqrt, step, texture, uniform, uniformArray, vec2, vec3, vec4, abs } from './tsl';
import { T, U } from './env';

export function sceneTarget(w: number, h: number, samples: number, depthBuffer = true) {
  const rt = new THREE.RenderTarget(w, h, { type: THREE.HalfFloatType, samples, depthBuffer, generateMipmaps: false });
  rt.texture.minFilter = rt.texture.magFilter = THREE.LinearFilter;
  return rt;
}
const v3 = new THREE.Vector3();
const target = () => sceneTarget(4, 4, 0, false);
const quad = (node: any) => {
  const m = new THREE.NodeMaterial();
  m.fragmentNode = node; m.depthTest = m.depthWrite = false; m.fog = false;
  return new THREE.QuadMesh(m);
};

// AgX film response with a gentle grade: cool shadows, warm lights
export const film = Fn(([x]: any) => {
  const c: any = agxToneMapping(max(x, 0), float(1)).toVar();
  const l = dot(c, vec3(0.2126, 0.7152, 0.0722)).toVar();
  c.assign(max(mix(vec3(l), c, 1.27), 0));
  c.mulAssign(mix(vec3(0.94, 0.99, 1.09), vec3(1.03, 1.0, 0.955), smoothstep(0.02, 0.5, l)));
  return pow(max(c, 0.00001), vec3(1.3)).mul(1.2);
});
export const toSRGB = (c: any) => pow(clamp(c, 0.00001, 1), vec3(1 / 2.2));
const ign = (p: any) => fract(fract(dot(p, vec2(0.06711056, 0.00583715))).mul(52.9829189));

export const COND = ['myopia', 'colour', 'glaucoma', 'retina', 'cataract', 'macula'] as const;
export type Cond = (typeof COND)[number];

export class Post {
  // Condition weights 0..1 plus shared controls
  w = Object.fromEntries(COND.map((k) => [k, uniform(0)])) as Record<Cond, any>;
  gaze = uniform(new THREE.Vector2(0.5, 0.5));
  lag = uniform(new THREE.Vector2(0.5, 0.5));
  split = uniform(-1);
  focus = uniform(6);
  aperture = uniform(0);
  exposure = uniform(1.18);
  fade = uniform(1);
  dissolve = uniform(0);
  seed = uniform(0);
  shaftK = uniform(1);
  private aspect = uniform(16 / 9);
  private tanH = uniform(new THREE.Vector2(0.5, 0.3));
  private invView: any = uniform(new THREE.Matrix4());
  private camPos = uniform(new THREE.Vector3());
  private px = uniform(new THREE.Vector2(1 / 1280, 1 / 720));
  private aoR = uniform(1);

  // Steady picture gathered over several slightly shifted frames
  private hist = [target(), target()]; private flip = 0; private prevVP: any = uniform(new THREE.Matrix4()); private jit = uniform(new THREE.Vector2()); private inPx = uniform(new THREE.Vector2(1, 1)); private outPx = uniform(new THREE.Vector2(1, 1));
  private crisp = uniform(0); private keep = uniform(0); private views: any[] = []; private qTemporal; private histN: any; frame = 0; temporal = false; outH = 720; outW = 1280;
  // Used only by the film export
  out: THREE.RenderTarget | null = null; nudge: [number, number] | null = null; spin = uniform(0);
  // Things that move by themselves, followed so their old picture moves with them
  movers: { o: THREE.Object3D; c: THREE.Vector3; r: number }[] = [];
  private moves = Array.from({ length: 10 }, () => ({ at: uniform(new THREE.Vector4(0, -99, 0, 0)) as any, by: uniform(new THREE.Matrix4()) as any, was: new THREE.Matrix4() }));
  private crowd: any = uniform(new THREE.Vector4(0, -99, 0, 0));
  aux = target(); auxB = target(); boke = target(); past = target(); private held = target();
  down = [target(), target(), target(), target(), target()];
  up = [target(), target(), target(), target()];
  private gap = target(); private gapB = target(); private qGap; private qGapB;
  private qAux; private qAuxB; private qDown: THREE.QuadMesh[]; private qUp: THREE.QuadMesh[]; private qBoke; private qFinal; private qPast;

  // How a touch screen gathers its picture: width of the filter, share of a new frame, how far the old picture may differ. x while moving, y while still
  grip = { width: uniform(new THREE.Vector2(1.4, 3)), share: uniform(new THREE.Vector2(0.3, 0.2)), least: uniform(new THREE.Vector2(0.05, 0.012)), slack: uniform(new THREE.Vector2(1.4, 2.6)) }; private rest = uniform(0); private kept: THREE.RenderTarget | null = null;

  constructor(public rt: THREE.RenderTarget, floaters: THREE.Texture, field: THREE.Texture, private hand = false) {
    // A finished picture needs no more than the screen itself holds
    if (hand) for (const t of [this.past, this.held]) t.texture.type = THREE.UnsignedByteType;
    const src = (t: THREE.RenderTarget) => { if (t !== rt) return (uv: any) => texture(t.texture, uv).level(0); const base: any = texture(rt.texture); this.views.push(base); return (uv: any) => base.sample(uv).level(0); };
    const S = src(rt), ray = (uv: any) => vec3(uv.x.mul(2).sub(1).mul(this.tanH.x), uv.y.mul(-2).add(1).mul(this.tanH.y), -1);

    // Ambient occlusion from mirrored depth pairs, plus sunlight marched through the haze
    this.qAux = quad(Fn(() => {
      const uv = screenUV, d = S(uv).a.toVar(), dir = ray(uv), z = d.div(length(dir)).toVar(), iz = float(1).div(max(z, 0.05)).toVar();
      const j = ign(floor(screenCoordinate.xy).add(this.spin)).toVar(), occ = float(0).toVar();
      const invZ = (o: any) => { const u2 = uv.add(o); return length(ray(u2)).div(max(S(u2).a, 0.05)); };
      for (const [rad, wt] of [[0.34, 0.42], [0.08, 0.4]]) {
        const rr = clamp(float(rad).mul(iz).mul(0.5).div(this.tanH.y), 0.004, 0.09).toVar();
        for (let i = 0; i < 4; i++) {
          const a = j.mul(3.14159).add((i * Math.PI) / 4), q = rr.mul(((i * 0.37 + 0.25) % 1) * 0.7 + 0.3);
          const o = vec2(cos(a).div(this.aspect), sin(a)).mul(q).toVar();
          const e = invZ(o).add(invZ(o.negate())).mul(0.5).sub(iz).mul(z).mul(z).toVar();
          occ.addAssign(smoothstep(0.004, 0.55, e.div(rad)).mul(smoothstep(2.4, 0.8, e.div(rad))).mul(wt));
        }
      }
      const ao = clamp(float(1).sub(occ.mul(0.5).mul(exp(z.mul(-0.03)))), 0.25, 1);
      const wd = this.invView.mul(vec4(normalize(dir), 0)).xyz.toVar(), end = min(d, 46), n = 9, st = end.div(n).toVar(), acc = float(0).toVar();
      for (let i = 0; i < n; i++) {
        const t = st.mul(j.add(i)), p = this.camPos.add(wd.mul(t)).toVar(), c = U.shadowM.mul(vec4(p, 1)).xyz;
        acc.addAssign(texture(T.shadow, c.xy).compare(c.z).level(0).mul(exp(t.mul(-0.03))));
      }
      const mu = max(dot(wd, U.sunDir), 0);
      return vec4(ao, acc.mul(st).mul(mix(0.0035, 0.032, pow(mu, 4)).add(pow(mu, 24).mul(0.03))), z, 1);
    })());
    const A = src(this.aux);
    this.qAuxB = quad(Fn(() => {
      const uv = screenUV, c = A(uv).toVar(), sum = vec3(0).toVar(), sh = float(0).toVar();
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
        const s = A(uv.add(this.px.mul(vec2(x - 1.5, y - 1.5)).mul(this.aoR))).toVar();
        const w = exp(abs(s.z.sub(c.z)).div(c.z.mul(0.05).add(0.02)).negate()).add(0.001);
        sum.addAssign(vec3(s.x.mul(w), w, 0)); sh.addAssign(s.y);
      }
      return vec4(sum.x.div(sum.y), sh.div(16), 0, 1);
    })());

    const texel = (t: THREE.RenderTarget) => { const u = uniform(new THREE.Vector2(1, 1)); this.onSize.push(() => u.value.set(1 / t.width, 1 / t.height)); return u; };
    this.qDown = this.down.map((_, i) => {
      const from = i ? this.down[i - 1] : rt, f = src(from), t = texel(from);
      return quad(Fn(() => {
        const s = (x: number, y: number) => f(screenUV.add(t.mul(vec2(x, y)))).rgb;
        if (!i) {
          const k = (x: number, y: number, w: number) => { const q = s(x, y).toVar(), g = float(w).div(dot(q, vec3(0.3, 0.6, 0.1)).mul(0.6).add(1)); return vec4(q.mul(g), g); };
          const q: any = k(0, 0, 4).add(k(-1, -1, 1)).add(k(1, -1, 1)).add(k(-1, 1, 1)).add(k(1, 1, 1)).add(k(-2, 0, 0.5)).add(k(2, 0, 0.5)).add(k(0, 2, 0.5)).add(k(0, -2, 0.5));
          return vec4(min(q.xyz.div(q.w), vec3(40)), 1);
        }
        const c: any = s(0, 0).mul(4).add(s(-1, -1)).add(s(1, -1)).add(s(-1, 1)).add(s(1, 1)).add(s(-2, 0).add(s(2, 0)).add(s(0, 2)).add(s(0, -2)).mul(0.5)).div(10);
        return vec4(min(c, vec3(40)), 1);
      })());
    });
    // Each level blends its own scale with the wider one below it
    this.qUp = this.up.map((_, i) => {
      const lo = i === 3 ? this.down[4] : this.up[i + 1], L = src(lo), H = src(this.down[i]), t = texel(lo);
      return quad(Fn(() => {
        const s = (x: number, y: number) => L(screenUV.add(t.mul(vec2(x, y)))).rgb;
        const b = s(0, 0).mul(4).add(s(-1, 0).add(s(1, 0)).add(s(0, 1)).add(s(0, -1)).mul(2)).add(s(-1, -1)).add(s(1, -1)).add(s(-1, 1)).add(s(1, 1)).div(16);
        return vec4(mix(H(screenUV).rgb, b, 0.62), 1);
      })());
    });

    // Defocus: disc gather whose size follows real focus error
    const ringN = 40, taps = Array.from({ length: ringN }, (_, i) => new THREE.Vector2(Math.cos(i * 2.399963) * Math.sqrt((i + 0.5) / ringN), Math.sin(i * 2.399963) * Math.sqrt((i + 0.5) / ringN)));
    const disc = uniformArray(taps, 'vec2'), D0 = src(this.down[0]);
    const coc = (d: any) => {
      const near = float(1).div(max(d, 0.1));
      const short = max(float(0.175).sub(near), 0).mul(0.135).mul(this.w.myopia);
      return max(short, abs(float(1).div(this.focus).sub(near)).mul(this.aperture)).min(0.03);
    };
    this.qBoke = quad(Fn(() => {
      const uv = screenUV, d = S(uv).a.toVar(), c0 = coc(d).toVar();
      const sum = vec3(0).toVar(), wt = float(0).toVar(), R = max(c0, 0.0015).toVar();
      Loop({ start: int(0), end: int(ringN) }, ({ i }: any) => {
        const o = disc.element(i), uv2 = uv.add(o.mul(R).div(vec2(this.aspect, 1))), d2 = S(uv2).a, c2 = coc(d2);
        // Sharp things in front must not smear into the soft distance
        const ok = mix(smoothstep(0, 0.6, c2.div(R)), float(1), step(d.mul(0.92), d2)), s = D0(uv2).rgb;
        const l = max(max(s.x, s.y), s.z), k = ok.mul(l.mul(0.55).add(1)).add(0.0005);
        sum.addAssign(min(s, vec3(7)).mul(k)); wt.addAssign(k);
      });
      return vec4(sum.div(wt), c0);
    })());

    this.qPast = quad(texture(this.held.texture, screenUV));

    // Glaucoma: what is missing (x) and the softening around it (y), fixed to the gaze
    const lost = (q: any) => texture(field, q.mul(vec2(mix(0.75, 0.56, step(1, this.aspect)), 0.62)).add(0.5)).level(0).xy;
    // Each gap is filled only with colours from outside it, nearest first
    const far = 96, web = uniformArray(Array.from({ length: far }, (_, i) => { const r = 0.42 * ((i + 0.5) / far) ** 0.7; return new THREE.Vector3(Math.cos(i * 2.399963) * r, Math.sin(i * 2.399963) * r, 1 / (r * r + 0.0016) ** 2); }), 'vec3'), D3 = src(this.down[3]);
    this.qGap = quad(Fn(() => {
      const uv = screenUV, sc = min(this.aspect, 1).toVar(), sum = vec3(0).toVar(), wt = float(0).toVar();
      Loop({ start: int(0), end: int(far) }, ({ i }: any) => {
        const o = web.element(i), u2 = uv.add(o.xy.mul(sc).div(vec2(this.aspect, 1))).toVar(), m = lost(u2.sub(this.gaze).mul(vec2(this.aspect, 1)).div(sc)), e = smoothstep(0, 0.03, min(min(u2.x, u2.y), min(u2.x.oneMinus(), u2.y.oneMinus())));
        const s = D3(clamp(u2, 0.005, 0.995)).rgb.toVar(), k = pow(max(m.x.oneMinus(), 0), 2).add(0.002).mul(e.add(0.001)).mul(o.z).div(dot(s, vec3(0.3, 0.6, 0.1)).add(0.5));
        sum.addAssign(s.mul(k)); wt.addAssign(k);
      });
      return vec4(sum.div(wt), 1);
    })());
    const tent = (t: THREE.RenderTarget, st: number) => { const f = src(t), px = texel(t); return (uv: any) => { let q: any = null; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const v = f(uv.add(px.mul(vec2(x, y)).mul(st))).rgb.mul((2 - Math.abs(x)) * (2 - Math.abs(y)) / 16); q = q ? q.add(v) : v; } return q; }; };
    const gapA = tent(this.gap, 2), gapF = tent(this.gapB, 1);
    this.qGapB = quad(Fn(() => vec4(gapA(screenUV), 1))());

    // Rebuild a full picture from jittered low-resolution frames
    this.histN = texture(this.hist[0].texture);
    this.qTemporal = quad(Fn(() => {
      const uv = screenUV, sz = float(1).div(this.inPx), q = uv.add(this.jit).mul(sz).toVar(), c0 = floor(q).add(0.5).toVar();
      const sum = vec4(0).toVar(), m1 = vec3(0).toVar(), m2 = vec3(0).toVar(), near = float(1e5).toVar(), mid = float(0).toVar(), best = float(0).toVar(), still = float(this.rest).toVar(), walks = float(0).toVar(), pick = (v: any) => mix(v.x, v.y, still);
      // On a touch screen the filter is as fine as the finished picture, not as the street behind it
      const fine: any = hand ? this.inPx.div(this.outPx).mul(this.inPx.div(this.outPx)).x.mul(pick(this.grip.width)).toVar() : null;
      const squash = (c: any) => c.div(max(max(c.x, c.y), c.z).add(1)), deep = vec3(0, 1e5, 0).toVar();
      for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) {
        if (x && y) continue;
        const at = c0.add(vec2(x, y)), s: any = texture(rt.texture, at.mul(this.inPx)).level(0).toVar(), dl = at.sub(q), w = exp(dot(dl, dl).mul(hand ? fine.negate() : -2.6)).toVar(), c = squash(max(s.rgb, 0)).toVar();
        sum.addAssign(vec4(c, 1).mul(w)); m1.addAssign(c); m2.addAssign(c.mul(c)); near.assign(min(near, s.a));
        if (hand) { const q = float(1).div(max(s.a, 0.05)).toVar(); deep.assign(vec3(deep.x.add(q.mul(w)), min(deep.y, q), max(deep.z, q))); }
        if (!x && !y) { mid.assign(s.a); best.assign(w); }
      }
      const cur = sum.xyz.div(hand ? max(sum.w, 1e-6) : sum.w).toVar(), mean = hand ? m1.div(5).toVar() : m1.div(5), sd = sqrt(max(m2.div(5).sub(mean.mul(mean)), 0)).mul(hand ? 1 : 1.3).add(0.002).toVar();
      const wp = this.camPos.add(this.invView.mul(vec4(normalize(ray(uv)), 0)).xyz.mul(near)).toVar(), wo: any = wp.toVar();
      if (hand) {
        // One ball around everyone who moves; most of the picture is outside it
        const by = (m: any) => { If(length(wp.sub(m.at.xyz)).lessThan(m.at.w), () => { wo.assign(m.by.mul(vec4(wp, 1)).xyz); }); };
        If(length(wp.sub(this.crowd.xyz)).lessThan(this.crowd.w), () => { this.moves.forEach(by); });
      } else for (const m of this.moves) wo.assign(select(length(wp.sub(m.at.xyz)).lessThan(m.at.w), m.by.mul(vec4(wp, 1)).xyz, wo));
      // People who walk are never treated as a still picture
      if (hand) {
        walks.assign(step(0.0002, length(wo.sub(wp))));
        // The ball around a person also holds some street, which did not move: keep whichever old place looks like what is here now
        If(walks.greaterThan(0.5), () => {
          const off = (at: any) => { const c: any = this.prevVP.mul(vec4(at, 1)).toVar(), h: any = this.histN.sample(vec2(c.x.div(c.w).mul(0.5).add(0.5), c.y.div(c.w).mul(-0.5).add(0.5))).level(0).toVar(), e = abs(squash(max(h.rgb, 0)).sub(mean)).div(sd.add(0.01)).toVar(), z = float(1).div(max(h.a, 0.05)).toVar(); return max(max(e.x, e.y), e.z).add(smoothstep(0.01, 0.06, max(deep.y.sub(z), z.sub(deep.z)).div(deep.y)).mul(4)).toVar(); };
          const stayed = off(wp), moved = off(wo);
          If(stayed.add(0.5).lessThan(moved), () => { wo.assign(wp); walks.assign(smoothstep(0.4, 1.4, stayed)); still.assign(0); });
        });
        still.mulAssign(walks.oneMinus()); sd.mulAssign(pick(this.grip.slack));
      }
      const cl: any = this.prevVP.mul(vec4(wo, 1)).toVar(), pu = vec2(cl.x.div(cl.w).mul(0.5).add(0.5), cl.y.div(cl.w).mul(-0.5).add(0.5)).toVar();
      const inside = step(0, pu.x).mul(step(pu.x, 1)).mul(step(0, pu.y)).mul(step(pu.y, 1)).mul(this.keep).toVar();
      // Sharp cubic read of the last picture
      const o = float(1).div(this.outPx), p1 = floor(pu.mul(o).sub(0.5)).add(0.5).toVar(), f = pu.mul(o).sub(p1).toVar();
      const w0 = f.mul(f.mul(f.mul(-0.5).add(1)).sub(0.5)), w1 = f.mul(f).mul(f.mul(1.5).sub(2.5)).add(1), w2 = f.mul(f.mul(f.mul(-1.5).add(2)).add(0.5)), w3 = f.mul(f).mul(f.mul(0.5).sub(0.5));
      const w12 = w1.add(w2).toVar(), t0 = p1.sub(1).mul(this.outPx).toVar(), t3 = p1.add(2).mul(this.outPx).toVar(), t12 = p1.add(w2.div(w12)).mul(this.outPx).toVar(), H = (u: any) => this.histN.sample(u).level(0).rgb;
      const k = [w12.x.mul(w0.y), w0.x.mul(w12.y), w12.x.mul(w12.y), w3.x.mul(w12.y), w12.x.mul(w3.y)], kt = k[0].add(k[1]).add(k[2]).add(k[3]).add(k[4]);
      const old: any = H(vec2(t12.x, t0.y)).mul(k[0]).add(H(vec2(t0.x, t12.y)).mul(k[1])).add(H(vec2(t12.x, t12.y)).mul(k[2])).add(H(vec2(t3.x, t12.y)).mul(k[3])).add(H(vec2(t12.x, t3.y)).mul(k[4])).div(kt).toVar();
      old.assign(squash(max(old, 0)));
      // Pull stale colour back to what is there now
      const dv = old.sub(mean).toVar(), un = abs(dv.div(sd)), mx = max(max(un.x, un.y), un.z);
      old.assign(select(mx.greaterThan(1), mean.add(dv.div(mx)), old));
      const share = hand ? max(best.mul(pick(this.grip.share)), pick(this.grip.least)) : clamp(best.mul(0.17), 0.035, 0.2), keep = inside.mul(float(1).sub(share)).toVar();
      if (hand) {
        // Where someone has just moved away, or the colour is far off, the old picture is dropped and the new one drawn softly, without steps
        const was = float(1).div(max(this.histN.sample(pu).level(0).a, 0.05)).toVar(), gone = max(smoothstep(0.03, 0.12, max(deep.y.sub(was), was.sub(deep.z)).div(deep.y)), max(smoothstep(1.6, 5, mx).mul(0.6), smoothstep(0.7, 1.8, mx).mul(walks).mul(0.8))).toVar(), fresh = max(max(gone, inside.oneMinus()), walks.mul(0.85)).toVar();
        // One small frame has stepped edges, so it is read along the edge, never across it
        If(fresh.greaterThan(0.01), () => {
          const tap = (o: any) => squash(max((texture(rt.texture, q.add(o).mul(this.inPx)).level(0) as any).rgb, 0)).toVar() as any, lum = (c: any) => dot(c, vec3(0.3, 0.6, 0.1));
          const mc = tap(vec2(0, 0)), nw = lum(tap(vec2(-1, -1))).toVar(), ne = lum(tap(vec2(1, -1))).toVar(), sw = lum(tap(vec2(-1, 1))).toVar(), se = lum(tap(vec2(1, 1))).toVar(), lm = lum(mc).toVar();
          const lo = min(lm, min(min(nw, ne), min(sw, se))), hi = max(lm, max(max(nw, ne), max(sw, se)));
          const along: any = vec2(sw.add(se).sub(nw).sub(ne), nw.add(sw).sub(ne).sub(se)).toVar();
          along.assign(clamp(along.div(min(abs(along.x), abs(along.y)).add(max(nw.add(ne).add(sw).add(se).mul(0.03), 0.008))), -6, 6));
          const a = tap(along.mul(-1 / 6)).add(tap(along.mul(1 / 6))).mul(0.5).toVar(), b = a.mul(0.5).add(tap(along.mul(-0.5)).add(tap(along.mul(0.5))).mul(0.25)).toVar(), lb = lum(b).toVar();
          cur.assign(mix(cur, select(lb.lessThan(lo).or(lb.greaterThan(hi)), a, b), fresh));
        });
        keep.mulAssign(gone.oneMinus()); mid.assign(float(1).div(mix(deep.x.div(max(sum.w, 1e-6)), clamp(was, deep.y, deep.z), keep)));
      }
      const res: any = mix(cur, old, keep).toVar();
      return vec4(res.div(max(float(1).sub(max(max(res.x, res.y), res.z)), 0.008)), mid);
    })());
    const X = src(this.auxB), up0 = src(this.up[0]), up1 = src(this.up[1]), up2 = src(this.up[2]), up3 = src(this.up[3]), bk = src(this.boke), dn1 = src(this.down[1]), dn2 = src(this.down[2]), dn4 = src(this.down[4]), PST = src(this.past);
    const W = this.w;
    this.qFinal = quad(Fn(() => {
      const uv0 = screenUV, side = step(this.split, uv0.x).toVar(), uv: any = uv0.toVar();
      const g = uv0.sub(this.gaze).mul(vec2(this.aspect, 1)).toVar(), r = length(g).toVar();
      const scale = min(this.aspect, 1.0).toVar(), gv = g.div(scale).toVar(), rv = r.div(scale).toVar();
      // Macular: straight lines bend around the lost centre
      const mac = W.macula.mul(side).toVar(), smudge = float(0).toVar();
      If(mac.greaterThan(0.001), () => {
        const f = texture(field, gv.mul(0.62).add(0.5).add(vec2(sin(this.seed.mul(0.31)), cos(this.seed.mul(0.23))).mul(0.012))).level(0).toVar();
        const wv = f.zw.sub(0.5), ring = smoothstep(0.4, 0.13, rv);
        const pinch = gv.mul(ring.mul(0.1)).mul(sin(rv.mul(18).add(f.z.mul(7))).mul(0.4).add(0.5));
        uv.addAssign(wv.mul(0.066).mul(ring).sub(pinch).mul(mac).mul(scale).div(vec2(this.aspect, 1)));
        smudge.assign(smoothstep(0.142, 0.056, rv.add(wv.x.mul(0.1)).add(wv.y.mul(0.06))).mul(mac));
      });
      const s0 = S(uv).toVar(), c: any = s0.rgb.toVar(), x = X(uv).toVar();
      // Gathered pictures lose a little bite; give it back
      If(this.crisp.greaterThan(0), () => {
        const n = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, b]) => S(uv.add(this.outPx.mul(vec2(a, b)))).rgb.toVar() as any), av = n[0].add(n[1]).add(n[2]).add(n[3]).mul(0.25), lo = min(min(n[0], n[1]), min(n[2], n[3])), hi = max(max(n[0], n[1]), max(n[2], n[3]));
        c.assign(clamp(c.add(c.sub(av).mul(this.crisp)), min(lo, c).mul(0.9), max(hi, c).mul(1.1)));
      });
      const co = coc(s0.a).mul(max(side, step(0.0001, this.aperture))).toVar();
      const l0 = dot(c, vec3(0.3, 0.6, 0.1));
      c.mulAssign(mix(float(1), x.x, mix(0.9, 0.3, smoothstep(0.25, 1.6, l0))));
      If(co.greaterThan(0.0012), () => { c.assign(mix(c, bk(uv).rgb, smoothstep(0.0012, 0.0042, co))); });
      const soft: any = up1(uv).rgb.toVar(), wide = up3(uv).rgb.toVar();

      const gl = W.glaucoma.mul(side).toVar();
      If(gl.greaterThan(0.001), () => {
        // Detail softens step by step, then the surrounding colours close the gap
        const f = lost(gv).toVar(), b = f.y.mul(gl).toVar();
        // Blurred pictures hold no contact shading, so they are darkened to match
        const lum = (q: any) => dot(q, vec3(0.3, 0.6, 0.1)), even = (q: any) => q.mul(mix(0.8, 1, smoothstep(0.2, 1.5, lum(q)))), deep = up2(uv).rgb.toVar();
        const calm = c.toVar();
        c.assign(mix(c, even(up0(uv).rgb), smoothstep(0.02, 0.2, b)));
        c.assign(mix(c, even(soft), smoothstep(0.12, 0.42, b)));
        c.assign(mix(c, even(deep), smoothstep(0.35, 0.75, b)));
        // On the ground nothing is guessed: what stood there was never drawn, so the bare paving only loses its detail
        const low: any = smoothstep(0.02, 0.08, gv.y).mul(smoothstep(-0.06, 0.03, gv.x)).toVar(), fill = even(gapF(uv)).toVar();
        const floor = even(mix(mix(up0(uv).rgb, soft, smoothstep(0.1, 0.6, b)), deep, smoothstep(0.55, 1, b).mul(0.45)));
        const wall = fill.mul(pow(clamp(lum(deep).div(max(lum(wide), 0.01)), 0.7, 1.35), float(0.45)));
        c.assign(mix(mix(c, wall, f.x.mul(smoothstep(0.35, 1, gl))), mix(calm, floor, smoothstep(0, 0.8, b)), low));
      });

      const re = W.retina.mul(side).toVar();
      If(re.greaterThan(0.001), () => {
        const q = uv0.sub(0.5).mul(vec2(this.aspect, 1)).div(scale), lg = this.lag.sub(0.5);
        const at = (k: number, sc: number, off: number, t: number) => q.mul(sc).add(lg.mul(k)).add(vec2(sin(this.seed.mul(t)).mul(0.02), this.seed.mul(0.004).add(cos(this.seed.mul(t * 0.7)).mul(0.016)))).add(0.5 + off);
        const a = texture(floaters, at(0.55, 0.6, 0, 0.5)).level(1.7).toVar(), b = texture(floaters, at(0.85, 0.42, 0.06, 0.37)).level(2.6).toVar(), e = texture(floaters, at(1.15, 0.5, -0.05, 0.6)).level(0.6).toVar();
        const pb = smoothstep(0.25, 0.8, e.w).mul(re);
        c.assign(mix(c, mix(dn1(uv).rgb, up1(uv).rgb, 0.6), pb.mul(0.92)));
        const k = smoothstep(0.08, 0.92, a.x).mul(0.96), k2 = b.y.mul(0.78), k3 = e.z.mul(0.62).add(b.z.mul(0.5));
        c.mulAssign(mix(vec3(1), vec3(0.05, 0.032, 0.03), k.mul(re)));
        c.mulAssign(mix(vec3(1), vec3(0.2, 0.15, 0.14), k2.mul(re)));
        c.mulAssign(mix(vec3(1), vec3(0.14, 0.09, 0.08), clamp(k3, 0, 1).mul(re)));
      });

      c.addAssign(vec3(1.0, 0.8, 0.56).mul(x.y).mul(this.shaftK));
      c.assign(mix(c, up0(uv).rgb, 0.035));

      const ca = W.cataract.mul(side).toVar();
      If(ca.greaterThan(0.001), () => {
        c.assign(mix(c, mix(dn2(uv).rgb, soft, 0.55), ca.mul(0.62)));
        const veil = min(wide.mul(0.6).add(dn4(uv).rgb.mul(0.35)), 1.9), ld = dot(veil, vec3(0.3, 0.6, 0.1));
        // Lens yellowing, then stray light that rises with scene brightness
        c.assign(mix(c, c.mul(vec3(0.98, 0.79, 0.44)), ca));
        c.assign(mix(c, vec3(ld).mul(vec3(1.05, 0.84, 0.5)).mul(0.55).add(c.mul(0.5)), ca.mul(0.8)));
        c.addAssign(vec3(1.0, 0.82, 0.5).mul(ca).mul(ld.mul(0.2).add(min(max(soft.sub(1.6), 0).mul(0.45), 2.2)).add(0.05)));
      });

      If(smudge.greaterThan(0.001), () => {
        const around = up3(uv).rgb.mul(0.6).add(dn4(uv).rgb.mul(0.4)), lm = dot(around, vec3(0.3, 0.6, 0.1));
        c.assign(mix(c, up2(uv).rgb, smoothstep(0, 0.45, smudge)));
        c.assign(mix(c, mix(vec3(lm), around, 0.45).mul(vec3(0.56, 0.54, 0.55)), smoothstep(0.2, 1, smudge).mul(0.94)));
      });

      const de = W.colour.mul(side).toVar();
      If(de.greaterThan(0.001), () => {
        // Machado 2009, deuteranopia, linear RGB
        const m = vec3(dot(c, vec3(0.367322, 0.860646, -0.227968)), dot(c, vec3(0.280085, 0.672501, 0.047413)), dot(c, vec3(-0.01182, 0.04294, 0.968881)));
        c.assign(mix(c, max(m, 0), de));
      });
      c.mulAssign(this.exposure);
      const o: any = toSRGB(film(c)).toVar();
      // The finished old picture melts into the new one, so its eyesight stays with it
      If(this.dissolve.greaterThan(0.001), () => { o.assign(mix(o, PST(uv0).rgb, this.dissolve)); });
      const gn = ign(screenCoordinate.xy.add(mod(floor(this.seed.mul(24)), 61).mul(5.3))).sub(0.5);
      o.addAssign(gn.mul(0.02));
      return vec4(o.mul(this.fade), 1);
    })());
  }

  private onSize: (() => void)[] = [];
  // Scene size, then the size the finished picture is gathered at
  resize(sw: number, sh: number, w = sw, h = sh, smooth = false, soft = Math.min(1, (sw * 1.35) / w)) {
    // A touch screen carries its picture over to the new size, so nobody sees the change
    if (this.hand && this.temporal && (this.hist[0].width !== w || this.hist[0].height !== h) && !this.kept) { this.kept = this.hist[this.flip]; this.hist[1 - this.flip].dispose(); this.hist = [target(), target()]; }
    U.mip.value = smooth ? Math.log2(sw / w) - 0.35 : 0; this.crisp.value = smooth ? 0.55 : 0; this.temporal = smooth; this.outH = h; this.outW = w; this.frame = 0; this.keep.value = 0;
    const n = smooth ? 1 : 4;
    if (this.rt.samples !== n) { this.rt.samples = n; this.rt.dispose(); }
    this.rt.setSize(sw, sh); this.inPx.value.set(1 / sw, 1 / sh); this.outPx.value.set(1 / w, 1 / h);
    this.hist.forEach((t) => (smooth ? t.setSize(w, h) : t.setSize(4, 4)));
    this.views.forEach((v) => (v.value = smooth ? this.hist[0].texture : this.rt.texture));
    this.past.setSize(w, h); this.held.setSize(w, h);
    // Soft passes need no more pixels than the scene itself had
    const f = (t: THREE.RenderTarget, k: number) => t.setSize(Math.max(2, Math.round((w * soft) / k)), Math.max(2, Math.round((h * soft) / k)));
    f(this.aux, 2); f(this.auxB, 2); f(this.boke, 2);
    this.down.forEach((t, i) => f(t, 2 << i)); this.up.forEach((t, i) => f(t, 2 << i));
    f(this.gap, 24); f(this.gapB, 24);
    this.px.value.set(1 / this.aux.width, 1 / this.aux.height);
    this.onSize.forEach((g) => g());
  }
  // Keeps the finished picture that finish() draws, for a dissolve
  hold(r: THREE.WebGPURenderer, finish: () => void) { const was = this.out; this.out = this.held; finish(); this.out = was; r.setRenderTarget(this.past); this.qPast.render(r); r.setRenderTarget(null); }
  compileHold(r: THREE.WebGPURenderer) { return this.ask(r, (go) => { go(this.qFinal, this.held); go(this.qPast, this.past); }); }
  private ask(r: THREE.WebGPURenderer, f: (go: (q: THREE.QuadMesh, t: THREE.RenderTarget | null) => void) => void) {
    const all: Promise<unknown>[] = [];
    f((q, t) => { r.setRenderTarget(t); q.render({ render: (o: THREE.Object3D, c: THREE.Camera) => { all.push(r.compileAsync(o, c)); } } as unknown as THREE.WebGPURenderer); });
    r.setRenderTarget(null); return Promise.all(all);
  }

  // Shift the camera by part of a pixel; returns the undo
  jitter(cam: THREE.PerspectiveCamera) {
    if (this.nudge) { const [x, y] = this.nudge; cam.updateProjectionMatrix(); cam.projectionMatrix.elements[8] -= 2 * x * this.inPx.value.x; cam.projectionMatrix.elements[9] += 2 * y * this.inPx.value.y; cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert(); return; }
    if (!this.temporal) return;
    const hal = (i: number, b: number) => { let f = 1, v = 0; while (i > 0) { f /= b; v += f * (i % b); i = Math.floor(i / b); } return v - 0.5; }, i = (this.frame % 24) + 1, x = hal(i, 2), y = hal(i, 3);
    this.jit.value.set(x * this.inPx.value.x, y * this.inPx.value.y);
    cam.updateProjectionMatrix();
    cam.projectionMatrix.elements[8] -= 2 * x * this.inPx.value.x; cam.projectionMatrix.elements[9] += 2 * y * this.inPx.value.y;
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
  }
  private last = new THREE.Vector3(1e9, 0, 0); private lastDir = new THREE.Vector3(); private vp = new THREE.Matrix4();
  private follow() {
    this.movers.forEach((m, i) => { const q = this.moves[i], w = m.o.matrixWorld; q.by.value.copy(w).invert().premultiply(q.was); const p = v3.copy(m.c).applyMatrix4(w); q.at.value.set(p.x, p.y, p.z, m.r); });
    const c = this.crowd.value.set(0, 0, 0, 0), n = this.moves.length; for (const { at } of this.moves) { c.x += at.value.x / n; c.y += at.value.y / n; c.z += at.value.z / n; }
    for (const { at: { value: a } } of this.moves) c.w = Math.max(c.w, Math.hypot(a.x - c.x, a.y - c.y, a.z - c.z) + a.w);
  }
  forget() { this.keep.value = 0; this.last.x = 1e9; }
  private gather(r: THREE.WebGPURenderer, cam: THREE.PerspectiveCamera) {
    cam.updateProjectionMatrix();
    const d = cam.getWorldDirection(new THREE.Vector3());
    // A cut starts a fresh picture
    this.keep.value = this.last.distanceTo(cam.position) < 0.6 && d.dot(this.lastDir) > 0.97 ? 1 : 0;
    this.rest.value = this.last.distanceTo(cam.position) < 1e-5 && d.dot(this.lastDir) > 1 - 1e-9 ? 1 : 0;
    this.last.copy(cam.position); this.lastDir.copy(d); this.follow();
    this.histN.value = (this.kept ?? this.hist[this.flip]).texture; this.flip ^= 1;
    r.setRenderTarget(this.hist[this.flip]); this.qTemporal.render(r);
    this.views.forEach((v) => (v.value = this.hist[this.flip].texture));
    this.kept?.dispose(); this.kept = null;
    this.movers.forEach((m, i) => this.moves[i].was.copy(m.o.matrixWorld));
    this.prevVP.value.copy(this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); this.frame++;
  }

  // Every pass asked for at once, so the graphics driver can build them side by side
  compile(r: THREE.WebGPURenderer) {
    return this.ask(r, (go) => {
      if (this.temporal) go(this.qTemporal, this.hist[0]);
      go(this.qAux, this.aux); go(this.qAuxB, this.auxB); this.qDown.forEach((q, i) => go(q, this.down[i])); this.qUp.forEach((q, i) => go(q, this.up[i])); go(this.qBoke, this.boke); go(this.qGap, this.gap); go(this.qGapB, this.gapB); go(this.qFinal, null);
    });
  }
  render(r: THREE.WebGPURenderer, cam: THREE.PerspectiveCamera) {
    this.aspect.value = cam.aspect;
    const th = Math.tan((cam.fov * Math.PI) / 360);
    this.tanH.value.set(th * cam.aspect, th);
    this.invView.value.copy(cam.matrixWorld); this.camPos.value.copy(cam.position);
    if (this.temporal) this.gather(r, cam);
    const go = (q: THREE.QuadMesh, t: THREE.RenderTarget) => { r.setRenderTarget(t); q.render(r); };
    go(this.qAux, this.aux); go(this.qAuxB, this.auxB);
    this.qDown.forEach((q, i) => go(q, this.down[i]));
    for (let i = 3; i >= 0; i--) go(this.qUp[i], this.up[i]);
    if (this.w.myopia.value > 0.001 || this.aperture.value > 0) go(this.qBoke, this.boke);
    if (this.w.glaucoma.value > 0.001) { go(this.qGap, this.gap); go(this.qGapB, this.gapB); }
    r.setRenderTarget(this.out);
    this.qFinal.render(r); r.setRenderTarget(null);
  }
}
export { sqrt };
