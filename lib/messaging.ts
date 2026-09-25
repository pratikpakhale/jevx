import { defineExtensionMessaging } from '@webext-core/messaging';
import type { Decision } from './decide';
import type { PostInput, RuleAnswer } from './jev/questions';
import type { FeedbackKind } from './learn';
import type { Rule } from './settings/schema';

export type VerdictSource =
  | 'cache'
  | 'api'
  | 'no-rules'
  | 'always-show'
  | 'followed'
  | 'muted'
  | 'inactive'
  | 'error';

export interface Verdict extends Decision {
  postId: string;
  source: VerdictSource;
}

export interface Health {
  postsSeen: number;
  checkedAt: number;
}

interface ProtocolMap {
  judgePost(post: PostInput): Verdict;
  feedback(data: { postId: string; kind: FeedbackKind }): void;
  reportFollows(handles: string[]): void;
  reportHealth(health: Health): void;
  testRule(data: { rule: Pick<Rule, 'prompt' | 'questionType' | 'levels'>; text: string }):
    | { ok: true; answer: RuleAnswer; latencyMs: number; model: string }
    | { ok: false; error: string };
  testConnection(data: { apiKey: string; model: string }):
    | { ok: true; latencyMs: number; model: string }
    | { ok: false; error: string };
}

export const { sendMessage, onMessage } = defineExtensionMessaging<ProtocolMap>();
