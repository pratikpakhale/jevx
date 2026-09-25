import clsx from 'clsx';
import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { Button, CommitInput, Row, Section, StableLabel, Toggle } from '@/components/ui';
import type { Update } from '@/hooks/useSettings';
import { formatUsd, tokensToUsd } from '@/lib/cost';
import { sendMessage } from '@/lib/messaging';
import type { Settings } from '@/lib/settings/schema';
import { patchStatus } from '@/lib/status';

/** Rough extra input tokens per post for each optional piece of context. */
const CONTEXT_TOKENS = { handle: 6, quoted: 60 };
const MODELS = ['jev-latest', 'jev-preview', 'jev-1.13.0'];

export default function ApiPage({ settings, update }: { settings: Settings; update: Update }) {
  return (
    <>
      <ApiKeySection settings={settings} update={update} />
      <Section
        title="Model"
        description={
          <>
            <code>jev-latest</code> follows new releases. Thresholds are tuned to a model version, so pin one such as{' '}
            <code>jev-1.13.0</code> to keep them stable.
          </>
        }
      >
        <CommitInput
          aria-label="Model"
          list="jevx-models"
          value={settings.model}
          className="max-w-xs"
          onCommit={(v) => v.trim() && update((d) => void (d.model = v.trim()))}
        />
        <datalist id="jevx-models">
          {MODELS.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
      </Section>
      <ContextSection settings={settings} update={update} />
    </>
  );
}

const TEST_LABELS = ['Test connection', 'Testing…'];

function ApiKeySection({ settings, update }: { settings: Settings; update: Update }) {
  const [visible, setVisible] = useState(false);
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof sendMessage<'testConnection'>>> | null>(null);

  return (
    <Section
      title="TypeSafe API key"
      description={
        <>
          Stored only on this device and sent only to api.typesafe.ai. Get one at{' '}
          <a className="underline" href="https://console.typesafe.ai/keys" target="_blank" rel="noreferrer">
            console.typesafe.ai
          </a>
          .
        </>
      }
    >
      <div className="flex gap-1.5">
        <CommitInput
          aria-label="API key"
          type={visible ? 'text' : 'password'}
          autoComplete="off"
          spellCheck={false}
          placeholder="Paste your key"
          value={settings.apiKey}
          onCommit={(v) => {
            setResult(null);
            void update((d) => void (d.apiKey = v.trim()));
          }}
        />
        <Button aria-label={visible ? 'Hide key' : 'Show key'} onClick={() => setVisible(!visible)}>
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </Button>
      </div>
      <div className="flex items-center gap-2">
        <Button
          variant="primary"
          disabled={!settings.apiKey || testing}
          onClick={async () => {
            setTesting(true);
            try {
              const res = await sendMessage('testConnection', { apiKey: settings.apiKey, model: settings.model });
              setResult(res);
              if (res.ok) await patchStatus({ lastError: null });
            } finally {
              setTesting(false);
            }
          }}
        >
          <StableLabel value={testing ? 'Testing…' : 'Test connection'} options={TEST_LABELS} />
        </Button>
        {/* One truncated line, so a long error never pushes the page down. */}
        {result && (
          <span
            title={result.ok ? undefined : result.error}
            className={clsx(
              'min-w-0 truncate text-xs',
              result.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600',
            )}
          >
            {result.ok ? `Connected · ${result.latencyMs} ms · ${result.model}` : result.error}
          </span>
        )}
      </div>
    </Section>
  );
}

function ContextSection({ settings, update }: { settings: Settings; update: Update }) {
  const price = settings.limits.pricePerMTokUsd;
  const per1k = (tokens: number) => formatUsd(tokensToUsd(tokens * 1000, price));
  return (
    <Section
      title="What’s sent with each post"
      description="The post’s text is always sent. Nothing else about you or your account leaves the browser. Changing this re-judges posts on screen."
    >
      <Row
        label="Author handle"
        hint={`≈ +${CONTEXT_TOKENS.handle} tokens per post (${per1k(CONTEXT_TOKENS.handle)} per 1,000 posts)`}
      >
        <Toggle
          label="Send author handle"
          checked={settings.context.includeHandle}
          onChange={(v) => update((d) => void (d.context.includeHandle = v))}
        />
      </Row>
      <Row
        label="Quoted post"
        hint={`≈ +${CONTEXT_TOKENS.quoted} tokens per quoting post (${per1k(CONTEXT_TOKENS.quoted)} per 1,000)`}
      >
        <Toggle
          label="Send quoted post"
          checked={settings.context.includeQuoted}
          onChange={(v) => update((d) => void (d.context.includeQuoted = v))}
        />
      </Row>
    </Section>
  );
}
