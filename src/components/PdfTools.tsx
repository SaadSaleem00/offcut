import { useEffect, useRef, useState } from 'react';
import Copy from './Copy';
import Next from './Next';
import Pick from './Pick';
import { Leaf } from './Sign';
import { useFiles } from './useFiles';
import { usePdf } from './usePdf';
import { pdfProblem } from '../lib/pdfjs';
import { pdfWork, warmPdfWork } from '../lib/pdf-work';
import { save, size, stem, whenIdle } from '../lib/files';
import { direction } from '../lib/text';
import { readText } from '../lib/pdf-text';
import { kindOf } from '../tools';
import type { Level } from '../workers/pdf-shrink';

export function Empty({ note, opening, problem, add }: { note: string; opening?: boolean; problem: string; add: (f: File[]) => void }) {
  return (
    <>
      {problem && <p className="problem" role="alert">{problem}</p>}
      <div className="empty"><strong>{opening ? 'Opening your PDF' : 'Drop your PDF here'}</strong><p>{note}</p>
        <Pick accept="application/pdf" onFiles={add}>Choose a PDF</Pick></div>
    </>
  );
}

function useOneFile(problemFor: string) {
  const [file, setFile] = useState<File | null>(null);
  const [problem, setProblem] = useState('');
  useEffect(() => whenIdle(() => { warmPdfWork(); }), []);
  function add(files: File[]) {
    if (!files.length) return;
    const next = files.find((f) => kindOf(f) === 'pdf');
    if (!next) { setProblem('Choose a file that ends in .pdf.'); return; }
    setProblem(files.length > 1 ? `${problemFor} one file at a time, starting with ${next.name}.` : '');
    setFile(next);
  }
  useFiles(add);
  return { file, setFile, problem, setProblem, add };
}

const LEVELS: [Level, string, string][] = [
  ['light', 'Light', 'Best for printing'], ['normal', 'Normal', 'Good on any screen'], ['strong', 'Strong', 'Smallest, photos lose detail'],
];
export function CompressPdf() {
  const { file, setFile, problem, setProblem, add } = useOneFile('Compressing');
  const [level, setLevel] = useState<Level>('normal');
  const [out, setOut] = useState<Blob | null>(null);
  const [step, setStep] = useState('');
  const [saved, setSaved] = useState<File | null>(null);
  const round = useRef(0);
  useEffect(() => {
    if (!file) return;
    const mine = ++round.current;
    setOut(null); setSaved(null); setStep('Working');
    const wait = setTimeout(async () => {
      try {
        const blob = await pdfWork({ type: 'shrink', file, level }, (done, all) => { if (mine === round.current) setStep(`Picture ${done + 1} of ${all}`); });
        if (mine === round.current) { setOut(blob); setStep(''); }
      } catch (e) { if (mine === round.current) { setStep(''); setFile(null); setProblem(/encrypt/i.test((e as Error).message) ? 'This PDF is locked. Use Unlock a PDF first, then add the new copy here.' : pdfProblem(e)); } }
    }, 150);
    return () => clearTimeout(wait);
  }, [file, level]);
  if (!file) return <Empty note="Pictures inside get smaller. Text stays sharp." problem={problem} add={add} />;
  const gain = out ? Math.round((1 - out.size / file.size) * 100) : 0;
  const worth = out !== null && gain >= 1;
  const name = `${stem(file.name)}-small.pdf`;
  return (
    <div className="bench">
      {problem && <p className="problem" role="alert">{problem}</p>}
      <div className="sheet pad-in">
        <fieldset className="choices"><legend className="sr">How much smaller</legend>
          {LEVELS.map(([key, label, note]) => <label key={key}><input type="radio" name="level" checked={level === key} onChange={() => setLevel(key)} /><span><b>{label}</b>{note}</span></label>)}</fieldset>
        <div role="status">
          <p className="answer">{step || (worth ? `${size(file.size)} to ${size(out!.size)}` : 'Already small')}</p>
          <p>{step ? file.name : worth ? `${gain}% smaller. ${file.name}` : `${file.name} has nothing left to squeeze${level === 'strong' ? '.' : ' at this level. Try a stronger one.'}`}</p>
        </div>
        <div className="pair wrap">
          <button className="btn" disabled={!worth} onClick={() => { save(out!, name); setSaved(new File([out!], name, { type: 'application/pdf' })); }}>Save PDF</button>
          <Pick className="plain" accept="application/pdf" onFiles={add}>Choose another PDF</Pick>
        </div>
      </div>
      {saved && <Next file={saved} here="compress-pdf" />}
    </div>
  );
}

