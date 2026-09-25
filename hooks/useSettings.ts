import { useEffect, useState } from 'react';
import { SettingsSchema, type Settings } from '@/lib/settings/schema';
import { getSettings, settingsItem, updateSettings } from '@/lib/settings/store';
import { statusItem, type Status } from '@/lib/status';

export type Update = (mutate: (draft: Settings) => void) => Promise<void>;

export function useSettings(): [Settings | null, Update] {
  const [settings, setSettings] = useState<Settings | null>(null);

  useEffect(() => {
    // A change that lands before the first read resolves is newer; don't let the read overwrite it.
    let changed = false;
    void getSettings().then((s) => !changed && setSettings(s));
    return settingsItem.watch((next) => {
      if (!next) return;
      changed = true;
      setSettings(SettingsSchema.parse(next));
    });
  }, []);

  const update: Update = async (mutate) => {
    setSettings(await updateSettings(mutate));
  };

  return [settings, update];
}

export function useStatus(): Status | null {
  const [status, setStatus] = useState<Status | null>(null);
  useEffect(() => {
    void statusItem.getValue().then(setStatus);
    return statusItem.watch(setStatus);
  }, []);
  return status;
}
