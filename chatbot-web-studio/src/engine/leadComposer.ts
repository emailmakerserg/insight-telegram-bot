import type { LeadAnswerLine, LeadDraft, ScenarioConfig, StepNode, UserSession } from '../types/bot.types.js';
import { followUpKey, selectedIds, stepWithLeadField, textAnswer, visibleOptions } from './answerQueries.js';
import { estimateBrief, leadPriority, type LeadFacts } from './leadAssessment.js';

// P15: a lead is a pure derivation of the session upon entering the final step; no side effects here.
// P40: only steps along the visited path (historyStack) and its hubs' subcategories enter the lead —
// answers from a branch abandoned via Back remain in the session but are excluded from the lead and assessment rules.
export function composeLead(scenario: ScenarioConfig, session: UserSession, now: Date): LeadDraft {
  const path = session.historyStack.flatMap((id) => scenario.steps[id] ?? []);
  const answered = answeredSteps(scenario, path);
  const answerIds = pick(session.answerIds, answered.map((s) => s.saveKey));
  const answeredIds = new Set(answered.map((s) => s.id));
  const customInputs = Object.fromEntries(
    Object.entries(session.customInputs).filter(([key]) => answeredIds.has(key.split(':')[0] ?? '')),
  );
  const uploadedFiles = session.uploadedFiles.filter((f) => answeredIds.has(f.stepId));
  const textAnswers = Object.fromEntries(
    answered.flatMap((s) => {
      const text = s.type === 'text_input' && s.saveKey && answerIds[s.saveKey] === undefined ? textAnswer(session, s.saveKey) : undefined;
      return text !== undefined && s.saveKey ? [[s.saveKey, text]] : [];
    }),
  );

  const facts: LeadFacts = {
    branch: session.selectedBranch,
    subBranch: session.subBranch,
    answerIds,
    textAnswers,
    hasFile: uploadedFiles.length > 0,
  };
  const brief = estimateBrief(scenario.estimates, facts);

  const nameKey = stepWithLeadField(scenario, 'name')?.saveKey;
  const phoneKey = stepWithLeadField(scenario, 'phone')?.saveKey;
  const messengersKey = stepWithLeadField(scenario, 'messengers')?.saveKey;
  const timeKey = stepWithLeadField(scenario, 'time')?.saveKey;
  const preferredTimeId = timeKey ? selectedIds(session, timeKey)[0] : undefined;

  return {
    leadId: `${session.userId}:${session.runId ?? now.getTime().toString(36)}`,
    isTest: false,
    createdAt: now.toISOString(),
    user: {
      id: session.userId,
      ...(session.username ? { username: session.username } : {}),
      ...(session.firstName ? { firstName: session.firstName } : {}),
    },
    branch: session.selectedBranch,
    branchTitle: branchTitle(scenario, session),
    subBranch: session.subBranch,
    contact: {
      name: (nameKey && textAnswers[nameKey]) || '',
      phone: (phoneKey && textAnswers[phoneKey]) || '',
      messengerIds: messengersKey ? selectedIds(session, messengersKey) : [],
      ...(preferredTimeId ? { preferredTimeId } : {}),
    },
    lines: path
      .filter((step) => step.leadField !== 'name' && step.leadField !== 'phone')   // shown in the lead header
      .flatMap((step) => lineOf(scenario, session, step)),
    answerIds,
    customInputs,
    uploadedFiles,
    ...(brief ? { brief } : {}),
    priority: leadPriority(scenario.priority, facts),
  };
}

// Steps along the path plus subcategories of hubs on it: subcategories are not pushed to history; the hub summarizes them
function answeredSteps(scenario: ScenarioConfig, path: StepNode[]): StepNode[] {
  return path.flatMap((step) => {
    if (step.type !== 'sections_hub') return [step];
    const subs = (step.options ?? []).flatMap((o) => (o.subCategoryId ? (scenario.steps[o.subCategoryId] ?? []) : []));
    return [step, ...subs];
  });
}

function pick<T>(source: Record<string, T>, keys: (string | undefined)[]): Record<string, T> {
  const picked: Record<string, T> = {};
  for (const key of keys) {
    const value = key === undefined ? undefined : source[key];
    if (key !== undefined && value !== undefined) picked[key] = structuredClone(value);
  }
  return picked;
}

function branchTitle(scenario: ScenarioConfig, session: UserSession): string {
  const menu = scenario.steps[scenario.menuStepId];
  const option = menu?.options?.find((o) => o.setBranch !== undefined && o.setBranch === session.selectedBranch);
  return option?.label ?? '';
}

function lineOf(scenario: ScenarioConfig, session: UserSession, step: StepNode): LeadAnswerLine[] {
  const value = step.type === 'sections_hub' ? hubValue(scenario, session, step) : stepValue(session, step);
  return value ? [{ stepId: step.id, title: step.sectionTitle, value }] : [];
}

function stepValue(session: UserSession, step: StepNode): string {
  if (step.saveKey === undefined) return '';
  if (step.type === 'text_input') return textAnswer(session, step.saveKey) ?? labelsWithInputs(session, step);
  return labelsWithInputs(session, step);
}

// "Other: Webflow" — button label combined with custom input
function labelsWithInputs(session: UserSession, step: StepNode): string {
  if (step.saveKey === undefined) return '';
  return selectedIds(session, step.saveKey)
    .map((id) => {
      const label = step.options?.find((o) => o.id === id)?.label ?? id;
      const input = session.customInputs[followUpKey(step.id, id)];
      return input ? `${label}: ${input}` : label;
    })
    .join(', ');
}

// Hub folds its subcategories into one line: "Core pages: Contacts, FAQ; Other: Blog"
function hubValue(scenario: ScenarioConfig, session: UserSession, hub: StepNode): string {
  return visibleOptions(hub, session)
    .flatMap((option) => {
      const sub = option.subCategoryId ? scenario.steps[option.subCategoryId] : undefined;
      if (sub) {
        const value = labelsWithInputs(session, sub);
        return value ? [`${option.label}: ${value}`] : [];
      }
      const input = session.customInputs[followUpKey(hub.id, option.id)];
      return input ? [`${option.label}: ${input}`] : [];
    })
    .join('; ');
}
