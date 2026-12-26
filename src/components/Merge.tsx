import { useEffect, useRef, useState } from 'react';
import Pick from './Pick';
import { useFiles } from './useFiles';
import { openEditable, pdfProblem, warmPdf } from '../lib/pdfjs';
import { pdfWork, warmPdfWork } from '../lib/pdf-work';
import { save, size, whenIdle } from '../lib/files';
import { kindOf } from '../tools';

type Item = { id: number; file: File; pages?: number; error?: string };
let nextId = 0;

function Cover({ item, onRead }: { item: Item; onRead: (id: number, info: Partial<Item>) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    let gone = false;
    (async () => {
      try {
        const doc = await openEditable(item.file);
        try {
          if (gone) return;
          onRead(item.id, { pages: doc.numPages });
          const page = await doc.getPage(1);
          const base = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale: 420 / Math.max(base.width, base.height) });
          if (gone || !canvas.current) return;
          canvas.current.width = viewport.width;
          canvas.current.height = viewport.height;
          await page.render({ canvas: canvas.current, viewport }).promise;
          if (!gone) setDrawn(true);
        } finally {
          void doc.loadingTask.destroy();
        }
      } catch (e) {
        if (!gone) onRead(item.id, { error: pdfProblem(e) });
      }
    })();
    return () => { gone = true; };
  }, [item.file]);
  return (
    <div className="page">
      {item.error ? <p className="err">{item.error}</p> : <>
        {!drawn && <p>Opening</p>}
        <canvas ref={canvas} hidden={!drawn} role="img" aria-label={`First page of ${item.file.name}`} />
      </>}
    </div>
  );
}

export default function Merge() {
  const [items, setItems] = useState<Item[]>([]);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');
  const [held, setHeld] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);

  useEffect(() => whenIdle(() => { void warmPdf().catch(() => {}); warmPdfWork(); }), []);

  function add(files: File[]) {
    const good = files.filter((f) => kindOf(f) === 'pdf');
    setProblem(good.length < files.length ? 'Some files were skipped. This tool only joins PDFs.' : '');
    setDone('');
    setItems((all) => [...all, ...good.map((file) => ({ id: nextId++, file }))]);
  }
  useFiles(add);

  const read = (id: number, info: Partial<Item>) => setItems((all) => all.map((it) => (it.id === id ? { ...it, ...info } : it)));

  function move(from: number, to: number) {
    setDone('');
    setItems((all) => {
      const next = [...all];
      next.splice(to, 0, ...next.splice(from, 1));
      return next;
    });
  }

  async function merge() {
    setBusy(true);
    setProblem('');
    setDone('');
    try {
      const blob = await pdfWork({ type: 'merge', files: items.map((it) => it.file) });
      save(blob, 'merged.pdf');
      setDone(`Saved merged.pdf, ${size(blob.size)}`);
    } catch (e) {
      setProblem((e as Error).message);
    }
    setBusy(false);
  }

  if (!items.length) {
    return (
      <>
        {problem && <p className="problem" role="alert">{problem}</p>}
        <div className="empty">
          <strong>Drop your PDFs here</strong>
          <p>Add two or more, then put them in the order you want.</p>
          <Pick accept="application/pdf" multiple onFiles={add}>Choose PDFs</Pick>
        </div>
      </>
    );
  }

  const blocked = items.some((it) => it.error);
  const reading = items.some((it) => !it.pages && !it.error);
  const pages = items.reduce((n, it) => n + (it.pages ?? 0), 0);

  return (
    <div className="bench">
      {problem && <p className="problem" role="alert">{problem}</p>}
      <div className="sheet bar">
        <p role="status">
          {done || (blocked ? 'Remove the files that could not be opened to continue.'
            : items.length < 2 ? 'Add at least one more PDF.'
            : reading ? 'Opening your files.'
            : `${items.length} files, ${pages} pages. Drag them into order.`)}
        </p>
        <div className="end">
          <Pick className="plain" accept="application/pdf" multiple onFiles={add}>Add PDFs</Pick>
          <button className="btn" disabled={busy || blocked || reading || items.length < 2} onClick={merge}>{busy ? 'Merging' : 'Merge and save'}</button>
        </div>
      </div>
      <ol className="pile">
        {items.map((it, i) => (
          <li
            key={it.id} draggable
            className={`${held === i ? 'held' : ''} ${over === i && held !== i ? 'over' : ''}`}
            onDragStart={(e) => { setHeld(i); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', it.file.name); }}
            onDragOver={(e) => { if (held !== null) { e.preventDefault(); setOver(i); } }}
            onDrop={(e) => { if (held !== null) { e.preventDefault(); move(held, i); } }}
            onDragEnd={() => { setHeld(null); setOver(null); }}
          >
            <Cover item={it} onRead={read} />
            <p className="name" title={it.file.name}>{it.file.name}</p>
            <p className="count">{it.pages ? `${it.pages} ${it.pages === 1 ? 'page' : 'pages'}, ` : ''}{size(it.file.size)}</p>
            <div className="acts">
              <button className="plain" disabled={i === 0} onClick={() => move(i, i - 1)} aria-label={`Move ${it.file.name} earlier`}>Earlier</button>
              <button className="plain" disabled={i === items.length - 1} onClick={() => move(i, i + 1)} aria-label={`Move ${it.file.name} later`}>Later</button>
              <button className="plain" onClick={() => { setDone(''); setItems((all) => all.filter((x) => x.id !== it.id)); }} aria-label={`Remove ${it.file.name}`}>Remove</button>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
