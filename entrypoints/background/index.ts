import { bumpStats, db } from '@/lib/db';
import { askJev, describeError } from '@/lib/jev/client';
import { buildQuestion, toRuleAnswer } from '@/lib/jev/questions';
import { applyFeedback, rulesToAdjust } from '@/lib/learn';
import { onMessage } from '@/lib/messaging';
import { normalizeHandle } from '@/lib/settings/schema';
import { updateSettings } from '@/lib/settings/store';
import { patchStatus } from '@/lib/status';
import { dayKey } from '@/lib/time';
import { decideFromCache, judgePost } from './judge';
import { prune } from './records';
import { currentSettings } from './settings';

export default defineBackground(() => {
  onMessage('judgePost', async ({ data }) => {
    const verdict = await judgePost(data);
    void currentSettings().then((s) => prune(s));
    return verdict;
  });

  onMessage('feedback', async ({ data: { postId, kind } }) => {
    if (kind === 'showAnyway') {
      await bumpStats(dayKey(), (row) => row.shownAnyway++);
      await db.digest.update(postId, { corrected: true });
    }
    const s = await currentSettings();
    if (!s.behavior.learn.enabled) return;
    const decision = await decideFromCache(postId, s);
    const ruleIds = decision ? rulesToAdjust(kind, decision.scores, s.behavior.unsure.mode) : [];
    if (ruleIds.length === 0) return;
    await updateSettings((draft) => {
      for (const rule of draft.rules) {
        if (ruleIds.includes(rule.id)) applyFeedback(rule, kind, draft.behavior.learn);
      }
    });
  });

  onMessage('reportFollows', async ({ data: handles }) => {
    await db.follows.bulkPut(handles.map((h) => ({ handle: normalizeHandle(h) })));
  });

  onMessage('reportHealth', async ({ data }) => {
    await patchStatus({ health: data });
  });

  onMessage('testRule', async ({ data: { rule, text } }) => {
    const s = await currentSettings();
    if (!s.apiKey) return { ok: false, error: 'Add your TypeSafe API key in Settings first.' };
    try {
      const res = await askJev(s.apiKey, s.model, { post: text }, { rule: buildQuestion(rule) });
      await bumpStats(dayKey(), (row) => {
        row.calls++;
        row.inputTokens += res.usage.input_tokens;
      });
      return { ok: true, answer: toRuleAnswer(res.answers.rule), latencyMs: res.latencyMs, model: res.model };
    } catch (err) {
      return { ok: false, error: describeError(err) };
    }
  });

  onMessage('testConnection', async ({ data: { apiKey, model } }) => {
    if (!apiKey.trim()) return { ok: false, error: 'Enter an API key first.' };
    try {
      const res = await askJev(apiKey.trim(), model, 'Hello there, how are you?', {
        greeting: { type: 'noul', instructions: 'Is this text a greeting?' },
      });
      return { ok: true, latencyMs: res.latencyMs, model: res.model };
    } catch (err) {
      return { ok: false, error: describeError(err) };
    }
  });

  // First run: open settings, which starts on the API key page until a key is added.
  browser.runtime.onInstalled.addListener(({ reason }) => {
    if (reason === 'install') void browser.runtime.openOptionsPage();
  });

  void currentSettings().then((s) => prune(s, true));
});
