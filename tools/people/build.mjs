// node tools/people/build.mjs [names] ; makes the film's people from the openly licensed originals
import fs from 'fs';
import { BONES, PARENT, save } from './model.mjs';
import { flipV, ready, webp } from './dress.mjs';
import { grandmother } from './gran.mjs';
import { boy, seller, walker } from './seller.mjs';
import { oldSkin } from './oldskin.mjs';
import { handSkin } from './trim.mjs';
const O = 'public/people/', R = '.tmp/assets/rbx/', C = '.tmp/assets/cloth/', want = process.argv.slice(2);
fs.mkdirSync(O, { recursive: true });
const put = (src, f, n, q = 86) => { if (!src) return undefined; if (!fs.existsSync(O + f)) webp(src, O + f, n, q, /opacity_color/.test(src) ? ',format=rgba' : ''); return f; };
const F6 = R + 'Female_Adult_06/f202_', F9 = R + 'Female_Adult_09/f009_', M3 = R + 'Male_Adult_03/m004_', cloth = (n, k) => `${C}${n}/${n}_1K-JPG_${k}.jpg`;
const GRAN = { face: () => { if (!fs.existsSync(O + 'elder_color.webp')) oldSkin({ color: F6 + 'head_color.tga', normal: F6 + 'head_normal.tga' }, { color: M3 + 'head_color.tga', normal: M3 + 'head_normal.tga' }, O + 'elder'); return { color: 'elder_color.webp', normal: 'elder_normal.webp', spec: put(M3 + 'head_specular.tga', 'elder_spec.webp', 512) }; }, scarf: () => ({ color: put(F6 + 'head_color.tga', 'shawl_color.webp', 1024), normal: put(F6 + 'head_normal.tga', 'shawl_normal.webp', 2048, 90) }), band: () => ({ color: put(cloth('Fabric019', 'Color'), 'wool_color.webp', 512), normal: put(cloth('Fabric019', 'NormalGL'), 'wool_normal.webp', 512) }), yarn: () => GRAN.band(), cuff: () => GRAN.band(), cardigan: () => ({ color: put(F9 + 'body_color.tga', 'cardigan_color.webp', 2048), normal: put(F9 + 'body_normal.tga', 'cardigan_normal.webp', 2048) }), hands: () => { if (!fs.existsSync(O + 'granhands_color.webp')) handSkin(M3 + 'body_color.tga', M3 + 'body_normal.tga', O + 'granhands'); return { color: 'granhands_color.webp', normal: 'granhands_normal.webp' }; }, skirt: () => ({ color: put(cloth('Fabric019', 'Color'), 'wool_color.webp', 512), normal: put(cloth('Fabric019', 'NormalGL'), 'wool_normal.webp', 512) }) };
const APRON = () => ({ color: put(cloth('Fabric061', 'Color'), 'linen_color.webp', 1024), normal: put(cloth('Fabric061', 'NormalGL'), 'linen_normal.webp', 1024) });
const PEOPLE = { grandmother: [grandmother], seller: [seller, 2048], boy: [boy, 2048], man: [() => walker('man', 'Male_Adult_14', 'Male_Adult_03', [1, 1, 1], 0.97), 1024], woman: [() => walker('woman', 'Female_Adult_14', 'Female_Adult_14', [1, 1, 1], 0.96), 1024], denim: [() => walker('denim', 'Male_Adult_12', 'Male_Adult_12', [1, 1, 1], 1), 1024] };
for (const [n, [make, size]] of Object.entries(PEOPLE)) {
  if (want.length && !want.includes(n)) continue; const t = Date.now(), m = make(); ready(m); flipV(m);
  m.parts = m.parts.map((p) => { if (n === 'grandmother') return { kind: p.kind, ...GRAN[p.kind]() }; if (/^(apron|hatband)$/.test(p.kind)) return { kind: p.kind, ...APRON() }; if (p.kind === 'hat') return { kind: 'hat', color: put('.tmp/assets/straw/Wicker010A/Wicker010A_1K-JPG_Color.jpg', 'straw_color.webp', 1024), normal: put('.tmp/assets/straw/Wicker010A/Wicker010A_1K-JPG_NormalGL.jpg', 'straw_normal.webp', 1024) }; return { kind: p.kind, color: put(p.color, `${n}_${p.kind}_color.webp`, p.kind === 'opacity' ? 1024 : size), normal: put(p.normal, `${n}_${p.kind}_normal.webp`, size), spec: put(p.spec, `${n}_${p.kind}_spec.webp`, 512) }; });
  save(m, `${O}${n}.bin`, { bones: BONES.map((b) => b[0]), parent: PARENT }); console.log(n, m.pos.length / 3, m.idx.length / 3, `${Date.now() - t} ms`, m.parts.map((p) => p.kind).join());
}
