import { describe, expect, it } from 'vitest';
import { appliesTo, decide } from '@/lib/decide';
import { SettingsSchema, type Rule } from '@/lib/settings/schema';

const unsure = SettingsSchema.parse({}).behavior.unsure;

function rule(id: string, patch: Partial<Rule> = {}): Rule {
  return {
    id,
    name: id,
    kind: 'hide',
    prompt: id,
    questionType: 'noul',
    levels: ['a', 'b'],
    threshold: 0.7,
    action: 'collapse',
    scope: 'both',
    enabled: true,
    learned: { thresholdDelta: 0 },
    ...patch,
  };
}

const sure = (p: number) => ({ p, confidence: 1 });

describe('decide', () => {
  it('fires a rule at or above its threshold', () => {
    const d = decide([rule('a')], { a: sure(0.7) }, unsure);
    expect(d.action).toBe('collapse');
    expect(d.reason).toMatchObject({ ruleId: 'a', p: 0.7 });
  });

  it('does nothing below the threshold', () => {
    const d = decide([rule('a')], { a: sure(0.69) }, unsure);
    expect(d.action).toBe('none');
    expect(d.scores[0]?.outcome).toBe('clear');
  });

  it('uses the learned delta', () => {
    const r = rule('a', { learned: { thresholdDelta: 0.1 } });
    expect(decide([r], { a: sure(0.75) }, unsure).action).toBe('none');
    expect(decide([r], { a: sure(0.8) }, unsure).action).toBe('collapse');
  });

  it('picks the strongest action when several rules fire', () => {
    const rules = [rule('label', { action: 'label' }), rule('remove', { action: 'remove' }), rule('blur', { action: 'blur' })];
    const d = decide(rules, { label: sure(0.9), remove: sure(0.9), blur: sure(0.9) }, unsure);
    expect(d.action).toBe('remove');
    expect(d.reason?.ruleId).toBe('remove');
  });

  it('breaks ties by rule order', () => {
    const d = decide([rule('first'), rule('second')], { first: sure(0.8), second: sure(0.99) }, unsure);
    expect(d.reason?.ruleId).toBe('first');
  });

  describe('unsure answers', () => {
    const low = { p: 0.95, confidence: 0.1 };

    it('show: leaves the post alone', () => {
      const d = decide([rule('a')], { a: low }, { cutoff: 0.2, mode: 'show' });
      expect(d.action).toBe('none');
      expect(d.reason).toBeNull();
      expect(d.scores[0]?.outcome).toBe('unsure');
    });

    it('blur: blurs the post', () => {
      const d = decide([rule('a')], { a: low }, { cutoff: 0.2, mode: 'blur' });
      expect(d.action).toBe('blur');
      expect(d.reason?.unsure).toBe(true);
    });

    it('a confident rule still wins over an unsure one', () => {
      const d = decide([rule('u'), rule('c', { action: 'remove' })], { u: low, c: sure(0.9) }, { cutoff: 0.2, mode: 'blur' });
      expect(d.action).toBe('remove');
    });
  });

  describe('highlight rules', () => {
    const hl = (id: string, action: 'border' | 'pin' = 'border') => rule(id, { kind: 'highlight', action });

    it('highlights when fired and prefers pin over border', () => {
      const d = decide([hl('b'), hl('p', 'pin')], { b: sure(0.9), p: sure(0.9) }, unsure);
      expect(d.highlight).toBe('pin');
      expect(d.action).toBe('none');
    });

    it('a hidden post is not highlighted, a labelled one is', () => {
      expect(decide([hl('h'), rule('x')], { h: sure(0.9), x: sure(0.9) }, unsure).highlight).toBe('none');
      expect(decide([hl('h'), rule('x', { action: 'label' })], { h: sure(0.9), x: sure(0.9) }, unsure).highlight).toBe('border');
    });
  });

  it('skips rules without an answer', () => {
    expect(decide([rule('a')], {}, unsure).scores).toEqual([]);
  });
});

describe('appliesTo', () => {
  it('respects scope', () => {
    expect(appliesTo(rule('a', { scope: 'posts' }), false)).toBe(true);
    expect(appliesTo(rule('a', { scope: 'posts' }), true)).toBe(false);
    expect(appliesTo(rule('a', { scope: 'replies' }), true)).toBe(true);
    expect(appliesTo(rule('a', { scope: 'replies' }), false)).toBe(false);
    expect(appliesTo(rule('a', { scope: 'both' }), true)).toBe(true);
  });
});
