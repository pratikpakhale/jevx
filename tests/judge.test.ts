import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeBrowser } from 'wxt/testing/fake-browser';
import { judgePost } from '@/entrypoints/background/judge';
import { db } from '@/lib/db';
import { askJev } from '@/lib/jev/client';
import type { PostInput } from '@/lib/jev/questions';
import { getSettings, updateSettings } from '@/lib/settings/store';
import { statusItem } from '@/lib/status';
import { dayKey } from '@/lib/time';

// Read settings straight from storage so each test sees its own changes.
vi.mock('@/entrypoints/background/settings', async () => {
  const { getSettings } = await import('@/lib/settings/store');
  return { currentSettings: getSettings };
});

vi.mock('@/lib/jev/client', () => ({
  askJev: vi.fn(),
  describeError: (err: unknown) => (err instanceof Error ? err.message : String(err)),
}));

const ask = vi.mocked(askJev);

/** Jev's probability per rule prompt; any prompt not listed answers 0.05. */
let scores: Record<string, number> = {};

function fakeJev() {
  ask.mockImplementation(async (_key, model, _state, questions) => {
    const answers = Object.fromEntries(
      Object.entries(questions).map(([k, q]) => {
        const prompt = Object.keys(scores).find((p) => String(q.instructions).endsWith(p));
        return [k, { type: 'noul' as const, noul: prompt ? scores[prompt]! : 0.05 }];
      }),
    );
    return { model, answers, usage: { input_tokens: 100, output_tokens: 0 }, latencyMs: 120 } as never;
  });
}

let nextId = 1;
function post(patch: Partial<PostInput> = {}): PostInput {
  const id = String(nextId++);
  return { id, url: `https://x.com/spammer/status/${id}`, handle: 'spammer', text: 'some post', isReply: false, ...patch };
}

const prompts = async () => (await getSettings()).rules.map((r) => r.prompt);

beforeEach(async () => {
  fakeBrowser.reset();
  await Promise.all(db.tables.map((t) => t.clear()));
  scores = {};
  ask.mockReset();
  fakeJev();
  await updateSettings((d) => void (d.apiKey = 'test-key'));
});

