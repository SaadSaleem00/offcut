import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import Pick from './Pick';
import Next from './Next';
import { useFiles } from './useFiles';
import { openEditable, pdfProblem, warmPdf } from '../lib/pdfjs';
import { pdfWork, warmPdfWork } from '../lib/pdf-work';
import { save, stem, whenIdle } from '../lib/files';
import { warmZip, zipFiles } from '../lib/zip';
import { kindOf } from '../tools';

type Card = { id: number; index: number; turn: number };
type Doc = { file: File; pdf: PDFDocumentProxy; key: number };
let opened = 0;

export function Thumb({ pdf, index, turn = 0 }: { pdf: PDFDocumentProxy; index: number; turn?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let gone = false;
    const watch = new IntersectionObserver(async ([entry]) => {
      if (!entry.isIntersecting) return;
      watch.disconnect();
      try {
        const page = await pdf.getPage(index + 1);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({ scale: 360 / Math.max(base.width, base.height) });
        if (gone || !canvas.current) return;
        canvas.current.width = viewport.width;
        canvas.current.height = viewport.height;
        await page.render({ canvas: canvas.current, viewport }).promise;
      } catch { /* the page number is still shown */ }
    }, { rootMargin: '400px' });
    watch.observe(canvas.current!);
    return () => { gone = true; watch.disconnect(); };
  }, [pdf, index]);
  return <span className="thumb"><canvas ref={canvas} width="254" height="360" style={{ rotate: `${turn}deg` }} aria-hidden="true" /></span>;
}

