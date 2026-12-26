import { useEffect, useRef, useState } from 'react';
import Pick from './Pick';
import Next from './Next';
import { useFiles } from './useFiles';
import { pdfWork, warmPdfWork } from '../lib/pdf-work';
import { save, stem, whenIdle } from '../lib/files';
import { ImagePool } from '../lib/image-pool';
import { needsOpening, openImage } from '../lib/open-image';
import { IMAGES, kindOf } from '../tools';

type Item = { id: number; file: File; url: string };
let nextId = 0;

export default function ImagesToPdf() {
  const [items, setItems] = useState<Item[]>([]);
  const [paper, setPaper] = useState<'a4' | 'fit'>('a4');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState(0);
  const pool = useRef<ImagePool>(null);
  const [saved, setSaved] = useState<File | null>(null);
  const [held, setHeld] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  useEffect(() => whenIdle(() => { warmPdfWork(); }), []);

  async function add(files: File[]) {
    const good = files.filter((f) => kindOf(f) === 'image');
    setProblem(good.length < files.length ? 'Some files were skipped. This tool opens JPG, PNG, HEIC, WebP, AVIF, GIF, BMP and TIFF.' : '');
    setSaved(null);
    let ready = good;
    if (good.some(needsOpening)) {
      setOpening((n) => n + 1);
      const results = await Promise.allSettled(good.map((file) => openImage((pool.current ??= new ImagePool()), file)));
      setOpening((n) => n - 1);
      ready = results.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
      const bad = results.findIndex((r) => r.status === 'rejected');
      if (bad >= 0) setProblem(`${good[bad].name}: ${((results[bad] as PromiseRejectedResult).reason as Error).message}`);
    }
    setItems((all) => [...all, ...ready.map((file) => ({ id: nextId++, file, url: URL.createObjectURL(file) }))]);
  }
  useFiles(add);
  const move = (from: number, to: number) => { setSaved(null); setItems((all) => { const next = [...all]; next.splice(to, 0, ...next.splice(from, 1)); return next; }); };

  async function make() {
    setBusy(true); setProblem(''); setSaved(null);
    try {
      const name = items.length === 1 ? `${stem(items[0].file.name)}.pdf` : 'images.pdf';
      const blob = await pdfWork({ type: 'images', files: items.map((i) => i.file), paper });
      save(blob, name);
      setSaved(new File([blob], name, { type: 'application/pdf' }));
    } catch (e) { setProblem((e as Error).message); }
    setBusy(false);
  }

  if (!items.length) return (
    <>
      {problem && <p className="problem" role="alert">{problem}</p>}
      <div className="empty"><strong>{opening ? 'Opening your photos' : 'Drop your photos here'}</strong><p>Each photo becomes one page. JPG, PNG, HEIC, WebP, AVIF, GIF, BMP and TIFF all work.</p>
        <Pick accept={IMAGES} multiple onFiles={add}>Choose photos</Pick></div>
    </>
  );
  return (
    <div className="bench">
      {problem && <p className="problem" role="alert">{problem}</p>}
      <div className="sheet bar sticky">
        <label className="field">Page<select value={paper} onChange={(e) => { setPaper(e.target.value as 'a4'); setSaved(null); }}><option value="a4">A4 with a margin</option><option value="fit">Same shape as the photo</option></select></label>
        <p>{items.length} {items.length === 1 ? 'page' : 'pages, drag to reorder'}</p>
        <div className="end">
          <Pick className="plain" accept={IMAGES} multiple onFiles={add}>{opening ? 'Opening' : 'Add photos'}</Pick>
          <button className="btn" disabled={busy || opening > 0} onClick={make}>{busy ? 'Making' : 'Make PDF'}</button>
        </div>
      </div>
      {saved && <Next file={saved} here="image-to-pdf" />}
      <ol className="leaves">{items.map((it, i) => (
        <li key={it.id} draggable className={`${held === i ? 'held' : ''} ${over === i && held !== i ? 'over' : ''}`}
          onDragStart={(e) => { setHeld(i); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', it.file.name); }}
          onDragOver={(e) => { if (held !== null) { e.preventDefault(); setOver(i); } }}
          onDrop={(e) => { if (held !== null) { e.preventDefault(); move(held, i); } }}
          onDragEnd={() => { setHeld(null); setOver(null); }}>
          <span className="thumb"><img src={it.url} alt="" draggable={false} decoding="async" /></span>
          <span className="clip">{it.file.name}</span>
          <div className="acts">
            <button className="plain" disabled={i === 0} aria-label={`Move ${it.file.name} earlier`} onClick={() => move(i, i - 1)}>Earlier</button>
            <button className="plain" disabled={i === items.length - 1} aria-label={`Move ${it.file.name} later`} onClick={() => move(i, i + 1)}>Later</button>
            <button className="plain" aria-label={`Remove ${it.file.name}`} onClick={() => { URL.revokeObjectURL(it.url); setSaved(null); setItems((all) => all.filter((x) => x.id !== it.id)); }}>Remove</button>
          </div>
        </li>
      ))}</ol>
    </div>
  );
}
