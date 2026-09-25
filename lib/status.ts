import { storage } from '#imports';
import type { Health } from './messaging';

export interface Status {
  lastError: string | null;
  capReachedDay: string | null;
  budgetExceededMonth: string | null;
  health: Health | null;
}

/** Runtime status the popup shows; lives in session storage and resets with the browser. */
export const statusItem = storage.defineItem<Status>('session:status', {
  fallback: { lastError: null, capReachedDay: null, budgetExceededMonth: null, health: null },
});

export async function patchStatus(patch: Partial<Status>): Promise<void> {
  const current = await statusItem.getValue();
  await statusItem.setValue({ ...current, ...patch });
}