export function ProtectPdf() {
  const { doc, add, opening, problem, busy, saved, setSaved, finish } = usePdf();
  const [word, setWord] = useState('');
  const [show, setShow] = useState(false);
  useEffect(() => setSaved(null), [word]);
  if (!doc) return <Empty note="Then choose the password people will need to open it." {...{ opening, problem, add }} />;
  const name = `${stem(doc.file.name)}-protected.pdf`;
  return (
    <div className="bench">
      {problem && <p className="problem" role="alert">{problem}</p>}
      <form className="sheet pad-in" onSubmit={(e) => { e.preventDefault(); if (word && !busy) void finish(name, () => pdfWork({ type: 'protect', file: doc.file, password: word })); }}>
        <p><b>{doc.file.name}</b>, {doc.sizes.length} {doc.sizes.length === 1 ? 'page' : 'pages'}</p>
        <label className="stack">Password<input className="text big" type={show ? 'text' : 'password'} value={word} maxLength={100} autoComplete="new-password" onChange={(e) => setWord(e.target.value)} /></label>
        <label className="tick"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />Show password</label>
        <p className="note">Write it down. Nobody can open the file without it, and we cannot recover it.</p>
        <div className="pair wrap"><button className="btn" disabled={!word || busy}>{busy ? 'Locking' : 'Lock and save'}</button><Pick className="plain" accept="application/pdf" onFiles={add}>Choose another PDF</Pick></div>
      </form>
      {saved && <p className="next" role="status">Saved <b>{saved.name}</b>. It now asks for your password.</p>}
    </div>
  );
}

export function UnlockPdf() {
  const { file, setFile, problem, setProblem, add } = useOneFile('Unlocking');
  const [word, setWord] = useState('');
  const [show, setShow] = useState(false);
  const [state, setState] = useState<'try' | 'ask' | 'open'>('try');
  const [wrong, setWrong] = useState('');
  const [blob, setBlob] = useState<Blob | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<File | null>(null);
  const turn = useRef(0);
  async function attempt(password: string) {
    const mine = ++turn.current;
    setBusy(true); setWrong('');
    try {
      const out = await pdfWork({ type: 'unlock', file: file!, password });
      if (mine !== turn.current) return;
      setBlob(out); setState('open');
      if (password) keep(out);
    } catch (e) {
      if (mine !== turn.current) return;
      const why = (e as Error).message;
      if (why === 'password') { if (password) setWrong('That password did not work. Check capital letters and try again.'); setState('ask'); }
      else { setFile(null); setProblem(why === 'open' ? 'This PDF is not locked. It opens without a password.' : 'This file could not be read as a PDF. It may be damaged.'); }
    }
    if (mine === turn.current) setBusy(false);
  }
  function keep(out: Blob) {
    const name = `${stem(file!.name)}-unlocked.pdf`;
    save(out, name);
    setSaved(new File([out], name, { type: 'application/pdf' }));
  }
  useEffect(() => { if (file) { setWord(''); setBlob(null); setSaved(null); setState('try'); void attempt(''); } }, [file]);
  if (!file) return <Empty note="You need to know its password. Only unlock files you are allowed to." problem={problem} add={add} />;
  return (
    <div className="bench">
      {problem && <p className="problem" role="alert">{problem}</p>}
      <form className="sheet pad-in" onSubmit={(e) => { e.preventDefault(); if (state === 'ask' && word && !busy) void attempt(word); }}>
        <p><b>{file.name}</b></p>
        {state === 'try' && <p role="status">Checking the lock</p>}
        {state === 'ask' && <>
          <label className="stack">Password<input className="text big" type={show ? 'text' : 'password'} value={word} autoComplete="off" aria-invalid={!!wrong} onChange={(e) => { setWord(e.target.value); setWrong(''); }} /></label>
          <label className="tick"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />Show password</label>
          {wrong && <p role="alert" className="bad">{wrong}</p>}
        </>}
        {state === 'open' && <p role="status">{word ? 'Unlocked.' : 'This file opens without a password but blocks editing. The new copy has no limits.'}</p>}
        <div className="pair wrap">
          {state === 'open' ? <button type="button" className="btn" onClick={() => keep(blob!)}>Save unlocked PDF</button> : <button className="btn" disabled={state !== 'ask' || !word || busy}>{busy && state === 'ask' ? 'Unlocking' : 'Unlock and save'}</button>}
          <Pick className="plain" accept="application/pdf" onFiles={add}>Choose another PDF</Pick>
        </div>
      </form>
      {saved && <Next file={saved} here="unlock-pdf" />}
    </div>
  );
}

