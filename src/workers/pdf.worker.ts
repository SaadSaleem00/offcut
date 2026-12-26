import { PDFArray, PDFDict, PDFDocument, PDFHexString, PDFName, PDFObjectCopier, PDFRef, PDFString, degrees, type PDFPage } from '@cantoo/pdf-lib';

import { shrink, type Level } from './pdf-shrink';
import { crop, numbers, protect, redact, unlock, watermark, type Numbers, type Rect, type Shot, type Watermark } from './pdf-more';

export type Stamp = { page: number; x: number; y: number; width: number; height: number; rotate: number; png: ArrayBuffer };
export type PdfJob = { type: 'merge'; files: File[] } | { type: 'sign'; file: File; stamps: Stamp[] }
  | { type: 'pages'; file: File; pages: { index: number; turn: number }[] }
  | { type: 'images'; files: File[]; paper: 'a4' | 'fit' }
  | { type: 'shrink'; file: File; level: Level }
  | { type: 'watermark'; file: File; mark: Watermark }
  | { type: 'numbers'; file: File; numbers: Numbers }
  | { type: 'crop'; file: File; boxes: (Rect | null)[] }
  | { type: 'redact'; file: File; shots: Shot[] }
  | { type: 'protect' | 'unlock'; file: File; password: string };
export type PdfReply = { id: number; step?: [number, number]; bytes?: ArrayBuffer; error?: string };

const N = PDFName.of;
const widgets = (page: PDFPage) => {
  const list = page.node.Annots();
  const refs = list ? list.asArray().filter((r): r is PDFRef => r instanceof PDFRef) : [];
  return refs.filter((r) => { const d = page.doc.context.lookup(r); return d instanceof PDFDict && d.get(N('Subtype')) === N('Widget'); });
};

// /P would copy the whole page too
function loosen(src: PDFDocument) {
  for (const page of src.getPages()) for (const ref of widgets(page)) src.context.lookup(ref, PDFDict).delete(N('P'));
}

function keepForm(src: PDFDocument, out: PDFDocument, copies: PDFPage[], taken: Set<string>) {
  const from = src.catalog.lookupMaybe(N('AcroForm'), PDFDict);
  if (!from) return;
  const ctx = out.context;
  const alive = new Set<PDFRef>(), roots = new Set<PDFRef>();
  for (const page of copies) for (const widget of widgets(page)) {
    let ref = widget, kind = ctx.lookup(ref, PDFDict).get(N('FT'));
    const chain = [ref];
    for (let up = ctx.lookup(ref, PDFDict).get(N('Parent')); up instanceof PDFRef && !chain.includes(up); up = ctx.lookup(ref, PDFDict).get(N('Parent'))) {
      ref = up; chain.push(ref); kind ??= ctx.lookup(ref, PDFDict).get(N('FT'));
    }
    if (kind === N('Sig')) continue; // no longer valid
    chain.forEach((r) => alive.add(r));
    roots.add(ref);
  }
  if (!roots.size) return;
  const prune = (ref: PDFRef) => {
    const dict = ctx.lookup(ref, PDFDict), kids = dict.lookupMaybe(N('Kids'), PDFArray);
    if (!kids) return;
    const kept = kids.asArray().filter((k): k is PDFRef => k instanceof PDFRef && alive.has(k));
    dict.set(N('Kids'), ctx.obj(kept));
    kept.forEach(prune);
  };
  const copier = PDFObjectCopier.for(src.context, ctx);
  const form = out.catalog.getOrCreateAcroForm();
  const look = from.get(N('DA'));
  for (const ref of roots) {
    prune(ref);
    const field = ctx.lookup(ref, PDFDict), title = field.lookup(N('T'));
    if (title instanceof PDFString || title instanceof PDFHexString) {
      const name = title.decodeText();
      let free = name;
      for (let n = 2; taken.has(free); n++) free = `${name}_${n}`;
      taken.add(free);
      if (free !== name) field.set(N('T'), PDFHexString.fromText(free));
    }
    if (look && !field.has(N('DA'))) field.set(N('DA'), copier.copy(look));
    form.addField(ref);
  }
  const ours = form.dict, fonts = from.lookupMaybe(N('DR'), PDFDict);
  if (look && !ours.has(N('DA'))) ours.set(N('DA'), copier.copy(look));
  if (from.has(N('NeedAppearances'))) ours.set(N('NeedAppearances'), copier.copy(from.get(N('NeedAppearances'))!));
  if (!fonts) return;
  if (!ours.has(N('DR'))) ours.set(N('DR'), ctx.obj({}));
  const shared = ours.lookup(N('DR'), PDFDict);
  for (const [group, value] of copier.copy(fonts).entries()) {
    const have = shared.lookup(group), more = ctx.lookup(value);
    if (have instanceof PDFDict && more instanceof PDFDict) { for (const [k, v] of more.entries()) if (!have.has(k)) have.set(k, v); }
    else if (!have) shared.set(group, value);
  }
}

async function merge(files: File[]) {
  const out = await PDFDocument.create();
  const taken = new Set<string>();
  for (const file of files) {
    try {
      const src = await PDFDocument.load(await file.arrayBuffer());
      loosen(src);
      const copies = await out.copyPages(src, src.getPageIndices());
      copies.forEach((page) => out.addPage(page));
      keepForm(src, out, copies, taken);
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
  loosen(src);
  const copies = await out.copyPages(src, wanted.map((p) => p.index));
  copies.forEach((page, i) => {
    if (wanted[i].turn) page.setRotation(degrees((page.getRotation().angle + wanted[i].turn) % 360));
    out.addPage(page);
  });
  keepForm(src, out, copies, new Set());
  return out.save();
}

async function images(files: File[], paper: 'a4' | 'fit') {
  const out = await PDFDocument.create();
  for (const file of files) {
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(file);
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

export async function handle({ id, job }: { id: number; job: PdfJob }, post: (reply: PdfReply, move?: Transferable[]) => void) {
  try {
    const out = job.type === 'merge' ? await merge(job.files)
      : job.type === 'sign' ? await sign(job.file, job.stamps)
      : job.type === 'pages' ? await pages(job.file, job.pages)
      : job.type === 'images' ? await images(job.files, job.paper)
      : job.type === 'shrink' ? await shrink(job.file, job.level, (done, all) => post({ id, step: [done, all] }))
      : job.type === 'watermark' ? await watermark(job.file, job.mark)
      : job.type === 'numbers' ? await numbers(job.file, job.numbers)
      : job.type === 'crop' ? await crop(job.file, job.boxes)
      : job.type === 'redact' ? await redact(job.file, job.shots)
      : job.type === 'protect' ? await protect(job.file, job.password)
      : await unlock(job.file, job.password);
    const bytes = out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
    post({ id, bytes }, [bytes]);
  } catch (e) {
    post({ id, error: (e as Error).message });
  }
}
if (typeof document === 'undefined') self.onmessage = ({ data }) => handle(data, (reply, move = []) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(reply, move));
