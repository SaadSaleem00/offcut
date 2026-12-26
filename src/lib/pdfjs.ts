import type { PDFDocumentProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

let lib: Promise<typeof import('pdfjs-dist')> | undefined;
let worker: InstanceType<typeof import('pdfjs-dist').PDFWorker> | undefined;

export function warmPdf() {
  lib ??= import('pdfjs-dist/legacy/build/pdf.min.mjs').then((m) => {
    const pdfjs = m as unknown as typeof import('pdfjs-dist');
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    worker = new pdfjs.PDFWorker();
    return pdfjs;
  });
  lib.catch(() => { lib = undefined; });
  return lib;
}

export async function openPdf(file: Blob): Promise<PDFDocumentProxy> {
  const pdfjs = await warmPdf();
  const data = new Uint8Array(await file.arrayBuffer());
  return pdfjs.getDocument({
    data,
    worker,
    cMapUrl: '/pdfjs/cmaps/',
    standardFontDataUrl: '/pdfjs/standard_fonts/',
    wasmUrl: '/pdfjs/wasm/',
  }).promise;
}

export function pdfProblem(error: unknown): string {
  const e = error as Error;
  if (e?.name === 'ProtectedPdf') return 'This PDF is protected against changes. Use Unlock a PDF first, then add the new copy here.';
  if (e?.name === 'PasswordException' || /encrypt|password/i.test(e?.message ?? '')) {
    return 'This PDF is locked with a password. Use Unlock a PDF first, then add the new copy here.';
  }
  return 'This file could not be read as a PDF. It may be damaged.';
}

export async function openEditable(file: Blob): Promise<PDFDocumentProxy> {
  const pdf = await openPdf(file);
  if ((await pdf.getPermissions()) !== null) {
    void pdf.loadingTask.destroy();
    throw Object.assign(new Error('protected'), { name: 'ProtectedPdf' });
  }
  return pdf;
}
