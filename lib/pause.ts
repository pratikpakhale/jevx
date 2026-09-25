import { PAUSED_FOREVER, type Settings } from './settings/schema';

const MINUTE = 60 * 1000;

export const PAUSE_OPTIONS = [
  { label: '15 min', until: () => Date.now() + 15 * MINUTE },
  { label: '1 hour', until: () => Date.now() + 60 * MINUTE },
  { label: 'Until I resume', until: () => PAUSED_FOREVER },
] as const;

/** "Paused until 3:40 PM", or null when not paused. */
export function describePause(s: Settings, now = Date.now()): string | null {
  const until = s.behavior.pausedUntil;
  if (until <= now) return null;
  if (until === PAUSED_FOREVER) return 'Paused until you resume';
  return `Paused until ${new Date(until).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}`;
}
