import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import Pick from './Pick';
import SignaturePad, { type Signature } from './SignaturePad';
import { useFiles } from './useFiles';
import { openEditable, pdfProblem, warmPdf } from '../lib/pdfjs';
import { pdfWork, warmPdfWork } from '../lib/pdf-work';
import { save, stem, whenIdle } from '../lib/files';
import { kindOf } from '../tools';
import type { Stamp } from '../workers/pdf.worker';

type PageSize = { width: number; height: number };
type Doc = { file: File; pdf: PDFDocumentProxy; sizes: PageSize[] };
/** Position and width are fractions of the page, so they hold at any screen size. */
type Mark = { id: number; page: number; x: number; y: number; w: number; signature: Signature };
let nextId = 0;

const heightOf = (m: Mark, s: PageSize) => (m.w * s.width) / m.signature.ratio / s.height;
const clamp = (v: number, max: number) => Math.min(Math.max(0, v), Math.max(0, max));

function fit(m: Mark, s: PageSize): Mark {
  const widest = Math.min(1, (s.height * m.signature.ratio) / s.width);
  const w = Math.min(Math.max(0.04, m.w), widest);
  const sized = { ...m, w };
  return { ...sized, x: clamp(m.x, 1 - w), y: clamp(m.y, 1 - heightOf(sized, s)) };
}

/** Small marks stay small, normal names take up to 30% of the page, and long names get enough width to be read. */
function startWidth(s: Signature) {
  const natural = (s.width * 0.3) / 595;
  return Math.min(natural, Math.max(0.3, Math.min(0.8, (14 * s.ratio) / 595)));
}

/** Finds an empty spot: first where you are looking, then further down, then further up. */
function freeSpot(m: Mark, s: PageSize, others: Mark[]): Mark {
  const h = heightOf(m, s), step = h + 0.015;
  const spots = [m.y];
  for (let y = m.y + step; y <= 1 - h; y += step) spots.push(y);
  for (let y = m.y - step; y >= 0; y -= step) spots.push(y);
  const clear = (y: number) => others.every((o) => y >= o.y + heightOf(o, s) || y + h <= o.y || m.x >= o.x + o.w || m.x + m.w <= o.x);
  const y = spots.find(clear);
  if (y !== undefined) return { ...m, y };
  const nudge = 0.03 * (1 + (others.length % 8));
  return fit({ ...m, x: m.x + nudge, y: m.y + nudge }, s);
}

function Leaf({ pdf, index, size, children }: { pdf: PDFDocumentProxy; index: number; size: PageSize; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let task: { cancel: () => void } | undefined;
    let gone = false;
    const watch = new IntersectionObserver(async ([entry]) => {
      if (!entry.isIntersecting) return;
      watch.disconnect();
      const page = await pdf.getPage(index + 1);
      if (gone || !canvas.current) return;
      const sharp = Math.min(devicePixelRatio || 1, 2);
      const viewport = page.getViewport({ scale: (box.current!.clientWidth / size.width) * sharp });
      canvas.current.width = viewport.width;
      canvas.current.height = viewport.height;
      const render = page.render({ canvas: canvas.current, viewport });
      task = render;
      await render.promise.catch(() => {});
    }, { rootMargin: '600px' });
    watch.observe(box.current!);
    return () => { gone = true; watch.disconnect(); task?.cancel(); };
  }, [pdf]);
  return (
    <div className="leaf" ref={box} data-page={index} style={{ aspectRatio: `${size.width} / ${size.height}` }}>
      <canvas ref={canvas} role="img" aria-label={`Page ${index + 1}`} />
      {children}
    </div>
  );
}

