import { useLiveQuery } from 'dexie-react-hooks';
import { NumberInput, Row, Section } from '@/components/ui';
import type { Update } from '@/hooks/useSettings';
import { formatUsd, percentile, sumStats, tokensToUsd } from '@/lib/cost';
import { db, type DayStats } from '@/lib/db';
import type { Settings } from '@/lib/settings/schema';
import { dayKey, monthKey } from '@/lib/time';

export default function UsagePage({ settings, update }: { settings: Settings; update: Update }) {
  const month = useLiveQuery(() => db.stats.where('day').startsWith(monthKey()).toArray(), []);
  // Wait for the stats so the page renders complete and nothing below them moves.
  if (!month) return null;
  return (
    <>
      <StatsSection settings={settings} month={month} />
      <LimitsSection settings={settings} update={update} />
    </>
  );
}

function StatsSection({ settings, month }: { settings: Settings; month: DayStats[] }) {
  const today = month.find((d) => d.day === dayKey());
  const m = sumStats(month);
  const t = sumStats(today ? [today] : []);
  const price = settings.limits.pricePerMTokUsd;
  const p90 = percentile(today?.latencies ?? [], 0.9);
  const unhide = m.hidden > 0 ? `${((m.shownAnyway / m.hidden) * 100).toFixed(1)}%` : '–';

  const tiles: [string, string][] = [
    ['Spent this month', formatUsd(tokensToUsd(m.inputTokens, price))],
    ['Latency p90 today', p90 === null ? '–' : `${p90} ms`],
    ['Un-hide rate', unhide],
  ];
  const rows: [string, string, string][] = [
    ['Posts judged', t.judged.toLocaleString(), m.judged.toLocaleString()],
    ['Hidden', t.hidden.toLocaleString(), m.hidden.toLocaleString()],
    ['Highlighted', t.highlighted.toLocaleString(), m.highlighted.toLocaleString()],
    ['API calls', t.calls.toLocaleString(), m.calls.toLocaleString()],
    ['Input tokens', t.inputTokens.toLocaleString(), m.inputTokens.toLocaleString()],
    ['Estimated cost', formatUsd(tokensToUsd(t.inputTokens, price)), formatUsd(tokensToUsd(m.inputTokens, price))],
  ];

  return (
    <Section title="Activity" description="Un-hide rate is how often you clicked “Show anyway” on a hidden post.">
      <div className="grid grid-cols-3 gap-3">
        {tiles.map(([label, value]) => (
          <div key={label} className="rounded-lg bg-zinc-50 px-3 py-2.5 dark:bg-zinc-800/60">
            <div className="text-xs text-zinc-500">{label}</div>
            <div className="mt-0.5 text-lg font-semibold tabular-nums">{value}</div>
          </div>
        ))}
      </div>
      <table className="w-full text-sm tabular-nums">
        <thead>
          <tr className="text-xs text-zinc-500">
            <th className="pb-1 text-left font-normal" />
            <th className="pb-1 text-right font-normal">Today</th>
            <th className="pb-1 text-right font-normal">This month</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
          {rows.map(([label, a, b]) => (
            <tr key={label}>
              <td className="py-1.5">{label}</td>
              <td className="text-right">{a}</td>
              <td className="text-right">{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Section>
  );
}

function LimitsSection({ settings, update }: { settings: Settings; update: Update }) {
  const { limits } = settings;
  return (
    <Section title="Limits" description="When a limit is hit, posts stay visible. JevX never hides what it couldn’t judge.">
      <Row label="Daily call cap" hint="0 = no cap. Posts show unjudged once it’s reached.">
        <NumberInput
          label="Daily call cap"
          min={0}
          max={1_000_000}
          value={limits.dailyCallCap}
          onCommit={(v) => update((d) => void (d.limits.dailyCallCap = Math.round(v)))}
        />
      </Row>
      <Row label="Monthly budget alert (USD)" hint="Shows a warning and a $ badge once passed. 0 = off.">
        <NumberInput
          label="Monthly budget"
          min={0}
          step={0.5}
          value={limits.monthlyBudgetUsd}
          onCommit={(v) => update((d) => void (d.limits.monthlyBudgetUsd = v))}
        />
      </Row>
      <details className="group">
        <summary className="cursor-pointer text-sm text-zinc-500 select-none hover:text-zinc-800 dark:hover:text-zinc-200">
          Advanced
        </summary>
        <div className="mt-3 space-y-4">
          <Row label="Parallel requests" hint="Across all X tabs">
            <NumberInput
              label="Parallel requests"
              min={1}
              max={16}
              value={limits.maxConcurrent}
              onCommit={(v) => update((d) => void (d.limits.maxConcurrent = Math.round(v)))}
            />
          </Row>
          <Row label="Posts queued per tab">
            <NumberInput
              label="Queue size"
              min={1}
              max={50}
              value={limits.queueSize}
              onCommit={(v) => update((d) => void (d.limits.queueSize = Math.round(v)))}
            />
          </Row>
          <Row label="Price per million input tokens (USD)" hint="Used for cost estimates">
            <NumberInput
              label="Price per million tokens"
              min={0}
              step={0.001}
              value={limits.pricePerMTokUsd}
              onCommit={(v) => update((d) => void (d.limits.pricePerMTokUsd = v))}
            />
          </Row>
        </div>
      </details>
    </Section>
  );
}
