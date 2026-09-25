import type { RuleAnswer } from './jev/questions';
import {
  effectiveThreshold,
  HIDE_RANK,
  type HideAction,
  type HighlightAction,
  type Rule,
  type Settings,
} from './settings/schema';

type Outcome = 'fired' | 'unsure' | 'clear';

export interface RuleScore {
  ruleId: string;
  name: string;
  kind: Rule['kind'];
  p: number;
  threshold: number;
  outcome: Outcome;
}

interface Reason {
  ruleId: string | null;
  name: string;
  p: number | null;
  unsure?: boolean;
}

export interface Decision {
  action: HideAction | 'none';
  highlight: HighlightAction | 'none';
  reason: Reason | null;
  scores: RuleScore[];
}

export const NO_DECISION: Decision = {
  action: 'none',
  highlight: 'none',
  reason: null,
  scores: [],
};

export function appliesTo(rule: Rule, isReply: boolean): boolean {
  return rule.scope === 'both' || (rule.scope === 'replies') === isReply;
}

/**
 * Turns Jev's answers into one action for the post. `rules` must be in the
 * user's order; order breaks ties between rules with equally strong actions.
 */
export function decide(
  rules: Rule[],
  answers: Record<string, RuleAnswer | undefined>,
  unsure: Settings['behavior']['unsure'],
): Decision {
  const scores: RuleScore[] = [];
  let action: Decision['action'] = 'none';
  let reason: Reason | null = null;
  let highlight: Decision['highlight'] = 'none';

  const raise = (next: HideAction, why: Reason) => {
    if (action === 'none' || HIDE_RANK[next] > HIDE_RANK[action]) {
      action = next;
      reason = why;
    }
  };

  for (const rule of rules) {
    const answer = answers[rule.id];
    if (!answer) continue;
    const threshold = effectiveThreshold(rule);
    const isUnsure = answer.confidence < unsure.cutoff;
    const outcome: Outcome = isUnsure ? 'unsure' : answer.p >= threshold ? 'fired' : 'clear';
    scores.push({ ruleId: rule.id, name: rule.name, kind: rule.kind, p: answer.p, threshold, outcome });

    if (rule.kind === 'highlight') {
      if (outcome !== 'fired') continue;
      if (highlight === 'none' || (rule.action === 'pin' && highlight === 'border')) {
        highlight = rule.action as HighlightAction;
      }
      continue;
    }

    const why: Reason = { ruleId: rule.id, name: rule.name, p: answer.p };
    if (outcome === 'fired') raise(rule.action as HideAction, why);
    else if (outcome === 'unsure' && unsure.mode === 'blur') raise('blur', { ...why, unsure: true });
  }

  // A post that is actually hidden is not highlighted; a label can sit next to a highlight.
  if (action !== 'none' && action !== 'label') highlight = 'none';

  return { action, highlight, reason, scores };
}

export function isHidden(action: Decision['action']): boolean {
  return action === 'blur' || action === 'collapse' || action === 'remove';
}
