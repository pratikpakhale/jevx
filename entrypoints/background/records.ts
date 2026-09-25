import { sumStats, tokensToUsd } from '@/lib/cost';
import type { Decision } from '@/lib/decide';
import { bumpStats, db, LIMITS, type CachedVerdict } from '@/lib/db';
import type { PostInput } from '@/lib/jev/questions';
import type { Settings } from '@/lib/settings/schema';
import { patchStatus, statusItem } from '@/lib/status';
import { dayKey, daysAgo, monthKey } from '@/lib/time';

const DAY_MS = 24 * 60 * 60 * 1000;
const SNIPPET_CHARS = 280;

/** Counts a hidden post once and adds it to the digest. */
export async function recordHidden(post: PostInput, decision: Decision, entry: CachedVerdict): Promise<void> {
  if (entry.recorded.hidden) return;
  entry.recorded.hidden = true;
  const today = dayKey();
  await bumpStats(today, (row) => row.hidden++);
  await db.digest.put({
    postId: post.id,
    day: today,
    url: post.url,
    handle: post.handle,
    snippet: (post.text || post.quotedText || '').slice(0, SNIPPET_CHARS),
    ruleId: decision.reason?.ruleId ?? null,
    ruleName: decision.reason?.unsure ? `Unsure: ${decision.reason.name}` : (decision.reason?.name ?? 'Hidden'),
    score: decision.reason?.p ?? null,
    hiddenAt: Date.now(),
  });
}

/** Adds a flag for the author and mutes them once they cross N flags within D days. */
export async function flagAccount(handle: string, s: Settings): Promise<void> {
  const now = Date.now();
  const { enabled, flags, days } = s.accounts.autoMute;
  await db.transaction('rw', db.accountFlags, async () => {
    const flag = (await db.accountFlags.get(handle)) ?? { handle, flaggedAt: [], mutedAt: 0 };
    flag.flaggedAt = [...flag.flaggedAt.filter((t) => t >= now - days * DAY_MS), now];
    if (enabled && !flag.mutedAt && flag.flaggedAt.length >= flags) flag.mutedAt = now;
    await db.accountFlags.put(flag);
  });
}

/** Flags the month once spend passes the user's budget; the alert shows in the popup and on the badge. */
export async function checkBudget(s: Settings): Promise<void> {
  const month = monthKey();
  const status = await statusItem.getValue();
  if (s.limits.monthlyBudgetUsd <= 0 || status.budgetExceededMonth === month) return;
  const rows = await db.stats.where('day').startsWith(month).toArray();
  const spent = tokensToUsd(sumStats(rows).inputTokens, s.limits.pricePerMTokUsd);
  if (spent >= s.limits.monthlyBudgetUsd) {
    await patchStatus({ budgetExceededMonth: month });
    await browser.action.setBadgeBackgroundColor({ color: '#b45309' });
    await browser.action.setBadgeText({ text: '$' });
  }
}

let lastPrune = 0;

/** Enforces cache, digest and stats lifetimes. Cheap enough to run hourly. */
export async function prune(s: Settings, force = false): Promise<void> {
  const now = Date.now();
  if (!force && now - lastPrune < 60 * 60 * 1000) return;
  lastPrune = now;

  await db.verdicts.where('usedAt').below(now - LIMITS.cacheTtlMs).delete();
  const overflow = (await db.verdicts.count()) - LIMITS.cacheMaxPosts;
  if (overflow > 0) {
    const oldest = await db.verdicts.orderBy('usedAt').limit(overflow).primaryKeys();
    await db.verdicts.bulkDelete(oldest);
  }

  const keepFrom = s.digest.retention === 'daily' ? dayKey() : daysAgo(s.digest.keepDays - 1);
  await db.digest.where('day').below(keepFrom).delete();
  await db.stats.where('day').below(daysAgo(LIMITS.statsDays)).delete();

  const status = await statusItem.getValue();
  if (status.budgetExceededMonth && status.budgetExceededMonth !== monthKey()) {
    await patchStatus({ budgetExceededMonth: null });
    await browser.action.setBadgeText({ text: '' });
  }
}
