import type { PdfJob, PdfReply } from '../workers/pdf.worker';

let worker: Worker | undefined;
let next = 0;
const waiting = new Map<number, { resolve: (b: Blob) => void; reject: (e: Error) => void }>();

export function warmPdfWork(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL('../workers/pdf.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<PdfReply>) => {
    const job = waiting.get(data.id);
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

export function pdfWork(job: PdfJob): Promise<Blob> {
  const id = next++;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    warmPdfWork().postMessage({ id, job });
  });
}
