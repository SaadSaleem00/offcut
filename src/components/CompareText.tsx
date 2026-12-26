import { useEffect, useState } from 'react';
import { direction } from '../lib/text';

type Change = { value: string; added: boolean; removed: boolean };
const words = (s: string) => s.match(/[\p{L}\p{M}\p{N}_’']+|\s+|[^]/gu) ?? [];

function Same({ value, first, last }: { value: string; first: boolean; last: boolean }) {
  const lines = value.split('\n');
  if (lines.length < 16) return <span>{value}</span>;
  const top = first ? [] : lines.slice(0, 4), end = last ? [] : lines.slice(-4);
  return <>{top.length > 0 && <span>{top.join('\n')}{'\n'}</span>}<i className="fold">{(lines.length - top.length - end.length).toLocaleString('en')} lines are the same</i><span>{end.join('\n')}</span></>;
}

export default function CompareText() {
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [parts, setParts] = useState<Change[] | null>(null);
  const [lines, setLines] = useState(false);
  useEffect(() => {
    if (!a || !b) { setParts(null); return; }
    let gone = false;
    const wait = setTimeout(async () => {
      const { diffArrays, diffLines } = await import('diff');
      if (gone) return;
      const x = a.replace(/\r\n/g, '\n'), y = b.replace(/\r\n/g, '\n');
      const fine = x.length + y.length < 400_000 ? diffArrays(words(x), words(y), { timeout: 700 })?.map((p) => ({ ...p, value: p.value.join('') })) : undefined;
      setLines(!fine);
      setParts(fine ?? diffLines(x, y, { timeout: 3000 }) ?? [{ value: x, removed: true, added: false }, { value: y, added: true, removed: false }]);
    }, 200);
    return () => { gone = true; clearTimeout(wait); };
  }, [a, b]);
  const same = parts?.every((p) => !p.added && !p.removed);
  const count = (key: 'added' | 'removed') => parts?.filter((p) => p[key]).length ?? 0;
  const places = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'place' : 'places'}`;
  return (
    <div className="bench">
      <div className="halves">
        <div className="sheet write"><label className="tally" htmlFor="old">Old text</label><textarea id="old" dir={direction(a)} placeholder="Paste the first version" value={a} onChange={(e) => setA(e.target.value)} /></div>
        <div className="sheet write"><label className="tally" htmlFor="new">New text</label><textarea id="new" dir={direction(b)} placeholder="Paste the second version" value={b} onChange={(e) => setB(e.target.value)} /></div>
      </div>
      <div className="sheet pad-in differ">
        <p role="status">{!parts ? 'Paste both versions to see what changed.' : same ? 'The two texts are exactly the same.' : `Added in ${places(count('added'))}, removed in ${places(count('removed'))}.${lines ? ' These are long, so whole lines are compared.' : ''}`}</p>
        {parts && !same && <div className="changes" dir={direction(b)}>{parts.length > 6000 ? <p>There are too many changes to show them all. Here are the first ones.</p> : null}
          {parts.slice(0, 6000).map((p, i) => (p.added ? <ins key={i}>{p.value}</ins> : p.removed ? <del key={i}>{p.value}</del> : <Same key={i} value={p.value} first={i === 0} last={i === parts.length - 1} />))}</div>}
      </div>
    </div>
  );
}
