import * as THREE from 'three/webgpu';
import { outputStruct, cameraFar, cameraNear, positionGeometry, viewZToPerspectiveDepth, Fn, If, Loop, agxToneMapping, clamp, select, cos, dot, exp, float, floor, fract, int, ivec2, instanceIndex, length, max, min, mix, mod, normalize, pow, screenCoordinate, screenUV, sin, smoothstep, sqrt, step, texture, uniform, uniformArray, vec2, vec3, vec4, abs } from './tsl';
import { T, U } from './env';
import { LAYER_LIVE } from './core';

export function sceneTarget(w: number, h: number, samples: number, depthBuffer = true) {
  const rt = new THREE.RenderTarget(w, h, { type: THREE.HalfFloatType, samples, depthBuffer, generateMipmaps: false });
  rt.texture.minFilter = rt.texture.magFilter = THREE.LinearFilter;
  return rt;
}
const v3 = new THREE.Vector3(), BOXES = 48;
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
  private mip = 0; private aspect = uniform(16 / 9);
  private tanH = uniform(new THREE.Vector2(0.5, 0.3));
  private invView: any = uniform(new THREE.Matrix4());
  private camPos = uniform(new THREE.Vector3());
  private px = uniform(new THREE.Vector2(1 / 1280, 1 / 720));
  private aoR = uniform(1);

  // Steady picture gathered over several slightly shifted frames
  private hist = [target(), target()]; private flip = 0; private prevVP: any = uniform(new THREE.Matrix4()); private jit = uniform(new THREE.Vector2()); private inPx = uniform(new THREE.Vector2(1, 1)); private outPx = uniform(new THREE.Vector2(1, 1));
  private keep = uniform(0); private qTemporal; private histN: any; frame = 0; temporal = false; outH = 720; outW = 1280;
  // Used only by the film export
  out: THREE.RenderTarget | null = null; nudge: [number, number] | null = null; spin = uniform(0);
  // The street stands still, so it can gather. Whatever moves is drawn over it in every frame, at the finished size and with smooth edges
  full = sceneTarget(4, 4, 0); back: THREE.Mesh; movers: THREE.Object3D[] = []; private boxes = Array.from({ length: BOXES }, () => new THREE.Vector4()); private boxN: any = uniformArray(this.boxes, 'vec4'); near = target(); private front: THREE.Object3D[] = []; private still: THREE.Object3D[] = []; private around = new THREE.RenderTarget(4, 4, { count: 2, type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false }); private qAround; private qNear;
  aux = target(); auxB = target(); boke = target(); past = target(); private held = target(); private fullN: any; private pastN: any; private none = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  down = [target(), target(), target(), target(), target()];
  up = [target(), target(), target(), target()];
  private gap = target(); private gapB = target(); private qGap; private qGapB;
  private qAux; private qAuxB; private qDown: THREE.QuadMesh[]; private qUp: THREE.QuadMesh[]; private qBoke; private qFinal; private qPast;

  // How the live picture is gathered: width of the filter, share of a new frame, how far the old picture may differ. x while moving, y while still
  grip = { width: uniform(new THREE.Vector2(1.4, 3)), share: uniform(new THREE.Vector2(0.3, 0.2)), least: uniform(new THREE.Vector2(0.05, 0.012)), slack: uniform(new THREE.Vector2(1.4, 2.6)) }; private rest = uniform(0); private kept: THREE.RenderTarget | null = null;

  constructor(public rt: THREE.RenderTarget, floaters: THREE.Texture, field: THREE.Texture, private live = false, private thrift = false) {
    this.none.needsUpdate = true; this.fullN = texture(this.full.texture); this.pastN = texture(thrift ? this.none : this.past.texture);
    for (const t of this.around.textures) t.minFilter = t.magFilter = THREE.NearestFilter;
    // A finished picture needs no more than the screen itself holds
    if (live) for (const t of [this.past, this.held]) t.texture.type = THREE.UnsignedByteType;
    const src = (t: THREE.RenderTarget) => (uv: any) => texture(t.texture, uv).level(0);
    // Everything soft is made from a small copy of the picture
    const small = live ? this.near : rt, S = src(small), whole = live ? (uv: any) => this.fullN.sample(uv).level(0) : src(rt),
      // The street is copied under the moving things only inside boxes around them. Everywhere else that picture is empty
      // That exact pixel, never a blended read: on some chips a little of the next pixel leaks in, and black lines appear along the boxes
      dot1 = (uv: any, x: number, y = x) => (live ? this.fullN : texture(rt.texture) as any).load(ivec2(clamp(floor(uv.div(this.outPx)).add(vec2(x, y)), vec2(0), vec2(1).div(this.outPx).sub(1)).add(0.5))), cell = (uv: any, d: number) => abs(dot1(uv, d).a), boxed = (uv: any, d: number) => min(cell(uv, -d), cell(uv, d)).greaterThan(0),
      ray = (uv: any) => vec3(uv.x.mul(2).sub(1).mul(this.tanH.x), uv.y.mul(-2).add(1).mul(this.tanH.y), -1);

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
      const from = i ? this.down[i - 1] : small, f = src(from), t = texel(from);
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

    // Stepped edges are read along the edge, never across it
    const along = (read: (o: any) => any, mc: any = read(vec2(0, 0)), ends?: any[]) => {
      const tap = (o: any) => read(o).toVar() as any, lum = (c: any) => dot(c, vec3(0.3, 0.6, 0.1)), [nw, ne, sw, se] = (ends ?? [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => read(vec2(x, y)))).map((c) => lum(c).toVar() as any), lm = lum(mc).toVar();
      const lo = min(lm, min(min(nw, ne), min(sw, se))), hi = max(lm, max(max(nw, ne), max(sw, se))), d: any = vec2(sw.add(se).sub(nw).sub(ne), nw.add(sw).sub(ne).sub(se)).toVar();
      d.assign(clamp(d.div(min(abs(d.x), abs(d.y)).add(max(nw.add(ne).add(sw).add(se).mul(0.03), 0.008))), -6, 6));
      const a = tap(d.mul(-1 / 6)).add(tap(d.mul(1 / 6))).mul(0.5).toVar(), b = a.mul(0.5).add(tap(d.mul(-0.5)).add(tap(d.mul(0.5))).mul(0.25)).toVar(), lb = lum(b).toVar();
      return select(lb.lessThan(lo).or(lb.greaterThan(hi)), a, b);
    };
    // Rebuild a full picture from jittered low-resolution frames. What lies around each small pixel is worked out once, at the small size
    const squash = (c: any) => c.div(max(max(c.x, c.y), c.z).add(1)), street = src(rt);
    { const m1: any = [], m2: any = [], z: any = []; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const s = street(screenUV.add(this.inPx.mul(vec2(x, y)))).toVar(), c = squash(max(s.rgb, 0)).toVar(); m1.push(c); m2.push(c.mul(c)); z.push(float(1).div(max(s.a, 0.05)).toVar()); }
      const sum = (l: any[]) => l.reduce((p, q) => p.add(q)), mean = sum(m1).div(9).toVar();
      this.qAround = quad(outputStruct(vec4(mean, z.reduce((p: any, q: any) => min(p, q))), vec4(sqrt(max(sum(m2).div(9).sub(mean.mul(mean)), 0)).add(0.002), z.reduce((p: any, q: any) => max(p, q))))); }
    this.histN = texture(this.hist[0].texture);
    this.qTemporal = quad(Fn(() => {
      const uv = screenUV, sz = float(1).div(this.inPx), q = uv.add(this.jit).mul(sz).toVar(), c0 = floor(q).add(0.5).toVar(), at = c0.mul(this.inPx).toVar(), pick = (v: any) => mix(v.x, v.y, this.rest);
      const A: any = texture(this.around.textures[0], at).level(0).toVar(), B: any = texture(this.around.textures[1], at).level(0).toVar(), mean = A.xyz, sd = B.xyz.mul(pick(this.grip.slack)).toVar(), deep = vec2(A.w, B.w), near = float(1).div(B.w).toVar();
      // The filter is as fine as the finished picture, not as the street behind it
      const dl = c0.sub(q), best = exp(dot(dl, dl).mul(this.inPx.div(this.outPx).mul(this.inPx.div(this.outPx)).x.mul(pick(this.grip.width))).negate()).toVar();
      const h = floor(q.sub(0.5)).toVar(), cur = squash(max(street(h.add(0.5).add(smoothstep(0.2, 0.8, q.sub(0.5).sub(h))).mul(this.inPx)).rgb, 0)).toVar(), own = float(1).div(max(street(at).a, 0.05)).toVar();
      const old = vec3(0).toVar(), was = float(0).toVar(), inside = float(this.keep).toVar();
      // A view that stands still reads its last picture point by point
      If(this.rest.greaterThan(0.5), () => { const l: any = this.histN.sample(uv).level(0).toVar(); old.assign(l.rgb); was.assign(l.a); }).Else(() => {
      const wp = this.camPos.add(this.invView.mul(vec4(normalize(ray(uv)), 0)).xyz.mul(near)), cl: any = this.prevVP.mul(vec4(wp, 1)).toVar(), pu = vec2(cl.x.div(cl.w).mul(0.5).add(0.5), cl.y.div(cl.w).mul(-0.5).add(0.5)).toVar();
      inside.mulAssign(step(0, pu.x).mul(step(pu.x, 1)).mul(step(0, pu.y)).mul(step(pu.y, 1)));
      // Sharp cubic read of the last picture
      const o = float(1).div(this.outPx), p1 = floor(pu.mul(o).sub(0.5)).add(0.5).toVar(), f = pu.mul(o).sub(p1).toVar();
      const w0 = f.mul(f.mul(f.mul(-0.5).add(1)).sub(0.5)), w1 = f.mul(f).mul(f.mul(1.5).sub(2.5)).add(1), w2 = f.mul(f.mul(f.mul(-1.5).add(2)).add(0.5)), w3 = f.mul(f).mul(f.mul(0.5).sub(0.5));
      const w12 = w1.add(w2).toVar(), t0 = p1.sub(1).mul(this.outPx).toVar(), t3 = p1.add(2).mul(this.outPx).toVar(), t12 = p1.add(w2.div(w12)).mul(this.outPx).toVar(), H = (u: any) => this.histN.sample(u).level(0), mid = H(vec2(t12.x, t12.y)).toVar();
      const k = [w12.x.mul(w0.y), w0.x.mul(w12.y), w12.x.mul(w12.y), w3.x.mul(w12.y), w12.x.mul(w3.y)], kt = k[0].add(k[1]).add(k[2]).add(k[3]).add(k[4]);
      old.assign(H(vec2(t12.x, t0.y)).rgb.mul(k[0]).add(H(vec2(t0.x, t12.y)).rgb.mul(k[1])).add(mid.rgb.mul(k[2])).add(H(vec2(t3.x, t12.y)).rgb.mul(k[3])).add(H(vec2(t12.x, t3.y)).rgb.mul(k[4])).div(kt)); was.assign(mid.a);
      });
      old.assign(squash(max(old, 0)));
      // Pull stale colour back to what is there now
      const dv = old.sub(mean).toVar(), un = abs(dv.div(sd)), mx = max(max(un.x, un.y), un.z);
      old.assign(select(mx.greaterThan(1), mean.add(dv.div(mx)), old));
      // What was hidden until now has no old picture
      const share = max(best.mul(pick(this.grip.share)), pick(this.grip.least)); was.assign(float(1).div(max(was, 0.05)));
      const gone = smoothstep(0.03, 0.12, max(deep.x.sub(was), was.sub(deep.y)).div(deep.x)).toVar(), fresh = max(gone, inside.oneMinus()).toVar(), keep = inside.mul(float(1).sub(share)).mul(gone.oneMinus()).toVar();
      // One small frame has stepped edges, so it is read along the edge, never across it
      If(fresh.greaterThan(0.01), () => {
        cur.assign(mix(cur, along((o) => squash(max(street(q.add(o).mul(this.inPx)).rgb, 0))), fresh));
      });
      const res: any = mix(cur, old, keep).toVar();
      return vec4(res.div(max(float(1).sub(max(max(res.x, res.y), res.z)), 0.008)), float(1).div(mix(own, clamp(was, deep.x, deep.y), keep)));
    })());
    // The gathered street with its distances, laid down first so the moving things stand behind and in front of the right walls
    const lay = new THREE.NodeMaterial(); lay.fog = false; lay.depthFunc = THREE.AlwaysDepth; { const b = this.boxN.element(instanceIndex), pad = this.outPx.mul(4), q = mix(b.xy.sub(pad), b.zw.add(pad), positionGeometry.xy); lay.vertexNode = vec4(q.x.mul(2).sub(1), q.y.mul(-2).add(1), 0, 1); }
    // Gathered pictures lose a little bite; give it back
    const bite = (uv: any) => {
      const at = (x: number, y: number) => this.histN.sample(uv.add(this.outPx.mul(vec2(x, y)))).level(0).toVar() as any, m = at(0, 0), c = m.rgb, n = [at(1, 0).rgb, at(-1, 0).rgb, at(0, 1).rgb, at(0, -1).rgb], av = n[0].add(n[1]).add(n[2]).add(n[3]).mul(0.25), lo = min(min(n[0], n[1]), min(n[2], n[3])), hi = max(max(n[0], n[1]), max(n[2], n[3]));
      return vec4(clamp(c.add(c.sub(av).mul(0.55)), min(lo, c).mul(0.9), max(hi, c).mul(1.1)), m.a);
    };
    lay.fragmentNode = Fn(() => bite(screenUV))();
    lay.depthNode = viewZToPerspectiveDepth(this.histN.sample(screenUV).level(0).a.div(length(ray(screenUV))).negate(), cameraNear, cameraFar);
    lay.side = THREE.DoubleSide; const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = 0; this.back = new THREE.Mesh(g, lay); this.back.frustumCulled = false; this.back.renderOrder = -1000; this.back.layers.set(LAYER_LIVE);
    this.qNear = quad(Fn(() => { const out: any = vec4(0).toVar(), copy = (F: any, far: any) => { const t = this.outPx.mul(0.62), c = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => F(screenUV.add(t.mul(vec2(x, y)))).rgb).reduce((p, q) => p.add(q)).mul(0.25); out.assign(vec4(c, far)); }; If(boxed(screenUV, 2), () => copy(whole, cell(screenUV, 0))).Else(() => copy((u: any) => this.histN.sample(u).level(0), abs(this.histN.sample(floor(screenUV.div(this.outPx)).add(0.5).mul(this.outPx)).level(0).a))); return out; })());
    const X = src(this.auxB), up0 = src(this.up[0]), up1 = src(this.up[1]), up2 = src(this.up[2]), up3 = src(this.up[3]), bk = src(this.boke), dn1 = src(this.down[1]), dn2 = src(this.down[2]), dn4 = src(this.down[4]), PST = (uv: any) => this.pastN.sample(uv).level(0);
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
      const s0: any = live ? vec4(0).toVar() : whole(uv).toVar(), c: any = s0.rgb.toVar(), x = X(uv).toVar();
      // Only the moving things carry a distance below zero: their edges are smoothed here
      if (live) If(select(mac.greaterThan(0.001), boxed(uv, 1), cell(uv, 0).greaterThan(0)), () => {
        // Colours may be blended between pixels. The distance may not: its sign says which side of the edge a pixel is on
        s0.assign(vec4(whole(uv).rgb, dot1(uv, 0).a)); c.assign(s0.rgb);
        const read = (o: any) => whole(uv.add(this.outPx.mul(o))).rgb, ends = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => dot1(uv, x, y).toVar() as any);
        If(min(min(ends[0].a, ends[1].a), min(min(ends[2].a, ends[3].a), s0.a)).lessThan(0), () => {
          const near8 = ends.map((v) => squash(v.rgb)), e: any = along((o) => squash(read(o)), squash(c), near8).toVar();
          // Sun caught on an edge thinner than a pixel leaves single bright dots. A dot may not outshine the third brightest of its neighbours by much
          const lum = (q: any) => dot(q, vec3(0.3, 0.6, 0.1)), a = float(0).toVar(), b = float(0).toVar(), third = float(0).toVar();
          for (const q of [...near8, ...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => squash(dot1(uv, x, y).rgb))]) { const v: any = lum(q).toVar(), lo = min(a, v).toVar(), lo2 = min(b, lo).toVar(); a.assign(max(a, v)); b.assign(max(b, lo)); third.assign(max(third, lo2)); }
          e.mulAssign(min(float(1), third.mul(1.12).add(0.02).div(max(lum(e), 0.001))));
          c.assign(e.div(max(float(1).sub(max(max(e.x, e.y), e.z)), 0.008)));
        });
        s0.a.assign(abs(s0.a));
      }).Else(() => { s0.assign(bite(uv)); c.assign(s0.rgb); });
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
    // The picture is carried over to the new size, so nobody sees the change
    if (this.thrift) { if (smooth && (this.hist[0].width !== w || this.hist[0].height !== h)) this.pair(w, h); } else if (this.live && this.temporal && (this.hist[0].width !== w || this.hist[0].height !== h) && !this.kept) { this.kept = this.hist[this.flip]; this.hist[1 - this.flip].dispose(); this.hist = [target(), target()]; }
    this.mip = smooth ? Math.log2(sw / w) - 0.35 : 0; U.mip.value = this.mip; this.temporal = smooth; this.outH = h; this.outW = w; this.frame = 0; this.keep.value = 0; this.calm = 0;
    const n = smooth ? (this.thrift ? 0 : 1) : 4;
    if (this.rt.samples !== n) { this.rt.samples = n; this.rt.dispose(); }
    this.rt.setSize(sw, sh); this.inPx.value.set(1 / sw, 1 / sh); this.outPx.value.set(1 / w, 1 / h);
    if (smooth) this.around.setSize(sw, sh);
    if (!this.thrift) { this.hist.forEach((t) => (smooth ? t.setSize(w, h) : t.setSize(4, 4))); if (smooth) this.full.setSize(w, h); this.past.setSize(w, h); this.held.setSize(w, h); }
    // Soft passes need no more pixels than the scene itself had
    const f = (t: THREE.RenderTarget, k: number) => t.setSize(Math.max(2, Math.round((w * soft) / k)), Math.max(2, Math.round((h * soft) / k)));
    if (smooth) f(this.near, 1);
    f(this.aux, 2); f(this.auxB, 2); f(this.boke, 2);
    this.down.forEach((t, i) => f(t, 2 << i)); this.up.forEach((t, i) => f(t, 2 << i));
    f(this.gap, 24); f(this.gapB, 24);
    this.px.value.set(1 / this.aux.width, 1 / this.aux.height);
    this.onSize.forEach((g) => g());
  }
  // On phones the moving things are drawn into the older gathered picture, with one depth for both
  private pair(w: number, h: number) {
    if (this.temporal && !this.kept) { this.kept = this.hist[this.flip]; this.hist[1 - this.flip].dispose(); } else this.hist.forEach((t) => t.dispose());
    const depth = new THREE.DepthTexture(w, h); this.hist = [sceneTarget(w, h, 0), sceneTarget(w, h, 0)]; for (const i of [this.flip, 1 - this.flip]) this.hist[i].depthTexture = depth;
    this.full = this.hist[1 - this.flip]; this.fullN.value = this.full.texture;
  }
  // Keeps the finished picture for a dissolve. On phones it takes room only until then
  hold(r: THREE.WebGPURenderer, finish: () => void) {
    if (this.thrift) { this.past.setSize(this.outW, this.outH); this.pastN.value = this.none; this.out = this.past; finish(); this.out = null; return; }
    const was = this.out; this.out = this.held; finish(); this.out = was; r.setRenderTarget(this.past); this.qPast.render(r); r.setRenderTarget(null);
  }
  private letGo() { if (this.dissolve.value > 0.001) this.pastN.value = this.past.texture; else if (this.past.width > 4) { this.pastN.value = this.none; this.past.setSize(4, 4); } }
  compileHold(r: THREE.WebGPURenderer) { return this.ask(r, (go) => { if (this.thrift) return go(this.qFinal, this.past); go(this.qFinal, this.held); go(this.qPast, this.past); }); }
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
  private frame3 = new THREE.Matrix4(); private ball = new THREE.Sphere(); private p4 = new THREE.Vector4();
  private box(cam: THREE.PerspectiveCamera) {
    const m = this.frame3.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), k = cam.projectionMatrix.elements; let n = 0, b = this.boxes[0], any = false;
    const add = (x: number, y: number, z: number, R: number) => {
      const p = this.p4.set(x, y, z, 1).applyMatrix4(m), w = Math.max(p.w - R, 0.05); if (p.w < -R) return;
      const u = p.w < 0.05 ? 0.5 : p.x / p.w / 2 + 0.5, v = p.w < 0.05 ? 0.5 : 0.5 - p.y / p.w / 2, e = p.w < R * 1.5 ? 2 : (R * k[0]) / w / 2 + 0.002, f = p.w < R * 1.5 ? 2 : (R * k[5]) / w / 2 + 0.002;
      b.set(Math.min(b.x, u - e), Math.min(b.y, v - f), Math.max(b.z, u + e), Math.max(b.w, v + f)); any = true;
    };
    for (const g of this.movers) {
      if (n === BOXES) break;
      b = this.boxes[n].set(9, 9, -9, -9); any = false;
      g.traverseVisible((o: any) => {
        if (o.isSkinnedMesh) for (const t of o.skeleton.bones) { const e = t.matrixWorld.elements; add(e[12], e[13], e[14], /head/i.test(t.name) ? 0.42 : 0.2); }
        else if (o.isMesh) { if (o.geometry.attributes.position.usage === THREE.DynamicDrawUsage) o.geometry.computeBoundingSphere(); const s = this.ball.copy(o.boundingSphere ?? o.geometry.boundingSphere ?? (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere)).applyMatrix4(o.matrixWorld); add(s.center.x, s.center.y, s.center.z, s.radius); }
      });
      if (!any || b.x > 1 || b.y > 1 || b.z < 0 || b.w < 0) continue;
      b.set(Math.max(b.x, -0.01), Math.max(b.y, -0.01), Math.min(b.z, 1.01), Math.min(b.w, 1.01)); n++;
    }
    // Boxes that together cover more than the screen become one
    let area = 0; for (let i = 0; i < n; i++) { b = this.boxes[i]; area += (b.z - b.x) * (b.w - b.y); }
    if (area > 1) { for (let i = 1; i < n; i++) { b = this.boxes[i]; const a = this.boxes[0]; a.set(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.max(a.z, b.z), Math.max(a.w, b.w)); } n = 1; }
    (this.back.geometry as THREE.InstancedBufferGeometry).instanceCount = n; this.back.visible = n > 0;
  }
  // Each pass walks only through what it draws: bones and the other half of the scene are left out
  sort(scene: THREE.Scene, movers: THREE.Object3D[]) {
    this.movers = movers; scene.add(this.back);
    const top = new Set<THREE.Object3D>([this.back]); for (let o of movers) { while (o.parent && o.parent !== scene) o = o.parent; top.add(o); }
    this.front = [...top]; this.still = scene.children.filter((o) => !top.has(o));
    scene.traverse((o) => { if ((o as THREE.Bone).isBone) { let empty = true; o.traverse((c) => { if ((c as THREE.Mesh).isMesh) empty = false; }); if (empty) o.visible = false; } });
  }
  private only(r: THREE.WebGPURenderer, scene: THREE.Scene, cam: THREE.Camera, list: THREE.Object3D[]) { const all = scene.children; if (list.length) scene.children = list; r.render(scene, cam); scene.children = all; }
  // While the view stands still the street hardly changes, so its left half, its right half and the gathering may take turns. What moves is new in every frame
  turns = 1; private turn = 0; private fresh = true; private calm = 0; private seen = new THREE.Matrix4(); private half = new THREE.Matrix4(); private cut = new THREE.Frustum();
  street(r: THREE.WebGPURenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    this.calm = this.temporal && this.keep.value && this.seen.equals(cam.matrixWorld) ? this.calm + 1 : 0; this.seen.copy(cam.matrixWorld);
    const n = this.calm < 12 ? 1 : this.turns; this.turn = n === 1 ? 0 : (this.turn + 1) % n; this.fresh = this.turn === 0; if (n > 1 && this.fresh) return;
    this.jitter(cam); const rt = this.rt, hidden: THREE.Object3D[] = [];
    if (n === 3) {
      const right = this.turn === 2, w = rt.width >> 1; rt.scissor.set(right ? w : 0, 0, right ? rt.width - w : w, rt.height); rt.scissorTest = true; r.autoClear = !right;
      // Leave out what lies wholly in the other half
      this.half.makeScale(2, 1, 1); this.half.elements[12] = right ? -1 : 1; this.cut.setFromProjectionMatrix(this.half.multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse), cam.coordinateSystem, cam.reversedDepth);
      for (const o of scene.children as THREE.Mesh[]) if (o.isMesh && o.visible && o.frustumCulled && o.layers.test(cam.layers) && !this.cut.intersectsObject(o)) { o.visible = false; hidden.push(o); }
    }
    r.setRenderTarget(rt); this.only(r, scene, cam, this.still); r.setRenderTarget(null);
    if (n === 3) { rt.scissor.set(0, 0, rt.width, rt.height); rt.scissorTest = false; r.autoClear = true; hidden.forEach((o) => { o.visible = true; }); }
  }
  private over(r: THREE.WebGPURenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    this.box(cam); if (this.thrift) { this.full = this.hist[1 - this.flip]; this.fullN.value = this.full.texture; }
    const all = cam.layers.mask; cam.layers.set(LAYER_LIVE); U.mip.value = 0; this.histN.value = this.hist[this.flip].texture;
    U.who.value = -1; r.setRenderTarget(this.full); this.only(r, scene, cam, this.front); cam.layers.mask = all; U.who.value = 1; r.setRenderTarget(this.near); this.qNear.render(r); r.setRenderTarget(null); U.mip.value = this.mip;
  }
  forget() { this.calm = 0; this.keep.value = 0; this.last.x = 1e9; }
  private gather(r: THREE.WebGPURenderer, cam: THREE.PerspectiveCamera) {
    cam.updateProjectionMatrix();
    const d = cam.getWorldDirection(new THREE.Vector3());
    // A cut starts a fresh picture
    this.keep.value = this.last.distanceTo(cam.position) < 0.6 && d.dot(this.lastDir) > 0.97 ? 1 : 0;
    this.rest.value = this.last.distanceTo(cam.position) < 1e-5 && d.dot(this.lastDir) > 1 - 1e-9 ? 1 : 0;
    this.last.copy(cam.position); this.lastDir.copy(d);
    this.histN.value = (this.kept ?? this.hist[this.flip]).texture; this.flip ^= 1;
    r.setRenderTarget(this.around); this.qAround.render(r); r.setRenderTarget(this.hist[this.flip]); this.qTemporal.render(r);
    this.kept?.dispose(); this.kept = null;
    this.prevVP.value.copy(this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)); this.frame++;
  }

  // Every pass asked for at once, so the graphics driver can build them side by side
  compile(r: THREE.WebGPURenderer) {
    return this.ask(r, (go) => {
      if (this.temporal) { go(this.qAround, this.around); go(this.qTemporal, this.hist[0]); go(this.qNear, this.near); }
      go(this.qAux, this.aux); go(this.qAuxB, this.auxB); this.qDown.forEach((q, i) => go(q, this.down[i])); this.qUp.forEach((q, i) => go(q, this.up[i])); go(this.qBoke, this.boke); go(this.qGap, this.gap); go(this.qGapB, this.gapB); go(this.qFinal, null);
    });
  }
  render(r: THREE.WebGPURenderer, scene: THREE.Scene, cam: THREE.PerspectiveCamera) {
    this.aspect.value = cam.aspect;
    const th = Math.tan((cam.fov * Math.PI) / 360);
    this.tanH.value.set(th * cam.aspect, th);
    this.invView.value.copy(cam.matrixWorld); this.camPos.value.copy(cam.position);
    const gather = !this.temporal || this.fresh; if (this.temporal) { if (gather) this.gather(r, cam); this.over(r, scene, cam); }
    const go = (q: THREE.QuadMesh, t: THREE.RenderTarget) => { r.setRenderTarget(t); q.render(r); };
    if (gather) { go(this.qAux, this.aux); go(this.qAuxB, this.auxB); }
    this.qDown.forEach((q, i) => go(q, this.down[i]));
    for (let i = 3; i >= 0; i--) go(this.qUp[i], this.up[i]);
    if (this.w.myopia.value > 0.001 || this.aperture.value > 0) go(this.qBoke, this.boke);
    if (this.w.glaucoma.value > 0.001) { go(this.qGap, this.gap); go(this.qGapB, this.gapB); }
    if (this.thrift && !this.out) this.letGo();
    r.setRenderTarget(this.out);
    this.qFinal.render(r); r.setRenderTarget(null);
  }
}
export { sqrt };
