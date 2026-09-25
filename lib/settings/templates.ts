import { DEFAULT_LEVELS, type Rule } from './schema';

type RuleTemplate = Omit<Rule, 'id' | 'enabled' | 'learned'>;

const hide = (name: string, prompt: string, action: Rule['action'] = 'collapse'): RuleTemplate => ({
  name,
  kind: 'hide',
  prompt,
  questionType: 'noul',
  levels: DEFAULT_LEVELS,
  threshold: 0.7,
  action,
  scope: 'both',
});

const highlight = (name: string, prompt: string): RuleTemplate => ({
  name,
  kind: 'highlight',
  prompt,
  questionType: 'noul',
  levels: DEFAULT_LEVELS,
  threshold: 0.8,
  action: 'border',
  scope: 'posts',
});

export const TEMPLATES: RuleTemplate[] = [
  hide('Rage bait', 'Written mainly to provoke anger or outrage rather than to inform'),
  hide(
    'Engagement bait',
    'Asks people to like, repost, reply, follow or comment as the main point of the post',
  ),
  hide('AI slop', 'Generic, low-effort text that reads as mass-produced by an AI model'),
  hide('Crypto shilling', 'Promotes a cryptocurrency, token, memecoin or airdrop to get people to buy in'),
  hide(
    'Self-promotion',
    'Mainly advertises the author’s own product, course, newsletter or paid community',
    'label',
  ),
  highlight('Deep technical insight', 'Shares a specific technical insight, result or lesson learned from real work'),
];

export function ruleFromTemplate(t: RuleTemplate, id: string = newRuleId()): Rule {
  return {
    ...t,
    levels: [...t.levels],
    id,
    enabled: true,
    learned: { thresholdDelta: 0 },
  };
}

export function newRuleId(): string {
  return `r_${crypto.randomUUID().slice(0, 8)}`;
}

/** Rules a fresh install starts with; ordinary rules the user can edit or delete. */
export function defaultRules(): Rule[] {
  return TEMPLATES.slice(0, 3).map((t, i) => ruleFromTemplate(t, `r_default_${i}`));
}
