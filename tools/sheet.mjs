// Dev helper: contact sheet. node tools/sheet.mjs out.png cols a.png b.png ...
import { execFileSync } from 'node:child_process';
const [, , out, cols, ...f] = process.argv, c = Number(cols), rows = Math.ceil(f.length / c);
const W = Math.floor(1960 / c);
const n = f.length, sc = f.map((_, i) => `[${i}]scale=${W}:-2[v${i}]`).join(';');
const lay = f.map((_, i) => `${Array(i % c).fill('w0').join('+') || 0}_${Array(Math.floor(i / c)).fill('h0').join('+') || 0}`).join('|');
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...f.flatMap((x) => ['-i', x]), '-filter_complex', n > 1 ? `${sc};${f.map((_, i) => `[v${i}]`).join('')}xstack=inputs=${n}:layout=${lay}:fill=black` : sc.replace('[v0]', ''), '-frames:v', '1', out]);
console.log(out, rows);
