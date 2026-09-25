import { Row, Section, Select, Slider, Toggle } from '@/components/ui';
import type { Update } from '@/hooks/useSettings';
import type { Settings } from '@/lib/settings/schema';

export default function BehaviorPage({ settings, update }: { settings: Settings; update: Update }) {
  const { behavior } = settings;

  return (
    <>
      <Section title="On the timeline">
        <Row
          label="Hold new posts until judged"
          hint="Shows a placeholder for a moment (at most 1.5 s) so posts that end up hidden never flash."
        >
          <Toggle
            label="Hold new posts until judged"
            checked={behavior.blurUntilJudged}
            onChange={(v) => update((d) => void (d.behavior.blurUntilJudged = v))}
          />
        </Row>
        <Row label="Show the reason on hidden posts" hint="e.g. “Hidden: Rage bait (92%)”">
          <Toggle
            label="Show reason"
            checked={behavior.showReason}
            onChange={(v) => update((d) => void (d.behavior.showReason = v))}
          />
        </Row>
        <Row label="Promoted posts" hint="Handled on the page; never sent to Jev.">
          <Select
            label="Promoted posts"
            value={behavior.promoted}
            options={[
              { value: 'show', label: 'Show' },
              { value: 'label', label: 'Label' },
              { value: 'blur', label: 'Blur' },
              { value: 'collapse', label: 'Collapse' },
              { value: 'remove', label: 'Remove' },
            ]}
            onChange={(v) => update((d) => void (d.behavior.promoted = v))}
          />
        </Row>
      </Section>

      <Section title="When Jev is unsure" description="Jev reports how confident it is. Below the cutoff, a rule’s answer counts as unsure.">
        <div className="space-y-1">
          <div className="text-sm">Confidence cutoff</div>
          <Slider
            label="Unsure cutoff"
            value={behavior.unsure.cutoff}
            max={0.9}
            onCommit={(v) => update((d) => void (d.behavior.unsure.cutoff = v))}
          />
        </div>
        <Row label="Then">
          <Select
            label="Unsure behavior"
            value={behavior.unsure.mode}
            options={[
              { value: 'show', label: 'Show the post' },
              { value: 'blur', label: 'Blur the post' },
            ]}
            onChange={(v) => update((d) => void (d.behavior.unsure.mode = v))}
          />
        </Row>
      </Section>

      <Section title="Learn from me" description="Nudges each rule’s threshold based on your corrections. Off by default.">
        <Row
          label="Adjust thresholds from my corrections"
          hint="“Show anyway” raises that rule’s threshold; “Hide” lowers the closest rule’s."
        >
          <Toggle
            label="Learn from me"
            checked={behavior.learn.enabled}
            onChange={(v) => update((d) => void (d.behavior.learn.enabled = v))}
          />
        </Row>
        {behavior.learn.enabled && (
          <div className="space-y-1">
            <div className="text-xs text-zinc-500">
              Adapt speed (points per correction, capped at ±{Math.round(behavior.learn.maxDelta * 100)})
            </div>
            <Slider
              label="Adapt speed"
              value={behavior.learn.speed}
              min={0.005}
              max={0.1}
              step={0.005}
              format={(v) => `${(v * 100).toFixed(1)} pts`}
              onCommit={(v) => update((d) => void (d.behavior.learn.speed = v))}
            />
          </div>
        )}
      </Section>
    </>
  );
}
