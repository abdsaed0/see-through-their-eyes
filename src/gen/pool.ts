// Unpacks files away from the page itself

export class Pool {
  private free: Worker[] = [];
  private queue: { id: number; task: string; arg: unknown }[] = [];
  private wait = new Map<number, { ok: (v: any) => void; no: (e: Error) => void; task: string; name: string }>();
  ends: [string, number, number][] = [];
  private n = 0;
  private all: Worker[] = [];
  done = 0;
  timings: Record<string, number> = {};
  onStep: () => void = () => {};

  constructor(size = Math.max(2, Math.min(6, (navigator.hardwareConcurrency || 4) - 1))) {
    for (let i = 0; i < size; i++) {
      const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e) => {
        const { id, res, err, ms } = e.data, p = this.wait.get(id)!;
        this.wait.delete(id);
        this.free.push(w);
        this.timings[p.task + id + p.name] = Math.round(ms); this.ends.push([p.name, Math.round(performance.now() - ms), Math.round(performance.now())]);
        this.done++;
        err ? p.no(new Error(err)) : p.ok(res);
        this.onStep();
        this.pump();
      };
      this.free.push(w); this.all.push(w);
    }
  }
  run(task: 'pack' | 'planes', arg: string): Promise<any> {
    return new Promise((ok, no) => { const id = ++this.n; this.wait.set(id, { ok, no, task, name: arg.split('/').pop()!.split(/[-.]/)[0] }); this.queue.push({ id, task, arg }); this.pump(); });
  }
  private pump() {
    while (this.free.length && this.queue.length) this.free.pop()!.postMessage(this.queue.shift());
  }
  close() { this.all.forEach((w) => w.terminate()); }
}