describe('judgePost', () => {
  it('asks every enabled rule in a single call and hides on a match', async () => {
    const [rage] = await prompts();
    scores[rage!] = 0.9;
    const v = await judgePost(post());
    expect(ask).toHaveBeenCalledTimes(1);
    expect(Object.keys(ask.mock.calls[0]![3])).toHaveLength(3);
    expect(v).toMatchObject({ source: 'api', action: 'collapse', reason: { name: 'Rage bait', p: 0.9 } });
  });

  it('sends only text, handle and quoted post as configured', async () => {
    await judgePost(post({ quotedText: 'quoted' }));
    expect(ask.mock.calls[0]![2]).toEqual({ post: 'some post', author: '@spammer', quoted_post: 'quoted' });

    await updateSettings((d) => void (d.context = { includeHandle: false, includeQuoted: false }));
    await judgePost(post({ quotedText: 'quoted' }));
    expect(ask.mock.calls[1]![2]).toEqual({ post: 'some post' });
  });

  it('serves a second look from the cache', async () => {
    const p = post();
    await judgePost(p);
    const again = await judgePost(p);
    expect(ask).toHaveBeenCalledTimes(1);
    expect(again.source).toBe('cache');
  });

  it('shares one request between concurrent callers', async () => {
    const p = post();
    await Promise.all([judgePost(p), judgePost(p), judgePost(p)]);
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('re-decides a threshold change without calling Jev', async () => {
    const [rage] = await prompts();
    scores[rage!] = 0.65;
    const p = post();
    expect((await judgePost(p)).action).toBe('none');

    await updateSettings((d) => void (d.rules[0]!.threshold = 0.5));
    const v = await judgePost(p);
    expect(v).toMatchObject({ source: 'cache', action: 'collapse' });
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('asks only the edited rule after a prompt change', async () => {
    const p = post();
    await judgePost(p);
    await updateSettings((d) => void (d.rules[1]!.prompt = 'Posts about the weather'));
    scores['Posts about the weather'] = 0.95;

    const v = await judgePost(p);
    expect(ask).toHaveBeenCalledTimes(2);
    expect(Object.values(ask.mock.calls[1]![3]).map((q) => q.instructions)).toEqual([
      'Does the post match this description? Posts about the weather',
    ]);
    expect(v.reason?.name).toBe('Engagement bait');
  });

  it('fails open without an API key', async () => {
    await updateSettings((d) => void (d.apiKey = ''));
    const v = await judgePost(post());
    expect(v).toMatchObject({ source: 'error', action: 'none' });
    expect(ask).not.toHaveBeenCalled();
    expect((await statusItem.getValue()).lastError).toMatch(/API key/);
  });

  it('fails open and reports the error when Jev fails', async () => {
    ask.mockRejectedValueOnce(new Error('Invalid API key (401).'));
    const v = await judgePost(post());
    expect(v).toMatchObject({ source: 'error', action: 'none' });
    expect((await statusItem.getValue()).lastError).toBe('Invalid API key (401).');

    await judgePost(post());
    expect((await statusItem.getValue()).lastError).toBeNull();
  });

  it('stops calling at the daily cap and fails open', async () => {
    await updateSettings((d) => void (d.limits.dailyCallCap = 2));
    await judgePost(post());
    await judgePost(post());
    const v = await judgePost(post());
    expect(ask).toHaveBeenCalledTimes(2);
    expect(v.source).toBe('error');
    expect((await statusItem.getValue()).capReachedDay).toBe(dayKey());
  });

  it('records stats, tokens and the digest once per post', async () => {
    const [rage] = await prompts();
    scores[rage!] = 0.9;
    const p = post();
    await judgePost(p);
    await updateSettings((d) => void (d.rules[0]!.threshold = 0.8));
    await judgePost(p);

    const stats = await db.stats.get(dayKey());
    expect(stats).toMatchObject({ judged: 1, hidden: 1, calls: 1, inputTokens: 100, latencies: [120] });
    const digest = await db.digest.toArray();
    expect(digest).toHaveLength(1);
    expect(digest[0]).toMatchObject({ postId: p.id, ruleName: 'Rage bait', score: 0.9, snippet: 'some post' });
  });

  it('auto-mutes an account after N flags and hides it without asking', async () => {
    await updateSettings((d) => void (d.accounts.autoMute = { enabled: true, flags: 2, days: 7 }));
    const [rage] = await prompts();
    scores[rage!] = 0.9;
    await judgePost(post());
    await judgePost(post());
    expect((await db.accountFlags.get('spammer'))?.mutedAt).toBeGreaterThan(0);

    const v = await judgePost(post());
    expect(ask).toHaveBeenCalledTimes(2);
    expect(v).toMatchObject({ source: 'muted', action: 'collapse', reason: { name: 'Auto-muted account' } });
  });

  it('never judges always-show accounts', async () => {
    await updateSettings((d) => void (d.accounts.alwaysShow = ['@Spammer']));
    expect((await judgePost(post())).source).toBe('always-show');
    expect(ask).not.toHaveBeenCalled();
  });

  it('skips followed accounts only when enabled', async () => {
    await db.follows.put({ handle: 'spammer' });
    expect((await judgePost(post())).source).toBe('api');
    await updateSettings((d) => void (d.accounts.skipFollowed = true));
    expect((await judgePost(post())).source).toBe('followed');
  });

  it('does nothing while turned off or paused', async () => {
    await updateSettings((d) => void (d.behavior.pausedUntil = Date.now() + 60_000));
    expect((await judgePost(post())).source).toBe('inactive');
    await updateSettings((d) => {
      d.behavior.pausedUntil = 0;
      d.enabled = false;
    });
    expect((await judgePost(post())).source).toBe('inactive');
    expect(ask).not.toHaveBeenCalled();
  });

  it('only asks rules whose scope matches', async () => {
    await updateSettings((d) => {
      d.rules[0]!.scope = 'replies';
      d.rules[1]!.scope = 'posts';
    });
    await judgePost(post({ isReply: true }));
    expect(Object.keys(ask.mock.calls[0]![3])).toHaveLength(2);
  });

  it('skips posts without text', async () => {
    expect((await judgePost(post({ text: '  ' }))).source).toBe('no-rules');
    expect(ask).not.toHaveBeenCalled();
  });
});
