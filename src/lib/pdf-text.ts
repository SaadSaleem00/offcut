import type { PDFDocumentProxy } from 'pdfjs-dist';

type Piece = { str: string; transform: number[]; width: number; height: number; hasEOL: boolean };

const RTL = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;
const WORD = /[\p{L}\p{N}]/u;

// PDFs often store Urdu and Arabic letter by letter, from the left
function rightToLeft(line: Piece[]): string {
  const rtl = line.reduce((n, p) => n + (RTL.test(p.str) ? p.str.length : /\p{L}/u.test(p.str) ? -p.str.length : 0), 0) >= 0;
  const x = (p: Piece) => p.transform[4], sorted = [...line].sort((a, b) => (rtl ? x(b) - x(a) : x(a) - x(b)));
  const out: Piece[] = [];
  for (let i = 0; i < sorted.length;) {
    const other = (p: Piece) => WORD.test(p.str) && RTL.test(p.str) !== rtl;
    if (!other(sorted[i])) { out.push(sorted[i++]); continue; }
    let end = i + 1;
    for (let j = end; j < sorted.length && (other(sorted[j]) || !WORD.test(sorted[j].str)); j++) if (other(sorted[j])) end = j + 1;
    out.push(...sorted.slice(i, end).reverse());
    i = end;
  }
  let text = '';
  out.forEach((p, i) => {
    const last = out[i - 1];
    if (last) {
      const gap = Math.max(x(p), x(last)) - (x(p) < x(last) ? x(p) + p.width : x(last) + last.width);
      if (gap > Math.max(p.height, last.height) * 0.18 && !text.endsWith(' ') && !p.str.startsWith(' ')) text += ' ';
    }
    text += p.str;
  });
  return text.replace(/[\ufb50-\ufdff\ufe70-\ufefc]+/g, (s) => s.normalize('NFKC'));
}

function tidyLines(items: Piece[]): Piece[] {
  const out: Piece[] = [];
  for (let i = 0; i < items.length;) {
    let end = i + 1;
    const y = items[i].transform[5], size = Math.max(items[i].height, 6);
    while (end < items.length && !items[end - 1].hasEOL && Math.abs(items[end].transform[5] - y) < size * 0.4) end++;
    const line = items.slice(i, end);
    if (line.some((p) => RTL.test(p.str)) && line.every((p) => Math.abs(p.transform[1]) < 0.01)) out.push({ ...line[0], str: rightToLeft(line.filter((p) => p.str)), hasEOL: line.at(-1)!.hasEOL });
    else out.push(...line);
    i = end;
  }
  return out;
}

export async function readText(pdf: PDFDocumentProxy, onPage: (n: number) => boolean): Promise<string | null> {
  const pages: string[] = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    if (!onPage(n)) return null;
    const page = await pdf.getPage(n);
    const { items } = await page.getTextContent();
    let out = '', last: Piece | null = null;
    for (const item of tidyLines((items as Piece[]).filter((p) => typeof p.str === 'string'))) {
      if (last && item.str) {
        const size = Math.max(last.height, item.height, 1), drop = Math.abs(item.transform[5] - last.transform[5]);
        if (Math.abs(item.transform[1]) < 0.01 && drop > size * 0.5 && !out.endsWith('\n')) out += '\n';
        if (drop > size * 1.9 && out.endsWith('\n') && !out.endsWith('\n\n')) out += '\n';
      }
      out += item.str;
      if (item.hasEOL && !out.endsWith('\n')) out += '\n';
      if (item.str.trim()) last = item;
    }
    pages.push(out.replace(/[ \t]+\n/g, '\n').trim());
    page.cleanup();
  }
  return pages.filter(Boolean).join('\n\n');
}
