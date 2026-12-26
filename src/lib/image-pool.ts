import { makeEngine, type Engine } from './engine';
import type { ImageJob, ImageReply } from '../workers/image.worker';

type Task = { job: ImageJob; done: (reply: ImageReply) => void };

export class ImagePool {
  private idle: Engine[] = [];
  private made = 0;
  private queue: Task[] = [];
  private max = Math.max(1, Math.min(
    ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) < 4 || matchMedia('(pointer: coarse)').matches ? 2 : 4,
    (navigator.hardwareConcurrency || 2) - 1,
  ));

  private make() {
    this.made++;
    return makeEngine(() => new Worker(new URL('../workers/image.worker.ts', import.meta.url), { type: 'module' }), () => import('../workers/image.worker'));
  }

  warm() {
    while (this.made < this.max) {
      const worker = this.make();
      worker.postMessage('warm');
      this.idle.push(worker);
    }
  }

  run(job: ImageJob, done: Task['done']) {
    this.queue.push({ job, done });
    this.pump();
  }

  clear() {
    this.queue = [];
  }

  private pump() {
    while (this.queue.length && (this.idle.length || this.made < this.max)) {
      const { job, done } = this.queue.shift()!;
      const worker = this.idle.pop() ?? this.make();
      const finish = (reply: ImageReply, keep: boolean) => {
        worker.onmessage = worker.onerror = null;
        if (keep) this.idle.push(worker);
        else { worker.terminate(); this.made--; }
        done(reply);
        this.pump();
      };
      worker.onmessage = ({ data }: MessageEvent<ImageReply>) => finish(data, true);
      worker.onerror = () => finish({ error: 'The image engine stopped. Try again.' }, false);
      worker.postMessage(job);
    }
  }
}
