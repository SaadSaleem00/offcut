import { useEffect, useState } from 'react';
import { daysBetween, read, span, today, utc, type Day } from '../lib/dates';
import { convert, UNITS, type Kind } from '../lib/units';

const value = (s: string) => (s.trim() === '' ? NaN : +s.replace(/,/g, ''));
const money = (n: number) => n.toLocaleString('en', { maximumFractionDigits: n < 1000 ? 2 : 0 });
const plural = (n: number, w: string) => `${n.toLocaleString('en')} ${w}${n === 1 ? '' : 's'}`;
const iso = ({ y, m, d }: Day) => `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

function Num({ label, v, set, big = false }: { label: string; v: string; set: (s: string) => void; big?: boolean }) {
  const bad = v.trim() !== '' && !Number.isFinite(value(v));
  return <label className="stack">{label}<input className={`text ${big ? 'big' : ''}`} inputMode="decimal" autoComplete="off" value={v} aria-invalid={bad} onChange={(e) => set(e.target.value)} /></label>;
}

export function Units() {
  const [kind, setKind] = useState<Kind>('Length');
  const [v, setV] = useState('1');
  const [from, setFrom] = useState(UNITS.Length.first[0]);
  const [to, setTo] = useState(UNITS.Length.first[1]);
  const names = Object.keys(UNITS[kind].units);
  const n = value(v), out = Number.isFinite(n) ? convert(kind, n, from, to) : NaN;
  const show = (x: number) => (Math.abs(x) >= 1e15 || (x !== 0 && Math.abs(x) < 1e-6) ? x.toExponential(4) : (+x.toPrecision(10)).toLocaleString('en', { maximumFractionDigits: Math.abs(x) < 1 ? 8 : 4 }));
  function go(k: Kind) { setKind(k); setFrom(UNITS[k].first[0]); setTo(UNITS[k].first[1]); }
  return (
    <div className="sheet pad-in">
      <div className="chips" role="group" aria-label="What to convert">{(Object.keys(UNITS) as Kind[]).map((k) => <button key={k} aria-pressed={k === kind} onClick={() => go(k)}>{k}</button>)}</div>
      <div className="pair wrap wide">
        <Num label="Number" v={v} set={setV} big />
        <label className="stack">From<select value={from} onChange={(e) => setFrom(e.target.value)}>{names.map((u) => <option key={u}>{u}</option>)}</select></label>
        <label className="stack">To<select value={to} onChange={(e) => setTo(e.target.value)}>{names.map((u) => <option key={u}>{u}</option>)}</select></label>
      </div>
      <div role="status">{Number.isFinite(out) ? <><p className="answer">{show(out)}</p><p>{show(n)} {from} = {show(out)} {to}</p></>
        : <p className={v.trim() ? 'bad' : 'note'}>{!v.trim() ? 'Type a number to convert.' : Number.isFinite(n) ? 'Nothing is colder than absolute zero.' : 'Use digits only, like 12.5.'}</p>}</div>
      <button className="plain" onClick={() => { setFrom(to); setTo(from); }}>Swap the two units</button>
    </div>
  );
}

export function Loan() {
  const [sum, setSum] = useState('500,000');
  const [rate, setRate] = useState('15');
  const [time, setTime] = useState('3');
  const [years, setYears] = useState(true);
  const p = value(sum), r = value(rate) / 1200, n = Math.round(value(time) * (years ? 12 : 1));
  const ok = p > 0 && r >= 0 && r <= 1 && n >= 1 && n <= 1200;
  const each = ok ? (r ? (p * r) / (1 - Math.pow(1 + r, -n)) : p / n) : 0;
  const total = each * n, extra = Math.max(0, total - p);
  const rows: { year: number; paid: number; left: number }[] = [];
  if (ok) {
    let left = p, paid = 0;
    for (let m = 1; m <= n; m++) {
      const interest = left * r;
      paid += interest;
      left = Math.max(0, left + interest - each);
      if (m % 12 === 0 || m === n) { rows.push({ year: Math.ceil(m / 12), paid, left: m === n ? 0 : left }); paid = 0; }
    }
  }
  return (
    <div className="sheet pad-in">
      <div className="pair wrap wide">
        <Num label="Amount you borrow" v={sum} set={setSum} big />
        <Num label="Interest a year, %" v={rate} set={setRate} big />
        <Num label={years ? 'Years' : 'Months'} v={time} set={setTime} big />
      </div>
      <fieldset className="radios"><legend className="sr">Time in</legend>
        <label className="tick"><input type="radio" name="time" checked={years} onChange={() => setYears(true)} />Years</label>
        <label className="tick"><input type="radio" name="time" checked={!years} onChange={() => setYears(false)} />Months</label></fieldset>
      <div role="status">{ok ? <>
        <p className="answer">{money(each)} a month</p>
        <p>For {plural(n, 'month')}. You pay back {money(total)} in all, and {money(extra)} of that is interest.</p></>
        : <p className="bad">Fill in an amount above zero, interest from 0 to 1,200, and up to 100 years.</p>}</div>
      {rows.length > 1 && <details><summary>Year by year</summary><div className="scroller"><table><thead><tr><th>Year</th><th>Interest paid</th><th>Still owed</th></tr></thead>
        <tbody>{rows.map((x) => <tr key={x.year}><td>{x.year}</td><td>{money(x.paid)}</td><td>{money(x.left)}</td></tr>)}</tbody></table></div></details>}
      <p className="note">Works for equal monthly payments, also called EMI. Your bank may add fees or insurance, so check its own figure too.</p>
    </div>
  );
}

const BANDS: [number, string][] = [[18.5, 'below the healthy range'], [25, 'in the healthy range'], [30, 'above the healthy range'], [Infinity, 'well above the healthy range']];
export function Bmi() {
  const [metric, setMetric] = useState(true);
  const [v, setV] = useState({ cm: '', kg: '', ft: '', inch: '', lb: '' });
  const set = (k: keyof typeof v) => (s: string) => setV((o) => ({ ...o, [k]: s }));
  const m = metric ? value(v.cm) / 100 : ((value(v.ft) || 0) * 12 + (value(v.inch) || 0)) * 0.0254;
  const kg = metric ? value(v.kg) : value(v.lb) * 0.45359237;
  const started = metric ? v.cm && v.kg : (v.ft || v.inch) && v.lb;
  const ok = m >= 0.9 && m <= 2.6 && kg >= 15 && kg <= 500;
  const bmi = Math.round((kg / (m * m)) * 10) / 10;
  const w = (b: number) => (metric ? `${(b * m * m).toFixed(0)} kg` : `${((b * m * m) / 0.45359237).toFixed(0)} lb`);
  return (
    <div className="sheet pad-in">
      <fieldset className="radios"><legend className="sr">Units</legend>
        <label className="tick"><input type="radio" name="bmi" checked={metric} onChange={() => setMetric(true)} />Centimetres and kilograms</label>
        <label className="tick"><input type="radio" name="bmi" checked={!metric} onChange={() => setMetric(false)} />Feet and pounds</label></fieldset>
      <div className="pair wrap wide">{metric
        ? <><Num key="cm" label="Height in cm" v={v.cm} set={set('cm')} big /><Num key="kg" label="Weight in kg" v={v.kg} set={set('kg')} big /></>
        : <><Num key="ft" label="Feet" v={v.ft} set={set('ft')} big /><Num key="in" label="Inches" v={v.inch} set={set('inch')} big /><Num key="lb" label="Weight in pounds" v={v.lb} set={set('lb')} big /></>}</div>
      <div role="status">{!started ? <p className="note">Fill in your height and weight.</p> : !ok ? <p className="bad">Check those numbers. They do not look like an adult's height and weight.</p> : <>
        <p className="answer">BMI {bmi.toFixed(1)}</p>
        <p>That is {BANDS.find(([top]) => bmi < top)![1]} for adults. At this height, {w(18.5)} to {w(24.9)} counts as healthy.</p></>}</div>
      <p className="note">For adults over 20. BMI cannot tell muscle from fat, and it is not meant for pregnancy. For people of South Asian family, doctors often look closer from 23 up. A doctor can tell you more.</p>
    </div>
  );
}

function workdays(a: Day, b: Day) {
  const n = daysBetween(a, b), first = new Date(utc(a)).getUTCDay();
  let count = Math.floor(n / 7) * 5;
  for (let i = 0; i < n % 7; i++) if ((first + i) % 7 !== 0 && (first + i) % 7 !== 6) count++;
  return count;
}
const longDate = (d: Day) => new Intl.DateTimeFormat('en', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }).format(utc(d));
export function DaysBetween() {
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [last, setLast] = useState(false);
  const [plus, setPlus] = useState('30');
  useEffect(() => setA(iso(today())), []);
  const from = read(a), to = read(b);
  const swap = from && to && daysBetween(from, to) < 0;
  const x = swap ? to : from, y = swap ? from : to;
  const real = x && y && x.y >= 1000 && y.y >= 1000;
  const end = real && last ? toDay(utc(y) + 864e5) : y;
  const n = real ? daysBetween(x, end!) : 0, s = real ? span(x, end!) : null;
  const add = Math.round(value(plus)), landed = from && from.y >= 1000 && Number.isFinite(add) && Math.abs(add) <= 1e6 ? toDay(utc(from) + add * 864e5) : null;
  return (
    <div className="sheet pad-in">
      <div className="pair wrap wide">
        <label className="stack">From<input className="text big" type="date" value={a} onChange={(e) => setA(e.target.value)} /></label>
        <label className="stack">To<input className="text big" type="date" value={b} onChange={(e) => setB(e.target.value)} /></label>
      </div>
      <label className="tick"><input type="checkbox" checked={last} onChange={(e) => setLast(e.target.checked)} />Count the last day too</label>
      <div role="status">{s ? <><p className="answer">{plural(n, 'day')}</p>
        <p>{[s.years && plural(s.years, 'year'), s.months && plural(s.months, 'month'), (s.days || n < 28) && plural(s.days, 'day')].filter(Boolean).join(', ')}. {plural(Math.floor(n / 7), 'week')}{n % 7 ? ` and ${plural(n % 7, 'day')}` : ''}. {plural(workdays(x!, end!), 'day')} from Monday to Friday.</p></>
        : <p className="note">Pick two dates to see the days between them.</p>}</div>
      <div className="stack"><label className="field">Or add days to the first date<input className="text" inputMode="numeric" value={plus} onChange={(e) => setPlus(e.target.value)} /></label>
        <p role="status">{landed && landed.y >= 1 && landed.y <= 9999 ? longDate(landed) : 'Pick a date and type a whole number. Use a minus sign to go back.'}</p></div>
    </div>
  );
}
function toDay(t: number): Day { const d = new Date(t); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() }; }
