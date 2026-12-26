import encodeJpeg, { init as initJpeg } from '@jsquash/jpeg/encode';
import encodeWebp, { init as initWebp } from '@jsquash/webp/encode';
import initPng, { optimise_raw } from '@jsquash/oxipng/codec/pkg/squoosh_oxipng.js';
import { toPlain } from './decode';
import pngWasm from '@jsquash/oxipng/codec/pkg/squoosh_oxipng_bg.wasm?url';

export type Format = 'jpeg' | 'webp' | 'png';
export type ImageJob = {
  file: File; format: Format | 'same'; quality: number;
  /** New size in pixels. One side alone keeps the shape; both together fill the frame and trim the overhang. */
  width?: number; height?: number;
  /** Keep lowering quality, then size, until the JPG is no bigger than this. */
  maxBytes?: number;
  /** Only open the file and hand back ordinary pictures. */
  open?: boolean;
};
export type ImageReply = { blob?: Blob; pages?: Blob[]; format?: Format; width?: number; height?: number; error?: string };

const HUGE = 24_000_000; // pixels
let png: Promise<unknown> | undefined;
const readyPng = () => (png ??= initPng(pngWasm));

async function isAnimated(file: File) {
  if (file.type === 'image/gif') { // more than one frame marker means it moves
    const bytes = new Uint8Array(await file.arrayBuffer());
    let frames = 0;
    for (let i = 0; i < bytes.length - 7 && frames < 2; i++) if (bytes[i] === 0x21 && bytes[i + 1] === 0xf9 && bytes[i + 2] === 4 && bytes[i + 7] === 0) frames++;
    return frames > 1;
  }
  const head = new Uint8Array(await file.slice(0, 4096).arrayBuffer());
  const text = String.fromCharCode(...head);
  if (file.type === 'image/webp') return text.slice(12, 16) === 'VP8X' && (head[20] & 2) !== 0;
  return file.type === 'image/png' && text.includes('acTL');
}

function draw(source: ImageBitmap, width: number, height: number, white: boolean): ImageData {
  const ctx = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true })!;
  if (white) { ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, width, height); }
  ctx.imageSmoothingQuality = 'high';
  const scale = Math.max(width / source.width, height / source.height);
  const w = source.width * scale, h = source.height * scale;
  ctx.drawImage(source, (width - w) / 2, (height - h) / 2, w, h);
  return ctx.getImageData(0, 0, width, height);
}

async function encode(pixels: ImageData, target: Format, quality: number): Promise<ArrayBuffer> {
  if (target === 'jpeg') return encodeJpeg(pixels, { quality, progressive: quality < 40 });
  if (target === 'webp') return encodeWebp(pixels, { quality });
  await readyPng();
  return optimise_raw(pixels.data as Uint8ClampedArray<ArrayBuffer>, pixels.width, pixels.height, 1, false, true).buffer as ArrayBuffer;
}

async function reshape(bitmap: ImageBitmap, job: ImageJob, target: Format): Promise<ImageReply> {
  const shape = bitmap.width / bitmap.height;
  let width = job.width ?? (job.height ? Math.round(job.height * shape) : bitmap.width);
  let height = job.height ?? (job.width ? Math.round(job.width / shape) : bitmap.height);
  width = Math.max(1, width); height = Math.max(1, height);
  const done = (bytes: ArrayBuffer, w: number, h: number): ImageReply =>
    ({ blob: new Blob([bytes], { type: `image/${target}` }), format: target, width: w, height: h });
  if (!job.maxBytes) return done(await encode(draw(bitmap, width, height, target === 'jpeg'), target, job.quality), width, height);

  const fixed = Boolean(job.width || job.height);
  // A tiny file cannot hold a huge picture, so start near a sensible size instead of trying millions of pixels.
  let scale = fixed ? 1 : Math.min(1, Math.sqrt((job.maxBytes * 12) / (width * height)));
  for (let attempt = 0; attempt < 8; attempt++) {
    const w = Math.max(1, Math.round(width * scale)), h = Math.max(1, Math.round(height * scale));
    const pixels = draw(bitmap, w, h, true);
    let best: ArrayBuffer | undefined, low = fixed ? 5 : 40, high = 95;
    while (low <= high) {
      const quality = (low + high) >> 1;
      const bytes = await encode(pixels, 'jpeg', quality);
      if (bytes.byteLength <= job.maxBytes) { best = bytes; low = quality + 1; } else high = quality - 1;
    }
    if (best) return done(best, w, h);
    if (fixed) return { error: `${w} × ${h} pixels cannot fit in that limit. Use fewer pixels or a higher limit.` };
    scale *= 0.8;
  }
  return { error: 'That limit is too small for this photo.' };
}

async function compress(job: ImageJob): Promise<ImageReply> {
  const { file, format, quality } = job;
  if (await isAnimated(file)) return { error: 'Moving images are not supported yet.' };
  const target: Format = format !== 'same' ? format
    : file.type === 'image/png' || file.type === 'image/gif' ? 'png'
    : file.type === 'image/webp' ? 'webp' : 'jpeg';

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return { error: 'This browser could not open this image.' };
  }
  if (job.width || job.height || job.maxBytes) return reshape(bitmap, job, target);
  const { width, height } = bitmap;
  const ctx = new OffscreenCanvas(width, height).getContext('2d', { willReadFrequently: true });
  if (!ctx) return { error: 'This image is too large for this browser.' };
  if (target === 'jpeg') { // JPG has no transparency
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  if (target === 'jpeg' && width * height > HUGE) {
    // The fine-tuned encoder needs 8 seconds here. The browser's own takes under one, for a slightly bigger file.
    const blob = await ctx.canvas.convertToBlob({ type: 'image/jpeg', quality: (quality <= 75 ? Math.min(69, quality) : quality - 5) / 100 });
    return { format: target, blob };
  }
  const pixels = ctx.getImageData(0, 0, width, height);

  let bytes: ArrayBuffer;
  // Progressive JPG takes twice as long to make and came out no smaller in our tests.
  if (target === 'jpeg') bytes = await encodeJpeg(pixels, { quality, progressive: false });
  else if (target === 'webp') bytes = await encodeWebp(pixels, { quality });
  else {
    await readyPng();
    bytes = optimise_raw(pixels.data, width, height, 1, false, true).buffer as ArrayBuffer;
  }
  return { format: target, blob: new Blob([bytes], { type: `image/${target}` }) };
}

self.onmessage = async ({ data }: MessageEvent<ImageJob | 'warm'>) => {
  if (data === 'warm') {
    await Promise.allSettled([initJpeg(), initWebp(), readyPng()]);
    return;
  }
  if (data.open) {
    try { self.postMessage({ pages: await toPlain(data.file) } satisfies ImageReply); }
    catch (e) { self.postMessage({ error: (e as Error)?.message || 'This image could not be opened.' } satisfies ImageReply); }
    return;
  }
  try {
    self.postMessage(await compress(data));
  } catch (e) {
    console.error(e);
    self.postMessage({ error: 'This image could not be compressed. It may be too large for this device.' } satisfies ImageReply);
  }
};
