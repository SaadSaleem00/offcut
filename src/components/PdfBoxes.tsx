import { useEffect, useState } from 'react';
import Frame, { Boxes } from './Frame';
import Next from './Next';
import Pick from './Pick';
import { Empty } from './PdfTools';
import { Leaf } from './Sign';
import { usePdf, type OpenPdf } from './usePdf';
import { pdfWork } from '../lib/pdf-work';
import { stem } from '../lib/files';
import type { Rect, Shot } from '../workers/pdf-more';

function Turner({ at, count, go }: { at: number; count: number; go: (n: number) => void }) {
  if (count < 2) return null;
  return (
    <div className="pair wrap turner">
      <button className="plain" disabled={at === 0} onClick={() => go(at - 1)}>Previous page</button>
      <label className="field">Page<input className="text" inputMode="numeric" key={at} defaultValue={at + 1} aria-label={`Page, 1 to ${count}`}
        onChange={(e) => { const n = Math.round(+e.target.value); if (n >= 1 && n <= count && n - 1 !== at && String(n).length === String(count).length) go(n - 1); }}
        onBlur={(e) => { const n = Math.round(+e.target.value); if (n >= 1 && n <= count) go(n - 1); else e.target.value = String(at + 1); }}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />of {count}</label>
      <button className="plain" disabled={at === count - 1} onClick={() => go(at + 1)}>Next page</button>
    </div>
  );
}

const WHOLE: Rect = { x: 0.08, y: 0.08, w: 0.84, h: 0.84 };
export function CropPdf() {
  const { doc, add, opening, problem, busy, saved, setSaved, finish } = usePdf();
  const [at, setAt] = useState(0);
  const [each, setEach] = useState(false);
  const [all, setAll] = useState<Rect>(WHOLE);
  const [own, setOwn] = useState<Record<number, Rect>>({});
  useEffect(() => { setAt(0); setAll(WHOLE); setOwn({}); setEach(false); }, [doc]);
  if (!doc) return <Empty note="Then drag the frame around the part you want to keep." {...{ opening, problem, add }} />;
  const here = Math.min(at, doc.sizes.length - 1), s = doc.sizes[here];
  const rect = each ? own[here] ?? { x: 0, y: 0, w: 1, h: 1 } : all;
  const change = (r: Rect) => { setSaved(null); if (each) setOwn((o) => ({ ...o, [here]: r })); else setAll(r); };
  const boxes = () => doc.sizes.map((_, i) => (each ? own[i] ?? null : all));
  return (
    <div className="bench signing">
      <div className="sheet panel">
        {problem && <p role="alert" className="bad">{problem}</p>}
        {doc.sizes.length > 1 && <fieldset><legend className="sr">Which pages</legend>
          <label><input type="radio" name="which" checked={!each} onChange={() => { setEach(false); setSaved(null); }} />Same crop on every page</label>
          <label><input type="radio" name="which" checked={each} onChange={() => { setOwn((o) => (Object.keys(o).length ? o : { [here]: all })); setEach(true); setSaved(null); }} />Page by page</label></fieldset>}
        <p className="note">Drag the corners. Cropping hides the edges, it does not erase them. To erase private details use Black out a PDF.</p>
        <button className="btn" disabled={busy || (each && !Object.keys(own).length)} onClick={() => finish(`${stem(doc.file.name)}-cropped.pdf`, () => pdfWork({ type: 'crop', file: doc.file, boxes: boxes() }))}>{busy ? 'Saving' : 'Save PDF'}</button>
        <Pick className="plain" accept="application/pdf" onFiles={add}>{opening ? 'Opening' : 'Choose another PDF'}</Pick>
      </div>
      <div className="pages">
        {saved && <Next file={saved} here="crop-pdf" />}
        <Turner at={here} count={doc.sizes.length} go={setAt} />
        <div className="single" style={{ '--shape': s.width / s.height } as React.CSSProperties}><Leaf key={`${doc.key}-${here}`} pdf={doc.pdf} index={here} size={s}><Frame rect={rect} label="Crop frame" className="keep" onChange={change} /></Leaf></div>
      </div>
    </div>
  );
}

