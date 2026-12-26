import { useRef } from 'react';
import type { Rect } from '../workers/pdf-more';

const CORNERS = ['nw', 'ne', 'sw', 'se'] as const;
type Corner = (typeof CORNERS)[number];
const MIN = 0.02;
const hold = (v: number, max: number) => Math.min(Math.max(0, v), Math.max(0, max));

// ratio is width over height, as shares of the picture
export function fitRect(r: Rect, ratio?: number): Rect {
  let { w, h } = r;
  if (ratio) { if (w / h > ratio) w = h * ratio; else h = w / ratio; }
  w = Math.min(1, w); h = Math.min(1, h);
  return { x: hold(r.x + (r.w - w) / 2, 1 - w), y: hold(r.y + (r.h - h) / 2, 1 - h), w, h };
}

function pull(r: Rect, corner: Corner, px: number, py: number, ratio?: number): Rect {
  const west = corner.endsWith('w'), north = corner.startsWith('n');
  const ax = west ? r.x + r.w : r.x, ay = north ? r.y + r.h : r.y;
  const maxW = west ? ax : 1 - ax, maxH = north ? ay : 1 - ay;
  let w = Math.min(Math.max(MIN, west ? ax - px : px - ax), maxW), h = Math.min(Math.max(MIN, north ? ay - py : py - ay), maxH);
  if (ratio) {
    w = Math.max(w, h * ratio); h = w / ratio;
    const k = Math.min(1, maxW / w, maxH / h);
    w *= k; h *= k;
  }
  return { x: west ? ax - w : ax, y: north ? ay - h : ay, w, h };
}

type Props = { rect: Rect; ratio?: number; label: string; className?: string; active?: boolean; onChange: (r: Rect) => void; onPick?: () => void; onRemove?: () => void };
export default function Frame({ rect, ratio, label, className = '', active = true, onChange, onPick, onRemove }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ corner?: Corner; x: number; y: number; from: Rect; area: DOMRect; offX: number; offY: number } | null>(null);
  function down(e: React.PointerEvent, corner?: Corner) {
    if (e.button > 0) return;
    e.stopPropagation();
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    const area = box.current!.parentElement!.getBoundingClientRect();
    const cornerX = area.left + (rect.x + (corner?.endsWith('e') ? rect.w : 0)) * area.width, cornerY = area.top + (rect.y + (corner?.startsWith('s') ? rect.h : 0)) * area.height;
    drag.current = { corner, x: e.clientX, y: e.clientY, from: rect, area, offX: e.clientX - cornerX, offY: e.clientY - cornerY };
    onPick?.();
  }
  function moved(e: React.PointerEvent) {
    const d = drag.current;
    if (!d) return;
    e.stopPropagation();
    if (d.corner) onChange(pull(d.from, d.corner, (e.clientX - d.offX - d.area.left) / d.area.width, (e.clientY - d.offY - d.area.top) / d.area.height, ratio));
    else onChange({ ...d.from, x: hold(d.from.x + (e.clientX - d.x) / d.area.width, 1 - d.from.w), y: hold(d.from.y + (e.clientY - d.y) / d.area.height, 1 - d.from.h) });
  }
  const up = () => { drag.current = null; };
  function keys(e: React.KeyboardEvent) {
    if (e.target !== e.currentTarget) return;
    const dx = { ArrowLeft: -0.01, ArrowRight: 0.01 }[e.key] ?? 0, dy = { ArrowUp: -0.01, ArrowDown: 0.01 }[e.key] ?? 0;
    if (dx || dy) {
      e.preventDefault();
      if (e.shiftKey) onChange(pull(rect, 'se', rect.x + rect.w + (ratio && dy ? dy * ratio : dx), rect.y + rect.h + (ratio && dx ? dx / ratio : dy), ratio));
      else onChange({ ...rect, x: hold(rect.x + dx, 1 - rect.w), y: hold(rect.y + dy, 1 - rect.h) });
    }
    if (onRemove && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); onRemove(); }
  }
  const pct = (n: number) => `${n * 100}%`;
  return (
    <div ref={box} className={`frame ${className}`} data-active={active} tabIndex={0} role="group" aria-label={`${label}. Arrow keys move it, Shift and arrow keys resize it${onRemove ? ', Delete removes it' : ''}.`}
      style={{ left: pct(rect.x), top: pct(rect.y), width: pct(rect.w), height: pct(rect.h) }}
      onPointerDown={(e) => down(e)} onPointerMove={moved} onPointerUp={up} onPointerCancel={up} onFocus={onPick} onKeyDown={keys}>
      {active && CORNERS.map((c) => <span key={c} className={`corner ${c}`} onPointerDown={(e) => down(e, c)} onPointerMove={moved} onPointerUp={up} onPointerCancel={up} />)}
    </div>
  );
}

export function Boxes({ boxes, className, onChange, chosen, setChosen, children }: { boxes: Rect[]; className: string; onChange: (b: Rect[]) => void; chosen: number; setChosen: (n: number) => void; children: React.ReactNode }) {
  const start = useRef<{ x: number; y: number; n: number } | null>(null);
  const at = (e: React.PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); return { x: hold((e.clientX - r.left) / r.width, 1), y: hold((e.clientY - r.top) / r.height, 1) }; };
  return (
    <div className="draw"
      onPointerDown={(e) => { if (e.button > 0) return; e.currentTarget.setPointerCapture(e.pointerId); start.current = { ...at(e), n: boxes.length }; setChosen(-1); }}
      onPointerMove={(e) => {
        const s = start.current;
        if (!s) return;
        const p = at(e), r = { x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) };
        if (r.w < 0.008 || r.h < 0.005) return;
        onChange([...boxes.slice(0, s.n), r]);
        setChosen(s.n);
      }}
      onPointerUp={() => { start.current = null; }} onPointerCancel={() => { start.current = null; }}>
      {children}
      {boxes.map((b, i) => <Frame key={i} rect={b} label={`Box ${i + 1}`} className={className} active={chosen === i} onPick={() => setChosen(i)}
        onChange={(r) => onChange(boxes.map((o, j) => (j === i ? r : o)))} onRemove={() => { onChange(boxes.filter((_, j) => j !== i)); setChosen(-1); }} />)}
    </div>
  );
}
