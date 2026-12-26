export function count(text: string) {
  const words = [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text)];
  // keep don't as one word
  const joined = text.trim() ? text.trim().split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length : 0;
  const unspaced = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}]/u.test(text);
  const total = unspaced ? words.filter((w) => w.isWordLike).length : joined;
  const letters = [...new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)];
  return {
    words: total,
    characters: letters.length,
    noSpaces: letters.filter((l) => l.segment.trim()).length,
    sentences: [...new Intl.Segmenter(undefined, { granularity: 'sentence' }).segment(text)].filter((s) => /[\p{L}\p{N}]/u.test(s.segment)).length,
    paragraphs: text.split(/\n\s*\n/).filter((p) => p.trim()).length,
    seconds: Math.round((total / 230) * 60),
  };
}

const SMALL = /^(a|an|and|as|at|but|by|for|in|of|on|or|the|to|up|via|with)$/i;
const lines = (t: string) => t.split(/\r?\n/);
const capital = (w: string) => w.replace(/\p{L}/u, (c) => c.toUpperCase());

export const fixes: Record<string, (t: string) => string> = {
  'UPPER CASE': (t) => t.toUpperCase(),
  'lower case': (t) => t.toLowerCase(),
  'Title Case': (t) => lines(t.toLowerCase()).map((l) => { let n = 0; return l.replace(/\S+/g, (w) => (n++ && SMALL.test(w) ? w : capital(w))); }).join('\n'),
  'Sentence case': (t) => t.toLowerCase().replace(/(^|[.!?۔]\s+|\n\s*)(\p{L})/gu, (_, a, b) => a + b.toUpperCase()).replace(/\bi\b(?=['’\s]|$)/g, 'I'),
  'Remove extra spaces': (t) => lines(t).map((l) => l.replace(/[ \t\u00a0]+/g, ' ').trim()).join('\n').replace(/\n{3,}/g, '\n\n').trim(),
  'Join broken lines': (t) => t.split(/\r?\n\s*\r?\n/).map((p) => p.replace(/\s*\r?\n\s*/g, ' ').trim()).join('\n\n'),
  'Remove duplicate lines': (t) => { const seen = new Set<string>(); return lines(t).filter((l) => !l.trim() || (!seen.has(l) && seen.add(l))).join('\n'); },
  'Sort lines A to Z': (t) => lines(t).filter((l) => l.trim()).sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })).join('\n'),
};

// dir="auto" freezes Chrome on very long text
export const direction = (s: string) => (/^[^\p{L}]*[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/u.test(s.slice(0, 2000)) ? 'rtl' : 'ltr');
