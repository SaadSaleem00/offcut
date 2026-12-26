import { useEffect, useRef } from 'react';
import { takeFiles } from '../lib/handoff';

/** Files can arrive four ways: carried over from another page, dropped, pasted, or picked. */
export function useFiles(receive: (files: File[]) => void) {
  const latest = useRef(receive);
  latest.current = receive;
  useEffect(() => {
    void takeFiles().then((files) => files.length && latest.current(files));
    const root = document.body.classList;
    const hasFiles = (e: DragEvent) => e.dataTransfer?.types.includes('Files');
    const over = (e: DragEvent) => { if (hasFiles(e)) { e.preventDefault(); root.add('dropping'); } };
    const leave = (e: DragEvent) => { if (!e.relatedTarget) root.remove('dropping'); };
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      root.remove('dropping');
      latest.current([...(e.dataTransfer?.files ?? [])]);
    };
    const paste = (e: ClipboardEvent) => { if (e.clipboardData?.files.length) { e.preventDefault(); latest.current([...e.clipboardData.files]); } };
    addEventListener('paste', paste);
    addEventListener('dragover', over);
    addEventListener('dragleave', leave);
    addEventListener('drop', drop);
    return () => {
      removeEventListener('paste', paste);
      removeEventListener('dragover', over);
      removeEventListener('dragleave', leave);
      removeEventListener('drop', drop);
    };
  }, []);
}
