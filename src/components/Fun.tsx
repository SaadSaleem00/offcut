import { useEffect, useRef, useState } from 'react';
import { pick } from '../lib/random';
import { scraps } from '../lib/scraps';

const PAPER = ['#ffd23f', '#ffffff', '#ff9a78', '#93cdf7', '#f7a8c9'];
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const spot = (turn: number, r: number) => `${(Math.sin(turn * 2 * Math.PI) * r).toFixed(3)} ${(-Math.cos(turn * 2 * Math.PI) * r).toFixed(3)}`;

export function Wheel() {
  const [text, setText] = useState('Ali\nSara\nHamza\nAyesha\nBilal\nZara');
  const [turn, setTurn] = useState(0);
  const [spinning, setSpinning] = useState(false);
  const [winner, setWinner] = useState<{ name: string; line: number } | null>(null);
  const timer = useRef(0);
  const names = text.split('\n').map((name, line) => ({ name: name.trim(), line })).filter((n) => n.name).slice(0, 60);
  const n = names.length;
  // Neighbours must not share a colour, including where the last slice meets the first.
  const colour = (i: number) => PAPER[i === n - 1 && n > 1 && i % 5 === 0 ? 2 : i % 5];
  useEffect(() => { try { const kept = localStorage.getItem('wheel'); if (kept) setText(kept); } catch { /* storage blocked */ } return () => clearTimeout(timer.current); }, []);
  function edit(next: string) { setText(next); setWinner(null); try { localStorage.setItem('wheel', next); } catch { /* storage blocked */ } }

  function spin() {
    if (spinning || n < 2) return;
    const won = pick(n);
    const inside = 0.15 + pick(700) / 1000; // stop inside the slice, never on a line
    const now = ((turn % 1) + 1) % 1;
    const target = 1 - (won + inside) / n;
    setWinner(null);
    setTurn(turn + ((target - now + 1) % 1) + (calm() ? 0 : 5));
    setSpinning(true);
    timer.current = window.setTimeout(() => { setSpinning(false); setWinner(names[won]); scraps(); }, calm() ? 50 : 4100);
  }
  return (
    <div className="bench two flip">
      <div className="wheel">
        <svg viewBox="-104 -112 208 216" role="img" aria-label={`Wheel with ${n} names`}>
          <g style={{ transform: `rotate(${turn}turn)`, transition: spinning ? 'transform 4s cubic-bezier(.12,.75,.12,1)' : 'none' }}>
            {n === 1 && <circle r="100" fill={PAPER[0]} />}
            {n > 1 && names.map((_, i) => <path key={i} fill={colour(i)} d={`M0 0L${spot(i / n, 100)}A100 100 0 ${1 / n > 0.5 ? 1 : 0} 1 ${spot((i + 1) / n, 100)}Z`} />)}
            {names.map((name, i) => (
              <text key={i} transform={`rotate(${((i + 0.5) / n) * 360 - 90}) translate(94 0)`} textAnchor="end" dominantBaseline="central" fontSize={Math.min(13, 260 / n + 2)}>
                {name.name.length > 15 ? `${name.name.slice(0, 14)}…` : name.name}</text>
            ))}
            <circle r="9" fill="#14211d" />
          </g>
          <path d="M-8 -111h16L0 -91z" fill="#14211d" stroke="#fff" strokeWidth="2" />
        </svg>
      </div>
      <div className="sheet panel">
        <p className="answer" role="status">{winner ? winner.name : spinning ? 'Round it goes' : n < 2 ? 'Add two names' : 'Ready?'}</p>
        <button className="btn" disabled={spinning || n < 2} onClick={spin}>Spin</button>
        {winner && <button className="plain" onClick={() => edit(text.split('\n').filter((_, i) => i !== winner.line).join('\n'))}>Take {winner.name.slice(0, 20)} off the wheel</button>}
        <label className="stack">One name per line<textarea className="text" rows={8} dir="auto" value={text} disabled={spinning} onChange={(e) => edit(e.target.value)} /></label>
        <p className="note">Every name has the same chance. Your list is kept on this device only.{text.split('\n').filter((x) => x.trim()).length > 60 ? ' Only the first 60 names are used.' : ''}</p>
      </div>
    </div>
  );
}

const LINES = [
  'The kettle was still warm when the rain finally stopped, so we carried our cups outside and counted the birds coming back to the wire. Nobody wanted to be the first to go in.',
  'A good map does not show everything. It shows what you need for the walk ahead and leaves the rest of the world quiet, which is a kind of kindness from the person who drew it.',
  'My uncle fixes radios that nobody else will touch. He says every broken thing is telling you a story, and most of the work is sitting still long enough to hear how it ends.',
  'The last bus was almost empty. A boy slept against the window, a woman peeled an orange, and the driver hummed the same four notes all the way down to the harbour and back.',
  'If you want to learn to cook, start with eggs. They are cheap, they are quick, and they will tell you at once whether your pan is too hot or your mind is somewhere else.',
];
const LONG = LINES.map((_, i) => [0, 1, 2].map((k) => LINES[(i + k) % LINES.length]).join(' '));
const SECONDS = 30;

