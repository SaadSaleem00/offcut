import { useEffect, useRef, useState } from 'react';

export type Signature = { url: string; png: ArrayBuffer; ratio: number; /** Pixels of ink from side to side. */ width: number };
const INKS = { Blue: '#1a3fc4', Black: '#111111' };

const SMALLEST = 80; // a dot keeps some space around it, so it stays a dot and is easy to grab
/** Cuts away the empty space around the ink so the signature can be placed tightly. */
async function trim(source: HTMLCanvasElement): Promise<Signature | null> {
  const { width, height } = source;
  const data = source.getContext('2d')!.getImageData(0, 0, width, height).data;
  let left = width, right = -1, top = height, bottom = -1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (data[(y * width + x) * 4 + 3] > 8) {
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  if (right < 0) return null;
  const out = document.createElement('canvas');
  const w = right - left + 1, h = bottom - top + 1;
  out.width = Math.max(SMALLEST, w);
  out.height = Math.max(SMALLEST, h);
  out.getContext('2d')!.drawImage(source, Math.round((out.width - w) / 2) - left, Math.round((out.height - h) / 2) - top);
  const blob = await new Promise<Blob | null>((r) => out.toBlob(r, 'image/png'));
  if (!blob) return null;
  return { url: out.toDataURL('image/png'), png: await blob.arrayBuffer(), ratio: out.width / out.height, width: out.width };
}

export default function SignaturePad({ onUse }: { onUse: (s: Signature) => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const strokes = useRef<{ x: number; y: number }[][]>([]);
  const [way, setWay] = useState<'Draw' | 'Type'>('Draw');
  const [ink, setInk] = useState<keyof typeof INKS>('Blue');
  const [name, setName] = useState('');
  const [marked, setMarked] = useState(false);

  function paint() {
    const el = canvas.current;
    if (!el) return;
    const scale = 3;
    el.width = el.clientWidth * scale;
    el.height = el.clientHeight * scale;
    const c = el.getContext('2d')!;
    c.scale(scale, scale);
    c.lineCap = c.lineJoin = 'round';
    c.lineWidth = 2.6;
    c.strokeStyle = c.fillStyle = INKS[ink];
    for (const s of strokes.current) {
      c.beginPath();
      if (s.length < 3) { c.arc(s[0].x, s[0].y, 1.6, 0, 7); c.fill(); continue; }
      c.moveTo(s[0].x, s[0].y);
      for (let i = 1; i < s.length - 1; i++) c.quadraticCurveTo(s[i].x, s[i].y, (s[i].x + s[i + 1].x) / 2, (s[i].y + s[i + 1].y) / 2);
      c.lineTo(s[s.length - 1].x, s[s.length - 1].y);
      c.stroke();
    }
  }
  useEffect(paint, [ink, way]);

  const point = (e: PointerEvent | React.PointerEvent) => {
    const box = canvas.current!.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };

  async function use() {
    let source = canvas.current;
    if (way === 'Type') {
      source = document.createElement('canvas');
      const font = "italic 120px 'Segoe Script', 'Snell Roundhand', 'Dancing Script', cursive";
      const c = source.getContext('2d')!;
      c.font = font;
      source.width = c.measureText(name).width + 160;
      source.height = 320;
      c.font = font;
      c.fillStyle = INKS[ink];
      c.fillText(name, 80, 200);
    }
    const signature = source && (await trim(source));
    if (signature) onUse(signature);
  }

  return (
    <>
      <fieldset>
        <legend className="sr">How to sign</legend>
        {(['Draw', 'Type'] as const).map((w) => (
          <label key={w}><input type="radio" name="way" checked={way === w} onChange={() => setWay(w)} />{w}</label>
        ))}
      </fieldset>
      {way === 'Draw' ? (
        <div className="pad">
          <canvas
            ref={canvas} aria-label="Draw your signature here. To use a keyboard, choose Type."
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); strokes.current.push([point(e)]); setMarked(true); paint(); }}
            onPointerMove={(e) => {
              if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
              const moves = e.nativeEvent.getCoalescedEvents?.() ?? [];
              strokes.current.at(-1)!.push(...(moves.length ? moves : [e.nativeEvent]).map(point));
              paint();
            }}
          />
          {!marked && <span>Sign here</span>}
        </div>
      ) : (
        <input className="typed" aria-label="Your name" placeholder="Your name" maxLength={60} value={name} style={{ color: INKS[ink] }} onChange={(e) => setName(e.target.value)} />
      )}
      <fieldset>
        <legend className="sr">Ink colour</legend>
        {(Object.keys(INKS) as (keyof typeof INKS)[]).map((k) => (
          <label key={k}><input type="radio" name="ink" checked={ink === k} onChange={() => setInk(k)} />{k}</label>
        ))}
        {way === 'Draw' && <button className="plain" disabled={!marked} onClick={() => { strokes.current = []; setMarked(false); paint(); }}>Clear</button>}
      </fieldset>
      <button className="btn" disabled={way === 'Draw' ? !marked : !name.trim()} onClick={use}>Place on page</button>
    </>
  );
}
