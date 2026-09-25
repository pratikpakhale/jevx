import { storage } from '#imports';

const PAGES = ['rules', 'accounts', 'behavior', 'digest', 'usage', 'api', 'data'] as const;
export type Page = (typeof PAGES)[number];

export function isPage(value: string): value is Page {
  return (PAGES as readonly string[]).includes(value);
}

/** Page the settings tab should show next; lets the popup deep-link into an already open tab. */
export const requestedPage = storage.defineItem<Page | null>('session:requestedPage', { fallback: null });

/** Opens the settings page, or focuses it if it's already open, at `page`. */
export async function openSettings(page?: Page): Promise<void> {
  if (page) await requestedPage.setValue(page);
  await browser.runtime.openOptionsPage();
}
