import { Banner } from '@/components/ui';
import type { Page } from '@/lib/navigation';
import type { Settings } from '@/lib/settings/schema';
import type { Status } from '@/lib/status';
import { dayKey, monthKey } from '@/lib/time';

const HEALTH_STALE_MS = 10 * 60 * 1000;

/** Problems that need the user's attention, each with a link to where it's fixed. */
export default function StatusBanners({
  settings,
  status,
  go,
}: {
  settings: Settings;
  status: Status;
  go: (page: Page) => void;
}) {
  const health = status.health;
  const brokenSelectors = health && health.postsSeen === 0 && Date.now() - health.checkedAt < HEALTH_STALE_MS;
  const banners = [
    !settings.apiKey && (
      <Banner key="key" tone="info" action={{ label: 'Add key', onClick: () => go('api') }}>
        Add your TypeSafe API key to start filtering.
      </Banner>
    ),
    settings.apiKey && status.lastError && (
      <Banner key="error" tone="error" action={{ label: 'Check', onClick: () => go('api') }}>
        {status.lastError} Posts stay visible until this is fixed.
      </Banner>
    ),
    status.capReachedDay === dayKey() && (
      <Banner key="cap" tone="warn" action={{ label: 'Limits', onClick: () => go('usage') }}>
        Daily call cap reached. New posts are shown unjudged until tomorrow.
      </Banner>
    ),
    status.budgetExceededMonth === monthKey() && (
      <Banner key="budget" tone="warn" action={{ label: 'Usage', onClick: () => go('usage') }}>
        This month’s estimated spend passed your ${settings.limits.monthlyBudgetUsd} budget.
      </Banner>
    ),
    brokenSelectors && (
      <Banner key="health" tone="warn">
        JevX saw 0 posts on your last visit to the X timeline. X may have changed its page.
      </Banner>
    ),
  ].filter(Boolean);

  if (banners.length === 0) return null;
  return <div className="space-y-2">{banners}</div>;
}
