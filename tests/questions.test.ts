import { describe, expect, it } from 'vitest';
import { askKey, buildQuestion, buildState, toRuleAnswer } from '@/lib/jev/questions';
import { SettingsSchema } from '@/lib/settings/schema';
import { ruleFromTemplate, TEMPLATES } from '@/lib/settings/templates';

const settings = SettingsSchema.parse({});
const post = { id: '1', url: 'u', handle: 'jack', text: 'hello', quotedText: 'quoted', isReply: false };

describe('buildState', () => {
  it('includes optional context only when enabled', () => {
    expect(buildState(post, { includeHandle: true, includeQuoted: true })).toEqual({
      post: 'hello',
      author: '@jack',
      quoted_post: 'quoted',
    });
    expect(buildState(post, { includeHandle: false, includeQuoted: false })).toEqual({ post: 'hello' });
  });
});

describe('buildQuestion', () => {
  it('builds a noul question from the prompt', () => {
    expect(buildQuestion({ prompt: ' Rage bait ', questionType: 'noul', levels: [] })).toEqual({
      type: 'noul',
      instructions: 'Does the post match this description? Rage bait',
    });
  });

  it('builds a score question with the levels as criteria', () => {
    const q = buildQuestion({ prompt: 'Insightful', questionType: 'score', levels: ['No', 'Some', 'Very'] });
    expect(q).toMatchObject({ type: 'score', criteria: ['No', 'Some', 'Very'] });
  });
});

describe('toRuleAnswer', () => {
  it('derives noul confidence as |2p − 1|', () => {
    expect(toRuleAnswer({ type: 'noul', noul: 0.9 })).toEqual({ p: 0.9, confidence: expect.closeTo(0.8) });
    expect(toRuleAnswer({ type: 'noul', noul: 0.5 }).confidence).toBe(0);
  });

  it('normalizes a score onto 0–1 and keeps its confidence', () => {
    const answer = toRuleAnswer({
      type: 'score',
      score: 1,
      confidence: 0.7,
      legend: { 0: 'a', 1: 'b', 2: 'c' },
      probabilities: { 0: 0, 1: 1, 2: 0 },
    });
    expect(answer).toEqual({ p: 0.5, confidence: 0.7 });
  });
});

describe('askKey', () => {
  const rule = ruleFromTemplate(TEMPLATES[0]!);

  it('ignores threshold, action, scope and name', async () => {
    const edited = { ...rule, threshold: 0.2, action: 'remove' as const, scope: 'posts' as const, name: 'x' };
    expect(await askKey(edited, settings)).toBe(await askKey(rule, settings));
  });

  it('changes with the prompt, model and context', async () => {
    const base = await askKey(rule, settings);
    expect(await askKey({ ...rule, prompt: 'other' }, settings)).not.toBe(base);
    expect(await askKey(rule, { ...settings, model: 'jev-1.13.0' })).not.toBe(base);
    expect(await askKey(rule, { ...settings, context: { includeHandle: false, includeQuoted: true } })).not.toBe(base);
  });
});
