import wasmUrl from 'libheif-js/libheif-wasm/libheif.wasm?url';

const inBrowser = (file: Blob) => createImageBitmap(file);

/** iPhone photos use a wider colour range. Missing that makes them look faded. */
function isWide(bytes: Uint8Array) {
  const head = new TextDecoder('latin1').decode(bytes.subarray(0, 65536));
  return head.includes([...'Display P3'].join('\0'));
}

async function heic(file: File) {
  const [{ default: engine }, wasm, buffer] = await Promise.all([
    import('libheif-js/libheif-wasm/libheif.js'),
    fetch(wasmUrl).then((r) => { if (!r.ok) throw new Error('offline'); return r.arrayBuffer(); }),
    file.arrayBuffer(),
  ]).catch(() => { throw new Error('Opening HEIC photos needs the internet the first time. Connect and try again.'); });
  const bytes = new Uint8Array(buffer);
  const all = new (engine({ wasmBinary: wasm }).HeifDecoder)().decode(bytes);
  const photo = all.find((p) => p.is_primary?.()) ?? all[0];
  if (!photo) throw new Error('This HEIC photo could not be read. It may be damaged.');
  const width = photo.get_width(), height = photo.get_height();
  const pixels = new ImageData(width, height, { colorSpace: isWide(bytes) ? 'display-p3' : 'srgb' });
  await new Promise<void>((done, fail) => photo.display(pixels, (r) => (r ? done() : fail(new Error('This HEIC photo could not be read. It may be damaged.')))));
  return createImageBitmap(pixels);
}

async function tiff(file: File) {
  const UTIF = await import('utif2').catch(() => { throw new Error('Opening TIFF files needs the internet the first time. Connect and try again.'); });
  const buffer = await file.arrayBuffer();
  const out: ImageBitmap[] = [];
  for (const page of UTIF.decode(buffer)) {
    if (Number((page.t254 as number[] | undefined)?.[0] ?? 0) & 1) continue; // a small preview, not a page
    UTIF.decodeImage(buffer, page);
    if (!page.width || !page.height) continue;
    out.push(await createImageBitmap(new ImageData(new Uint8ClampedArray(UTIF.toRGBA8(page)), page.width, page.height)));
  }
  if (!out.length) throw new Error('This TIFF could not be read. It may be damaged.');
  return out;
}

/** Turns HEIC and TIFF files into ordinary JPG or PNG pictures, one for each page. */
export async function toPlain(file: File): Promise<Blob[]> {
  const isTiff = /tiff?$/i.test(file.type) || /\.tiff?$/i.test(file.name);
  let pages: ImageBitmap[];
  try { pages = [await (isTiff ? Promise.reject() : inBrowser(file))]; } // Safari can open HEIC by itself
  catch { pages = isTiff ? await tiff(file) : [await heic(file)]; }
  const out: Blob[] = [];
  for (const page of pages) {
    const canvas = new OffscreenCanvas(page.width, page.height);
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.drawImage(page, 0, 0);
    page.close();
    let clear = false;
    if (isTiff) { const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height); for (let i = 3; i < data.length && !clear; i += 4) clear = data[i] < 255; }
    out.push(await canvas.convertToBlob(clear ? { type: 'image/png' } : { type: 'image/jpeg', quality: 0.95 }));
  }
  return out;
}
