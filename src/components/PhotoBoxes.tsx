import { useEffect, useRef, useState } from 'react';
import Frame, { Boxes, fitRect } from './Frame';
import Next from './Next';
import Pick from './Pick';
import { useFiles } from './useFiles';
import { ImagePool } from '../lib/image-pool';
import { openImage } from '../lib/open-image';
import { save, stem } from '../lib/files';
import { IMAGES, kindOf } from '../tools';
import type { Rect } from '../workers/pdf-more';

type Photo = { file: File; bitmap: ImageBitmap };
function usePhoto() {
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [problem, setProblem] = useState('');
  const [opening, setOpening] = useState(false);
  const [saved, setSaved] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const turn = useRef(0), pool = useRef<ImagePool>(null);
  async function add(files: File[]) {
    if (!files.length) return;
    const picked = files.find((f) => kindOf(f) === 'image');
    if (!picked) { setProblem('Choose an image, such as a JPG, PNG or HEIC photo.'); return; }
    const mine = ++turn.current;
    setOpening(true);
    setProblem(files.length > 1 ? `One photo at a time, starting with ${picked.name}.` : '');
    try {
      const [plain] = await openImage((pool.current ??= new ImagePool()), picked);
      const bitmap = await createImageBitmap(plain);
      if (mine !== turn.current) { bitmap.close(); return; }
      setSaved(null);
      setPhoto({ file: plain, bitmap });
    } catch (e) { if (mine === turn.current) setProblem(/HEIC|TIFF/.test((e as Error).message) ? (e as Error).message : 'This browser could not open that image.'); }
    if (mine === turn.current) setOpening(false);
  }
  useFiles(add);
  async function keep(canvas: HTMLCanvasElement, tail: string) {
    setBusy(true);
    const png = /png|webp|gif/.test(photo!.file.type);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, png ? 'image/png' : 'image/jpeg', 0.93));
    canvas.width = canvas.height = 0;
    setBusy(false);
    if (!blob) { setProblem('This photo is too big for this device. Make it smaller with Resize or convert first.'); return; }
    const name = `${stem(photo!.file.name)}-${tail}.${png ? 'png' : 'jpg'}`;
    save(blob, name);
    setSaved(new File([blob], name, { type: blob.type }));
  }
  return { photo, add, opening, problem, saved, setSaved, busy, keep };
}

function paint(canvas: HTMLCanvasElement, bitmap: ImageBitmap, turn: number, flip: boolean, longest: number) {
  const side = turn % 2 === 1, w = side ? bitmap.height : bitmap.width, h = side ? bitmap.width : bitmap.height;
  const k = Math.min(1, longest / Math.max(w, h));
  canvas.width = Math.max(1, Math.round(w * k)); canvas.height = Math.max(1, Math.round(h * k));
  const c = canvas.getContext('2d')!;
  c.imageSmoothingQuality = 'high';
  c.translate(canvas.width / 2, canvas.height / 2);
  if (flip) c.scale(-1, 1);
  c.rotate((turn * Math.PI) / 2);
  c.drawImage(bitmap, (-bitmap.width * k) / 2, (-bitmap.height * k) / 2, bitmap.width * k, bitmap.height * k);
}

function EmptyPhoto({ note, opening, problem, add }: { note: string; opening: boolean; problem: string; add: (f: File[]) => void }) {
  return (
    <>
      {problem && <p className="problem" role="alert">{problem}</p>}
      <div className="empty"><strong>{opening ? 'Opening your photo' : 'Drop your photo here'}</strong><p>{note}</p>
        <Pick accept={IMAGES} onFiles={add}>Choose a photo</Pick></div>
    </>
  );
}

const SHAPES: [string, number | undefined][] = [['Free', undefined], ['Square', 1], ['4:5', 4 / 5], ['16:9', 16 / 9], ['Passport', 35 / 45], ['US visa', 1]];
export function CropImage() {
  const { photo, add, opening, problem, saved, setSaved, busy, keep } = usePhoto();
  const [turn, setTurn] = useState(0);
  const [flip, setFlip] = useState(false);
  const [shape, setShape] = useState('Free');
  const [rect, setRect] = useState<Rect>({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 });
  const canvas = useRef<HTMLCanvasElement>(null);
  const side = turn % 2 === 1;
  const W = photo ? (side ? photo.bitmap.height : photo.bitmap.width) : 1, H = photo ? (side ? photo.bitmap.width : photo.bitmap.height) : 1;
  const wanted = SHAPES.find(([n]) => n === shape)![1], ratio = wanted && (wanted * H) / W;
  useEffect(() => { setTurn(0); setFlip(false); }, [photo]);
  useEffect(() => { if (photo && canvas.current) paint(canvas.current, photo.bitmap, turn, flip, 1600); }, [photo, turn, flip]);
  useEffect(() => { setRect(fitRect({ x: 0.05, y: 0.05, w: 0.9, h: 0.9 }, ratio)); }, [photo, side, shape]);
  useEffect(() => setSaved(null), [rect, turn, flip]);
  if (!photo) return <EmptyPhoto note="Then drag the frame. You can turn and flip it too." {...{ opening, problem, add }} />;
  const w = Math.max(1, Math.round(rect.w * W)), h = Math.max(1, Math.round(rect.h * H));
  function finish() {
    const out = document.createElement('canvas'), k = Math.min(1, Math.sqrt(4e7 / (w * h)));
    out.width = Math.max(1, Math.round(w * k)); out.height = Math.max(1, Math.round(h * k));
    const c = out.getContext('2d')!, { bitmap } = photo!;
    c.imageSmoothingQuality = 'high';
    c.scale(out.width / w, out.height / h);
    c.translate(W / 2 - Math.round(rect.x * W), H / 2 - Math.round(rect.y * H));
    if (flip) c.scale(-1, 1);
    c.rotate((turn * Math.PI) / 2);
    c.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
    void keep(out, 'cropped');
  }
  return (
    <div className="bench signing">
      <div className="sheet panel">
        {problem && <p role="alert" className="bad">{problem}</p>}
        <div className="chips" role="group" aria-label="Shape">{SHAPES.map(([n]) => <button key={n} aria-pressed={shape === n} onClick={() => setShape(n)}>{n}</button>)}</div>
        <div className="pair wrap">
          <button className="plain" onClick={() => setTurn((t) => (t + (flip ? 3 : 1)) % 4)}>Turn right</button>
          <button className="plain" onClick={() => setTurn((t) => (t + (flip ? 1 : 3)) % 4)}>Turn left</button>
          <button className="plain" onClick={() => setFlip((f) => !f)}>Flip</button>
        </div>
        <p role="status">{w} × {h} pixels</p>
        <button className="btn" disabled={busy} onClick={finish}>{busy ? 'Saving' : 'Save photo'}</button>
        <Pick className="plain" accept={IMAGES} onFiles={add}>{opening ? 'Opening' : 'Choose another photo'}</Pick>
      </div>
      <div className="pages">
        {saved && <Next file={saved} here="crop-image" />}
        <div className="single" style={{ '--shape': W / H } as React.CSSProperties}><div className="leaf"><canvas ref={canvas} role="img" aria-label="Your photo" style={{ height: 'auto' }} /><Frame rect={rect} ratio={ratio} label="Crop frame" className="keep" onChange={setRect} /></div></div>
      </div>
    </div>
  );
}

