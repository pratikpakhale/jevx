import { storage } from '#imports';
import { SettingsSchema, type Settings } from './schema';
import { defaultRules } from './templates';

function defaultSettings(): Settings {
  return SettingsSchema.parse({ rules: defaultRules() });
}

export const settingsItem = storage.defineItem<Settings>('local:settings', {
  init: defaultSettings,
  version: 1,
});

export async function getSettings(): Promise<Settings> {
  return SettingsSchema.parse(await settingsItem.getValue());
}

/** Read-modify-write that validates the result and bumps settingsVersion. */
export async function updateSettings(mutate: (draft: Settings) => void): Promise<Settings> {
  const draft = structuredClone(await getSettings());
  mutate(draft);
  draft.settingsVersion += 1;
  const next = SettingsSchema.parse(draft);
  await settingsItem.setValue(next);
  return next;
}

/** Settings as exported to a file; the API key never leaves the device this way. */
export function toExport(s: Settings): Omit<Settings, 'apiKey'> {
  const { apiKey: _omit, ...rest } = s;
  return rest;
}

export async function importSettings(json: unknown): Promise<Settings> {
  const current = await getSettings();
  const parsed = SettingsSchema.parse(json);
  return updateSettings((draft) => {
    Object.assign(draft, parsed, {
      apiKey: current.apiKey,
      settingsVersion: current.settingsVersion,
    });
  });
}

export async function resetSettings(): Promise<Settings> {
  const current = await getSettings();
  return updateSettings((draft) => {
    Object.assign(draft, defaultSettings(), {
      apiKey: current.apiKey,
      settingsVersion: current.settingsVersion,
    });
  });
}
