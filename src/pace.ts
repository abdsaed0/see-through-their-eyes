// Chooses how sharp the street is drawn and how many frames a second are shown, from how the frames really arrive.
// A view that stands still never gives up the screen's full sharpness: when it is too slow it shows fewer frames, evenly spaced

// Parts of the screen's own size: the finished picture in the film, the street behind it in the film and in still views, and over how many frames a still street is spread
export const LEVELS = [[1, 0.84, 0.84, 1], [1, 0.75, 0.75, 1], [1, 0.66, 0.66, 1], [1, 0.58, 0.58, 1], [1, 0.5, 0.5, 1], [1, 0.46, 0.5, 2], [0.9, 0.46, 0.42, 2], [0.8, 0.45, 0.42, 3]] as const;
interface Rung { level: number; fps: number }
const row = (fps: number, from: number, to: number): Rung[] => Array.from({ length: to - from + 1 }, (_, i) => ({ level: from + i, fps }));
// From best to lightest. A slower beat starts again at a sharper level, because it has more time for each frame
const LADDER = { film: [...row(60, 0, 6), ...row(30, 0, 7), ...row(20, 5, 7)], still: [...row(60, 0, 5), ...row(30, 1, 7), ...row(20, 5, 7), { level: 7, fps: 15 }] };
type View = keyof typeof LADDER;
const near = (a: number, b: number) => Math.abs(a - b) < b * 0.12;

export class Pace {
  view: View = 'still'; screen = 1 / 60;
  private at = { film: 4, still: 4 }; private last = 0; private drawn = 0; private late = 0; private mean = 1; private good = 0; private calm = 1; private probe: number[] | null = null; private quick: number[] = [];
  private trial = 0; private tries: Record<string, { again: number; wait: number }> = {}; private time = 0;
  private changed: () => void;
  constructor(changed: () => void) { this.changed = changed; }
  private get rungs() { return LADDER[this.view]; }
  get rung() { return this.rungs[this.at[this.view]]; }
  get level() { return this.rung.level; }
  // Screen beats between two drawn frames
  private get beats() { return Math.max(1, Math.round(1 / this.rung.fps / this.screen)); }
  private get budget() { return this.beats * this.screen; }
  // On a screen that shows 30 a second the rows for 60 mean nothing
  private useless(i: number) { return this.rungs[i].fps === 60 && this.screen > 0.025; }
  private go(i: number) { const was = this.rung; this.at[this.view] = i; this.late = this.good = 0; if (was.level !== this.rung.level) this.changed(); }
  // The first guess from the cost of a middle frame, in seconds
  guess(cost: number) {
    for (const v of ['film', 'still'] as const) { this.view = v; const l = LADDER[v], f = cost < 0.015 && this.screen < 0.025 ? 60 : cost < 0.05 ? 30 : 20; this.at[v] = Math.max(0, l.findIndex((r) => r.fps === f && r.level >= (cost < 0.008 ? 1 : f === 60 ? 3 : cost < 0.024 ? 2 : cost < 0.034 ? 4 : 6))); }
    this.view = 'still';
  }
  // The film and the still views remember their own place. Whatever is slow while the view changes says nothing about the pace
  show(v: View) { if (v !== this.view) { this.view = v; this.changed(); } this.settle(); }
  settle(seconds = 1.2) { this.calm = seconds; this.late = this.good = 0; }
  pause(now: number) { this.last = this.drawn = now; this.settle(); }

  // Called at every beat of the screen; true when a frame is due
  beat(now: number): boolean {
    const raw = now - this.last; this.last = now; this.time += Math.min(raw, 0.25);
    if (this.probe) {
      this.probe.push(raw); if (this.probe.length < 5) return false;
      // Nothing was drawn, so this is the screen's own pace: a device saving power shows 30 a second whatever is asked of it
      const own = this.probe.slice(2).sort((a, b) => a - b)[1]; this.probe = null; this.drawn = now;
      if (own > this.screen * 1.6) this.found(own); else this.down();
      return true;
    }
    this.quick = raw < this.screen * 0.7 ? [...this.quick, raw] : []; if (this.quick.length > 12) this.found(this.quick.sort((a, b) => a - b)[6]);
    const gap = now - this.drawn; if (gap < this.budget - this.screen * 0.5) return false;
    this.drawn = now; this.judge(gap); return true;
  }
  private found(own: number) { this.screen = Math.min(Math.max(own, 1 / 240), 1 / 24); this.quick = []; this.tries = {}; this.trial = 0; while (this.useless(this.at[this.view])) this.at[this.view]++; this.changed(); this.settle(); }
  private judge(gap: number) {
    const slow = gap > this.budget * 1.15 && gap < 1; gap = Math.min(gap, 0.2); this.mean += (gap / this.budget - this.mean) * 0.05;
    if (this.calm > 0) { this.calm -= gap; return; }
    this.late = slow ? this.late + gap : Math.max(0, this.late - gap * 0.25); this.good = this.late > 0.05 ? 0 : this.good + gap;
    const i = this.at[this.view];
    if (this.trial > 0) {
      this.trial -= gap;
      if (this.late > 0.22) { this.trial = 0; this.miss(i); this.go(i + 1); this.settle(0.3); } else if (this.trial <= 0) { const t = this.tries[this.view + i]; if (t) t.wait = Math.max(6, t.wait * 0.7); }
      return;
    }
    // Fewer frames a second only when this pace is far off: a few late frames are better than a slower film
    if (this.late > 0.8) { if (this.screen < 0.025 && near(gap, 1 / 30)) { this.probe = []; this.late = 0; } else if (this.mean < 1.28 && this.rung.fps <= 30 && this.rungs[i + 1]?.fps < this.rung.fps) this.late = 0.4; else this.down(); return; }
    // Try the next sharper step now and then. One that failed is left alone for longer each time
    if (this.good > 0.9 && i > 0 && !this.useless(i - 1) && this.time > (this.tries[this.view + (i - 1)]?.again ?? 0)) { this.go(i - 1); this.trial = 1; this.calm = 0.15; }
  }
  private miss(i: number) { const t = (this.tries[this.view + i] ??= { again: 0, wait: 6 }); t.wait = Math.min(t.wait * 2, this.rungs[i].fps > (this.rungs[i + 1]?.fps ?? 0) ? 15 : 240); t.again = this.time + t.wait; }
  private down() { const i = this.at[this.view], l = this.rungs; this.late = 0; if (i === l.length - 1) return; this.miss(i); let n = Math.min(i + (this.mean > 1.3 ? 2 : 1), l.length - 1); if (l[n].fps < l[i].fps) while (l[n + 1]?.fps === l[n].fps && l[n].level < 4) n++; this.go(n); this.settle(0.4); this.mean = 1; }
}
