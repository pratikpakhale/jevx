import { beforeEach, describe, expect, it } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { RuleSchema, SettingsSchema } from '@/lib/settings/schema';
import { getSettings, importSettings, toExport, updateSettings } from '@/lib/settings/store';
import { ruleFromTemplate, TEMPLATES } from '@/lib/settings/templates';

describe('SettingsSchema', () => {
  it('fills every default from an empty object', () => {
    const s = SettingsSchema.parse({});
    expect(s.behavior.learn.enabled).toBe(false);
    expect(s.behavior.unsure).toEqual({ cutoff: 0.2, mode: 'show' });
    expect(s.limits.pricePerMTokUsd).toBe(0.042);
  });

  it('reads the old "ignore" unsure mode as "show"', () => {
    expect(SettingsSchema.parse({ behavior: { unsure: { mode: 'ignore' } } }).behavior.unsure.mode).toBe('show');
  });

  it('rejects an action that does not match the rule kind', () => {
    const rule = { ...ruleFromTemplate(TEMPLATES[0]!), action: 'pin' };
    expect(RuleSchema.safeParse(rule).success).toBe(false);
  });
});

describe('settings store', () => {
  beforeEach(() => fakeBrowser.reset());

  it('starts with the default template rules', async () => {
    const s = await getSettings();
    expect(s.rules.map((r) => r.name)).toEqual(['Rage bait', 'Engagement bait', 'AI slop']);
  });

  it('bumps settingsVersion on every update', async () => {
    const before = await getSettings();
    const after = await updateSettings((d) => void (d.enabled = false));
    expect(after.settingsVersion).toBe(before.settingsVersion + 1);
    expect((await getSettings()).enabled).toBe(false);
  });

  it('export leaves out the API key and import keeps the current one', async () => {
    await updateSettings((d) => void (d.apiKey = 'secret'));
    const exported = toExport(await getSettings());
    expect(exported).not.toHaveProperty('apiKey');

    const next = await importSettings({ ...exported, rules: [], apiKey: 'attacker' });
    expect(next.apiKey).toBe('secret');
    expect(next.rules).toEqual([]);
  });

  it('import rejects invalid files and leaves settings untouched', async () => {
    await expect(importSettings({ rules: [{ id: 'x' }] })).rejects.toThrow();
    expect((await getSettings()).rules).toHaveLength(3);
  });
});
