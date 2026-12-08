import type { AnswerMatch, ScenarioConfig, StepNode, StepOption, UserSession } from '../types/bot.types.js';

// Session answer queries: step conditions, button visibility, and lead summaries all read them consistently

export function selectedIds(session: UserSession, saveKey: string): string[] {
  const value = session.answerIds[saveKey];
  if (value === undefined) return [];
  return Array.isArray(value) ? value : [value];
}

export function matchesAnswers(session: UserSession, match: AnswerMatch): boolean {
  return selectedIds(session, match.dependsOnKey).some((id) => match.allowedOptionIds.includes(id));
}

export function visibleOptions(step: StepNode, session: UserSession): StepOption[] {
  return (step.options ?? []).filter((o) => o.visibleIf === undefined || matchesAnswers(session, o.visibleIf));
}

export function textAnswer(session: UserSession, saveKey: string): string | undefined {
  const value = session.answers[saveKey];
  return typeof value === 'string' ? value : undefined;
}

export function followUpKey(stepId: string, optionId: string): string {
  return `${stepId}:${optionId}`;
}

// Client name is needed by the final screen ({name}) and the lead — looked up by step role rather than ID
export function stepWithLeadField(scenario: ScenarioConfig, field: StepNode['leadField']): StepNode | undefined {
  return Object.values(scenario.steps).find((s) => s.leadField === field);
}
