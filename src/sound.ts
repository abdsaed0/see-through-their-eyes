import { Player } from './audio/player';
import filmUrl from './baked/film.ogg';
import { lean } from './lean';

// An iPhone in Silent mode mutes a page unless the page says that it plays a film
const session = () => (navigator as { audioSession?: { type: string } }).audioSession;
// Older iPhones cannot be told, so there the person has to know
export const silentNote = (ua = navigator.userAgent) => /iPhone|iPod/.test(ua) && !session();

// The same player, which also finds its way back after a phone call, a locked screen or another app
export class Sound extends Player {
  private on = false; private heard = false; private began = 0; private moved = 0; private at = -1; private nudged = 0;
  constructor() {
    super();
    // Coming back, or the next touch, is the moment a phone allows sound again
    const back = () => { if (!document.hidden) this.revive(true); };
    for (const k of ['pageshow', 'focus']) addEventListener(k, back);
    for (const k of ['pointerup', 'touchend', 'keydown']) addEventListener(k, back, { capture: true, passive: true });
  }
  // Unpacking needs no second minute of silence beside it
  async prepare(cut: boolean) {
    if (this['mix']) return;
    if (lean.on && !cut) try { this['mix'] = await new OfflineAudioContext(2, 1, 32000).decodeAudioData(await (await fetch(filmUrl)).arrayBuffer()); return; } catch { /* The other way plays it live */ }
    return super.prepare(cut);
  }
  // Starts in the middle, for a film that goes on where it was
  from(at: number) { this.wake(); this.heard = false; this.began = this.moved = performance.now(); this.join(at); this.on = true; }
  // Called by the tap on Play film, before anything sounds
  wake() { const s = session(); if (s) try { s.type = 'playback'; } catch { /* The film plays on without it */ } super.wake(); }
  start() { super.start(); this.on = true; this.heard = false; this.began = this.moved = performance.now(); this.at = super.time() ?? -1; }
  stop(fade?: number) { this.on = false; super.stop(fade); }
  pause(hidden: boolean) { if (hidden) this.ctx?.suspend().catch(() => {}); this.at = -1; this.moved = this.nudged = performance.now(); if (!hidden) this.wakeAgain(); }
  private wakeAgain() { this.ctx?.resume().catch(() => {}); }
  // The first moment after Play, while the sound is still on its way
  get coming() { return this.on && !this.heard && !!this['mix'] && performance.now() - this.began < 1000; }

  // Where the sound is, or null while nothing is heard. After an interruption a phone may say that it plays while its clock stands still
  time() {
    const t = super.time(), now = performance.now();
    if (t !== null && t !== this.at) { this.at = t; this.moved = now; this.heard = true; return t; }
    if (this.coming) return null;
    if (t !== null && now - this.moved < 300) return t;
    this.revive(false); return null;
  }
  // The picture went on alone: join it where it is now
  join(at: number) {
    const c = this.ctx, mix = this['mix']; if (!c || !mix) return;
    this.stop(0.05); this.on = true;
    const bus = (this['bus'] = c.createGain()), src = (this['src'] = c.createBufferSource()), t = c.currentTime + 0.12;
    bus.connect(this['out']); this['t0'] = t - at - 0.12; src.buffer = mix; src.connect(bus);
    if (at + 0.12 < mix.duration) src.start(t, at + 0.12);
  }
  private revive(now: boolean) {
    const c = this.ctx, t = performance.now(); if (!this.on || !c || (!now && t - this.nudged < 700)) return;
    if (c.state === 'running') { if (now || t - this.moved < 300) return; this.nudged = t; c.suspend().then(() => c.resume()).catch(() => {}); return; }
    this.nudged = t; this.wakeAgain();
  }
}
