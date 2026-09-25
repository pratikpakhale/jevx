import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import clsx from 'clsx';
import { useState } from 'react';
import { Button, CommitInput, Select, Slider, StableLabel, Toggle } from '@/components/ui';
import type { Update } from '@/hooks/useSettings';
import { sendMessage } from '@/lib/messaging';
import {
  effectiveThreshold,
  HIDE_ACTIONS,
  HIGHLIGHT_ACTIONS,
  type Rule,
  type Settings,
} from '@/lib/settings/schema';
import { newRuleId } from '@/lib/settings/templates';

const ACTION_LABELS: Record<Rule['action'], string> = {
  label: 'Label only',
  blur: 'Blur',
  collapse: 'Collapse to a bar',
  remove: 'Remove',
  border: 'Gold border',
  pin: 'Pin to highlights',
};

const pct = (v: number) => `${Math.round(v * 100)}%`;

export default function RuleCard({
  rule,
  settings,
  update,
  open,
  onToggleOpen,
}: {
  rule: Rule;
  settings: Settings;
  update: Update;
  open: boolean;
  onToggleOpen: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: rule.id });
  const edit = (mutate: (r: Rule) => void) =>
    update((d) => {
      const r = d.rules.find((x) => x.id === rule.id);
      if (r) mutate(r);
    });
  const actions = rule.kind === 'hide' ? HIDE_ACTIONS : HIGHLIGHT_ACTIONS;
  const delta = rule.learned.thresholdDelta;

  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={clsx(
        'rounded-lg border bg-white dark:bg-zinc-900',
        isDragging ? 'z-10 border-sky-400 shadow-lg' : 'border-zinc-200 dark:border-zinc-800',
        !rule.enabled && 'opacity-60',
      )}
    >
      <div className="flex items-center gap-2 px-2 py-1.5">
        <button
          type="button"
          aria-label={`Drag to reorder ${rule.name}`}
          className="cursor-grab touch-none px-0.5 text-zinc-400 hover:text-zinc-600"
          {...attributes}
          {...listeners}
        >
          ⋮⋮
        </button>
        <Toggle label={`Enable ${rule.name}`} checked={rule.enabled} onChange={(v) => edit((r) => void (r.enabled = v))} />
        <button type="button" onClick={onToggleOpen} className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left">
          <span className="truncate text-sm font-medium">{rule.name || 'Untitled rule'}</span>
          <span className="ml-auto shrink-0 text-xs tabular-nums text-zinc-500">
            ≥ {pct(effectiveThreshold(rule))} · {ACTION_LABELS[rule.action]}
          </span>
          <span className="text-zinc-400">{open ? '▴' : '▾'}</span>
        </button>
      </div>

      {open && (
        <div className="space-y-3 border-t border-zinc-200 px-3 py-3 dark:border-zinc-800">
          <label className="block space-y-1">
            <span className="text-xs text-zinc-500">Name</span>
            <CommitInput aria-label="Rule name" value={rule.name} onCommit={(v) => edit((r) => void (r.name = v))} />
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-zinc-500">
              {rule.kind === 'hide' ? 'Hide posts that are…' : 'Highlight posts that…'} (plain English)
            </span>
            <CommitInput
              multiline
              aria-label="Rule prompt"
              placeholder="Posts designed to make me angry about politics"
              value={rule.prompt}
              onCommit={(v) => edit((r) => void (r.prompt = v))}
            />
          </label>

          <div className="flex items-center justify-between gap-2">
            <span className="text-xs text-zinc-500">Question</span>
            <Select
              label="Question type"
              value={rule.questionType}
              options={[
                { value: 'noul', label: 'Yes / no' },
                { value: 'score', label: 'Scale (levels)' },
              ]}
              onChange={(v) => edit((r) => void (r.questionType = v))}
            />
          </div>
          {rule.questionType === 'score' && (
            <label className="block space-y-1">
              <span className="text-xs text-zinc-500">Levels, lowest first, one per line (2–10)</span>
              <CommitInput
                multiline
                aria-label="Score levels"
                value={rule.levels.join('\n')}
                onCommit={(v) => {
                  const levels = v.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 10);
                  if (levels.length >= 2) void edit((r) => void (r.levels = levels));
                }}
              />
            </label>
          )}

          <div className="space-y-1">
            <div className="flex justify-between text-xs text-zinc-500">
              <span>Threshold</span>
              {delta !== 0 && (
                <button
                  type="button"
                  className="cursor-pointer hover:underline"
                  title="Learned from your corrections. Click to reset."
                  onClick={() => edit((r) => void (r.learned.thresholdDelta = 0))}
                >
                  learned {delta > 0 ? '+' : ''}
                  {Math.round(delta * 100)} pts · reset
                </button>
              )}
            </div>
            <Slider label="Threshold" value={rule.threshold} onCommit={(v) => edit((r) => void (r.threshold = v))} />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="block text-xs text-zinc-500">Action</span>
              <Select
                label="Action"
                value={rule.action}
                options={actions.map((a) => ({ value: a, label: ACTION_LABELS[a] }))}
                onChange={(v) => edit((r) => void (r.action = v))}
              />
            </label>
            <label className="space-y-1">
              <span className="block text-xs text-zinc-500">Applies to</span>
              <Select
                label="Applies to"
                value={rule.scope}
                options={[
                  { value: 'both', label: 'Posts & replies' },
                  { value: 'posts', label: 'Posts only' },
                  { value: 'replies', label: 'Replies only' },
                ]}
                onChange={(v) => edit((r) => void (r.scope = v))}
              />
            </label>
          </div>

          <TestRule rule={rule} threshold={effectiveThreshold(rule)} hasKey={!!settings.apiKey} />

          <div className="flex justify-end gap-1.5">
            <Button
              onClick={() =>
                update((d) => {
                  const i = d.rules.findIndex((r) => r.id === rule.id);
                  const copy = structuredClone(rule);
                  copy.id = newRuleId();
                  copy.name = `${rule.name} (copy)`;
                  d.rules.splice(i + 1, 0, copy);
                })
              }
            >
              Duplicate
            </Button>
            <Button variant="danger" onClick={() => update((d) => void (d.rules = d.rules.filter((r) => r.id !== rule.id)))}>
              Delete
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

const SCORE_LABELS = ['Score it', 'Scoring…'];

function TestRule({ rule, threshold, hasKey }: { rule: Rule; threshold: number; hasKey: boolean }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof sendMessage<'testRule'>>> | null>(null);

  const run = async () => {
    setBusy(true);
    try {
      setResult(await sendMessage('testRule', { rule, text }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <details className="rounded-md bg-zinc-50 px-2 py-1.5 dark:bg-zinc-900">
      <summary className="cursor-pointer text-xs font-medium text-zinc-600 dark:text-zinc-400">Test rule</summary>
      <div className="mt-2 space-y-2">
        <textarea
          aria-label="Post text to test"
          rows={3}
          placeholder="Paste a post…"
          value={text}
          onChange={(e) => setText(e.target.value)}
          className="w-full resize-y rounded-md border border-zinc-300 bg-white px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-950"
        />
        <div className="flex items-center gap-2">
          <Button variant="primary" disabled={!hasKey || busy || !text.trim() || !rule.prompt.trim()} onClick={run}>
            <StableLabel value={busy ? 'Scoring…' : 'Score it'} options={SCORE_LABELS} />
          </Button>
          {!hasKey && <span className="text-xs text-zinc-500">Needs an API key.</span>}
        </div>
        {/* The result area is always there at a fixed height, so a score arriving never moves the cards below. */}
        <div className="space-y-1">
          <div className="relative h-2 rounded-full bg-zinc-200 dark:bg-zinc-800">
            {result?.ok && (
              <div
                className={clsx(
                  'absolute inset-y-0 left-0 rounded-full',
                  result.answer.p >= threshold ? 'bg-amber-500' : 'bg-sky-500',
                )}
                style={{ width: pct(result.answer.p) }}
              />
            )}
            <div className="absolute -inset-y-1 w-0.5 bg-zinc-900 dark:bg-zinc-100" style={{ left: pct(threshold) }} />
          </div>
          <p
            title={result && !result.ok ? result.error : undefined}
            className={clsx('line-clamp-2 h-8 text-xs', result && !result.ok ? 'text-red-600' : 'text-zinc-600 dark:text-zinc-400')}
          >
            {!result ? (
              `Fires at ${pct(threshold)} or above.`
            ) : !result.ok ? (
              result.error
            ) : (
              <>
                Score <b>{pct(result.answer.p)}</b> vs threshold {pct(threshold)} →{' '}
                <b>{result.answer.p >= threshold ? 'fires' : 'does not fire'}</b> · confidence{' '}
                {pct(result.answer.confidence)} · {result.latencyMs} ms · {result.model}
              </>
            )}
          </p>
        </div>
      </div>
    </details>
  );
}
