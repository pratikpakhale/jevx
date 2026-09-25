import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { useState } from 'react';
import { Button, Section } from '@/components/ui';
import type { Update } from '@/hooks/useSettings';
import { DEFAULT_LEVELS, type Rule, type Settings } from '@/lib/settings/schema';
import { ruleFromTemplate, TEMPLATES } from '@/lib/settings/templates';
import RuleCard from './RuleCard';

export default function RulesPage({ settings, update }: { settings: Settings; update: Update }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const [showTemplates, setShowTemplates] = useState(false);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    void update((d) => {
      const from = d.rules.findIndex((r) => r.id === active.id);
      const to = d.rules.findIndex((r) => r.id === over.id);
      d.rules = arrayMove(d.rules, from, to);
    });
  };

  const addBlank = (kind: Rule['kind']) => {
    const rule = ruleFromTemplate({
      name: kind === 'hide' ? 'New hide rule' : 'New highlight rule',
      kind,
      prompt: '',
      questionType: 'noul',
      levels: DEFAULT_LEVELS,
      threshold: 0.7,
      action: kind === 'hide' ? 'collapse' : 'border',
      scope: 'both',
    });
    void update((d) => void d.rules.push(rule));
    setOpenId(rule.id);
  };

  const list = (kind: Rule['kind']) => {
    const rules = settings.rules.filter((r) => r.kind === kind);
    return (
      <SortableContext items={rules.map((r) => r.id)} strategy={verticalListSortingStrategy}>
        <div className="space-y-2">
          {rules.length === 0 && (
            <p className="text-xs text-zinc-500">
              {kind === 'hide' ? 'Nothing is hidden yet. Add a rule or a template.' : 'No highlight rules yet.'}
            </p>
          )}
          {rules.map((rule) => (
            <RuleCard
              key={rule.id}
              rule={rule}
              settings={settings}
              update={update}
              open={openId === rule.id}
              onToggleOpen={() => setOpenId(openId === rule.id ? null : rule.id)}
            />
          ))}
        </div>
      </SortableContext>
    );
  };

  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
      <Section
        title="Hide"
        description="Posts matching these are hidden. Drag to reorder; the higher rule wins ties."
        aside={
          <div className="flex gap-1">
            <Button variant="ghost" onClick={() => setShowTemplates(!showTemplates)}>
              Templates
            </Button>
            <Button variant="ghost" onClick={() => addBlank('hide')}>
              + Add rule
            </Button>
          </div>
        }
      >
        {showTemplates && (
          <div className="rounded-lg border border-zinc-200 p-2 dark:border-zinc-800">
            <p className="mb-1.5 text-xs text-zinc-500">Adds a normal rule you can edit.</p>
            <div className="flex flex-wrap gap-1.5">
              {TEMPLATES.map((t) => (
                <Button
                  key={t.name}
                  className="text-xs"
                  onClick={() => {
                    const rule = ruleFromTemplate(t);
                    void update((d) => void d.rules.push(rule));
                    setOpenId(rule.id);
                    setShowTemplates(false);
                  }}
                >
                  {t.kind === 'highlight' ? '★ ' : ''}
                  {t.name}
                </Button>
              ))}
            </div>
          </div>
        )}
        {list('hide')}
      </Section>
      <Section
        title="Highlight"
        description="Posts matching these get a gold border, or are pinned to a list on the page."
        aside={
          <Button variant="ghost" onClick={() => addBlank('highlight')}>
            + Add rule
          </Button>
        }
      >
        {list('highlight')}
      </Section>
    </DndContext>
  );
}