const INKS = { Grey: '#6b7470', Red: '#c62828', Blue: '#1a3fc4', Black: '#111111' };
type Ink = keyof typeof INKS;
async function wordPicture(text: string, colour: string) {
  const canvas = document.createElement('canvas'), c = canvas.getContext('2d')!;
  const font = (px: number) => `700 ${px}px Arial, 'Noto Sans', 'Segoe UI', sans-serif`;
  c.font = font(100);
  const m = c.measureText(text), wide = Math.max(10, m.width);
  const px = Math.min(260, (100 * 2800) / wide);
  canvas.width = Math.ceil((wide * px) / 100 + px * 0.3);
  canvas.height = Math.ceil(px * 1.7);
  c.font = font(px); c.fillStyle = colour; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText(text, canvas.width / 2, canvas.height / 2);
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
  return { url: canvas.toDataURL('image/png'), png: await blob!.arrayBuffer(), ratio: canvas.width / canvas.height };
}
export function WatermarkPdf() {
  const { doc, add, opening, problem, busy, saved, setSaved, finish } = usePdf();
  const [text, setText] = useState('DRAFT');
  const [ink, setInk] = useState<Ink>('Grey');
  const [wide, setWide] = useState(80);
  const [strength, setStrength] = useState(25);
  const [slant, setSlant] = useState(true);
  const [tile, setTile] = useState(false);
  const [pic, setPic] = useState<Awaited<ReturnType<typeof wordPicture>> | null>(null);
  useEffect(() => {
    let gone = false;
    setSaved(null);
    if (!text.trim()) { setPic(null); return; }
    void wordPicture(text.trim(), INKS[ink]).then((p) => { if (!gone) setPic(p); });
    return () => { gone = true; };
  }, [text, ink]);
  useEffect(() => setSaved(null), [wide, strength, slant, tile]);
  if (!doc) return <Empty note="Then type a word like DRAFT or your name to print across every page." {...{ opening, problem, add }} />;
  const s = doc.sizes[0], short = Math.min(s.width, s.height);
  let w = (wide / 100) * (tile ? 0.42 : 1) * short;
  if (pic && !tile) { const h = w / pic.ratio, k = slant ? Math.SQRT1_2 : 1, sin = slant ? k : 0; w *= Math.min(1, (s.width * 0.98) / (w * k + h * sin), (s.height * 0.98) / (w * sin + h * k)); }
  const spots = tile ? [[0.25, 0.2], [0.75, 0.2], [0.5, 0.5], [0.25, 0.8], [0.75, 0.8]] : [[0.5, 0.5]];
  return (
    <div className="bench signing">
      <div className="sheet panel">
        {problem && <p role="alert" className="bad">{problem}</p>}
        <label className="stack">Words<input className="text" dir="auto" maxLength={60} value={text} onChange={(e) => setText(e.target.value)} /></label>
        <fieldset><legend className="sr">Colour</legend>{(Object.keys(INKS) as Ink[]).map((k) => <label key={k}><input type="radio" name="ink" checked={ink === k} onChange={() => setInk(k)} />{k}</label>)}</fieldset>
        <label className="stack">Size<input type="range" min={20} max={130} step={5} value={wide} onChange={(e) => setWide(+e.target.value)} /></label>
        <label className="stack">Strength<input type="range" min={5} max={100} step={5} value={strength} onChange={(e) => setStrength(+e.target.value)} /></label>
        <label className="tick"><input type="checkbox" checked={slant} onChange={(e) => setSlant(e.target.checked)} />Slanted</label>
        <label className="tick"><input type="checkbox" checked={tile} onChange={(e) => setTile(e.target.checked)} />Repeat over the page</label>
        <button className="btn" disabled={busy || !pic} onClick={() => finish(`${stem(doc.file.name)}-watermark.pdf`, () => pdfWork({ type: 'watermark', file: doc.file, mark: { png: pic!.png, ratio: pic!.ratio, width: wide / 100, opacity: strength / 100, slant, tile } }))}>{busy ? 'Saving' : 'Save PDF'}</button>
        <Pick className="plain" accept="application/pdf" onFiles={add}>{opening ? 'Opening' : 'Choose another PDF'}</Pick>
      </div>
      <div className="pages">
        {saved && <Next file={saved} here="watermark-pdf" />}
        <div className="single" style={{ '--shape': s.width / s.height } as React.CSSProperties}><Leaf key={doc.key} pdf={doc.pdf} index={0} size={s}>
          {pic && spots.map(([x, y]) => <img key={`${x}${y}`} className="wash" src={pic.url} alt="" style={{ left: `${x * 100}%`, top: `${y * 100}%`, width: `${(w / s.width) * 100}%`, opacity: strength / 100, rotate: slant ? '-45deg' : '0deg' }} />)}
        </Leaf></div>
        <p className="tip">{doc.sizes.length === 1 ? 'A preview of your page.' : `A preview of page 1. All ${doc.sizes.length} pages get it.`}</p>
      </div>
    </div>
  );
}

