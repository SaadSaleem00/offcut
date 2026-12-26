import { useEffect, useRef, useState } from 'react';
import Pick from './Pick';
import { useFiles } from './useFiles';
import { ImagePool } from '../lib/image-pool';
import { save, size, stem, whenIdle } from '../lib/files';
import { needsOpening, openImage } from '../lib/open-image';
import { IMAGES, kindOf } from '../tools';
import type { Format, ImageReply } from '../workers/image.worker';

type Item = { id: number; file: File; url: string; busy: boolean; out?: Blob; name: string; kept?: boolean; error?: string };
type Settings = { quality: number; format: Format | 'same' };

const EXT: Record<Format, string> = { jpeg: 'jpg', webp: 'webp', png: 'png' };
let nextId = 0;

export default function Compress({ convert = false }: { convert?: boolean }) {
  const [items, setItems] = useState<Item[]>([]);
  const [settings, setSettings] = useState<Settings>(convert ? { quality: 90, format: 'jpeg' } : { quality: 75, format: 'same' });
  const [problem, setProblem] = useState('');
  const pool = useRef<ImagePool>(null);
  const round = useRef(0);
  const opened = useRef(new Map<number, File>());
  const live = useRef(items);
  live.current = items;
  const now = useRef(settings);
  now.current = settings;
  const getPool = () => (pool.current ??= new ImagePool());

  useEffect(() => whenIdle(() => { getPool().warm(); void import('fflate').catch(() => {}); }), []);

  async function start(item: Pending) {
    const mine = round.current;
    let file = opened.current.get(item.id) ?? item.file;
    if (needsOpening(file)) {
      try {
        const pages = await openImage(getPool(), file);
        file = pages[0];
        if (pages.length > 1) setProblem(`${item.file.name} has ${pages.length} pages. Only the first is used here. Images to PDF keeps them all.`);
      } catch (e) { if (mine === round.current) finish(item.id, { error: (e as Error).message }); return; }
      opened.current.set(item.id, file);
      const url = URL.createObjectURL(file);
      setItems((all) => all.map((it) => (it.id === item.id ? { ...it, url } : it)));
      if (mine !== round.current) return;
    }
    getPool().run({ file, ...now.current }, (reply) => {
      if (mine === round.current) finish(item.id, reply);
    });
  }

  function finish(id: number, reply: ImageReply) {
    setItems((all) => all.map((it) => {
      if (it.id !== id) return it;
      if (!reply.blob || !reply.format) return { ...it, busy: false, out: undefined, error: reply.error };
      const sameKind = reply.blob.type === it.file.type;
      const kept = !convert && sameKind && reply.blob.size >= it.file.size;
      return {
        ...it, busy: false, error: undefined, kept,
        out: kept ? it.file : reply.blob,
        name: kept ? it.file.name : `${stem(it.file.name)}${convert ? '' : '-small'}.${EXT[reply.format]}`,
      };
    }));
  }

  function add(files: File[]) {
    const good = files.filter((f) => kindOf(f) === 'image');
    setProblem(good.length < files.length ? 'Some files were skipped. This tool opens JPG, PNG, HEIC, WebP, AVIF, GIF, BMP and TIFF.' : '');
    const fresh = good.map((file): Item => ({ id: nextId++, file, url: needsOpening(file) ? '' : URL.createObjectURL(file), busy: true, name: file.name }));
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
    opened.current.delete(item.id);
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
          <p>Add as many as you like. JPG, PNG, HEIC, WebP, AVIF, GIF, BMP and TIFF all work.</p>
          <Pick accept={IMAGES} multiple onFiles={add}>Choose images</Pick>
        </div>
      </>
    );
  }

  const done = items.filter((it) => it.out && !it.busy);
  const before = done.reduce((n, it) => n + it.file.size, 0);
  const after = done.reduce((n, it) => n + it.out!.size, 0);
  const busy = items.some((it) => it.busy);
  const grew = !busy && done.some((it) => it.name.endsWith('.png') && it.out!.size > it.file.size);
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
              {!convert && <option value="same">Same type</option>}
              <option value="jpeg">JPG</option>
              <option value="webp">WebP</option>
              <option value="png">PNG</option>
            </select>
          </label>
          <div className="end">
            <Pick className="plain" accept={IMAGES} multiple onFiles={add}>Add images</Pick>
            {items.length > 1 && <button className="btn" disabled={busy || !done.length} onClick={saveAll}>Save all</button>}
          </div>
          {convert ? null : grew ? <p className="note" role="status">PNG makes photos bigger, not smaller. <button className="plain" onClick={() => change({ ...settings, format: 'webp' })}>Save as WebP instead</button></p>
            : lossless && <p className="note">PNG keeps every pixel, so it shrinks less. For photos, save as WebP.</p>}
        </div>
        <ul className="cuts">
          {items.map((it) => {
            const share = it.out ? it.out.size / it.file.size : 1;
            const percent = Math.round((1 - share) * 100);
            return (
              <li key={it.id} aria-busy={it.busy}>
                <img src={it.url || undefined} alt="" decoding="async" />
                <div>
                  <p className="line">
                    <span className="name">{it.file.name}</span>
                    {it.error ? <span className="err">{it.error}</span>
                      : it.busy ? <span>Working on {size(it.file.size)}{it.file.size > 8e6 && '. Big photos take a few seconds.'}</span>
                      : it.kept ? <span>Already as small as it gets, {size(it.file.size)}</span>
                      : convert ? <span><b>{it.name}</b>, {size(it.out!.size)}</span>
                      : <span>{size(it.file.size)} to <b>{size(it.out!.size)}</b>, {percent >= 0 ? `${percent}% smaller` : `${-percent}% bigger`}</span>}
                  </p>
                  {!convert && <div className="cut" aria-hidden="true"><i style={{ width: `${Math.min(100, share * 100)}%` }} /></div>}
                </div>
                <div className="acts">
                  <button className="plain" disabled={it.busy || !it.out} onClick={() => save(it.out!, it.name)} aria-label={`Save ${it.name}`}>Save</button>
                  <button className="plain" onClick={() => remove(it)} aria-label={`Remove ${it.file.name}`}>Remove</button>
                </div>
              </li>
            );
          })}
        </ul>
        {!convert && done.length > 1 && !busy && (
          <p className="bar" role="status" style={{ borderTop: '1px solid var(--paper-line)' }}>
            <span>All together: {size(before)} to <b>{size(after)}</b></span>
          </p>
        )}
      </div>
    </div>
  );
}

type Pending = { id: number; file: File };
