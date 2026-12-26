import type { Tool } from '../tools';

const FILLER = new Set(['a', 'an', 'the', 'to', 'my', 'i', 'in', 'into', 'of', 'for', 'on', 'want', 'need', 'how', 'do', 'can', 'please', 'me', 'and', 'or', 'from', 'with', 'online', 'free', 'file']);
const words = (s: string) => s.toLowerCase().replace(/(\d)\s+(kb)\b/g, '$1$2').split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** 0 means no match. Higher is better. The exact phrase wins, so "pdf to jpg" beats "jpg to pdf". */
export function score(tool: Pick<Tool, 'name' | 'hint' | 'asks'>, query: string): number {
  const asked = words(query);
  const wanted = asked.filter((w) => !FILLER.has(w));
  if (!wanted.length) return 0;
  const text = `${tool.name}, ${tool.asks}, ${tool.hint}`;
  const known = words(text);
  let hits = 0;
  for (const w of wanted) {
    const stem = w.length > 4 ? w.replace(/(ing|es|s|e)$/, '') : w;
    if (known.some((k) => k.startsWith(stem))) hits++;
    else if (/^\d+kb$/.test(w) && tool.asks.includes('20kb')) hits++;
  }
  if (!hits) return 0;
  const phrase = ` ${words(text).join(' ')} `.includes(` ${asked.join(' ')}`) ? 5 : 0;
  const named = wanted.some((w) => words(tool.name).some((k) => k.startsWith(w))) ? 0.5 : 0;
  return hits / wanted.length < 0.5 ? 0 : (hits / wanted.length) * 3 + phrase + named;
}
