import type { ImagePool } from './image-pool';
import { stem } from './files';

/** Browsers cannot show these by themselves, so they are turned into a JPG or PNG first. */
export const needsOpening = (file: File) => /^image\/(hei[cf]|tiff)/.test(file.type) || /\.(hei[cf]|tiff?)$/i.test(file.name);

export async function openImage(pool: ImagePool, file: File): Promise<File[]> {
  if (!needsOpening(file)) return [file];
  const reply = await new Promise<{ pages?: Blob[]; error?: string }>((done) => pool.run({ file, format: 'same', quality: 95, open: true }, done));
  if (!reply.pages) throw new Error(reply.error);
  return reply.pages.map((page, i) => new File([page], `${stem(file.name)}${reply.pages!.length > 1 ? `-${i + 1}` : ''}.${page.type === 'image/png' ? 'png' : 'jpg'}`, { type: page.type }));
}
