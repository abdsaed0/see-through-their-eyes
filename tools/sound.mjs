// Renders the score offline and prints level, peak and brightness every few seconds
import { chromium } from 'playwright-core';
const b = await chromium.launch({ channel: 'chrome', headless: true }), p = await b.newPage();
await p.route('**/blank', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
await p.goto('http://localhost:5199/blank');
for (const cut of [false, true]) {
  const rows = await p.evaluate(async (cut) => {
    const { score } = await import('/src/audio/score.ts'), L = cut ? 32 : 66, c = new OfflineAudioContext(2, L * 32000, 32000), g = c.createGain(); g.connect(c.destination); score(c, g, 0, cut);
    const B = await c.startRendering(), x = B.getChannelData(0), y = B.getChannelData(1), out = [], S = cut ? 2 : 3;
    for (let s = 0; s + S <= L; s += S) { let e = 0, pk = 0, d = 0, lr = 0; for (let i = s * 32000 + 1; i < (s + S) * 32000; i++) { e += x[i] * x[i]; pk = Math.max(pk, Math.abs(x[i]), Math.abs(y[i])); d += (x[i] - x[i - 1]) ** 2; } out.push(`${String(s).padStart(2)}s  ${(10 * Math.log10(e / S / 32000)).toFixed(1)} dB  peak ${pk.toFixed(2)}  bright ${Math.round(Math.sqrt(d / e) * 32000 / 6.283)} Hz`); }
    return out;
  }, cut);
  console.log(cut ? '30 s cut' : 'film'); console.log(rows.join('\n'));
}
await b.close();
