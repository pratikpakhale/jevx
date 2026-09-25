import type { NoulQuestion, NoulResponse, ScoreQuestion, ScoreResponse } from '@typesafe-ai/sdk';
import type { Rule, Settings } from '../settings/schema';

/** What a post looks like to the background worker. */
export interface PostInput {
  id: string;
  url: string;
  handle: string;
  text: string;
  quotedText?: string;
  isReply: boolean;
}

/** A rule's answer reduced to a probability and a confidence, both 0–1. */
export interface RuleAnswer {
  p: number;
  confidence: number;
}

export function buildState(post: PostInput, context: Settings['context']) {
  const state: Record<string, string> = { post: post.text };
  if (context.includeHandle && post.handle) state.author = `@${post.handle}`;
  if (context.includeQuoted && post.quotedText) state.quoted_post = post.quotedText;
  return state;
}

export function buildQuestion(rule: Pick<Rule, 'prompt' | 'questionType' | 'levels'>): NoulQuestion | ScoreQuestion {
  const prompt = rule.prompt.trim();
  if (rule.questionType === 'score') {
    return {
      type: 'score',
      instructions: `How well does the post match this description? ${prompt}`,
      criteria: rule.levels as [string, string, ...string[]],
    };
  }
  return { type: 'noul', instructions: `Does the post match this description? ${prompt}` };
}

/**
 * Noul answers carry no confidence; for a two-outcome distribution the
 * TypeSafe definition, (n·max − 1)/(n − 1), reduces to |2p − 1|.
 */
export function toRuleAnswer(answer: NoulResponse | ScoreResponse): RuleAnswer {
  if (answer.type === 'noul') {
    return { p: answer.noul, confidence: Math.abs(2 * answer.noul - 1) };
  }
  const levels = Object.keys(answer.legend).length;
  return { p: levels > 1 ? answer.score / (levels - 1) : 0, confidence: answer.confidence };
}

/**
 * Identifies everything that changes a rule's answer for a given post:
 * the question itself, the model and which context goes into the state.
 * Threshold, action and scope are left out, so editing them never re-asks Jev.
 */
export async function askKey(
  rule: Pick<Rule, 'prompt' | 'questionType' | 'levels'>,
  settings: Pick<Settings, 'model' | 'context'>,
): Promise<string> {
  const material = JSON.stringify([
    settings.model,
    settings.context.includeHandle,
    settings.context.includeQuoted,
    buildQuestion(rule),
  ]);
  const digest = await crypto.subtle.digest('SHA-1', new TextEncoder().encode(material));
  return Array.from(new Uint8Array(digest).slice(0, 10), (b) => b.toString(16).padStart(2, '0')).join('');
}
