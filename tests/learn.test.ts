import { describe, expect, it } from 'vitest';
import type { RuleScore } from '@/lib/decide';
import { applyFeedback, rulesToAdjust } from '@/lib/learn';
import { ruleFromTemplate, TEMPLATES } from '@/lib/settings/templates';

const score = (ruleId: string, p: number, threshold: number, outcome: RuleScore['outcome'], kind: RuleScore['kind'] = 'hide'): RuleScore => ({
  ruleId,
  name: ruleId,
  kind,
  p,
  threshold,
  outcome,
});

describe('rulesToAdjust', () => {
  it('show anyway moves every hide rule that hid the post', () => {
    const scores = [score('a', 0.9, 0.7, 'fired'), score('b', 0.5, 0.7, 'unsure'), score('c', 0.1, 0.7, 'clear'), score('h', 0.9, 0.7, 'fired', 'highlight')];
    expect(rulesToAdjust('showAnyway', scores, 'blur')).toEqual(['a', 'b']);
    expect(rulesToAdjust('showAnyway', scores, 'show')).toEqual(['a']);
  });

  it('hide this moves only the hide rule closest to firing', () => {
    const scores = [score('far', 0.1, 0.7, 'clear'), score('close', 0.6, 0.7, 'clear'), score('h', 0.69, 0.7, 'clear', 'highlight')];
    expect(rulesToAdjust('hideThis', scores, 'show')).toEqual(['close']);
  });

  it('hide this with no candidate rules moves nothing', () => {
    expect(rulesToAdjust('hideThis', [], 'show')).toEqual([]);
  });
});

describe('applyFeedback', () => {
  it('raises on show anyway and lowers on hide this, capped at ±maxDelta', () => {
    const learn = { enabled: true, speed: 0.05, maxDelta: 0.1 };
    const rule = ruleFromTemplate(TEMPLATES[0]!);
    for (let i = 0; i < 5; i++) applyFeedback(rule, 'showAnyway', learn);
    expect(rule.learned.thresholdDelta).toBe(0.1);
    for (let i = 0; i < 10; i++) applyFeedback(rule, 'hideThis', learn);
    expect(rule.learned.thresholdDelta).toBe(-0.1);
  });
});
