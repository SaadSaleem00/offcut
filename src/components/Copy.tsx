import { useState } from 'react';

export default function Copy({ text, className = 'btn', children = 'Copy' }: { text: string; className?: string; children?: string }) {
  const [state, setState] = useState('');
  async function copy() {
    try { await navigator.clipboard.writeText(text); setState('Copied'); } catch { setState('Press Ctrl+C to copy'); }
    setTimeout(() => setState(''), 1600);
  }
  return <button className={className} disabled={!text} onClick={copy}><span aria-live="polite">{state || children}</span></button>;
}