async function shoot(doc: OpenPdf, marks: Record<number, Rect[]>, onStep: (s: string) => void): Promise<Shot[]> {
  const shots: Shot[] = [];
  for (let index = 0; index < doc.sizes.length; index++) {
    const page = await doc.pdf.getPage(index + 1), boxes = marks[index] ?? [];
    if (!boxes.length && (await page.getAnnotations()).every((a) => a.subtype === 'Link')) continue;
    onStep(`Page ${index + 1} of ${doc.sizes.length}`);
    const { width, height } = doc.sizes[index];
    const viewport = page.getViewport({ scale: Math.min(200 / 72, 3600 / Math.max(width, height)) });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width); canvas.height = Math.round(viewport.height);
    await page.render({ canvas, viewport, background: '#fff' }).promise;
    const c = canvas.getContext('2d')!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#000';
    for (const b of boxes) {
      const x = Math.floor(b.x * canvas.width) - 1, y = Math.floor(b.y * canvas.height) - 1;
      c.fillRect(x, y, Math.ceil((b.x + b.w) * canvas.width) + 1 - x, Math.ceil((b.y + b.h) * canvas.height) + 1 - y);
    }
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.88));
    canvas.width = canvas.height = 0;
    page.cleanup();
    if (!blob) throw new Error('too large');
    shots.push({ index, jpg: await blob.arrayBuffer(), width, height });
  }
  return shots;
}

export function RedactPdf() {
  const { doc, add, opening, problem, busy, saved, setSaved, finish } = usePdf();
  const [at, setAt] = useState(0);
  const [marks, setMarks] = useState<Record<number, Rect[]>>({});
  const [chosen, setChosen] = useState(-1);
  const [step, setStep] = useState('');
  useEffect(() => { setAt(0); setMarks({}); setChosen(-1); }, [doc]);
  if (!doc) return <Empty note="Then draw boxes over names, numbers or anything private." {...{ opening, problem, add }} />;
  const here = Math.min(at, doc.sizes.length - 1), s = doc.sizes[here], boxes = marks[here] ?? [];
  const change = (b: Rect[]) => { setSaved(null); setMarks((m) => ({ ...m, [here]: b })); };
  const count = Object.values(marks).reduce((n, b) => n + b.length, 0), touched = Object.values(marks).filter((b) => b.length).length;
  return (
    <div className="bench signing">
      <div className="sheet panel">
        {problem && <p role="alert" className="bad">{problem}</p>}
        <p role="status">{count ? `${count} ${count === 1 ? 'box' : 'boxes'} on ${touched} ${touched === 1 ? 'page' : 'pages'}` : 'Drag on the page to draw a black box.'}</p>
        <div className="pair wrap">
          <button className="plain" onClick={() => { change([...boxes, { x: 0.3, y: 0.45, w: 0.4, h: 0.05 }]); setChosen(boxes.length); }}>Add a box</button>
          <button className="plain" disabled={chosen < 0 || !boxes[chosen]} onClick={() => { change(boxes.filter((_, i) => i !== chosen)); setChosen(-1); }}>Remove box</button>
        </div>
        <button className="btn" disabled={busy || !count} onClick={() => finish(`${stem(doc.file.name)}-blacked-out.pdf`, async () => { try { return await pdfWork({ type: 'redact', file: doc.file, shots: await shoot(doc, marks, setStep) }); } finally { setStep(''); } })}>{busy ? step || 'Saving' : 'Save PDF'}</button>
        <Pick className="plain" accept="application/pdf" onFiles={add}>{opening ? 'Opening' : 'Choose another PDF'}</Pick>
        <p className="note">What is under a box is really gone. Pages with boxes turn into pictures, so their text cannot be copied any more.</p>
      </div>
      <div className="pages">
        {saved && <Next file={saved} here="redact-pdf" />}
        <Turner at={here} count={doc.sizes.length} go={(n) => { setAt(n); setChosen(-1); }} />
        <div className="single" style={{ '--shape': s.width / s.height } as React.CSSProperties}>
          <Boxes boxes={boxes} className="black" onChange={change} chosen={chosen} setChosen={setChosen}><Leaf key={`${doc.key}-${here}`} pdf={doc.pdf} index={here} size={s}>{null}</Leaf></Boxes></div>
      </div>
    </div>
  );
}
