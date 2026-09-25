import { z } from 'zod';

export const HIDE_ACTIONS = ['label', 'blur', 'collapse', 'remove'] as const;
export const HIGHLIGHT_ACTIONS = ['border', 'pin'] as const;

export type HideAction = (typeof HIDE_ACTIONS)[number];
export type HighlightAction = (typeof HIGHLIGHT_ACTIONS)[number];

/** Strength order used when several hide rules fire on one post. */
export const HIDE_RANK: Record<HideAction, number> = { label: 1, blur: 2, collapse: 3, remove: 4 };

export const DEFAULT_LEVELS = ['Not at all', 'Somewhat', 'Clearly'];

export const RuleSchema = z
  .object({
    id: z.string().min(1),
    name: z.string(),
    kind: z.enum(['hide', 'highlight']),
    prompt: z.string(),
    questionType: z.enum(['noul', 'score']).default('noul'),
    /** Ordered level descriptions, only sent when questionType is "score". */
    levels: z.array(z.string()).min(2).max(10).default(DEFAULT_LEVELS),
    threshold: z.number().min(0).max(1).default(0.7),
    action: z.enum([...HIDE_ACTIONS, ...HIGHLIGHT_ACTIONS]),
    scope: z.enum(['posts', 'replies', 'both']).default('both'),
    enabled: z.boolean().default(true),
    learned: z.object({ thresholdDelta: z.number().default(0) }).default({ thresholdDelta: 0 }),
  })
  .refine(
    (r) =>
      r.kind === 'hide'
        ? (HIDE_ACTIONS as readonly string[]).includes(r.action)
        : (HIGHLIGHT_ACTIONS as readonly string[]).includes(r.action),
    { message: 'Action does not match rule kind', path: ['action'] },
  );

export type Rule = z.infer<typeof RuleSchema>;

export const SettingsSchema = z.object({
  schemaVersion: z.literal(1).default(1),
  /** Bumped on every change so open tabs re-apply verdicts. */
  settingsVersion: z.number().int().nonnegative().default(0),
  enabled: z.boolean().default(true),
  apiKey: z.string().default(''),
  model: z.string().min(1).default('jev-latest'),
  rules: z.array(RuleSchema).default([]),
  accounts: z
    .object({
      alwaysShow: z.array(z.string()).default([]),
      autoMute: z
        .object({
          enabled: z.boolean().default(true),
          flags: z.number().int().min(1).default(5),
          days: z.number().int().min(1).default(7),
        })
        .default({ enabled: true, flags: 5, days: 7 }),
      mutedAction: z.enum(HIDE_ACTIONS).default('collapse'),
      skipFollowed: z.boolean().default(false),
    })
    .prefault({}),
  behavior: z
    .object({
      blurUntilJudged: z.boolean().default(true),
      showReason: z.boolean().default(true),
      unsure: z
        .object({
          /** Below this confidence a rule counts as unsure. */
          cutoff: z.number().min(0).max(1).default(0.2),
          /** 'show' drops the unsure rule so the post shows as usual. Retired values (e.g. 'ignore') read as 'show'. */
          mode: z.enum(['show', 'blur']).default('show').catch('show'),
        })
        .prefault({}),
      learn: z
        .object({
          enabled: z.boolean().default(false),
          /** Threshold change per correction. */
          speed: z.number().min(0.005).max(0.1).default(0.02),
          maxDelta: z.number().min(0).max(0.5).default(0.2),
        })
        .prefault({}),
      /** Epoch ms; 0 = not paused, Number.MAX_SAFE_INTEGER = until turned back on. */
      pausedUntil: z.number().default(0),
      promoted: z.enum(['show', ...HIDE_ACTIONS]).default('collapse'),
    })
    .prefault({}),
  digest: z
    .object({
      retention: z.enum(['daily', 'days']).default('days'),
      keepDays: z.number().int().min(1).max(90).default(7),
    })
    .prefault({}),
  context: z
    .object({
      includeHandle: z.boolean().default(true),
      includeQuoted: z.boolean().default(true),
    })
    .prefault({}),
  limits: z
    .object({
      dailyCallCap: z.number().int().min(0).default(3000),
      monthlyBudgetUsd: z.number().min(0).default(2),
      /** Requests in flight across all tabs. */
      maxConcurrent: z.number().int().min(1).max(16).default(4),
      /** Visible posts each tab may have queued or in flight. */
      queueSize: z.number().int().min(1).max(50).default(8),
      pricePerMTokUsd: z.number().min(0).default(0.042),
    })
    .prefault({}),
});

export type Settings = z.infer<typeof SettingsSchema>;

export const PAUSED_FOREVER = Number.MAX_SAFE_INTEGER;

export function isActive(s: Settings, now = Date.now()): boolean {
  return s.enabled && s.behavior.pausedUntil <= now;
}

export function effectiveThreshold(rule: Rule): number {
  return Math.min(0.99, Math.max(0.01, rule.threshold + rule.learned.thresholdDelta));
}

export function normalizeHandle(handle: string): string {
  return handle.trim().replace(/^@/, '').toLowerCase();
}
