import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Button, NumberInput, Row, Section, Select, Toggle } from '@/components/ui';
import type { Update } from '@/hooks/useSettings';
import { db } from '@/lib/db';
import { HIDE_ACTIONS, normalizeHandle, type Settings } from '@/lib/settings/schema';

export default function AccountsPage({ settings, update }: { settings: Settings; update: Update }) {
  const [handle, setHandle] = useState('');
  // One query for everything the page shows, so it renders complete and nothing below the lists moves.
  const data = useLiveQuery(async () => {
    const [muted, followCount] = await Promise.all([
      db.accountFlags.where('mutedAt').above(0).reverse().sortBy('mutedAt'),
      db.follows.count(),
    ]);
    return { muted, followCount };
  }, []);
  const { accounts } = settings;
  if (!data) return null;
  const { muted, followCount } = data;

  const add = () => {
    const h = normalizeHandle(handle);
    if (!/^[a-z0-9_]{1,15}$/.test(h)) return;
    if (!accounts.alwaysShow.includes(h)) void update((d) => void d.accounts.alwaysShow.push(h));
    setHandle('');
  };

  return (
    <>
      <Section title="Always show" description="These accounts are never judged or hidden.">
        <form
          className="flex gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input
            aria-label="Handle to always show"
            placeholder="@handle"
            value={handle}
            onChange={(e) => setHandle(e.target.value)}
            className="w-full rounded-md border border-zinc-300 bg-white px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
          />
          <Button type="submit">Add</Button>
        </form>
        <ul className="flex flex-wrap gap-1.5">
          {accounts.alwaysShow.map((h) => (
            <li key={h} className="flex items-center gap-1 rounded-full bg-zinc-100 py-0.5 pr-1 pl-2.5 text-sm dark:bg-zinc-800">
              @{h}
              <button
                type="button"
                aria-label={`Remove @${h}`}
                className="cursor-pointer rounded-full px-1.5 text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                onClick={() => update((d) => void (d.accounts.alwaysShow = d.accounts.alwaysShow.filter((x) => x !== h)))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Auto-mute" description="Accounts that keep getting hidden are muted, and their posts are hidden without calling Jev.">
        <Row label="Auto-mute repeat offenders">
          <Toggle
            label="Auto-mute"
            checked={accounts.autoMute.enabled}
            onChange={(v) => update((d) => void (d.accounts.autoMute.enabled = v))}
          />
        </Row>
        <div className="flex items-center gap-1.5 text-sm">
          After
          <NumberInput
            label="Flags before muting"
            min={1}
            max={100}
            value={accounts.autoMute.flags}
            className="w-14"
            onCommit={(v) => update((d) => void (d.accounts.autoMute.flags = Math.round(v)))}
          />
          hidden posts within
          <NumberInput
            label="Days window"
            min={1}
            max={90}
            value={accounts.autoMute.days}
            className="w-14"
            onCommit={(v) => update((d) => void (d.accounts.autoMute.days = Math.round(v)))}
          />
          days
        </div>
        <Row label="Muted accounts’ posts">
          <Select
            label="Muted action"
            value={accounts.mutedAction}
            options={HIDE_ACTIONS.map((a) => ({ value: a, label: a[0]!.toUpperCase() + a.slice(1) }))}
            onChange={(v) => update((d) => void (d.accounts.mutedAction = v))}
          />
        </Row>
        {muted.length > 0 ? (
          <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {muted.map((m) => (
              <li key={m.handle} className="flex items-center justify-between px-2.5 py-1.5 text-sm">
                <span>
                  @{m.handle}{' '}
                  <span className="text-xs text-zinc-500">since {new Date(m.mutedAt).toLocaleDateString()}</span>
                </span>
                <Button
                  variant="ghost"
                  onClick={() => db.accountFlags.put({ handle: m.handle, flaggedAt: [], mutedAt: 0 })}
                >
                  Unmute
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-zinc-500">No muted accounts.</p>
        )}
      </Section>

      <Section title="People you follow">
        <Row
          label="Skip judging accounts I follow"
          hint={`${followCount} followed accounts known. JevX learns them from “Following” buttons, so open your Following list on X once.`}
        >
          <Toggle
            label="Skip followed accounts"
            checked={accounts.skipFollowed}
            onChange={(v) => update((d) => void (d.accounts.skipFollowed = v))}
          />
        </Row>
        {/* Always rendered, so the list filling in from X never adds a row here. */}
        <Button variant="ghost" className="text-xs" disabled={followCount === 0} onClick={() => db.follows.clear()}>
          Forget followed accounts
        </Button>
      </Section>
    </>
  );
}
