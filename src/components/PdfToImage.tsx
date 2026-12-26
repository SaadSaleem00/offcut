import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import Pick from './Pick';
import { Thumb } from './Pages';
import { useFiles } from './useFiles';
import { openPdf, pdfProblem, warmPdf } from '../lib/pdfjs';
import { save, stem, whenIdle } from '../lib/files';
import { warmZip, zipFiles } from '../lib/zip';
import { kindOf } from '../tools';

const LARGEST = 5000; // pixels on the long side, which phones can still handle

export default function PdfToImage() {
  const [doc, setDoc] = useState<{ file: File; pdf: PDFDocumentProxy } | null>(null);
  const [type, setType] = useState<'jpeg' | 'png'>('jpeg');
  const [dpi, setDpi] = useState(150);
  const [busy, setBusy] = useState('');
  const [problem, setProblem] = useState('');
  const turnNo = useRef(0);
  useEffect(() => whenIdle(() => { void warmPdf().catch(() => {}); void warmZip().catch(() => {}); }), []);

  async function add(files: File[]) {
    if (!files.length) return;
    const file = files.find((f) => kindOf(f) === 'pdf');
    if (!file) { setProblem('Choose a file that ends in .pdf.'); return; }
    const mine = ++turnNo.current;
    setProblem('');
    try {
      const pdf = await openPdf(file);
      if (mine === turnNo.current) setDoc({ file, pdf }); else void pdf.loadingTask.destroy();
    } catch (e) { if (mine === turnNo.current) setProblem(pdfProblem(e)); }
  }
  useFiles(add);

  async function draw(index: number): Promise<{ name: string; blob: Blob }> {
    const page = await doc!.pdf.getPage(index + 1);
    const base = page.getViewport({ scale: 1 });
    const viewport = page.getViewport({ scale: Math.min(dpi / 72, LARGEST / Math.max(base.width, base.height)) });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await page.render({ canvas, viewport, background: '#fff' }).promise;
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, `image/${type}`, 0.9));
    canvas.width = canvas.height = 0; // hand the memory back straight away
    if (!blob) throw new Error('too large');
    return { name: `${stem(doc!.file.name)}-${index + 1}.${type === 'jpeg' ? 'jpg' : 'png'}`, blob };
  }
  async function run(list: number[]) {
    setProblem('');
    try {
      const files = [];
      for (const [i, index] of list.entries()) {
        setBusy(list.length > 1 ? `Page ${i + 1} of ${list.length}` : 'Saving');
        files.push(await draw(index));
      }
      if (files.length === 1) save(files[0].blob, files[0].name);
      else save(await zipFiles(files), `${stem(doc!.file.name)}-images.zip`);
    } catch { setProblem('A page could not be turned into an image. Try the Normal size.'); }
    setBusy('');
  }

  if (!doc) return (
    <>
      {problem && <p className="problem" role="alert">{problem}</p>}
      <div className="empty"><strong>Drop your PDF here</strong><p>Every page becomes a picture you can post or send.</p>
        <Pick accept="application/pdf" onFiles={add}>Choose a PDF</Pick></div>
    </>
  );
  const all = Array.from({ length: doc.pdf.numPages }, (_, i) => i);
  return (
    <div className="bench">
      {problem && <p className="problem" role="alert">{problem}</p>}
      <div className="sheet bar sticky">
        <label className="field">Save as<select value={type} onChange={(e) => setType(e.target.value as 'jpeg')}><option value="jpeg">JPG</option><option value="png">PNG</option></select></label>
        <label className="field">Size<select value={dpi} onChange={(e) => setDpi(+e.target.value)}><option value={96}>Small, for sharing</option><option value={150}>Normal</option><option value={300}>Large, for printing</option></select></label>
        <div className="end">
          <Pick className="plain" accept="application/pdf" onFiles={add}>Choose another PDF</Pick>
          <button className="btn" disabled={!!busy} onClick={() => run(all)}>{busy || (all.length > 1 ? 'Save all pages' : 'Save image')}</button>
        </div>
      </div>
      {all.length > 1 && <p className="tip">Need just one? Tap that page.</p>}
      <ol className="leaves">{all.map((i) => (
        <li key={`${doc.file.name}-${doc.file.size}-${i}`}><button className="tap" disabled={!!busy} aria-label={`Save page ${i + 1} as an image`} onClick={() => run([i])}><Thumb pdf={doc.pdf} index={i} /><span>Page {i + 1}</span></button></li>
      ))}</ol>
    </div>
  );
}
