import { makeEngine, type Engine } from './engine';
import type { PdfJob, PdfReply } from '../workers/pdf.worker';

let worker: Engine | undefined;
let next = 0;
const waiting = new Map<number, { resolve: (b: Blob) => void; reject: (e: Error) => void; onStep?: (done: number, all: number) => void }>();

export function warmPdfWork(): Engine {
  if (worker) return worker;
  worker = makeEngine(() => new Worker(new URL('../workers/pdf.worker.ts', import.meta.url), { type: 'module' }), () => import('../workers/pdf.worker'));
  worker.onmessage = ({ data }: MessageEvent<PdfReply>) => {
    const job = waiting.get(data.id);
    if (data.step) { job?.onStep?.(...data.step); return; }
    waiting.delete(data.id);
    if (data.bytes) job?.resolve(new Blob([data.bytes], { type: 'application/pdf' }));
    else job?.reject(new Error(data.error));
  };
  worker.onerror = () => {
    for (const job of waiting.values()) job.reject(new Error('The PDF engine stopped. Try again.'));
    waiting.clear();
    worker?.terminate();
    worker = undefined;
  };
  return worker;
}

export function pdfWork(job: PdfJob, onStep?: (done: number, all: number) => void): Promise<Blob> {
  const id = next++;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject, onStep });
    warmPdfWork().postMessage({ id, job });
  });
}
