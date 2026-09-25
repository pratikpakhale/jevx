import type { DayStats } from './db';

export function tokensToUsd(tokens: number, pricePerMTokUsd: number): number {
  return (tokens / 1_000_000) * pricePerMTokUsd;
}

export function formatUsd(usd: number): string {
  if (usd === 0) return '$0.00';
  if (usd < 0.01) return `$${usd.toFixed(4)}`;
  return `$${usd.toFixed(2)}`;
}

export function percentile(values: number[], q: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))] ?? null;
}

export function sumStats(rows: DayStats[]) {
  return rows.reduce(
    (acc, r) => ({
      judged: acc.judged + r.judged,
      hidden: acc.hidden + r.hidden,
      highlighted: acc.highlighted + r.highlighted,
      calls: acc.calls + r.calls,
      inputTokens: acc.inputTokens + r.inputTokens,
      shownAnyway: acc.shownAnyway + r.shownAnyway,
    }),
    { judged: 0, hidden: 0, highlighted: 0, calls: 0, inputTokens: 0, shownAnyway: 0 },
  );
}