function cover(c: CanvasRenderingContext2D, boxes: Rect[], blur: boolean) {
  const { width, height } = c.canvas;
  for (const b of boxes) {
    const x = Math.floor(b.x * width), y = Math.floor(b.y * height), w = Math.max(1, Math.ceil((b.x + b.w) * width) - x), h = Math.max(1, Math.ceil((b.y + b.h) * height) - y);
    if (!blur) { c.fillStyle = '#000'; c.fillRect(x, y, w, h); continue; }
    const cell = Math.max(1, Math.min(w, h) / 5), tw = Math.max(1, Math.round(w / cell)), th = Math.max(1, Math.round(h / cell));
    const tiny = document.createElement('canvas');
    tiny.width = tw; tiny.height = th;
    const t = tiny.getContext('2d')!;
    t.imageSmoothingQuality = 'high';
    t.drawImage(c.canvas, x, y, w, h, 0, 0, tw, th);
    c.imageSmoothingEnabled = false;
    c.drawImage(tiny, 0, 0, tw, th, x, y, w, h);
    c.imageSmoothingEnabled = true;
  }
}
export function HidePhoto() {
  const { photo, add, opening, problem, saved, setSaved, busy, keep } = usePhoto();
  const [boxes, setBoxes] = useState<Rect[]>([]);
  const [chosen, setChosen] = useState(-1);
  const [blur, setBlur] = useState(true);
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => { setBoxes([]); setChosen(-1); }, [photo]);
  useEffect(() => { setSaved(null); if (photo && canvas.current) { paint(canvas.current, photo.bitmap, 0, false, 1400); const c = canvas.current.getContext('2d')!; c.setTransform(1, 0, 0, 1, 0, 0); cover(c, boxes, blur); } }, [photo, boxes, blur]);
  if (!photo) return <EmptyPhoto note="Then draw boxes over faces, number plates or anything private." {...{ opening, problem, add }} />;
  const { width, height } = photo.bitmap;
  function finish() {
    const out = document.createElement('canvas');
    paint(out, photo!.bitmap, 0, false, Math.max(width, height) * Math.min(1, Math.sqrt(4e7 / (width * height))));
    const c = out.getContext('2d')!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    cover(c, boxes, blur);
    void keep(out, 'hidden');
  }
  return (
    <div className="bench signing">
      <div className="sheet panel">
        {problem && <p role="alert" className="bad">{problem}</p>}
        <fieldset><legend className="sr">Cover with</legend>
          <label><input type="radio" name="cover" checked={blur} onChange={() => setBlur(true)} />Blocks</label>
          <label><input type="radio" name="cover" checked={!blur} onChange={() => setBlur(false)} />Solid black</label></fieldset>
        <p role="status">{boxes.length ? `${boxes.length} ${boxes.length === 1 ? 'box' : 'boxes'}` : 'Drag on the photo to draw a box.'}</p>
        <div className="pair wrap">
          <button className="plain" onClick={() => { setBoxes((b) => [...b, { x: 0.35, y: 0.35, w: 0.3, h: 0.3 }]); setChosen(boxes.length); }}>Add a box</button>
          <button className="plain" disabled={!boxes[chosen]} onClick={() => { setBoxes((b) => b.filter((_, i) => i !== chosen)); setChosen(-1); }}>Remove box</button>
        </div>
        <button className="btn" disabled={busy || !boxes.length} onClick={finish}>{busy ? 'Saving' : 'Save photo'}</button>
        <Pick className="plain" accept={IMAGES} onFiles={add}>{opening ? 'Opening' : 'Choose another photo'}</Pick>
        <p className="note">For writing and numbers, solid black is safest. The saved copy also drops the hidden location a phone adds.</p>
      </div>
      <div className="pages">
        {saved && <Next file={saved} here="hide-in-photo" />}
        <div className="single" style={{ '--shape': width / height } as React.CSSProperties}><Boxes boxes={boxes} className="veil" onChange={setBoxes} chosen={chosen} setChosen={setChosen}><div className="leaf"><canvas ref={canvas} role="img" aria-label="Your photo" style={{ height: 'auto' }} /></div></Boxes></div>
      </div>
    </div>
  );
}
