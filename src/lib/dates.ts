export type Day = { y: number; m: number; d: number };
export const utc = ({ y, m, d }: Day) => { const t = new Date(0); t.setUTCFullYear(y, m - 1, d); return t.getTime(); };
const monthDays = (y: number, m: number) => new Date(Date.UTC(2000 + (((y % 400) + 400) % 400), m, 0)).getUTCDate();
export const read = (s: string): Day | null => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s); return m ? { y: +m[1], m: +m[2], d: +m[3] } : null; };
export const today = (): Day => { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth() + 1, d: n.getDate() }; };
export const daysBetween = (a: Day, b: Day) => Math.round((utc(b) - utc(a)) / 864e5);

/** Whole years, months and days from a to b, counted the way people do it on a calendar. */
export function span(a: Day, b: Day) {
  let months = (b.y - a.y) * 12 + b.m - a.m;
  if (b.d < Math.min(a.d, monthDays(b.y, b.m))) months--;
  const y = a.y + Math.floor((a.m - 1 + months) / 12), m = ((a.m - 1 + months) % 12) + 1;
  const from = { y, m, d: Math.min(a.d, monthDays(y, m)) };
  return { years: Math.floor(months / 12), months: months % 12, days: daysBetween(from, b) };
}

/** Someone born on 29 February celebrates on 28 February in ordinary years. */
export function nextBirthday(born: Day, now: Day): Day {
  const on = (y: number) => ({ y, m: born.m, d: Math.min(born.d, monthDays(y, born.m)) });
  return daysBetween(now, on(now.y)) >= 0 ? on(now.y) : on(now.y + 1);
}
