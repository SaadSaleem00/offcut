import { useEffect, useMemo, useState } from 'react';
import { encode } from 'uqr';
import Copy from './Copy';
import { daysBetween, nextBirthday, read, span, today, utc } from '../lib/dates';
import { pick } from '../lib/random';
import { save } from '../lib/files';

const plural = (n: number, w: string) => `${n.toLocaleString('en')} ${w}${n === 1 ? '' : 's'}`;
const tidy = (n: number) => (Number.isFinite(n) ? (+n.toFixed(2)).toLocaleString('en', { maximumFractionDigits: 2 }) : '');
const value = (s: string) => (s.trim() === '' ? NaN : +s.replace(/,/g, ''));

function Blank({ label, v, set }: { label: string; v: string; set: (s: string) => void }) {
  return <input className="blank" aria-label={label} inputMode="decimal" value={v} style={{ width: `${Math.max(3, v.length + 1.4)}ch` }} onChange={(e) => set(e.target.value)} onFocus={(e) => e.target.select()} />;
}
export function Percentage() {
  const [v, setV] = useState({ a: '15', b: '200', c: '45', d: '60', e: '80', f: '100', g: '2500', h: '30' });
  const set = (k: keyof typeof v) => (s: string) => setV((o) => ({ ...o, [k]: s }));
  const n = Object.fromEntries(Object.entries(v).map(([k, s]) => [k, value(s)])) as Record<keyof typeof v, number>;
  const change = ((n.f - n.e) / Math.abs(n.e)) * 100;
  const off = n.g * (1 - n.h / 100);
  const say = (x: number, unit = '') => <output>{tidy(x) === '' ? 'fill in both numbers' : tidy(x) + unit}</output>;
  return (
    <ul className="sheet sums">
      <li><Blank label="Percent" v={v.a} set={set('a')} />% of <Blank label="Number" v={v.b} set={set('b')} /> is {say((n.a * n.b) / 100)}</li>
      <li><Blank label="Marks or part" v={v.c} set={set('c')} /> out of <Blank label="Total" v={v.d} set={set('d')} /> is {say((n.c / n.d) * 100, '%')}</li>
      <li>From <Blank label="Old number" v={v.e} set={set('e')} /> to <Blank label="New number" v={v.f} set={set('f')} /> is {Number.isFinite(change) ? <output>{tidy(Math.abs(change))}% {change < 0 ? 'less' : 'more'}</output> : say(change)}</li>
      <li>A price of <Blank label="Price" v={v.g} set={set('g')} /> with <Blank label="Percent off" v={v.h} set={set('h')} />% off is {say(off)}</li>
    </ul>
  );
}

export function Age() {
  const [born, setBorn] = useState('');
  const [now, setNow] = useState<ReturnType<typeof today> | null>(null);
  useEffect(() => setNow(today()), []);
  const b = read(born);
  const ok = b && now && b.y > 1000 && daysBetween(b, now) >= 0;
  const s = ok ? span(b, now) : null;
  const next = ok ? nextBirthday(b, now) : null;
  const wait = next ? daysBetween(now!, next) : 0;
  const weekday = (d: NonNullable<typeof b>) => new Intl.DateTimeFormat('en', { weekday: 'long', timeZone: 'UTC' }).format(utc(d));
  return (
    <div className="sheet pad-in">
      <label className="stack">Date of birth<input className="text big" type="date" value={born} onChange={(e) => setBorn(e.target.value)} /></label>
      <div role="status">
        {s && next ? <>
          <p className="answer">{plural(s.years, 'year')}, {plural(s.months, 'month')} and {plural(s.days, 'day')}</p>
          <p>{wait === 0 ? 'Happy birthday! It is today.' : `Next birthday in ${plural(wait, 'day')}, on a ${weekday(next)}.`}</p>
          <p>You were born on a {weekday(b!)} and have lived {plural(daysBetween(b!, now!), 'day')}.</p>
        </> : <p className={born && now ? 'bad' : 'note'}>{born && now ? 'That date is in the future. Check the year.' : 'Pick a date to see the answer.'}</p>}
      </div>
    </div>
  );
}

