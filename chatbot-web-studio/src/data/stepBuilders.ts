import type { StepNode, StepOption } from '../types/bot.types.js';

// Shorthand button builder: ID and label first, optional fields as needed
export function opt(id: string, label: string, extra: Omit<StepOption, 'id' | 'label'> = {}): StepOption {
  return { id, label, ...extra };
}

// Steps are written as arrays and dictionary keys are derived from id — key/id mismatch is impossible
export function indexSteps(...groups: StepNode[][]): Record<string, StepNode> {
  const steps: Record<string, StepNode> = {};
  for (const step of groups.flat()) {
    if (step.id in steps) throw new Error(`Step "${step.id}" is declared twice`);
    steps[step.id] = step;
  }
  return steps;
}
