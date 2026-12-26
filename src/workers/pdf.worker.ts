import { PDFDocument, degrees } from '@cantoo/pdf-lib';

export type Stamp = { page: number; x: number; y: number; width: number; height: number; rotate: number; png: ArrayBuffer };
export type PdfJob = { type: 'merge'; files: File[] } | { type: 'sign'; file: File; stamps: Stamp[] }
  | { type: 'pages'; file: File; pages: { index: number; turn: number }[] }
  | { type: 'images'; files: File[]; paper: 'a4' | 'fit' };
export type PdfReply = { id: number; bytes?: ArrayBuffer; error?: string };

async function merge(files: File[]) {
  const out = await PDFDocument.create();
  for (const file of files) {
    try {
      const src = await PDFDocument.load(await file.arrayBuffer());
      for (const page of await out.copyPages(src, src.getPageIndices())) out.addPage(page);
    } catch {
      throw new Error(`“${file.name}” could not be merged. It may be locked or damaged.`);
    }
  }
  return out.save();
}

async function sign(file: File, stamps: Stamp[]) {
  const doc = await PDFDocument.load(await file.arrayBuffer());
  for (const s of stamps) {
    const image = await doc.embedPng(s.png);
    doc.getPage(s.page).drawImage(image, { x: s.x, y: s.y, width: s.width, height: s.height, rotate: degrees(s.rotate) });
  }
  return doc.save();
}

async function pages(file: File, wanted: { index: number; turn: number }[]) {
  const src = await PDFDocument.load(await file.arrayBuffer());
  const out = await PDFDocument.create();
  const copies = await out.copyPages(src, wanted.map((p) => p.index));
  copies.forEach((page, i) => {
    if (wanted[i].turn) page.setRotation(degrees((page.getRotation().angle + wanted[i].turn) % 360));
    out.addPage(page);
  });
  return out.save();
}

async function images(files: File[], paper: 'a4' | 'fit') {
  const out = await PDFDocument.create();
  for (const file of files) {
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(file); // also turns sideways phone photos upright
    } catch {
      throw new Error(`“${file.name}” could not be opened as an image.`);
    }
    const shrink = Math.min(1, 3000 / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * shrink));
    const h = Math.max(1, Math.round(bitmap.height * shrink));
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, w, h);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
    const jpg = await out.embedJpg(await (await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 })).arrayBuffer());
    if (paper === 'fit') {
      const side = 842 / Math.max(w, h);
      out.addPage([w * side, h * side]).drawImage(jpg, { x: 0, y: 0, width: w * side, height: h * side });
    } else {
      const [pw, ph] = w > h ? [842, 595] : [595, 842];
      const fit = Math.min((pw - 48) / w, (ph - 48) / h);
      out.addPage([pw, ph]).drawImage(jpg, { x: (pw - w * fit) / 2, y: (ph - h * fit) / 2, width: w * fit, height: h * fit });
    }
  }
  return out.save();
}

self.onmessage = async ({ data: { id, job } }: MessageEvent<{ id: number; job: PdfJob }>) => {
  try {
    const out = job.type === 'merge' ? await merge(job.files)
      : job.type === 'sign' ? await sign(job.file, job.stamps)
      : job.type === 'pages' ? await pages(job.file, job.pages)
      : await images(job.files, job.paper);
    const bytes = out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
    (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, bytes } satisfies PdfReply, [bytes]);
  } catch (e) {
    self.postMessage({ id, error: (e as Error).message } satisfies PdfReply);
  }
};
