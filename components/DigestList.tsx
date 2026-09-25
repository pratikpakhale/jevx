import { db, type DigestItem } from '@/lib/db';
import { sendMessage } from '@/lib/messaging';
import { normalizeHandle } from '@/lib/settings/schema';
import { Button, StableLabel } from './ui';

const CORRECT_LABELS = ['Should have shown', 'Noted'];
const MUTE_LABELS = ['Mute this account', 'Muted'];

function groupByRule(items: DigestItem[]): [string, DigestItem[]][] {
  const groups = new Map<string, DigestItem[]>();
  for (const item of items) {
    const list = groups.get(item.ruleName) ?? [];
    list.push(item);
    groups.set(item.ruleName, list);
  }
  return [...groups].sort((a, b) => b[1].length - a[1].length);
}

async function muteAccount(handle: string) {
  const key = normalizeHandle(handle);
  const current = await db.accountFlags.get(key);
  await db.accountFlags.put({ handle: key, flaggedAt: current?.flaggedAt ?? [], mutedAt: Date.now() });
}

/** "What you skipped" for one day, grouped by the rule that hid each post. */
export default function DigestList({
  items,
  muted,
}: {
  items: DigestItem[];
  /** Normalized handles of muted accounts. */
  muted: ReadonlySet<string>;
}) {
  if (items.length === 0) return <p className="text-sm text-zinc-500">Nothing hidden this day.</p>;

  return (
    <div className="space-y-4">
      {groupByRule(items).map(([rule, list]) => (
        <section key={rule}>
          <h3 className="mb-1.5 text-sm font-semibold">
            {rule} <span className="font-normal text-zinc-500">· {list.length}</span>
          </h3>
          <ul className="divide-y divide-zinc-200 rounded-lg border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
            {list.map((item) => (
              <li key={item.postId} className="space-y-1 px-2.5 py-2">
                <a
                  href={item.url}
                  target="_blank"
                  rel="noreferrer"
                  className="block text-sm hover:text-sky-600 dark:hover:text-sky-400"
                >
                  <span className="font-medium">@{item.handle}</span>
                  {item.score !== null && (
                    <span className="text-xs text-zinc-500"> · {Math.round(item.score * 100)}%</span>
                  )}
                  <span className="line-clamp-2 text-zinc-600 dark:text-zinc-400">{item.snippet || '(no text)'}</span>
                </a>
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    className="text-xs"
                    disabled={item.corrected}
                    onClick={() => sendMessage('feedback', { postId: item.postId, kind: 'showAnyway' })}
                  >
                    <StableLabel value={item.corrected ? 'Noted' : 'Should have shown'} options={CORRECT_LABELS} />
                  </Button>
                  <Button
                    variant="ghost"
                    className="text-xs"
                    disabled={muted.has(normalizeHandle(item.handle))}
                    onClick={() => muteAccount(item.handle)}
                  >
                    <StableLabel
                      value={muted.has(normalizeHandle(item.handle)) ? 'Muted' : 'Mute this account'}
                      options={MUTE_LABELS}
                    />
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
