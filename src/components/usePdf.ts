import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { useFiles } from './useFiles';
import { openEditable, openPdf, pdfProblem, warmPdf } from '../lib/pdfjs';
import { warmPdfWork } from '../lib/pdf-work';
import { save, whenIdle } from '../lib/files';
import { kindOf } from '../tools';

export type PageSize = { width: number; height: number };
export type OpenPdf = { file: File; pdf: PDFDocumentProxy; sizes: PageSize[]; key: number };
let opened = 0;

export function usePdf({ readOnly = false } = {}) {
  const [doc, setDoc] = useState<OpenPdf | null>(null);
  const [problem, setProblem] = useState('');
  const [opening, setOpening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<File | null>(null);
  const turn = useRef(0);
  useEffect(() => whenIdle(() => { void warmPdf().catch(() => {}); if (!readOnly) warmPdfWork(); }), []);

  async function add(files: File[]) {
    if (!files.length) return;
    const file = files.find((f) => kindOf(f) === 'pdf');
    if (!file) { setProblem('Choose a file that ends in .pdf.'); return; }
    const mine = ++turn.current;
    setProblem(files.length > 1 ? `One file at a time, starting with ${file.name}.` : '');
    setOpening(true);
    try {
      const pdf = await (readOnly ? openPdf : openEditable)(file);
      const sizes: PageSize[] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        const { width, height } = (await pdf.getPage(i)).getViewport({ scale: 1 });
        sizes.push({ width, height });
      }
      if (mine !== turn.current) { void pdf.loadingTask.destroy(); return; }
      void doc?.pdf.loadingTask.destroy();
      setSaved(null);
      setDoc({ file, pdf, sizes, key: opened++ });
    } catch (e) { if (mine === turn.current) setProblem(pdfProblem(e)); }
    if (mine === turn.current) setOpening(false);
  }
  useFiles(add);

  async function finish(name: string, work: () => Promise<Blob>) {
    setBusy(true); setProblem(''); setSaved(null);
    try {
      const blob = await work();
      save(blob, name);
      setSaved(new File([blob], name, { type: blob.type }));
    } catch (e) { setProblem(pdfProblem(e)); }
    setBusy(false);
  }
  return { doc, add, opening, problem, setProblem, busy, saved, setSaved, finish };
}
