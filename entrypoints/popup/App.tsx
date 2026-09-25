import clsx from 'clsx';
import { useLiveQuery } from 'dexie-react-hooks';
import { Inbox, Pause, Play, Settings as SettingsIcon, Star } from 'lucide-react';
import Logo from '@/components/Logo';
import StatusBanners from '@/components/StatusBanners';
import { Button, Toggle } from '@/components/ui';
import { useSettings, useStatus, type Update } from '@/hooks/useSettings';
import { formatUsd, tokensToUsd } from '@/lib/cost';
import { db, type DigestItem } from '@/lib/db';
import { openSettings, type Page } from '@/lib/navigation';
import { describePause, PAUSE_OPTIONS } from '@/lib/pause';
import type { Settings } from '@/lib/settings/schema';
import { dayKey } from '@/lib/time';

const RECENT = 3;

function go(page?: Page) {
  void openSettings(page).then(() => window.close());
}

export default function App() {
  const [settings, update] = useSettings();
  const status = useStatus();
  // One query for everything the popup shows, so it opens at its final size instead of growing.
  const data = useLiveQuery(async () => {
    const day = dayKey();
    const [today, hiddenToday, recent] = await Promise.all([
      db.stats.get(day),
      db.digest.where('day').equals(day).toArray(),
      db.digest.orderBy('hiddenAt').reverse().limit(RECENT).toArray(),
    ]);
    const hiddenByRule = new Map<string, number>();
    for (const item of hiddenToday) {
      if (item.ruleId) hiddenByRule.set(item.ruleId, (hiddenByRule.get(item.ruleId) ?? 0) + 1);
    }
    return { today, hiddenByRule, recent };
  }, []);

  if (!settings || !status || !data) return <div className="h-72 w-[340px]" />;
  const { today } = data;

  const pause = describePause(settings);
  const cost = formatUsd(tokensToUsd(today?.inputTokens ?? 0, settings.limits.pricePerMTokUsd));

  return (
    <div className="w-[340px]">
      <header className="flex items-center justify-between px-4 pt-4">
        <div className="flex items-center gap-2">
          <Logo />
          <span className="text-base font-semibold tracking-tight">JevX</span>
        </div>
        <Toggle label="JevX on/off" checked={settings.enabled} onChange={(on) => update((d) => void (d.enabled = on))} />
      </header>

      <div className="space-y-3 px-4 pt-3 pb-4">
        <div className="rounded-xl bg-zinc-100 px-4 py-3 dark:bg-zinc-900">
          <div className="flex items-center gap-1.5 text-xs font-medium">
            <span
              className={clsx(
                'size-1.5 rounded-full',
                !settings.enabled ? 'bg-zinc-400' : pause ? 'bg-amber-500' : 'bg-emerald-500',
              )}
            />
            <span className="text-zinc-600 dark:text-zinc-400">
              {!settings.enabled ? 'Off: your timeline is untouched' : (pause ?? 'Filtering your timeline')}
            </span>
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="text-3xl font-semibold tabular-nums">{today?.hidden ?? 0}</span>
            <span className="text-sm text-zinc-500">hidden today</span>
          </div>
          <p className="text-xs text-zinc-500 tabular-nums">
            {(today?.judged ?? 0).toLocaleString()} judged · {(today?.highlighted ?? 0).toLocaleString()} highlighted ·{' '}
            {cost}
          </p>
        </div>

        <StatusBanners settings={settings} status={status} go={go} />

        {settings.enabled && <PauseControl settings={settings} update={update} paused={!!pause} />}
      </div>

      <QuickRules settings={settings} update={update} hiddenByRule={data.hiddenByRule} />
      <RecentlyHidden items={data.recent} />

      <footer className="flex justify-between border-t border-zinc-200 px-2 py-1.5 dark:border-zinc-800">
        <Button variant="ghost" className="flex items-center gap-1.5" onClick={() => go('digest')}>
          <Inbox className="size-4" /> Digest
        </Button>
        <Button variant="ghost" className="flex items-center gap-1.5" onClick={() => go()}>
          <SettingsIcon className="size-4" /> Settings
        </Button>
      </footer>
    </div>
  );
}

function PauseControl({ settings, update, paused }: { settings: Settings; update: Update; paused: boolean }) {
  const setPause = (until: number) => update((d) => void (d.behavior.pausedUntil = until));
  if (paused) {
    return (
      <Button variant="primary" className="flex w-full items-center justify-center gap-1.5" onClick={() => setPause(0)}>
        <Play className="size-4" /> Resume
      </Button>
    );
  }
  return (
    // h-7 matches the Resume button, so pausing never changes the popup's height.
    <div className="flex h-7 items-center gap-1.5">
      <Pause className="size-3.5 shrink-0 text-zinc-400" aria-hidden />
      <span className="mr-auto text-xs text-zinc-500">Pause</span>
      {PAUSE_OPTIONS.map((o) => (
        <Button key={o.label} className="text-xs" onClick={() => setPause(o.until())}>
          {o.label}
        </Button>
      ))}
    </div>
  );
}

function QuickRules({
  settings,
  update,
  hiddenByRule,
}: {
  settings: Settings;
  update: Update;
  hiddenByRule: ReadonlyMap<string, number>;
}) {
  return (
    <section className="border-t border-zinc-200 px-4 py-3 dark:border-zinc-800">
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-xs font-semibold text-zinc-500">Rules</h2>
        <button type="button" className="cursor-pointer text-xs text-sky-600 hover:underline dark:text-sky-400" onClick={() => go('rules')}>
          {settings.rules.length === 0 ? 'Add a rule' : 'Edit'}
        </button>
      </div>
      {settings.rules.length === 0 ? (
        <p className="text-sm text-zinc-500">No rules yet.</p>
      ) : (
        <ul className="max-h-48 space-y-1.5 overflow-y-auto">
          {settings.rules.map((rule) => {
            const hidden = hiddenByRule.get(rule.id) ?? 0;
            return (
              <li key={rule.id} className="flex items-center gap-2.5">
                <Toggle
                  label={`Enable ${rule.name}`}
                  checked={rule.enabled}
                  onChange={(on) =>
                    update((d) => {
                      const r = d.rules.find((x) => x.id === rule.id);
                      if (r) r.enabled = on;
                    })
                  }
                />
                <span className={clsx('flex min-w-0 flex-1 items-center gap-1 text-sm', !rule.enabled && 'text-zinc-400')}>
                  {rule.kind === 'highlight' && <Star className="size-3.5 shrink-0 fill-amber-400 text-amber-400" />}
                  <span className="truncate">{rule.name || 'Untitled rule'}</span>
                </span>
                {hidden > 0 && <span className="text-xs text-zinc-500 tabular-nums">{hidden} today</span>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function RecentlyHidden({ items }: { items: DigestItem[] }) {
  if (items.length === 0) return null;
  return (
    <section className="border-t border-zinc-200 px-4 py-3 dark:border-zinc-800">
      <h2 className="mb-1.5 text-xs font-semibold text-zinc-500">Recently hidden</h2>
      <ul className="space-y-1">
        {items.map((item) => (
          <li key={item.postId}>
            <a
              href={item.url}
              target="_blank"
              rel="noreferrer"
              className="-mx-2 block rounded-md px-2 py-1 text-sm hover:bg-zinc-100 dark:hover:bg-zinc-900"
            >
              <span className="text-xs text-zinc-500">
                @{item.handle} · {item.ruleName}
              </span>
              <span className="block truncate">{item.snippet || '(no text)'}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
