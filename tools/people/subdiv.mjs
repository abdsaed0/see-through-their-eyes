// Catmull-Clark: turns a coarse quad cage into a smooth surface, with every extra channel carried along
export function refine(m) {
  const { pos, faces, chans } = m, n = pos.length / 3, F = faces.length, ek = (a, b) => (a < b ? a * n + b : b * n + a), E = new Map();
  faces.forEach((f, i) => f.v.forEach((a, k) => { const b = f.v[(k + 1) % f.v.length], q = ek(a, b); if (!E.has(q)) E.set(q, { a, b, f: [], i: E.size }); E.get(q).f.push(i); }));
  const nE = E.size, N = n + F + nE, edges = [...E.values()], vf = Array.from({ length: n }, () => []), ve = Array.from({ length: n }, () => []);
  faces.forEach((f, i) => f.v.forEach((a) => vf[a].push(i))); edges.forEach((e, i) => { ve[e.a].push(i); ve[e.b].push(i); });
  const run = (src, d, smooth) => {
    const o = new Float64Array(N * d), fp = (i) => (n + i) * d, ep = (i) => (n + F + i) * d;
    faces.forEach((f, i) => { for (const a of f.v) for (let k = 0; k < d; k++) o[fp(i) + k] += src[a * d + k] / f.v.length; });
    edges.forEach((e, i) => { for (let k = 0; k < d; k++) { const m0 = (src[e.a * d + k] + src[e.b * d + k]) / 2; o[ep(i) + k] = smooth && e.f.length === 2 ? (m0 * 2 + o[fp(e.f[0]) + k] + o[fp(e.f[1]) + k]) / 4 : m0; } });
    for (let a = 0; a < n; a++) {
      const rim = ve[a].filter((i) => edges[i].f.length === 1), K = vf[a].length;
      for (let k = 0; k < d; k++) {
        const s = src[a * d + k];
        if (!smooth || K === 0) { o[a * d + k] = s; continue; }
        if (rim.length) { let x = 0; for (const i of rim) x += src[(edges[i].a === a ? edges[i].b : edges[i].a) * d + k]; o[a * d + k] = rim.length === 2 ? s * 0.75 + x * 0.125 : s; continue; }
        let q = 0, r = 0; for (const i of vf[a]) q += o[fp(i) + k] / K; for (const i of ve[a]) r += (src[edges[i].a * d + k] + src[edges[i].b * d + k]) / 2 / ve[a].length;
        o[a * d + k] = (q + 2 * r + (K - 3) * s) / K;
      }
    }
    return o;
  };
  const out = [];
  faces.forEach((f, i) => { const L = f.v.length, c = [0, 0]; f.t.forEach((t) => { c[0] += t[0] / L; c[1] += t[1] / L; });
    f.v.forEach((a, k) => { const b = f.v[(k + 1) % L], z = f.v[(k + L - 1) % L], ta = f.t[k], tb = f.t[(k + 1) % L], tz = f.t[(k + L - 1) % L], mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      out.push({ v: [a, n + F + E.get(ek(a, b)).i, n + i, n + F + E.get(ek(z, a)).i], t: [ta, mid(ta, tb), c, mid(tz, ta)], m: f.m }); }); });
  return { pos: run(pos, 3, true), faces: out, chans: chans.map((c) => ({ ...c, a: run(c.a, c.d, c.smooth) })) };
}
