import { SettingsSchema, type Settings } from '@/lib/settings/schema';
import { getSettings, settingsItem } from '@/lib/settings/store';

let settings: Promise<Settings> | null = null;

/** Settings kept in memory and refreshed on every storage change. */
export function currentSettings(): Promise<Settings> {
  if (!settings) {
    settings = getSettings();
    settingsItem.watch((next) => {
      settings = Promise.resolve(SettingsSchema.parse(next));
    });
  }
  return settings;
}