export default function Sign() {
  const [doc, setDoc] = useState<Doc | null>(null);
  const [opening, setOpening] = useState(false);
  const [marks, setMarks] = useState<Mark[]>([]);
  const [chosen, setChosen] = useState(-1);
  const [problem, setProblem] = useState('');
  const [done, setDone] = useState('');
  const [busy, setBusy] = useState(false);
  const drag = useRef<{ id: number; resize: boolean; startX: number; startY: number; from: Mark; box: DOMRect } | null>(null);
  const turn = useRef(0);

  useEffect(() => whenIdle(() => { void warmPdf().catch(() => {}); warmPdfWork(); }), []);

  async function add(files: File[]) {
    const file = files.find((f) => kindOf(f) === 'pdf');
    if (!file) { if (files.length) setProblem('This tool signs PDFs. Choose a file that ends in .pdf.'); return; }
    const mine = ++turn.current;
    setProblem(files.length > 1 ? `Signing one file at a time, starting with ${file.name}.` : '');
    setOpening(true);
    try {
      const pdf = await openEditable(file);
      const sizes: PageSize[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const { width, height } = (await pdf.getPage(i)).getViewport({ scale: 1 });
        sizes.push({ width, height });
      }
      if (mine !== turn.current) { void pdf.loadingTask.destroy(); return; }
      void doc?.pdf.loadingTask.destroy();
      setMarks([]);
      setDone('');
      setDoc({ file, pdf, sizes });
    } catch (e) {
      if (mine === turn.current) setProblem(pdfProblem(e));
    }
    if (mine === turn.current) setOpening(false);
  }
  useFiles(add);

  const unsaved = marks.length > 0 && !done;
  useEffect(() => {
    if (!unsaved) return;
    const ask = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = true; };
    addEventListener('beforeunload', ask);
    return () => removeEventListener('beforeunload', ask);
  }, [unsaved]);

  /** Drops the signature on whichever page fills most of the screen. */
  function place(signature: Signature) {
    if (!doc) return;
    let page = 0, best = -1;
    for (const el of document.querySelectorAll<HTMLElement>('.leaf')) {
      const r = el.getBoundingClientRect();
      const seen = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
      if (seen > best) { best = seen; page = Number(el.dataset.page); }
    }
    const el = document.querySelector<HTMLElement>(`.leaf[data-page="${page}"]`)!;
    const r = el.getBoundingClientRect();
    const middle = ((Math.max(r.top, 0) + Math.min(r.bottom, innerHeight)) / 2 - r.top) / r.height;
    const id = nextId++;
    setDone('');
    setChosen(id);
    const s = doc.sizes[page], w = startWidth(signature);
    const sized = fit({ id, page, x: 0, y: 0, w, signature }, s);
    const start = fit({ ...sized, x: (1 - sized.w) / 2, y: (best > 80 ? middle : 0.4) - heightOf(sized, s) / 2 }, s);
    setMarks((all) => [...all, freeSpot(start, s, all.filter((m) => m.page === page))]);
    requestAnimationFrame(() => {
      const mark = document.querySelector<HTMLElement>(`[data-mark="${id}"]`);
      mark?.focus({ preventScroll: true });
      const spot = mark?.getBoundingClientRect();
      // Leave room for the Remove button above and the resize corner below
      if (spot && (spot.top < 64 || spot.bottom > innerHeight - 40)) mark!.scrollIntoView({ block: 'center' });
    });
  }

  const update = (id: number, change: (m: Mark) => Mark) => {
    setDone('');
    setMarks((all) => all.map((m) => (m.id === id ? fit(change(m), doc!.sizes[m.page]) : m)));
  };

  function grab(e: React.PointerEvent<HTMLElement>, m: Mark, resize: boolean) {
    e.stopPropagation();
    setChosen(m.id);
    e.currentTarget.setPointerCapture(e.pointerId);
    const box = e.currentTarget.closest('.leaf')!.getBoundingClientRect();
    drag.current = { id: m.id, resize, startX: e.clientX, startY: e.clientY, from: m, box };
  }
  function pull(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    e.stopPropagation();
    const dx = (e.clientX - d.startX) / d.box.width;
    const dy = (e.clientY - d.startY) / d.box.height;
    update(d.id, (m) => (d.resize ? { ...m, w: Math.min(d.from.w + dx, 1 - m.x) } : { ...m, x: d.from.x + dx, y: d.from.y + dy }));
  }
  const release = () => { drag.current = null; };

  function keys(e: React.KeyboardEvent, m: Mark) {
    if (e.target !== e.currentTarget) return;
    const step = e.shiftKey ? 0.05 : 0.01;
    const moves: Record<string, (m: Mark) => Mark> = {
      ArrowLeft: (k) => ({ ...k, x: k.x - step }),
      ArrowRight: (k) => ({ ...k, x: k.x + step }),
      ArrowUp: (k) => ({ ...k, y: k.y - step }),
      ArrowDown: (k) => ({ ...k, y: k.y + step }),
      '+': (k) => ({ ...k, w: k.w + 0.02 }),
      '=': (k) => ({ ...k, w: k.w + 0.02 }),
      '-': (k) => ({ ...k, w: k.w - 0.02 }),
    };
    if (moves[e.key]) { e.preventDefault(); update(m.id, moves[e.key]); }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); drop(m.id); }
  }
  const drop = (id: number) => { setDone(''); setChosen(marks.filter((m) => m.id !== id).at(-1)?.id ?? -1); setMarks((all) => all.filter((m) => m.id !== id)); };

  async function finish() {
    if (!doc) return;
    setBusy(true);
    setProblem('');
    try {
      const stamps: Stamp[] = [];
      for (const m of marks) {
        // PDF.js knows about rotated and cropped pages, so let it convert screen points to PDF points.
        const page = await doc.pdf.getPage(m.page + 1);
        const viewport = page.getViewport({ scale: 1 });
        const width = m.w * viewport.width;
        const height = width / m.signature.ratio;
        const [x, y] = viewport.convertToPdfPoint(m.x * viewport.width, m.y * viewport.height + height);
        const unit = page.userUnit || 1;
        stamps.push({ page: m.page, x, y, width: width / unit, height: height / unit, rotate: page.rotate, png: m.signature.png });
      }
      const name = `${stem(doc.file.name)}-signed.pdf`;
      save(await pdfWork({ type: 'sign', file: doc.file, stamps }), name);
      setDone(`Saved ${name}`);
    } catch (e) {
      setProblem(pdfProblem(e));
    }
    setBusy(false);
  }

  if (!doc) {
    return (
      <>
        {problem && <p className="problem" role="alert">{problem}</p>}
        <div className="empty">
          <strong>{opening ? 'Opening your PDF' : 'Drop your PDF here'}</strong>
          <p>Draw or type your signature, then drag it into place.</p>
          <Pick accept="application/pdf" onFiles={add}>Choose a PDF</Pick>
        </div>
      </>
    );
  }

  return (
    <div className="bench signing">
      <div className="sheet panel">
        {problem && <p role="alert" style={{ color: 'var(--bad)', fontWeight: 600 }}>{problem}</p>}
        <SignaturePad onUse={place} />
        <p className="note" role="status">
          {done || (marks.length ? marks.length > 1 ? 'Tap a signature to move, resize or remove it.' : 'Drag the signature to move it. Pull its corner to resize.' : 'It lands on the page you are looking at.')}
        </p>
        <button className="btn" disabled={busy || !marks.length} onClick={finish}>{busy ? 'Saving' : 'Save signed PDF'}</button>
        <Pick className="plain" accept="application/pdf" onFiles={add}>{opening ? 'Opening' : 'Choose another PDF'}</Pick>
        <p className="note">This adds a picture of your signature. It is not a certificate-based digital signature.</p>
      </div>
      <div className="pages">
        {doc.sizes.map((s, i) => (
          <Leaf key={`${turn.current}-${i}`} pdf={doc.pdf} index={i} size={s}>
            {marks.filter((m) => m.page === i).map((m) => (
              <div
                key={m.id} className="mark" data-mark={m.id} tabIndex={0} role="group"
                aria-label="Signature. Arrow keys move it, plus and minus resize it, Delete removes it."
                style={{ left: `${m.x * 100}%`, top: `${m.y * 100}%`, width: `${m.w * 100}%`, height: `${heightOf(m, s) * 100}%` }}
                onPointerDown={(e) => grab(e, m, false)} onPointerMove={pull} onPointerUp={release} onPointerCancel={release}
                onFocus={() => setChosen(m.id)} onKeyDown={(e) => keys(e, m)}
              >
                <img src={m.signature.url} alt="" draggable={false} />
                {chosen === m.id && <><button onPointerDown={(e) => e.stopPropagation()} onClick={() => drop(m.id)}>Remove</button>
                <span className="grip" onPointerDown={(e) => grab(e, m, true)} onPointerMove={pull} onPointerUp={release} onPointerCancel={release} /></>}
              </div>
            ))}
          </Leaf>
        ))}
      </div>
    </div>
  );
}
