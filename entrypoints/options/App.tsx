import clsx from 'clsx';
import { useLiveQuery } from 'dexie-react-hooks';
import { Archive, Gauge, Inbox, KeyRound, ListFilter, SlidersHorizontal, Users, type LucideIcon } from 'lucide-react';
import { useEffect, useLayoutEffect, useState } from 'react';
import Logo from '@/components/Logo';
import StatusBanners from '@/components/StatusBanners';
import { Toggle } from '@/components/ui';
import { useSettings, useStatus } from '@/hooks/useSettings';
import { db } from '@/lib/db';
import { isPage, requestedPage, type Page } from '@/lib/navigation';
import { dayKey } from '@/lib/time';
import { describePause } from '@/lib/pause';
import AccountsPage from './pages/AccountsPage';
import ApiPage from './pages/ApiPage';
import BehaviorPage from './pages/BehaviorPage';
import DataPage from './pages/DataPage';
import DigestPage from './pages/DigestPage';
import RulesPage from './pages/RulesPage';
import UsagePage from './pages/UsagePage';

const PAGES: Record<Page, { label: string; blurb: string; icon: LucideIcon }> = {
  rules: {
    label: 'Rules',
    blurb: 'Describe in plain English what to hide or highlight. Jev checks each post against every rule.',
    icon: ListFilter,
  },
  accounts: { label: 'Accounts', blurb: 'Accounts that are never judged, and repeat offenders that get muted.', icon: Users },
  behavior: {
    label: 'Behavior',
    blurb: 'How JevX looks on the timeline, what happens when Jev is unsure, and learning from your corrections.',
    icon: SlidersHorizontal,
  },
  digest: { label: 'Digest', blurb: 'What JevX hid, grouped by rule. Correct it or mute an account from here.', icon: Inbox },
  usage: { label: 'Usage', blurb: 'Calls, tokens and estimated cost, plus limits that keep spend in check.', icon: Gauge },
  api: { label: 'API & privacy', blurb: 'Your TypeSafe key, the model, and what is sent with each post.', icon: KeyRound },
  data: { label: 'Backup & reset', blurb: 'Move your rules between browsers, or start over.', icon: Archive },
};

function readHash(): Page | null {
  const hash = location.hash.slice(1);
  return isPage(hash) ? hash : null;
}

/** The page lives in the URL hash; the popup can also ask an open tab to switch pages. */
function usePage(): [Page | null, (page: Page) => void] {
  const [page, setPage] = useState<Page | null>(readHash);
  useEffect(() => {
    const onHash = () => setPage(readHash());
    const take = (requested: Page | null) => {
      if (!requested) return;
      location.hash = requested;
      void requestedPage.setValue(null);
    };
    window.addEventListener('hashchange', onHash);
    void requestedPage.getValue().then(take);
    const unwatch = requestedPage.watch(take);
    return () => {
      window.removeEventListener('hashchange', onHash);
      unwatch();
    };
  }, []);
  return [page, (next) => (location.hash = next)];
}

export default function App() {
  const [settings, update] = useSettings();
  const status = useStatus();
  const [hashPage, go] = usePage();
  // null once loaded with no stats yet; undefined only while loading.
  const today = useLiveQuery(async () => (await db.stats.get(dayKey())) ?? null, []);

  // Before paint, so the new page never shows for a frame at the old page's scroll position.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [hashPage]);

  // Render once everything the frame shows has loaded, so nothing pops in later.
  if (!settings || !status || today === undefined) return null;

  const page = hashPage ?? (settings.apiKey ? 'rules' : 'api');
  const meta = PAGES[page];
  const pause = describePause(settings);

  return (
    <div className="flex min-h-screen bg-zinc-50 dark:bg-zinc-950">
      <aside className="sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r border-zinc-200 px-3 py-5 dark:border-zinc-800">
        <div className="flex items-center justify-between px-2">
          <div className="flex items-center gap-2">
            <Logo />
            <span className="text-base font-semibold tracking-tight">JevX</span>
          </div>
          <Toggle label="JevX on/off" checked={settings.enabled} onChange={(on) => update((d) => void (d.enabled = on))} />
        </div>
        <p className="mt-2 px-2 text-xs text-zinc-500">
          {!settings.enabled ? 'Off. Your timeline is untouched.' : (pause ?? `${today?.hidden ?? 0} hidden today`)}
        </p>

        <nav className="mt-6 space-y-0.5">
          {(Object.keys(PAGES) as Page[]).map((id) => {
            const { label, icon: Icon } = PAGES[id];
            return (
              <a
                key={id}
                href={`#${id}`}
                aria-current={id === page ? 'page' : undefined}
                className={clsx(
                  'flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm',
                  id === page
                    ? 'bg-zinc-200/70 font-medium text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100'
                    : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-zinc-100',
                )}
              >
                <Icon className="size-4" />
                {label}
              </a>
            );
          })}
        </nav>

        {/* Banners come and go with status changes; in the sidebar they never move the page. */}
        <div className="mt-auto min-h-0 overflow-y-auto pt-4">
          <StatusBanners settings={settings} status={status} go={go} />
        </div>
        <p className="mt-3 px-2 text-xs text-zinc-400">JevX {browser.runtime.getManifest().version}</p>
      </aside>

      <main className="min-w-0 flex-1">
        <div className="mx-auto max-w-2xl space-y-6 px-8 py-10">
          <header>
            <h1 className="text-2xl font-semibold tracking-tight">{meta.label}</h1>
            <p className="mt-1 text-sm text-zinc-500">{meta.blurb}</p>
          </header>
          {page === 'rules' && <RulesPage settings={settings} update={update} />}
          {page === 'accounts' && <AccountsPage settings={settings} update={update} />}
          {page === 'behavior' && <BehaviorPage settings={settings} update={update} />}
          {page === 'digest' && <DigestPage settings={settings} update={update} />}
          {page === 'usage' && <UsagePage settings={settings} update={update} />}
          {page === 'api' && <ApiPage settings={settings} update={update} />}
          {page === 'data' && <DataPage settings={settings} />}
        </div>
      </main>
    </div>
  );
}
