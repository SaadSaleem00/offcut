import { useEffect, useRef, useState } from 'react';
import Pick from './Pick';
import { useFiles } from './useFiles';
import { ImagePool } from '../lib/image-pool';
import { save, size, stem, whenIdle } from '../lib/files';
import { kindOf } from '../tools';
import type { Format, ImageReply } from '../workers/image.worker';

type Item = { id: number; file: File; url: string; busy: boolean; out?: Blob; name: string; kept?: boolean; error?: string };
type Settings = { quality: number; format: Format | 'same' };

const ACCEPT = 'image/jpeg,image/png,image/webp,image/avif,image/bmp';
const EXT: Record<Format, string> = { jpeg: 'jpg', webp: 'webp', png: 'png' };
let nextId = 0;

export default function Compress() {
  const [items, setItems] = useState<Item[]>([]);
  const [settings, setSettings] = useState<Settings>({ quality: 75, format: 'same' });
  const [problem, setProblem] = useState('');
  const pool = useRef<ImagePool>(null);
  const round = useRef(0);
  const live = useRef(items);
  live.current = items;
  const now = useRef(settings);
  now.current = settings;
  const getPool = () => (pool.current ??= new ImagePool());

  useEffect(() => whenIdle(() => { getPool().warm(); void import('fflate').catch(() => {}); }), []);

  function start(item: Pending) {
    const mine = round.current;
    getPool().run({ file: item.file, ...now.current }, (reply) => {
      if (mine === round.current) finish(item.id, reply);
    });
  }

  function finish(id: number, reply: ImageReply) {
    setItems((all) => all.map((it) => {
      if (it.id !== id) return it;
      if (!reply.blob || !reply.format) return { ...it, busy: false, out: undefined, error: reply.error };
      const sameKind = reply.blob.type === it.file.type;
      const kept = sameKind && reply.blob.size >= it.file.size; // never hand back a bigger file
      return {
        ...it, busy: false, error: undefined, kept,
        out: kept ? it.file : reply.blob,
        name: kept ? it.file.name : `${stem(it.file.name)}-small.${EXT[reply.format]}`,
      };
    }));
  }

  function add(files: File[]) {
    const good = files.filter((f) => kindOf(f) === 'image');
    setProblem(good.length < files.length ? 'Some files were skipped. This tool opens JPG, PNG, WebP, AVIF and BMP.' : '');
    const fresh = good.map((file): Item => ({ id: nextId++, file, url: URL.createObjectURL(file), busy: true, name: file.name }));
    setItems((all) => [...all, ...fresh]);
    fresh.forEach(start);
  }
  useFiles(add);

  function change(next: Settings) {
    setSettings(next);
    now.current = next;
  }
  const first = useRef(true);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    const wait = setTimeout(() => {
      round.current++;
      getPool().clear();
      setItems((all) => all.map((it) => ({ ...it, busy: true })));
      live.current.forEach(start);
    }, 180);
    return () => clearTimeout(wait);
  }, [settings]);

  function remove(item: Item) {
    URL.revokeObjectURL(item.url);
    setItems((all) => all.filter((it) => it.id !== item.id));
  }

  async function saveAll() {
    const done = items.filter((it) => it.out);
    const { zip } = await import('fflate');
    const used = new Set<string>();
    const entries: Record<string, [Uint8Array, { level: 0 }]> = {};
    for (const it of done) {
      let name = it.name;
      for (let n = 2; used.has(name); n++) name = `${stem(it.name)}-${n}${it.name.slice(stem(it.name).length)}`;
      used.add(name);
      entries[name] = [new Uint8Array(await it.out!.arrayBuffer()), { level: 0 }];
    }
    zip(entries, (err, bytes) => {
      if (err) setProblem('The zip could not be made. Save the images one by one.');
      else save(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/zip' }), 'offcut-images.zip');
    });
  }

  if (!items.length) {
    return (
      <>
        {problem && <p className="problem" role="alert">{problem}</p>}
        <div className="empty">
          <strong>Drop images here</strong>
          <p>Add as many as you like. JPG, PNG, WebP, AVIF and BMP all work.</p>
          <Pick accept={ACCEPT} multiple onFiles={add}>Choose images</Pick>
        </div>
      </>
    );
  }

  const done = items.filter((it) => it.out && !it.busy);
  const before = done.reduce((n, it) => n + it.file.size, 0);
  const after = done.reduce((n, it) => n + it.out!.size, 0);
  const busy = items.some((it) => it.busy);
  const lossless = settings.format === 'png' || (settings.format === 'same' && items.every((it) => it.file.type === 'image/png'));

  return (
    <div className="bench">
      {problem && <p className="problem" role="alert">{problem}</p>}
      <div className="sheet">
        <div className="bar">
          <label className="field">Quality
            <input type="range" min={20} max={95} step={5} value={settings.quality} disabled={lossless}
              onChange={(e) => change({ ...settings, quality: +e.target.value })} />
            <output>{lossless ? 'Full' : settings.quality}</output>
          </label>
          <label className="field">Save as
            <select value={settings.format} onChange={(e) => change({ ...settings, format: e.target.value as Settings['format'] })}>
              <option value="same">Same type</option>
              <option value="webp">WebP</option>
              <option value="jpeg">JPG</option>
              <option value="png">PNG</option>
            </select>
          </label>
          <div className="end">
            <Pick className="plain" accept={ACCEPT} multiple onFiles={add}>Add images</Pick>
            {items.length > 1 && <button className="btn" disabled={busy || !done.length} onClick={saveAll}>Save all</button>}
          </div>
          {lossless && <p className="note">PNG keeps every pixel, so it shrinks less. For photos, save as WebP.</p>}
        </div>
        <ul className="cuts">
          {items.map((it) => {
            const share = it.out ? it.out.size / it.file.size : 1;
            const percent = Math.round((1 - share) * 100);
            return (
              <li key={it.id} aria-busy={it.busy}>
                <img src={it.url} alt="" decoding="async" />
                <div>
                  <p className="line">
                    <span className="name">{it.file.name}</span>
                    {it.error ? <span className="err">{it.error}</span>
                      : it.busy ? <span>Working on {size(it.file.size)}</span>
                      : it.kept ? <span>Already as small as it gets, {size(it.file.size)}</span>
                      : <span>{size(it.file.size)} to <b>{size(it.out!.size)}</b>, {percent >= 0 ? `${percent}% smaller` : `${-percent}% bigger`}</span>}
                  </p>
                  <div className="cut" aria-hidden="true"><i style={{ width: `${Math.min(100, share * 100)}%` }} /></div>
                </div>
                <div className="acts">
                  <button className="plain" disabled={it.busy || !it.out} onClick={() => save(it.out!, it.name)} aria-label={`Save ${it.name}`}>Save</button>
                  <button className="plain" onClick={() => remove(it)} aria-label={`Remove ${it.file.name}`}>Remove</button>
                </div>
              </li>
            );
          })}
        </ul>
        {done.length > 1 && !busy && (
          <p className="bar" role="status" style={{ borderTop: '1px solid var(--paper-line)' }}>
            <span>All together: {size(before)} to <b>{size(after)}</b></span>
          </p>
        )}
      </div>
    </div>
  );
}

type Pending = { id: number; file: File };
