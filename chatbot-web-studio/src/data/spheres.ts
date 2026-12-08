import type { StepOption } from '../types/bot.types.js';
import { opt } from './stepBuilders.js';

// Seven PDF industries appear three times: services, hybrid, portfolio. Single source of truth (P41).
export const SPHERES = [
  { key: 'build', label: 'Construction / Landscaping' },
  { key: 'repair', label: 'Renovation & Repair' },
  { key: 'industry', label: 'Manufacturing / Industry' },
  { key: 'auto', label: 'Automotive' },
  { key: 'experts', label: 'Specialists / Services (beauty, consulting, legal, etc.)' },
  { key: 'food', label: 'Food / Delivery / Culinary' },
  { key: 'sport', label: 'Sports / Leisure / Coaching' },
] as const;

export type SphereKey = (typeof SPHERES)[number]['key'];

// "What industry do you work in?" — industries plus "Other" with a text input prompt (S9)
export function sphereOptions(): StepOption[] {
  return [
    ...SPHERES.map((s) => opt(`sp_${s.key}`, s.label)),
    opt('sp_other', 'Other', { followUpPrompt: 'Please describe what you do:' }),
  ];
}
