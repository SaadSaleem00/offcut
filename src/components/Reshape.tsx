import { useEffect, useRef, useState } from 'react';
import Pick from './Pick';
import Next from './Next';
import { useFiles } from './useFiles';
import { ImagePool } from '../lib/image-pool';
import { save, size, stem, whenIdle } from '../lib/files';
import { openImage } from '../lib/open-image';
import { IMAGES, kindOf } from '../tools';
import type { Format, ImageJob, ImageReply } from '../workers/image.worker';

const EXT: Record<Format, string> = { jpeg: 'jpg', webp: 'webp', png: 'png' };
const whole = (s: string, max: number) => { const n = Math.round(+s); return s.trim() && n >= 1 && n <= max ? n : undefined; };

/** One photo in, one reshaped photo out. "kb" aims for a file size, "size" for pixels or a file type. */
export default function Reshape({ mode }: { mode: 'kb' | 'size' }) {
  const kb = mode === 'kb';
  const [file, setFile] = useState<File | null>(null);
  const [real, setReal] = useState<{ w: number; h: number; bytes: number } | null>(null);
  const [limit, setLimit] = useState('50');
  const [w, setW] = useState('');
  const [h, setH] = useState('');
  const [locked, setLocked] = useState(true);
  const [format, setFormat] = useState<ImageJob['format']>('same');
  const [out, setOut] = useState<(ImageReply & { url?: string }) | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [saved, setSaved] = useState<File | null>(null);
  const pool = useRef<ImagePool>(null);
  const round = useRef(0);
  const turn = useRef(0);
  const [opening, setOpening] = useState(false);
  const getPool = () => (pool.current ??= new ImagePool());
  useEffect(() => whenIdle(() => getPool().warm()), []);

  async function add(files: File[]) {
    if (!files.length) return;
    const picked = files.find((f) => kindOf(f) === 'image');
    if (!picked) { setProblem('Choose an image, such as a JPG, PNG or HEIC photo.'); return; }
    const mine = ++turn.current;
    let next: File, pages: File[];
    setOpening(true);
    try {
      pages = await openImage(getPool(), picked);
      next = pages[0];
    } catch (e) { if (mine === turn.current) { setOpening(false); setProblem((e as Error).message); } return; }
    try {
      const bitmap = await createImageBitmap(next);
      if (mine !== turn.current) { bitmap.close(); return; }
      setReal({ w: bitmap.width, h: bitmap.height, bytes: picked.size });
      setW(kb ? '' : String(bitmap.width)); setH(kb ? '' : String(bitmap.height));
      bitmap.close();
    } catch { if (mine === turn.current) { setOpening(false); setProblem('This browser could not open that image.'); } return; }
    setOpening(false);
    setProblem(files.length > 1 ? `One photo at a time, starting with ${picked.name}.` : pages.length > 1 ? `This file has ${pages.length} pages. Only the first is used here.` : '');
    setOut(null); setFile(next);
  }
  useFiles(add);

  const width = whole(w, 10000), height = whole(h, 10000), max = whole(limit, 20000);
  const bad = kb ? !max || (w !== '' && !width) || (h !== '' && !height) : !width || !height;

  useEffect(() => {
    if (!file) return;
    const mine = ++round.current;
    setSaved(null);
    if (bad) { setBusy(false); setOut(null); return; }
    setBusy(true);
    const wait = setTimeout(() => {
      const job: ImageJob = kb
        ? { file, format: 'jpeg', quality: 90, width, height, maxBytes: max! * 1000 }
        : { file, format, quality: 88, width, height };
      getPool().clear();
      getPool().run(job, (reply) => {
        if (mine !== round.current) return;
        setBusy(false);
        setOut({ ...reply, url: reply.blob && URL.createObjectURL(reply.blob) });
      });
    }, 250);
    return () => clearTimeout(wait);
  }, [file, w, h, limit, format]);
  useEffect(() => () => { if (out?.url) URL.revokeObjectURL(out.url); }, [out]);

  function side(which: 'w' | 'h', value: string) {
    const n = whole(value, 10000);
    if (which === 'w') { setW(value); if (!kb && locked && n && real) setH(String(Math.max(1, Math.round((n * real.h) / real.w)))); }
    else { setH(value); if (!kb && locked && n && real) setW(String(Math.max(1, Math.round((n * real.w) / real.h)))); }
  }
  function download() {
    const name = `${stem(file!.name)}-${kb ? `${limit}kb` : `${out!.width}x${out!.height}`}.${EXT[out!.format!]}`;
    save(out!.blob!, name);
    setSaved(new File([out!.blob!], name, { type: out!.blob!.type }));
  }

  if (!file || !real) return (
    <>
      {problem && <p className="problem" role="alert">{problem}</p>}
      <div className="empty"><strong>{opening ? 'Opening your photo' : kb ? 'Drop your photo here' : 'Drop an image here'}</strong>
        <p>{kb ? 'Then type the size limit from your form, like 20 KB or 50 KB.' : 'Then pick a new size or file type.'}</p>
        <Pick accept={IMAGES} onFiles={add}>Choose a photo</Pick></div>
    </>
  );
  return (
    <div className="bench two">
      <div className="sheet panel">
        {problem && <p role="alert" className="bad">{problem}</p>}
        {kb && <>
          <label className="stack">Biggest file allowed, in KB
            <input className="text big" inputMode="numeric" value={limit} onChange={(e) => setLimit(e.target.value)} /></label>
          <div className="chips" role="group" aria-label="Common limits">{['20', '50', '100', '200'].map((n) => <button key={n} aria-pressed={limit === n} onClick={() => setLimit(n)}>{n} KB</button>)}</div>
          <p className="note">If the form also gives pixels, add them here. Extra edges are trimmed.</p>
        </>}
        <div className="pair">
          <label className="stack">Width<input className="text" inputMode="numeric" placeholder={kb ? 'Any' : ''} value={w} onChange={(e) => side('w', e.target.value)} /></label>
          <label className="stack">Height<input className="text" inputMode="numeric" placeholder={kb ? 'Any' : ''} value={h} onChange={(e) => side('h', e.target.value)} /></label>
        </div>
        {!kb && <>
          <label className="tick"><input type="checkbox" checked={locked} onChange={(e) => setLocked(e.target.checked)} />Keep the shape</label>
          <div className="chips" role="group" aria-label="Quick sizes">{[25, 50, 75, 100].map((p) => { const pw = String(Math.max(1, Math.round((real.w * p) / 100))); return <button key={p} aria-pressed={w === pw} onClick={() => { setW(pw); setH(String(Math.max(1, Math.round((real.h * p) / 100)))); }}>{p}%</button>; })}</div>
          <label className="stack">File type<select value={format} onChange={(e) => setFormat(e.target.value as 'same')}><option value="same">Same type</option><option value="jpeg">JPG</option><option value="png">PNG</option><option value="webp">WebP</option></select></label>
        </>}
        <p role="status" className={out?.error || bad ? 'bad' : ''}>
          {bad ? 'Use whole numbers above zero.' : busy ? 'Working' : out?.error ?? (out?.blob ? `${out.width} × ${out.height} pixels, ${size(out.blob.size)}` : '')}
        </p>
        <button className="btn" disabled={busy || !out?.blob} onClick={download}>Save photo</button>
        <Pick className="plain" accept={IMAGES} onFiles={add}>{opening ? 'Opening' : 'Choose another photo'}</Pick>
      </div>
      <div>
        {saved && <Next file={saved} here={kb ? 'image-to-kb' : 'resize-image'} />}
        {out?.url && <img className="result" src={out.url} width={out.width} height={out.height} alt="Preview of the new photo" />}
        <p className="tip">Original: {real.w} × {real.h} pixels, {size(real.bytes)}</p>
      </div>
    </div>
  );
}
