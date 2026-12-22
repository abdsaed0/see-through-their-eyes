// node tools/people/perform.mjs [boy seller man woman denim grandmother] ; bakes each performance on the real street
import fs from 'fs';
import { BI, Q, V, fromBox, fromCmu, solve } from './mocap.mjs';
import { boyKick } from './act-boy.mjs';
const head = (n) => { const b = fs.readFileSync(`public/people/${n}.bin`), l = b.readUInt32LE(0); return JSON.parse(b.subarray(4, 4 + l)); };
export const CTX = { box: (f, at, x) => fromBox(`.tmp/assets/rba/${f}.fbx`, at, x), cmu: (f, at, a, b) => fromCmu(`.tmp/assets/cmu/${f}.bvh`, at, a, b), O: 'public/people/' };
const ACT = { boy: boyKick };
for (const n of ['seller', 'walkers', 'gran']) if (fs.existsSync(`tools/people/act-${n}.mjs`)) Object.assign(ACT, (await import(`./act-${n}.mjs`)).ACTS);
const want = process.argv.slice(2);
for (const [n, f] of Object.entries(ACT)) if (!want.length || want.includes(n)) { const t = Date.now(); console.log(n, JSON.stringify(f(head(n).at, CTX)), Date.now() - t, 'ms'); }
export { BI, Q, V, solve };
