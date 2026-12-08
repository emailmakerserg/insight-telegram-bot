import type { Milestone, MilestoneKind, MilestoneType } from '../types/bot.types.js';
import type { Journal } from '../engine/ports.js';
import { withoutSecrets } from './errors.js';

export function milestone(
  type: MilestoneType,
  kind: MilestoneKind,
  at: Date,
  payload: Milestone['payload'] = {},
): Milestone {
  return { type, kind, at: at.toISOString(), payload };
}

// P25: single milestone mechanism, single subscriber — JSON lines written to stdout.
// A live monitor (R2) can be attached as a second subscriber in the composition root without touching the domain.
// Names and phone numbers never enter milestones: payload carries only IDs; bot token is masked.
export class ConsoleJournal implements Journal {
  publish(entry: Milestone): void {
    const line = withoutSecrets(JSON.stringify(entry));
    if (entry.type === 'fail') console.error(line);
    else console.log(line);
  }
}