const PLACES = ['top left', 'top middle', 'top right', 'bottom left', 'bottom middle', 'bottom right'];
export function NumberPages() {
  const { doc, add, opening, problem, busy, saved, setSaved, finish } = usePdf();
  const [place, setPlace] = useState('bottom middle');
  const [start, setStart] = useState('1');
  const [skipFirst, setSkip] = useState(false);
  const [words, setWords] = useState(false);
  const [big, setBig] = useState(12);
  useEffect(() => setSaved(null), [place, start, skipFirst, words, big]);
  if (!doc) return <Empty note="Then choose where the numbers go." {...{ opening, problem, add }} />;
  const first = /^\d{1,5}$/.test(start.trim()) ? +start : null;
  const at = skipFirst && doc.sizes.length > 1 ? 1 : 0, s = doc.sizes[at], last = (first ?? 1) + doc.sizes.length - (skipFirst ? 1 : 0) - 1;
  const [row, col] = place.split(' ');
  const none = skipFirst && doc.sizes.length === 1;
  return (
    <div className="bench signing">
      <div className="sheet panel">
        {problem && <p role="alert" className="bad">{problem}</p>}
        <fieldset className="nine"><legend>Where</legend>{PLACES.map((p) => <label key={p} title={p}><input type="radio" name="place" checked={place === p} onChange={() => setPlace(p)} /><span className="sr">{p}</span></label>)}</fieldset>
        <label className="stack">First number<input className="text" inputMode="numeric" value={start} aria-invalid={first === null} onChange={(e) => setStart(e.target.value)} /></label>
        <label className="stack">Size<select value={big} onChange={(e) => setBig(+e.target.value)}><option value={9}>Small</option><option value={12}>Normal</option><option value={18}>Large</option></select></label>
        <label className="tick"><input type="checkbox" checked={words} onChange={(e) => setWords(e.target.checked)} />Write “Page 1 of {doc.sizes.length}”</label>
        <label className="tick"><input type="checkbox" checked={skipFirst} onChange={(e) => setSkip(e.target.checked)} />Skip the cover page</label>
        {first === null && <p className="bad" role="alert">Use a whole number, like 1.</p>}
        {none && <p className="bad" role="alert">This PDF has one page, so there is nothing to number.</p>}
        <button className="btn" disabled={busy || first === null || none} onClick={() => finish(`${stem(doc.file.name)}-numbered.pdf`, () => pdfWork({ type: 'numbers', file: doc.file, numbers: { place: place.replace(' ', '-'), start: first!, skipFirst, words, size: big } }))}>{busy ? 'Saving' : 'Save PDF'}</button>
        <Pick className="plain" accept="application/pdf" onFiles={add}>{opening ? 'Opening' : 'Choose another PDF'}</Pick>
      </div>
      <div className="pages">
        {saved && <Next file={saved} here="number-pages" />}
        <div className="single" style={{ '--shape': s.width / s.height } as React.CSSProperties}><Leaf key={`${doc.key}-${at}`} pdf={doc.pdf} index={at} size={s}>
          {!none && <span className={`folio ${row} ${col}`} style={{ '--size': (big * Math.min(s.width, s.height)) / 595 / s.width, '--edge': (0.05 * Math.min(s.width, s.height)) / s.width } as React.CSSProperties}>{words ? `Page ${first ?? 1} of ${last}` : first ?? 1}</span>}
        </Leaf></div>
      </div>
    </div>
  );
}