/** Reads "1-3, 5" as page numbers. Returns null when it makes no sense for this file. */
export function readRange(text: string, count: number): number[] | null {
  const out = new Set<number>();
  for (const part of text.split(/[,\s]+(?![-–])/).filter(Boolean)) {
    const m = /^(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(part.trim());
    if (!m) return null;
    const a = +m[1], b = m[2] ? +m[2] : a;
    if (a < 1 || b < 1 || a > count || b > count) return null;
    for (let n = Math.min(a, b); n <= Math.max(a, b); n++) out.add(n - 1);
  }
  return [...out].sort((x, y) => x - y);
}

export function writeRange(pages: number[]): string {
  const parts: string[] = [];
  for (let i = 0; i < pages.length; i++) {
    const from = pages[i];
    while (pages[i + 1] === pages[i] + 1) i++;
    parts.push(from === pages[i] ? `${from + 1}` : `${from + 1}-${pages[i] + 1}`);
  }
  return parts.join(', ');
}

export default function Pages({ mode }: { mode: 'split' | 'arrange' }) {
  const split = mode === 'split';
  const [doc, setDoc] = useState<Doc | null>(null);
  const [cards, setCards] = useState<Card[]>([]);
  const [chosen, setChosen] = useState<number[]>([]);
  const [range, setRange] = useState('');
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<File | null>(null);
  const [held, setHeld] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const turnNo = useRef(0);

  useEffect(() => whenIdle(() => { void warmPdf().catch(() => {}); warmPdfWork(); if (split) void warmZip().catch(() => {}); }), []);

  const fresh = (pdf: PDFDocumentProxy) => Array.from({ length: pdf.numPages }, (_, i): Card => ({ id: i, index: i, turn: 0 }));

  async function add(files: File[]) {
    if (!files.length) return;
    const file = files.find((f) => kindOf(f) === 'pdf');
    if (!file) { setProblem('Choose a file that ends in .pdf.'); return; }
    const mine = ++turnNo.current;
    setProblem(files.length > 1 ? `One file at a time, starting with ${file.name}.` : '');
    try {
      const pdf = await openEditable(file);
      if (mine !== turnNo.current) { void pdf.loadingTask.destroy(); return; }
      void doc?.pdf.loadingTask.destroy();
      setDoc({ file, pdf, key: opened++ });
      setCards(fresh(pdf)); setChosen([]); setRange(''); setSaved(null);
    } catch (e) {
      if (mine === turnNo.current) setProblem(pdfProblem(e));
    }
  }
  useFiles(add);

  function edit(change: (all: Card[]) => Card[]) { setSaved(null); setCards(change); }
  const move = (from: number, to: number) => edit((all) => { const next = [...all]; next.splice(to, 0, ...next.splice(from, 1)); return next; });
  function choose(pages: number[]) { setSaved(null); setChosen(pages); setRange(writeRange(pages)); }

  async function finish(work: () => Promise<{ blob: Blob; name: string }>) {
    setBusy(true); setProblem(''); setSaved(null);
    try {
      const { blob, name } = await work();
      save(blob, name);
      if (blob.type === 'application/pdf') setSaved(new File([blob], name, { type: blob.type }));
    } catch (e) { setProblem((e as Error).message); }
    setBusy(false);
  }
  const base = doc ? stem(doc.file.name) : '';
  const saveOne = () => finish(async () => ({
    blob: await pdfWork({ type: 'pages', file: doc!.file, pages: split ? chosen.map((index) => ({ index, turn: 0 })) : cards }),
    name: split ? `${base}-pages.pdf` : `${base}-arranged.pdf`,
  }));
  const saveEach = () => finish(async () => {
    const list = chosen.length ? chosen : cards.map((c) => c.index);
    const files = [];
    for (const index of list) files.push({ name: `${base}-page-${index + 1}.pdf`, blob: await pdfWork({ type: 'pages', file: doc!.file, pages: [{ index, turn: 0 }] }) });
    return { blob: await zipFiles(files), name: `${base}-pages.zip` };
  });

  if (!doc) return (
    <>
      {problem && <p className="problem" role="alert">{problem}</p>}
      <div className="empty">
        <strong>Drop your PDF here</strong>
        <p>{split ? 'Then tap the pages you want to keep.' : 'Then turn, move or remove its pages.'}</p>
        <Pick accept="application/pdf" onFiles={add}>Choose a PDF</Pick>
      </div>
    </>
  );

  const badRange = split && range.trim() !== '' && readRange(range, doc.pdf.numPages) === null;
  return (
    <div className="bench">
      {problem && <p className="problem" role="alert">{problem}</p>}
      <div className="sheet bar sticky">
        {split ? (
          <label className="field">Pages
            <input className="text" value={range} placeholder="1-3, 5" inputMode="text" aria-invalid={badRange}
              onChange={(e) => { setRange(e.target.value); setSaved(null); const r = readRange(e.target.value, doc.pdf.numPages); if (r) setChosen(r); else setChosen([]); }} />
          </label>
        ) : <button className="plain" disabled={!cards.length} onClick={() => edit((all) => all.map((c) => ({ ...c, turn: c.turn + 90 })))}>Turn all pages</button>}
        {split
          ? <p role="status">{badRange ? `Use numbers from 1 to ${doc.pdf.numPages}, like 1-3, 5.` : chosen.length ? `${chosen.length} of ${doc.pdf.numPages} chosen` : 'Tap the pages you want.'}</p>
          : <button className="plain" onClick={() => edit(() => fresh(doc.pdf))}>Undo all changes</button>}
        <div className="end">
          <Pick className="plain" accept="application/pdf" onFiles={add}>Choose another PDF</Pick>
          {split && doc.pdf.numPages > 1 && <button className="plain" disabled={busy} onClick={saveEach}>Save each page as a file</button>}
          <button className="btn" disabled={busy || (split ? !chosen.length : !cards.length)} onClick={saveOne}>{busy ? 'Saving' : split ? 'Save chosen pages' : 'Save PDF'}</button>
        </div>
      </div>
      {saved && <Next file={saved} here={split ? 'split-pdf' : 'arrange-pdf'} />}
      {!cards.length && <p className="problem">Every page is removed. Undo the changes to get them back.</p>}
      <ol className="leaves">
        {split ? cards.map((c) => (
          <li key={`${doc.key}-${c.id}`}>
            <button className="tap" aria-pressed={chosen.includes(c.index)}
              onClick={() => choose(chosen.includes(c.index) ? chosen.filter((n) => n !== c.index) : [...chosen, c.index].sort((a, b) => a - b))}>
              <Thumb pdf={doc.pdf} index={c.index} /><span>Page {c.index + 1}</span>
            </button>
          </li>
        )) : cards.map((c, i) => (
          <li key={`${doc.key}-${c.id}`} draggable className={`${held === i ? 'held' : ''} ${over === i && held !== i ? 'over' : ''}`}
            onDragStart={(e) => { setHeld(i); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', `Page ${c.index + 1}`); }}
            onDragOver={(e) => { if (held !== null) { e.preventDefault(); setOver(i); } }}
            onDrop={(e) => { if (held !== null) { e.preventDefault(); move(held, i); } }}
            onDragEnd={() => { setHeld(null); setOver(null); }}>
            <Thumb pdf={doc.pdf} index={c.index} turn={c.turn} />
            <span>Page {c.index + 1}</span>
            <div className="acts">
              <button className="plain" aria-label={`Turn page ${c.index + 1}`} onClick={() => edit((all) => all.map((x) => (x.id === c.id ? { ...x, turn: x.turn + 90 } : x)))}>Turn</button>
              <button className="plain" aria-label={`Remove page ${c.index + 1}`} onClick={() => edit((all) => all.filter((x) => x.id !== c.id))}>Remove</button>
              <button className="plain" disabled={i === 0} aria-label={`Move page ${c.index + 1} earlier`} onClick={() => move(i, i - 1)}>Earlier</button>
              <button className="plain" disabled={i === cards.length - 1} aria-label={`Move page ${c.index + 1} later`} onClick={() => move(i, i + 1)}>Later</button>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
