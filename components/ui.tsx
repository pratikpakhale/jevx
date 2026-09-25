import clsx from 'clsx';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';

export function Section({
  title,
  description,
  children,
  aside,
}: {
  title: string;
  description?: ReactNode;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900">
      <header className="mb-4 flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-zinc-500">{description}</p>}
        </div>
        {aside && <div className="shrink-0">{aside}</div>}
      </header>
      <div className="space-y-4">{children}</div>
    </section>
  );
}

export function Row({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="text-sm">{label}</div>
        {hint && <div className="text-xs text-zinc-500">{hint}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

export function Toggle({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={clsx(
        'relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500',
        checked ? 'bg-sky-500' : 'bg-zinc-300 dark:bg-zinc-700',
      )}
    >
      <span
        className={clsx(
          'absolute top-0.5 left-0.5 size-4 rounded-full bg-white shadow transition-transform',
          checked && 'translate-x-4',
        )}
      />
    </button>
  );
}

/** A range input that edits locally and commits once the user lets go. */
export function Slider({
  value,
  onCommit,
  min = 0,
  max = 1,
  step = 0.01,
  format = (v: number) => `${Math.round(v * 100)}%`,
  label,
}: {
  value: number;
  onCommit: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  format?: (v: number) => string;
  label: string;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const commit = () => draft !== value && onCommit(draft);
  return (
    <div className="flex items-center gap-2">
      <input
        type="range"
        aria-label={label}
        min={min}
        max={max}
        step={step}
        value={draft}
        onChange={(e) => setDraft(Number(e.target.value))}
        onPointerUp={commit}
        onKeyUp={commit}
        onBlur={commit}
        className="w-full accent-sky-500"
      />
      <span className="w-12 shrink-0 text-right text-xs tabular-nums text-zinc-500">{format(draft)}</span>
    </div>
  );
}

export function Select<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <select
      aria-label={label}
      value={value}
      onChange={(e) => onChange(e.target.value as T)}
      className="rounded-md border border-zinc-300 bg-white px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900"
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

/** Text input that commits on blur or Enter, so typing never triggers work in open tabs. */
export function CommitInput({
  value,
  onCommit,
  multiline,
  className,
  ...rest
}: {
  value: string;
  onCommit: (v: string) => void;
  multiline?: boolean;
} & Omit<ComponentProps<'input'>, 'value' | 'onChange'>) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const commit = () => draft !== value && onCommit(draft);
  const cls = clsx(
    'w-full rounded-md border border-zinc-300 bg-white px-2 py-1 text-sm dark:border-zinc-700 dark:bg-zinc-900',
    className,
  );
  if (multiline) {
    return (
      <textarea
        aria-label={rest['aria-label']}
        placeholder={rest.placeholder}
        rows={3}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        className={clsx(cls, 'resize-y')}
      />
    );
  }
  return (
    <input
      {...rest}
      value={draft}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && commit()}
      className={cls}
    />
  );
}

export function NumberInput({
  value,
  onCommit,
  min,
  max,
  step = 1,
  label,
  className,
}: {
  value: number;
  onCommit: (v: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label: string;
  className?: string;
}) {
  return (
    <CommitInput
      aria-label={label}
      type="number"
      inputMode="decimal"
      min={min}
      max={max}
      step={step}
      value={String(value)}
      className={clsx('w-20 text-right tabular-nums', className)}
      onCommit={(v) => {
        const n = Number(v);
        if (Number.isFinite(n)) onCommit(Math.min(max ?? n, Math.max(min ?? n, n)));
      }}
    />
  );
}

export function Button({ variant = 'default', className, ...props }: ComponentProps<'button'> & { variant?: 'default' | 'primary' | 'danger' | 'ghost' }) {
  return (
    <button
      type="button"
      {...props}
      className={clsx(
        'cursor-pointer rounded-md px-2.5 py-1 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        variant === 'default' && 'border border-zinc-300 hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800',
        variant === 'primary' && 'bg-sky-500 text-white hover:bg-sky-600',
        variant === 'danger' && 'border border-red-300 text-red-600 hover:bg-red-50 dark:border-red-900 dark:hover:bg-red-950',
        variant === 'ghost' && 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100',
        className,
      )}
    />
  );
}

/**
 * Shows `value` in a box as wide as the widest of `options`, so a label that swaps
 * (e.g. "Test" → "Testing…") never moves what sits next to it.
 */
export function StableLabel({ value, options }: { value: string; options: readonly string[] }) {
  return (
    <span className="inline-grid">
      {options.map((o) => (
        <span key={o} aria-hidden={o !== value} className={clsx('[grid-area:1/1]', o !== value && 'invisible')}>
          {o}
        </span>
      ))}
    </span>
  );
}

export function Banner({
  tone,
  children,
  action,
}: {
  tone: 'warn' | 'error' | 'info';
  children: ReactNode;
  action?: { label: string; onClick: () => void };
}) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={clsx(
        'flex items-start justify-between gap-3 rounded-lg px-3 py-2 text-xs',
        tone === 'error' && 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300',
        tone === 'warn' && 'bg-amber-50 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
        tone === 'info' && 'bg-sky-50 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
      )}
    >
      <span>{children}</span>
      {action && (
        <button type="button" onClick={action.onClick} className="shrink-0 cursor-pointer font-semibold underline-offset-2 hover:underline">
          {action.label}
        </button>
      )}
    </div>
  );
}
