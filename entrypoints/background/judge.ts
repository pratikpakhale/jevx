import pLimit from 'p-limit';
import { appliesTo, decide, isHidden, NO_DECISION, type Decision } from '@/lib/decide';
import { db, bumpStats, type CachedVerdict } from '@/lib/db';
import { askJev, describeError } from '@/lib/jev/client';
import { askKey, buildQuestion, buildState, toRuleAnswer, type PostInput } from '@/lib/jev/questions';
import type { Verdict, VerdictSource } from '@/lib/messaging';
import { isActive, normalizeHandle, type Rule, type Settings } from '@/lib/settings/schema';
import { patchStatus, statusItem } from '@/lib/status';
import { dayKey } from '@/lib/time';
import { checkBudget, flagAccount, recordHidden } from './records';
import { currentSettings } from './settings';

const limiter = pLimit(4);
const inflight = new Map<string, Promise<Verdict>>();

class FailOpen extends Error {}

/** askKey per rule id, computed once per settings snapshot instead of once per post. */
const ruleKeys = new WeakMap<Settings, Promise<Map<string, string>>>();

function keysFor(rules: Rule[], s: Settings): Promise<string[]> {
  let all = ruleKeys.get(s);
  if (!all) {
    all = Promise.all(s.rules.map(async (r) => [r.id, await askKey(r, s)] as const)).then((entries) => new Map(entries));
    ruleKeys.set(s, all);
  }
  return all.then((map) => rules.map((r) => map.get(r.id)!));
}

export function judgePost(post: PostInput): Promise<Verdict> {
  return currentSettings().then((s) => {
    const key = `${post.id}:${s.settingsVersion}`;
    let pending = inflight.get(key);
    if (!pending) {
      pending = judge(post, s).finally(() => inflight.delete(key));
      inflight.set(key, pending);
    }
    return pending;
  });
}

const verdict = (postId: string, source: VerdictSource, decision: Decision = NO_DECISION): Verdict => ({
  ...decision,
  postId,
  source,
});

async function judge(post: PostInput, s: Settings): Promise<Verdict> {
  if (!isActive(s)) return verdict(post.id, 'inactive');

  const handle = normalizeHandle(post.handle);
  if (s.accounts.alwaysShow.some((h) => normalizeHandle(h) === handle)) {
    return verdict(post.id, 'always-show');
  }
  if (s.accounts.skipFollowed && (await db.follows.get(handle))) {
    return verdict(post.id, 'followed');
  }

  const cached = await db.verdicts.get(post.id);
  const entry: CachedVerdict = cached ?? {
    postId: post.id,
    handle,
    isReply: post.isReply,
    answers: {},
    usedAt: Date.now(),
    recorded: {},
  };
  entry.usedAt = Date.now();

  const flag = await db.accountFlags.get(handle);
  if (flag?.mutedAt) {
    const decision: Decision = {
      ...NO_DECISION,
      action: s.accounts.mutedAction,
      reason: { ruleId: null, name: 'Auto-muted account', p: null },
    };
    if (isHidden(decision.action)) await recordHidden(post, decision, entry);
    await db.verdicts.put(entry);
    return verdict(post.id, 'muted', decision);
  }

  const rules = activeRules(s, post.isReply);
  const hasText = post.text.trim() !== '' || (s.context.includeQuoted && !!post.quotedText?.trim());
  if (rules.length === 0 || !hasText) return verdict(post.id, 'no-rules');

  const keys = await keysFor(rules, s);
  const missing = new Map<string, Rule>();
  rules.forEach((r, i) => {
    if (!entry.answers[keys[i]!]) missing.set(keys[i]!, r);
  });

  let source: VerdictSource = 'cache';
  if (missing.size > 0) {
    try {
      Object.assign(entry.answers, await fetchAnswers(post, s, missing));
      source = 'api';
    } catch (err) {
      if (!(err instanceof FailOpen)) await patchStatus({ lastError: describeError(err) });
      return verdict(post.id, 'error');
    }
    if (!entry.recorded.judged) {
      entry.recorded.judged = true;
      await bumpStats(dayKey(), (row) => row.judged++);
    }
  }

  const decision = decideFromAnswers(rules, keys, entry.answers, s);

  if (isHidden(decision.action) && !entry.recorded.hidden) {
    await recordHidden(post, decision, entry);
    await flagAccount(handle, s);
  }
  if (decision.highlight !== 'none' && !entry.recorded.highlighted) {
    entry.recorded.highlighted = true;
    await bumpStats(dayKey(), (row) => row.highlighted++);
  }
  await db.verdicts.put(entry);
  return verdict(post.id, source, decision);
}

function activeRules(s: Settings, isReply: boolean): Rule[] {
  return s.rules.filter((r) => r.enabled && r.prompt.trim() !== '' && appliesTo(r, isReply));
}

function decideFromAnswers(rules: Rule[], keys: string[], answers: CachedVerdict['answers'], s: Settings): Decision {
  const byRule = Object.fromEntries(rules.map((r, i) => [r.id, answers[keys[i]!]]));
  return decide(rules, byRule, s.behavior.unsure);
}

async function fetchAnswers(post: PostInput, s: Settings, missing: Map<string, Rule>) {
  if (!s.apiKey) {
    await patchStatus({ lastError: 'Add your TypeSafe API key in Settings.' });
    throw new FailOpen();
  }
  const today = dayKey();
  const calls = (await db.stats.get(today))?.calls ?? 0;
  if (s.limits.dailyCallCap > 0 && calls >= s.limits.dailyCallCap) {
    const status = await statusItem.getValue();
    if (status.capReachedDay !== today) await patchStatus({ capReachedDay: today });
    throw new FailOpen();
  }

  const questions = Object.fromEntries([...missing].map(([key, rule]) => [key, buildQuestion(rule)]));
  limiter.concurrency = s.limits.maxConcurrent;
  const res = await limiter(() => askJev(s.apiKey, s.model, buildState(post, s.context), questions));

  await bumpStats(today, (row) => {
    row.calls++;
    row.inputTokens += res.usage.input_tokens;
    row.latencies.push(res.latencyMs);
  });
  const status = await statusItem.getValue();
  if (status.lastError) await patchStatus({ lastError: null });
  await checkBudget(s);

  return Object.fromEntries(Object.entries(res.answers).map(([key, answer]) => [key, toRuleAnswer(answer)]));
}

/** Re-decides a post from cached answers only; never calls Jev. */
export async function decideFromCache(postId: string, s: Settings): Promise<Decision | null> {
  const entry = await db.verdicts.get(postId);
  if (!entry) return null;
  const rules = activeRules(s, entry.isReply);
  return decideFromAnswers(rules, await keysFor(rules, s), entry.answers, s);
}
