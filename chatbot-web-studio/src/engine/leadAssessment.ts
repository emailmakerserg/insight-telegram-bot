import type {
  Branch,
  EstimateRule,
  LeadCondition,
  LeadPriority,
  ProjectBrief,
  ScenarioConfig,
  SubBranch,
  SystemTexts,
} from '../types/bot.types.js';

// Lead facts for rules — only along the visited path (answers from an abandoned branch are excluded)
export interface LeadFacts {
  branch: Branch | '';
  subBranch: SubBranch | '';
  answerIds: Record<string, string | string[]>;
  textAnswers: Record<string, string>;
  hasFile: boolean;
}

export function matchesFacts(condition: LeadCondition, facts: LeadFacts): boolean {
  if (condition.branch !== undefined && condition.branch !== facts.branch) return false;
  if (condition.subBranch !== undefined && condition.subBranch !== facts.subBranch) return false;
  if (condition.hasFile === true && !facts.hasFile) return false;
  if (condition.filled !== undefined && !facts.textAnswers[condition.filled]) return false;
  if (condition.answer !== undefined) {
    const value = facts.answerIds[condition.answer.dependsOnKey];
    const ids = value === undefined ? [] : Array.isArray(value) ? value : [value];
    if (!ids.some((id) => condition.answer?.allowedOptionIds.includes(id))) return false;
  }
  return true;
}

// Extra feature for the client: project type is the first matching base rule; timeline is the sum with add-ons.
// No base rule (e.g. portfolio request, contacts) means no brief.
export function estimateBrief(rules: EstimateRule[], facts: LeadFacts): ProjectBrief | undefined {
  const matched = rules.filter((rule) => matchesFacts(rule.when, facts));
  const base = matched.find((rule) => rule.title !== undefined);
  if (base?.title === undefined) return undefined;
  const parts = [base, ...matched.filter((rule) => rule.title === undefined)];
  return {
    title: base.title,
    work: [...new Set(parts.map((rule) => rule.work))],
    minDays: parts.reduce((sum, rule) => sum + rule.minDays, 0),
    maxDays: parts.reduce((sum, rule) => sum + rule.maxDays, 0),
  };
}

// Extra feature for the manager: priority with reasons — a verdict that can be inspected by eye (P14)
export function leadPriority(priority: ScenarioConfig['priority'], facts: LeadFacts): LeadPriority {
  const matched = priority.rules.filter((rule) => matchesFacts(rule.when, facts));
  const score = matched.reduce((sum, rule) => sum + rule.weight, 0);
  const level = score >= priority.hotScore ? 'hot' : score <= priority.consultScore ? 'consult' : 'standard';
  return { level, reasons: matched.map((rule) => rule.reason) };
}

// Brief is sent to the client as a separate plain-text message
export function briefText(brief: ProjectBrief, texts: SystemTexts): string {
  const days = brief.minDays === brief.maxDays ? `${brief.minDays}` : `${brief.minDays}–${brief.maxDays}`;
  return [
    texts.briefTitle,
    '',
    brief.title,
    texts.briefWork,
    ...brief.work.map((w) => `• ${w}`),
    '',
    `${texts.briefTimeline} ${days} ${texts.briefDays}`,
    '',
    texts.briefDisclaimer,
  ].join('\n');
}
