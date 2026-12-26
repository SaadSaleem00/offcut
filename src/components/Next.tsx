import { useState } from 'react';
import { putFiles } from '../lib/handoff';
import { bySlug } from '../tools';

const GOOD = {
  pdf: ['compress-pdf', 'merge-pdf', 'sign-pdf', 'arrange-pdf', 'number-pages', 'protect-pdf'],
  image: ['compress-image', 'crop-image', 'resize-image', 'image-to-kb', 'image-to-pdf', 'hide-in-photo'],
};

export default function Next({ file, here }: { file: File; here: string }) {
  const [stuck, setStuck] = useState(false);
  const kind = file.type === 'application/pdf' ? 'pdf' : 'image';
  const others = GOOD[kind].filter((s) => s !== here).slice(0, 5).map(bySlug);
  async function go(slug: string) {
    try {
      await putFiles([file]);
      location.href = `/${slug}/`;
    } catch {
      setStuck(true);
    }
  }
  return (
    <div className="next">
      <p role="status">Saved <b>{file.name}</b>. {stuck ? 'This window blocks storage, so open the next tool from the menu.' : 'Keep going with it?'}</p>
      {!stuck && <div>{others.map((t) => <button key={t.slug} className="plain" onClick={() => go(t.slug)}>{t.name}</button>)}</div>}
    </div>
  );
}
