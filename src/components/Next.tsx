import { useState } from 'react';
import { putFiles } from '../lib/handoff';
import { tools } from '../tools';

/** After saving, offers the next job with the same file so nobody has to find it again. */
export default function Next({ file, here }: { file: File; here: string }) {
  const [stuck, setStuck] = useState(false);
  const kind = file.type === 'application/pdf' ? 'pdf' : 'image';
  const others = tools.filter((t) => t.kind === kind && t.slug !== here).slice(0, 5);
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
