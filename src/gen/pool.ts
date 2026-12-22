import type { Tasks } from './worker';

// Longest jobs go first so none is left running alone
const COST: Record<string, number> = { person: 5, elderHead: 5, street: 5, volume: 2, faceMaps: 2, print: 2 };

export class Pool {
  private free: Worker[] = [];
  private queue: { id: number; task: string; arg: unknown }[] = [];
  private wait = new Map<number, { ok: (v: any) => void; no: (e: Error) => void; task: string }>();
  private n = 0;
  private all: Worker[] = [];
  done = 0;
  timings: Record<string, number> = {};
  onStep: () => void = () => {};

  constructor(size = Math.max(2, Math.min(7, (navigator.hardwareConcurrency || 4) - 1))) {
    for (let i = 0; i < size; i++) {
      const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      w.onmessage = (e) => {
        const { id, res, err, ms } = e.data, p = this.wait.get(id)!;
        this.wait.delete(id);
        this.free.push(w);
        this.timings[p.task + id] = Math.round(ms);
        this.done++;
        err ? p.no(new Error(err)) : p.ok(res);
        this.onStep();
        this.pump();
      };
      this.free.push(w); this.all.push(w);
    }
  }
  run<K extends keyof Tasks>(task: K, arg?: Parameters<Tasks[K]>[0]): Promise<ReturnType<Tasks[K]>> {
    return new Promise((ok, no) => {
      const id = ++this.n;
      this.wait.set(id, { ok, no, task });
      this.queue.push({ id, task, arg });
      this.queue.sort((a, b) => (COST[b.task] ?? 1) - (COST[a.task] ?? 1) || a.id - b.id);
      queueMicrotask(() => this.pump());
    });
  }
  private pump() {
    while (this.free.length && this.queue.length) this.free.pop()!.postMessage(this.queue.shift());
  }
  close() { this.all.forEach((w) => w.terminate()); }
}