const esc = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');
export function QrCode() {
  const [wifi, setWifi] = useState(false);
  const [text, setText] = useState('');
  const [net, setNet] = useState('');
  const [key, setKey] = useState('');
  const data = wifi ? (net ? `WIFI:T:${key ? 'WPA' : 'nopass'};S:${esc(net)};${key ? `P:${esc(key)};` : ''};` : '') : text.trim();
  const code = useMemo(() => { if (!data) return null; try { return encode(data, { ecc: 'M', border: 3 }); } catch { return 'long' as const; } }, [data]);
  const path = code && code !== 'long' ? code.data.flatMap((row, y) => row.map((on, x) => (on ? `M${x} ${y}h1v1h-1z` : ''))).join('') : '';
  function png() {
    if (!code || code === 'long') return;
    const px = Math.ceil(1024 / code.size), canvas = document.createElement('canvas');
    canvas.width = canvas.height = code.size * px;
    const c = canvas.getContext('2d')!;
    c.fillStyle = '#fff'; c.fillRect(0, 0, canvas.width, canvas.height); c.fillStyle = '#000';
    code.data.forEach((row, y) => row.forEach((on, x) => on && c.fillRect(x * px, y * px, px, px)));
    canvas.toBlob((b) => b && save(b, 'qr-code.png'));
  }
  const size = code && code !== 'long' ? code.size : 29;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${size}v${size}H0z"/><path d="${path}"/></svg>`;
  return (
    <div className="bench two">
      <div className="sheet panel">
        <fieldset><legend className="sr">What is it for?</legend>
          <label><input type="radio" name="qr" checked={!wifi} onChange={() => setWifi(false)} />Link or text</label>
          <label><input type="radio" name="qr" checked={wifi} onChange={() => setWifi(true)} />Wi‑Fi</label></fieldset>
        {wifi ? <>
          <label className="stack">Network name<input className="text" value={net} onChange={(e) => setNet(e.target.value)} autoComplete="off" /></label>
          <label className="stack">Wi‑Fi password<input className="text" value={key} onChange={(e) => setKey(e.target.value)} autoComplete="off" spellCheck={false} /></label>
        </> : <label className="stack">Link or text<textarea className="text" rows={4} dir="auto" value={text} onChange={(e) => setText(e.target.value)} placeholder="https://" /></label>}
        {code === 'long' && <p role="alert" className="bad">That is too long for one QR code. Make it shorter.</p>}
        <button className="btn" disabled={!path} onClick={png}>Save PNG</button>
        <button className="plain" disabled={!path} onClick={() => save(new Blob([svg], { type: 'image/svg+xml' }), 'qr-code.svg')}>Save SVG for printing</button>
        <p className="note">The code holds your text itself, so it never expires.</p>
      </div>
      <div className="sheet qr">{path ? <svg viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" role="img" aria-label="Your QR code"><path d={path} /></svg> : <p>Your code appears here.</p>}</div>
    </div>
  );
}

const SETS = { 'Capital letters': 'ABCDEFGHJKLMNPQRSTUVWXYZ', Numbers: '23456789', Symbols: '!@#$%&*?-_+=' };
type SetName = keyof typeof SETS;
export function makePassword(length: number, use: SetName[]) {
  const sets = ['abcdefghijkmnpqrstuvwxyz', ...use.map((u) => SETS[u])];
  const all = sets.join('');
  const chars = [...sets.map((s) => s[pick(s.length)]), ...Array.from({ length: length - sets.length }, () => all[pick(all.length)])];
  for (let i = chars.length - 1; i > 0; i--) { const j = pick(i + 1); [chars[i], chars[j]] = [chars[j], chars[i]]; }
  return chars.join('');
}
export function Password() {
  const [length, setLength] = useState(16);
  const [use, setUse] = useState<SetName[]>(['Capital letters', 'Numbers', 'Symbols']);
  const [word, setWord] = useState('');
  useEffect(() => setWord(makePassword(length, use)), [length, use]);
  const strong = length >= 14 ? 'Strong enough for anything.' : length >= 11 ? 'Good. Go longer for email and banking.' : 'Short. Only for things that do not matter.';
  return (
    <div className="sheet pad-in">
      <output className="secret" aria-label="Your password">{word || '\u00a0'}</output>
      <p role="status">{strong}</p>
      <div className="pair wrap"><Copy text={word}>Copy password</Copy><button className="plain" onClick={() => setWord(makePassword(length, use))}>Make another</button></div>
      <label className="field">Length<input type="range" min={8} max={40} value={length} onChange={(e) => setLength(+e.target.value)} /><output>{length}</output></label>
      <div className="pair wrap">{(Object.keys(SETS) as SetName[]).map((k) => <label key={k} className="tick"><input type="checkbox" checked={use.includes(k)} onChange={(e) => setUse((u) => (e.target.checked ? [...u, k] : u.filter((x) => x !== k)))} />{k}</label>)}</div>
      <p className="note">Look-alikes such as O, 0, l and 1 are left out so it is easy to type.</p>
    </div>
  );
}