export function TypingTest() {
  const [which, setWhich] = useState(0);
  const [typed, setTyped] = useState('');
  const [began, setBegan] = useState(0);
  const [left, setLeft] = useState(SECONDS);
  const [result, setResult] = useState<{ wpm: number; accuracy: number; best: boolean } | null>(null);
  const keys = useRef({ hit: 0, miss: 0 });
  const box = useRef<HTMLTextAreaElement>(null);
  const latest = useRef('');
  const goal = LONG[which];
  latest.current = typed;
  useEffect(() => setWhich(pick(LINES.length)), []);
  useEffect(() => {
    if (!began) return;
    const tick = setInterval(() => {
      const rest = SECONDS - (performance.now() - began) / 1000;
      setLeft(Math.max(0, Math.ceil(rest)));
      if (rest > 0) return;
      clearInterval(tick);
      const right = [...latest.current].filter((c, i) => c === goal[i]).length;
      const { hit, miss } = keys.current;
      const wpm = Math.round(right / 5 / (SECONDS / 60));
      let best = false;
      try { best = wpm > +(localStorage.getItem('typing-best') ?? 0); if (best) localStorage.setItem('typing-best', String(wpm)); } catch { /* storage blocked */ }
      setResult({ wpm, accuracy: hit + miss ? Math.round((hit / (hit + miss)) * 100) : 0, best });
      setBegan(0);
      if (wpm) scraps();
    }, 100);
    return () => clearInterval(tick);
  }, [began]);

  function type(next: string) {
    if (result) return;
    if (!began && next) setBegan(performance.now());
    for (let i = typed.length; i < next.length; i++) next[i] === goal[i] ? keys.current.hit++ : keys.current.miss++;
    setTyped(next.slice(0, goal.length));
  }
  function again() {
    setWhich((w) => (w + 1 + pick(LINES.length - 1)) % LINES.length);
    setTyped(''); setBegan(0); setLeft(SECONDS); setResult(null);
    keys.current = { hit: 0, miss: 0 };
    requestAnimationFrame(() => box.current?.focus());
  }
  const from = Math.max(0, goal.lastIndexOf(' ', Math.max(0, typed.length - 70)));
  return (
    <div className="sheet pad-in">
      <div className="typing">
        <p aria-hidden="true">{[...goal.slice(from, from + 460)].map((c, k) => { const i = from + k; return <span key={i} className={i < typed.length ? (typed[i] === c ? 'right' : 'wrong') : i === typed.length ? 'here' : ''}>{c}</span>; })}</p>
        <textarea ref={box} value={typed} disabled={!!result} aria-label={`Type this text: ${goal.slice(0, 180)}`} autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck={false}
          onPaste={(e) => e.preventDefault()} onChange={(e) => type(e.target.value.replace(/\n/g, ' ').replace(/[‘’]/g, "'"))} />
      </div>
      {result ? <div role="status"><p className="answer">{result.wpm} words a minute</p><p>{result.accuracy}% of your keys were right.{result.best ? ' That is your best yet.' : ''}</p></div>
        : <p className="answer">{began ? left : 'Tap the text and start typing'}</p>}
      <div><button className="btn" onClick={again}>{result ? 'Go again' : 'New text'}</button></div>
    </div>
  );
}

const DOTS: Record<number, number[]> = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
export function CoinDice() {
  const [coin, setCoin] = useState<{ side: 'Heads' | 'Tails'; n: number } | null>(null);
  const [tally, setTally] = useState({ Heads: 0, Tails: 0 });
  const [many, setMany] = useState(2);
  const [dice, setDice] = useState<{ faces: number[]; n: number }>({ faces: [], n: 0 });
  const flip = () => { const side = pick(2) ? 'Heads' : 'Tails'; setCoin((c) => ({ side, n: (c?.n ?? 0) + 1 })); setTally((t) => ({ ...t, [side]: t[side] + 1 })); };
  return (
    <div className="bench halves">
      <div className="sheet pad-in">
        <div className="coin" key={`c${coin?.n}`} data-go={!!coin}><span>{coin ? coin.side : 'Coin'}</span></div>
        <p role="status">{coin ? `${coin.side}. So far ${tally.Heads} heads and ${tally.Tails} tails.` : 'Heads or tails?'}</p>
        <button className="btn" onClick={flip}>Flip the coin</button>
      </div>
      <div className="sheet pad-in">
        <div className="dice" key={`d${dice.n}`} data-go={!!dice.n}>{(dice.faces.length ? dice.faces : Array<number>(many).fill(6)).map((f, i) => (
          <svg key={i} viewBox="0 0 60 60" style={{ animationDelay: `${i * 50}ms`, rotate: `${(i % 3) * 5 - 5}deg` }} aria-hidden="true"><rect x="2" y="2" width="56" height="56" rx="9" />{DOTS[f].map((d) => <circle key={d} cx={15 + (d % 3) * 15} cy={15 + Math.floor(d / 3) * 15} r="5" />)}</svg>))}</div>
        <p role="status">{dice.n ? `${dice.faces.join(' + ')}${dice.faces.length > 1 ? ` = ${dice.faces.reduce((a, b) => a + b, 0)}` : ''}` : 'How many dice?'}</p>
        <div className="chips" role="group" aria-label="Number of dice">{[1, 2, 3, 4, 5, 6].map((k) => <button key={k} aria-pressed={many === k} onClick={() => { setMany(k); setDice({ faces: [], n: 0 }); }}>{k}</button>)}</div>
        <button className="btn" onClick={() => setDice((d) => ({ faces: Array.from({ length: many }, () => 1 + pick(6)), n: d.n + 1 }))}>Roll</button>
      </div>
    </div>
  );
}
