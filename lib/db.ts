import { Dexie, type EntityTable } from 'dexie';
import type { RuleAnswer } from './jev/questions';

export interface CachedVerdict {
  postId: string;
  handle: string;
  isReply: boolean;
  /** Answers keyed by askKey, so each rule is asked at most once per post. */
  answers: Record<string, RuleAnswer>;
  usedAt: number;
  /** Side effects already recorded for this post, so re-deciding never double counts. */
  recorded: { judged?: true; hidden?: true; highlighted?: true };
}

export interface DigestItem {
  postId: string;
  day: string;
  url: string;
  handle: string;
  snippet: string;
  ruleId: string | null;
  ruleName: string;
  score: number | null;
  hiddenAt: number;
  /** Set once the user marked it "should have shown". */
  corrected?: true;
}

interface AccountFlag {
  handle: string;
  flaggedAt: number[];
  /** 0 when not muted; epoch ms otherwise (indexable, unlike booleans). */
  mutedAt: number;
}

interface Follow {
  handle: string;
}

export interface DayStats {
  day: string;
  judged: number;
  hidden: number;
  highlighted: number;
  calls: number;
  inputTokens: number;
  shownAnyway: number;
  /** Most recent request latencies in ms, capped. */
  latencies: number[];
}

export const LIMITS = {
  cacheMaxPosts: 20_000,
  cacheTtlMs: 7 * 24 * 60 * 60 * 1000,
  statsDays: 90,
  latencySamples: 500,
};

export const db = new Dexie('jevx') as Dexie & {
  verdicts: EntityTable<CachedVerdict, 'postId'>;
  digest: EntityTable<DigestItem, 'postId'>;
  accountFlags: EntityTable<AccountFlag, 'handle'>;
  follows: EntityTable<Follow, 'handle'>;
  stats: EntityTable<DayStats, 'day'>;
};

db.version(1).stores({
  verdicts: 'postId, usedAt',
  digest: 'postId, day, hiddenAt',
  accountFlags: 'handle, mutedAt',
  follows: 'handle',
  stats: 'day',
});

function emptyStats(day: string): DayStats {
  return {
    day,
    judged: 0,
    hidden: 0,
    highlighted: 0,
    calls: 0,
    inputTokens: 0,
    shownAnyway: 0,
    latencies: [],
  };
}

/** Atomically updates today's stats row, creating it when missing. */
export async function bumpStats(day: string, patch: (row: DayStats) => void): Promise<void> {
  await db.transaction('rw', db.stats, async () => {
    const row = (await db.stats.get(day)) ?? emptyStats(day);
    patch(row);
    if (row.latencies.length > LIMITS.latencySamples) {
      row.latencies = row.latencies.slice(-LIMITS.latencySamples);
    }
    await db.stats.put(row);
  });
}
