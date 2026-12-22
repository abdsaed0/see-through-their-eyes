import { score } from './score';

const RATE = 32000;

export class Player {
  ctx: AudioContext | null = null; private out!: GainNode; private bus: GainNode | null = null; private src: AudioBufferSourceNode | null = null; private t0 = 0; private mix: AudioBuffer | null = null; muted = false;
  // Mix the whole score once while loading, so playback costs almost nothing
  async prepare(cut: boolean) {
    const c = new OfflineAudioContext(2, (cut ? 34 : 68) * RATE, RATE);
    score(c, c.destination, 0, cut);
    this.mix = await c.startRendering();
  }
  start() {
    if (!this.ctx) { this.ctx = new AudioContext(); this.out = this.ctx.createGain(); this.out.connect(this.ctx.destination); this.out.gain.value = this.muted ? 0 : 1; }
    this.stop(0.05);
    void this.ctx.resume();
    if (!this.mix) return;
    this.bus = this.ctx.createGain(); this.bus.connect(this.out);
    this.t0 = this.ctx.currentTime + 0.12;
    this.src = this.ctx.createBufferSource(); this.src.buffer = this.mix; this.src.connect(this.bus); this.src.start(this.t0);
  }
  get running() { return this.ctx?.state === 'running' && !!this.bus; }
  // Playback position, or null while the audio clock is not moving
  time() { return this.running ? this.ctx!.currentTime - this.t0 : null; }
  stop(fade = 0.8) {
    const b = this.bus, s = this.src; this.bus = this.src = null;
    if (!b || !this.ctx) return;
    b.gain.setTargetAtTime(0, this.ctx.currentTime, fade / 3);
    s?.stop(this.ctx.currentTime + fade + 0.1);
    setTimeout(() => b.disconnect(), fade * 1000 + 200);
  }
  mute(v: boolean) { this.muted = v; if (this.ctx) this.out.gain.setTargetAtTime(v ? 0 : 1, this.ctx.currentTime, 0.06); }
  pause(v: boolean) { if (this.ctx) void (v ? this.ctx.suspend() : this.ctx.resume()); }
}
