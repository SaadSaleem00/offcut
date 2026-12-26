import { BlendMode, PDFArray, PDFDict, PDFDocument, PDFName, PDFRef, StandardFonts, degrees, type PDFPage } from '@cantoo/pdf-lib';

const N = PDFName.of;
export type Rect = { x: number; y: number; w: number; h: number };
export type Watermark = { png: ArrayBuffer; ratio: number; width: number; opacity: number; slant: boolean; tile: boolean };
export type Numbers = { place: string; start: number; skipFirst: boolean; words: boolean; size: number };
export type Shot = { index: number; jpg: ArrayBuffer; width: number; height: number };

// Works in the page as people see it, with 0,0 at the bottom left
function seen(page: PDFPage) {
  const m = page.getMediaBox(), c = page.getCropBox();
  const x = Math.max(m.x, c.x), y = Math.max(m.y, c.y);
  let w = Math.min(m.x + m.width, c.x + c.width) - x, h = Math.min(m.y + m.height, c.y + c.height) - y;
  let left = x, low = y;
  if (w <= 0 || h <= 0) { left = m.x; low = m.y; w = m.width; h = m.height; }
  const turn = ((Math.round(page.getRotation().angle / 90) * 90) % 360 + 360) % 360;
  const point = (vx: number, vy: number) =>
    turn === 90 ? { x: left + w - vy, y: low + vx }
    : turn === 180 ? { x: left + w - vx, y: low + h - vy }
    : turn === 270 ? { x: left + vy, y: low + h - vx }
    : { x: left + vx, y: low + vy };
  return { turn, point, width: turn % 180 ? h : w, height: turn % 180 ? w : h };
}

export async function watermark(file: File, mark: Watermark) {
  const doc = await PDFDocument.load(await file.arrayBuffer());
  const image = await doc.embedPng(mark.png);
  for (const page of doc.getPages()) {
    const { turn, point, width, height } = seen(page);
    const angle = mark.slant ? 45 : 0, a = (angle * Math.PI) / 180;
    const cos = Math.cos(a), sin = Math.sin(a);
    let w = mark.width * (mark.tile ? 0.42 : 1) * Math.min(width, height), h = w / mark.ratio;
    if (!mark.tile) {
      const fit = Math.min(1, (width * 0.98) / (w * cos + h * sin), (height * 0.98) / (w * sin + h * cos));
      w *= fit; h *= fit;
    }
    const put = (cx: number, cy: number) => page.drawImage(image, {
      ...point(cx - (w / 2) * cos + (h / 2) * sin, cy - (w / 2) * sin - (h / 2) * cos),
      width: w, height: h, rotate: degrees(angle + turn), opacity: mark.opacity, blendMode: BlendMode.Normal,
    });
    if (!mark.tile) { put(width / 2, height / 2); continue; }
    const across = Math.max(w * cos + h * sin, 20) * 1.25, up = Math.max(w * sin + h * cos, 20) * (mark.slant ? 1.15 : 3.5);
    for (let y = up / 2, row = 0; y < height + up / 2 && row < 60; y += up, row++) for (let x = row % 2 ? 0 : across / 2; x < width + across / 2; x += across) put(x, y);
  }
  return doc.save();
}

export async function numbers(file: File, job: Numbers) {
  const doc = await PDFDocument.load(await file.arrayBuffer());
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const all = doc.getPages(), skip = job.skipFirst ? 1 : 0, last = job.start + all.length - skip - 1;
  all.forEach((page, i) => {
    if (i < skip) return;
    const { turn, point, width, height } = seen(page);
    const n = job.start + i - skip, text = job.words ? `Page ${n} of ${last}` : `${n}`;
    const size = (job.size * Math.min(width, height)) / 595, wide = font.widthOfTextAtSize(text, size), edge = Math.min(width, height) * 0.05;
    const x = job.place.endsWith('left') ? edge : job.place.endsWith('right') ? width - edge - wide : (width - wide) / 2;
    page.drawText(text, { ...point(x, job.place.startsWith('top') ? height - edge - size * 0.7 : edge), size, font, rotate: degrees(turn) });
  });
  return doc.save();
}

export async function crop(file: File, boxes: (Rect | null)[]) {
  const doc = await PDFDocument.load(await file.arrayBuffer());
  doc.getPages().forEach((page, i) => {
    const box = boxes[i];
    if (!box) return;
    const { point, width, height } = seen(page);
    const a = point(box.x * width, (1 - box.y - box.h) * height), b = point((box.x + box.w) * width, (1 - box.y) * height);
    page.setCropBox(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  });
  return doc.save();
}

export async function redact(file: File, shots: Shot[]) {
  const src = await PDFDocument.load(await file.arrayBuffer());
  const out = await PDFDocument.create(), byPage = new Map(shots.map((s) => [s.index, s]));
  const kept = src.getPageIndices().filter((i) => !byPage.has(i));
  // Inner links and form boxes can point at hidden pages and carry them along
  for (const i of kept) {
    const { node } = src.getPage(i), list = node.Annots();
    for (const key of ['B', 'AA', 'Metadata', 'PieceInfo']) node.delete(N(key));
    if (!list) continue;
    const web = list.asArray().filter((ref) => {
      const link = src.context.lookup(ref);
      if (!(link instanceof PDFDict) || link.get(N('Subtype')) !== N('Link') || link.has(N('Dest'))) return false;
      const action = link.lookup(N('A'));
      if (!(action instanceof PDFDict) || action.get(N('S')) !== N('URI') || action.has(N('Next'))) return false;
      for (const key of ['P', 'Parent', 'PA', 'Popup']) link.delete(N(key));
      return true;
    });
    node.set(N('Annots'), src.context.obj(web as PDFRef[]) as PDFArray);
  }
  const copies = await out.copyPages(src, kept);
  let next = 0;
  for (const i of src.getPageIndices()) {
    const shot = byPage.get(i);
    if (!shot) { out.addPage(copies[next++]); continue; }
    out.addPage([shot.width, shot.height]).drawImage(await out.embedJpg(shot.jpg), { x: 0, y: 0, width: shot.width, height: shot.height });
  }
  return out.save();
}

export async function protect(file: File, password: string) {
  const doc = await PDFDocument.load(await file.arrayBuffer());
  doc.encrypt({ userPassword: password, ownerPassword: password });
  return doc.save();
}

export async function unlock(file: File, password: string) {
  const bytes = await file.arrayBuffer();
  let locked = false;
  try { await PDFDocument.load(bytes); } catch (e) { if (!/encrypt/i.test((e as Error).message)) throw new Error('damaged'); locked = true; }
  if (!locked) throw new Error('open');
  try {
    const doc = await PDFDocument.load(bytes, { password });
    if (!doc.getPageCount()) throw new Error();
    return await doc.save();
  } catch { throw new Error('password'); }
}
