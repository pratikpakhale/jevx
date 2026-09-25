import clsx from 'clsx';
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import DigestList from '@/components/DigestList';
import { NumberInput, Row, Section, Select } from '@/components/ui';
import type { Update } from '@/hooks/useSettings';
import { db } from '@/lib/db';
import type { Settings } from '@/lib/settings/schema';
import { dayKey } from '@/lib/time';

function formatDay(day: string): string {
  if (day === dayKey()) return 'Today';
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(y, m - 1, d).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
}

export default function DigestPage({ settings, update }: { settings: Settings; update: Update }) {
  const [picked, setPicked] = useState<string | null>(null);
  // One query for everything the page shows, so it renders complete instead of filling in piece by piece.
  // While a newly picked day loads, the previous day stays on screen.
  const data = useLiveQuery(async () => {
    const days = ((await db.digest.orderBy('day').uniqueKeys()) as string[]).reverse();
    const day = picked ?? days[0] ?? dayKey();
    const [items, muted] = await Promise.all([
      db.digest.where('day').equals(day).reverse().sortBy('hiddenAt'),
      db.accountFlags.where('mutedAt').above(0).primaryKeys(),
    ]);
    return { days, day, items, muted: new Set(muted) };
  }, [picked]);
  const { digest } = settings;

  if (!data) return null;
  const { days, day } = data;

  return (
    <>
      <Section title={formatDay(day)}>
        {/* Not in the header aside, which never wraps: a week of days would overflow the card. */}
        {days.length > 1 && (
          <nav className="flex flex-wrap gap-1">
            {days.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setPicked(d)}
                className={clsx(
                  'cursor-pointer rounded-full px-2.5 py-0.5 text-xs',
                  d === day
                    ? 'bg-sky-500 text-white'
                    : 'bg-zinc-100 hover:bg-zinc-200 dark:bg-zinc-800 dark:hover:bg-zinc-700',
                )}
              >
                {formatDay(d)}
              </button>
            ))}
          </nav>
        )}
        <DigestList items={data.items} muted={data.muted} />
      </Section>
      <Section title="Keep hidden posts">
        <Row label="Retention">
          <Select
            label="Digest retention"
            value={digest.retention}
            options={[
              { value: 'daily', label: 'Today only' },
              { value: 'days', label: 'For a number of days' },
            ]}
            onChange={(v) => update((d) => void (d.digest.retention = v))}
          />
        </Row>
        {digest.retention === 'days' && (
          <Row label="Days to keep">
            <NumberInput
              label="Days to keep"
              min={1}
              max={90}
              value={digest.keepDays}
              onCommit={(v) => update((d) => void (d.digest.keepDays = Math.round(v)))}
            />
          </Row>
        )}
      </Section>
    </>
  );
}
