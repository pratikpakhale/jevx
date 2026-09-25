const pad = (n: number) => String(n).padStart(2, '0');

/** Local calendar day, e.g. "2026-09-25". */
export function dayKey(date: Date | number = Date.now()): string {
  const d = new Date(date);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local calendar month prefix of dayKey, e.g. "2026-09". */
export function monthKey(date: Date | number = Date.now()): string {
  return dayKey(date).slice(0, 7);
}

export function daysAgo(n: number, from: Date | number = Date.now()): string {
  const d = new Date(from);
  d.setDate(d.getDate() - n);
  return dayKey(d);
}