export function PdfToText() {
  const { doc, add, opening, problem, setProblem } = usePdf({ readOnly: true });
  const [got, setGot] = useState<{ key: number; text: string } | null>(null);
  const text = got && got.key === doc?.key ? got.text : null;
  const setText = (t: string) => setGot({ key: doc!.key, text: t });
  const [step, setStep] = useState('');
  const turn = useRef(0);
  useEffect(() => {
    if (!doc) return;
    const mine = ++turn.current;
    void readText(doc.pdf, (n) => { if (mine === turn.current) setStep(`Reading page ${n} of ${doc.sizes.length}`); return mine === turn.current; })
      .then((t) => { if (mine === turn.current && t !== null) { setText(t); setStep(''); } })
      .catch(() => { if (mine === turn.current) { setStep(''); setText(''); setProblem('Some pages of this PDF could not be read.'); } });
  }, [doc]);
  if (!doc) return <Empty note="Then copy its words or save them as a text file." {...{ opening, problem, add }} />;
  const empty = text !== null && !text.trim();
  return (
    <div className="bench">
      {problem && <p className="problem" role="alert">{problem}</p>}
      <div className="sheet write">
        <div className="bar">
          <p role="status">{step || text === null ? step || 'Reading' : (empty ? 'No words found. This PDF is probably a scan, which is a picture of text.' : `${doc.file.name}, ${text.split(/\s+/).filter(Boolean).length.toLocaleString('en')} words`)}</p>
          <div className="end"><Pick className="plain" accept="application/pdf" onFiles={add}>{opening ? 'Opening' : 'Choose another PDF'}</Pick>
            <button className="plain" disabled={!text?.trim()} onClick={() => save(new Blob(['\ufeff', text!], { type: 'text/plain;charset=utf-8' }), `${stem(doc.file.name)}.txt`)}>Save as text file</button>
            <Copy text={text?.trim() ? text : ''}>Copy text</Copy></div>
        </div>
        <textarea aria-label="Words from your PDF" dir={direction(text ?? '')} value={text ?? ''} readOnly={text === null} onChange={(e) => setText(e.target.value)} />
      </div>
    </div>
  );
}
