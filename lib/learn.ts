import type { RuleScore } from './decide';
import type { Rule, Settings } from './settings/schema';

export type FeedbackKind = 'showAnyway' | 'hideThis';

/**
 * Picks the rules a correction should move:
 * "show anyway" → every hide rule that hid the post (unsure ones only when unsure posts are blurred);
 * "hide this"  → the hide rule that came closest to firing.
 */
export function rulesToAdjust(
  kind: FeedbackKind,
  scores: RuleScore[],
  unsureMode: Settings['behavior']['unsure']['mode'],
): string[] {
  const hideScores = scores.filter((s) => s.kind === 'hide');
  if (kind === 'showAnyway') {
    const hid = (s: RuleScore) => s.outcome === 'fired' || (s.outcome === 'unsure' && unsureMode === 'blur');
    return hideScores.filter(hid).map((s) => s.ruleId);
  }
  const candidates = hideScores.filter((s) => s.outcome !== 'fired');
  if (candidates.length === 0) return [];
  const closest = candidates.reduce((a, b) => (b.threshold - b.p < a.threshold - a.p ? b : a));
  return [closest.ruleId];
}

/** Moves a rule's learned threshold by one correction, in place, within ±maxDelta. */
export function applyFeedback(rule: Rule, kind: FeedbackKind, learn: Settings['behavior']['learn']): void {
  const step = kind === 'showAnyway' ? learn.speed : -learn.speed;
  const next = rule.learned.thresholdDelta + step;
  rule.learned.thresholdDelta = Math.round(Math.max(-learn.maxDelta, Math.min(learn.maxDelta, next)) * 1000) / 1000;
}
