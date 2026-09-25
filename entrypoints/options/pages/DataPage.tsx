import { useRef, useState } from 'react';
import { Button, Row, Section } from '@/components/ui';
import { db } from '@/lib/db';
import type { Settings } from '@/lib/settings/schema';
import { importSettings, resetSettings, toExport } from '@/lib/settings/store';
import { dayKey } from '@/lib/time';

export default function DataPage({ settings }: { settings: Settings }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState<string | null>(null);

  const exportSettings = () => {
    const blob = new Blob([JSON.stringify(toExport(settings), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement('a'), { href: url, download: `jevx-settings-${dayKey()}.json` });
    a.click();
    URL.revokeObjectURL(url);
  };

  const onImport = async (file: File) => {
    try {
      await importSettings(JSON.parse(await file.text()));
      setMessage('Settings imported.');
    } catch (err) {
      setMessage(`Import failed: ${err instanceof Error ? err.message.slice(0, 200) : String(err)}`);
    }
  };

  return (
    <>
      <Section title="Backup" description="Rules and settings as a JSON file. Your API key is never included.">
        <div className="flex gap-1.5">
          <Button onClick={exportSettings}>Export settings</Button>
          <Button onClick={() => fileInput.current?.click()}>Import…</Button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void onImport(file);
              e.target.value = '';
            }}
          />
        </div>
      </Section>
      <Section title="Reset">
        <Row label="Clear cached verdicts" hint="Posts you’ve already seen will be judged, and billed, again.">
          <Button
            onClick={async () => {
              await db.verdicts.clear();
              setMessage('Cache cleared.');
            }}
          >
            Clear cache
          </Button>
        </Row>
        <Row label="Reset to defaults" hint="Rules and settings go back to how they were at install. Your API key is kept.">
          <Button
            variant="danger"
            onClick={async () => {
              if (!confirm('Reset all settings and rules to defaults? Your API key is kept.')) return;
              await resetSettings();
              setMessage('Settings reset to defaults.');
            }}
          >
            Reset
          </Button>
        </Row>
      </Section>
      {message && <p className="text-sm text-zinc-600 dark:text-zinc-400">{message}</p>}
    </>
  );
}
