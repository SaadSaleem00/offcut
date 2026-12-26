import { useMemo, useRef, useState } from 'react';
import Copy from './Copy';
import { count, direction, fixes } from '../lib/text';

const num = (n: number) => n.toLocaleString('en');

export function WordCounter() {
  const [text, setText] = useState('');
  const c = useMemo(() => count(text), [text]);
  const time = c.seconds < 60 ? `${c.seconds} sec` : `${Math.round(c.seconds / 60)} min`;
  return (
    <div className="sheet write">
      <p className="tally" role="status"><b>{num(c.words)}</b> {c.words === 1 ? 'word' : 'words'} <b>{num(c.characters)}</b> {c.characters === 1 ? 'character' : 'characters'}</p>
      <textarea aria-label="Your text" dir={direction(text)} placeholder="Type or paste your text here" value={text} onChange={(e) => setText(e.target.value)} />
      <div className="bar">
        <p>{num(c.noSpaces)} without spaces, {num(c.sentences)} {c.sentences === 1 ? 'sentence' : 'sentences'}, {num(c.paragraphs)} {c.paragraphs === 1 ? 'paragraph' : 'paragraphs'}, {time} to read</p>
        <div className="end"><button className="plain" disabled={!text} onClick={() => setText('')}>Clear</button></div>
      </div>
    </div>
  );
}

export function CleanText() {
  const [text, setText] = useState('');
  const past = useRef<string[]>([]);
  const fix = (name: string) => { const next = fixes[name](text); if (next !== text) { past.current.push(text); setText(next); } };
  return (
    <div className="sheet write">
      <div className="chips bar" role="group" aria-label="Fixes">{Object.keys(fixes).map((n) => <button key={n} disabled={!text.trim()} onClick={() => fix(n)}>{n}</button>)}</div>
      <textarea aria-label="Your text" dir={direction(text)} placeholder="Paste your text here, then tap a fix above" value={text} onChange={(e) => { past.current = []; setText(e.target.value); }} />
      <div className="bar"><div className="end">
        <button className="plain" disabled={!past.current.length} onClick={() => setText(past.current.pop()!)}>Undo</button>
        <Copy text={text}>Copy text</Copy>
      </div></div>
    </div>
  );
}
