import { PDFArray, PDFDict, PDFDocument, PDFName, PDFNumber, PDFRawStream, PDFRef } from '@cantoo/pdf-lib';
import { unzlibSync, zlibSync } from 'fflate';

export type Level = 'light' | 'normal' | 'strong';
const LEVELS: Record<Level, { side: number; quality: number }> = {
  light: { side: 2400, quality: 0.8 }, normal: { side: 1600, quality: 0.65 }, strong: { side: 1000, quality: 0.45 },
};
const N = PDFName.of;

// EXIF and colour profiles would make the browser turn or tint the picture
function plainJpeg(b: Uint8Array) {
  const out: Uint8Array[] = [b.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= b.length && b[i] === 0xff && b[i + 1] !== 0xda) {
    const end = i + 2 + ((b[i + 2] << 8) | b[i + 3]);
    if (b[i + 1] !== 0xe1 && b[i + 1] !== 0xe2) out.push(b.subarray(i, end));
    i = end;
  }
  out.push(b.subarray(i));
  // Firefox cannot decode a blob made of several parts
  const whole = new Uint8Array(out.reduce((n, p) => n + p.length, 0));
  out.reduce((at, p) => { whole.set(p, at); return at + p.length; }, 0);
  return new Blob([whole], { type: 'image/jpeg' });
}

function unfilter(data: Uint8Array, w: number, h: number, n: number) {
  const row = w * n, out = new Uint8Array(row * h);
  if (data.length < (row + 1) * h) return null;
  for (let y = 0; y < h; y++) {
    const type = data[y * (row + 1)], from = y * (row + 1) + 1, to = y * row;
    for (let x = 0; x < row; x++) {
      const a = x >= n ? out[to + x - n] : 0, b = y ? out[to + x - row] : 0, c = x >= n && y ? out[to + x - row - n] : 0;
      let guess = 0;
      if (type === 1) guess = a;
      else if (type === 2) guess = b;
      else if (type === 3) guess = (a + b) >> 1;
      else if (type === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); guess = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      out[to + x] = data[from + x] + guess;
    }
  }
  return out;
}

function channels(dict: PDFDict) {
  const space = dict.lookup(N('ColorSpace'));
  if (space === N('DeviceRGB')) return 3;
  if (space === N('DeviceGray')) return 1;
  if (!(space instanceof PDFArray)) return 0;
  const kind = space.lookup(0);
  if (kind === N('CalRGB')) return 3;
  if (kind === N('CalGray')) return 1;
  if (kind !== N('ICCBased')) return 0;
  const profile = space.lookup(1);
  const count = profile instanceof PDFRawStream ? profile.dict.lookup(N('N')) : undefined;
  return count instanceof PDFNumber ? count.asNumber() : 0;
}

async function picture(stream: PDFRawStream): Promise<ImageBitmap | null> {
  const { dict } = stream;
  const num = (key: string, from = dict) => { const v = from.lookup(N(key)); return v instanceof PDFNumber ? v.asNumber() : 0; };
  const n = channels(dict), w = num('Width'), h = num('Height');
  if ((n !== 1 && n !== 3) || num('BitsPerComponent') !== 8 || !w || !h) return null;
  if (dict.has(N('ImageMask')) || dict.has(N('Decode')) || dict.lookup(N('Mask')) instanceof PDFArray) return null;
  const mask = dict.lookup(N('SMask'));
  if (mask instanceof PDFRawStream && mask.dict.has(N('Matte'))) return null;
  let filter = dict.lookup(N('Filter')), parms = dict.lookup(N('DecodeParms'));
  if (filter instanceof PDFArray) { if (filter.size() !== 1) return null; filter = filter.lookup(0); }
  if (parms instanceof PDFArray) parms = parms.lookup(0);
  if (filter === N('DCTDecode')) return createImageBitmap(plainJpeg(stream.contents));
  if (filter && filter !== N('FlateDecode')) return null;
  let data: Uint8Array | null = filter ? unzlibSync(stream.contents) : stream.contents;
  const predictor = parms instanceof PDFDict ? num('Predictor', parms) : 1;
  if (predictor >= 10) data = unfilter(data, w, h, n);
  else if (predictor > 1) return null;
  if (!data || data.length < w * h * n) return null;
  const pixels = new ImageData(w, h);
  for (let i = 0, p = 0; i < w * h; i++, p += 4) {
    pixels.data[p] = data[i * n]; pixels.data[p + 1] = data[i * n + (n === 3 ? 1 : 0)]; pixels.data[p + 2] = data[i * n + (n === 3 ? 2 : 0)]; pixels.data[p + 3] = 255;
  }
  return createImageBitmap(pixels);
}

export async function shrink(file: File, level: Level, step: (done: number, all: number) => void) {
  const doc = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false });
  const { side, quality } = LEVELS[level];
  const ctx = doc.context, masks = new Set<PDFRef>(), pictures: [PDFRef, PDFRawStream][] = [];
  for (const [ref, obj] of ctx.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    let now = obj;
    if (!obj.dict.has(N('Filter')) && obj.contents.length > 500) {
      const packed = zlibSync(obj.contents);
      if (packed.length < obj.contents.length) {
        const dict = obj.dict.clone(ctx);
        dict.set(N('Filter'), N('FlateDecode'));
        dict.delete(N('DecodeParms'));
        ctx.assign(ref, (now = PDFRawStream.of(dict, packed)));
      }
    }
    if (obj.dict.lookup(N('Subtype')) !== N('Image')) continue;
    const mask = obj.dict.get(N('SMask'));
    if (mask instanceof PDFRef) masks.add(mask);
    if (now.contents.length > 8000) pictures.push([ref, now]);
  }
  for (const [i, [ref, stream]] of pictures.entries()) {
    step(i, pictures.length);
    if (masks.has(ref)) continue;
    const bitmap = await picture(stream).catch(() => null);
    if (!bitmap) continue;
    const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    const w = Math.max(1, Math.round(bitmap.width * scale)), h = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = new OffscreenCanvas(w, h), c = canvas.getContext('2d')!;
    c.imageSmoothingQuality = 'high';
    c.drawImage(bitmap, 0, 0, w, h);
    bitmap.close();
    const jpg = new Uint8Array(await (await canvas.convertToBlob({ type: 'image/jpeg', quality })).arrayBuffer());
    if (jpg.length > stream.contents.length * 0.9) continue;
    const gray = channels(stream.dict) === 1, dict = stream.dict.clone(ctx);
    dict.set(N('Width'), PDFNumber.of(w));
    dict.set(N('Height'), PDFNumber.of(h));
    dict.set(N('Filter'), N('DCTDecode'));
    dict.delete(N('DecodeParms'));
    if (gray) dict.set(N('ColorSpace'), N('DeviceRGB'));
    ctx.assign(ref, PDFRawStream.of(dict, jpg));
  }
  return doc.save();
}
