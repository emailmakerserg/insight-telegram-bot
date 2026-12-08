import type { LeadCondition, LeadField, ScenarioConfig, StepNode, StepOption, StepType, UnitResult } from '../types/bot.types.js';
import { CALLBACK_DATA_MAX_BYTES, ID_PATTERN, optionCallbackBytes } from './callbackData.js';
import { KNOWN_PLACEHOLDERS, placeholdersIn } from './template.js';

// Telegram message text length limit
export const MESSAGE_TEXT_MAX_CHARS = 4096;
export const URL_PATTERN = /^(https?|tg):\/\/\S+$/;

export interface ScenarioIssue {
  code: string;
  stepId?: string;
  detail: string;
}

type Check = (scenario: ScenarioConfig) => ScenarioIssue[];

// Scenario is validated as a whole before applying: at startup, on /reload from Sheets, and in tests.
// An invalid config is rejected — the bot keeps running on the previous one.
export function validateScenario(scenario: ScenarioConfig): ScenarioIssue[] {
  const checks: Check[] = [
    checkIdentity,
    checkReferences,
    checkStepShapes,
    checkConditions,
    checkLeadFields,
    checkTexts,
    checkPortfolio,
    checkRules,
    checkReachability,
  ];
  return checks.flatMap((check) => check(scenario));
}

export function checkScenario(scenario: ScenarioConfig): UnitResult<ScenarioConfig> {
  const issues = validateScenario(scenario);
  if (issues.length === 0) return { ok: true, value: scenario };
  const detail = issues.map((i) => `${i.stepId ?? '-'}: ${i.code} ${i.detail}`).join('; ');
  return { ok: false, code: 'SCENARIO_INVALID', detail };
}

function steps(scenario: ScenarioConfig): StepNode[] {
  return Object.values(scenario.steps);
}

function optionsOf(step: StepNode): StepOption[] {
  return step.options ?? [];
}

function checkIdentity(scenario: ScenarioConfig): ScenarioIssue[] {
  const issues: ScenarioIssue[] = [];
  const saveKeyOwners = new Map<string, string>();

  for (const [key, step] of Object.entries(scenario.steps)) {
    if (step.id !== key) {
      issues.push({ code: 'STEP_ID_MISMATCH', stepId: key, detail: `key "${key}", id "${step.id}"` });
    }
    if (!ID_PATTERN.test(step.id)) {
      issues.push({ code: 'BAD_ID', stepId: step.id, detail: 'only a-z, 0-9, _ are allowed' });
    }
    if (step.saveKey !== undefined) {
      const owner = saveKeyOwners.get(step.saveKey);
      if (owner !== undefined) {
        issues.push({ code: 'DUPLICATE_SAVE_KEY', stepId: step.id, detail: `"${step.saveKey}" is already used by ${owner}` });
      }
      saveKeyOwners.set(step.saveKey, step.id);
    }

    const seen = new Set<string>();
    for (const option of optionsOf(step)) {
      if (!ID_PATTERN.test(option.id)) {
        issues.push({ code: 'BAD_ID', stepId: step.id, detail: `option "${option.id}": only a-z, 0-9, _ are allowed` });
      }
      if (seen.has(option.id)) {
        issues.push({ code: 'DUPLICATE_OPTION_ID', stepId: step.id, detail: option.id });
      }
      seen.add(option.id);
      const bytes = optionCallbackBytes(step.id, option.id);
      if (bytes > CALLBACK_DATA_MAX_BYTES) {
        issues.push({ code: 'CALLBACK_TOO_LONG', stepId: step.id, detail: `${option.id}: ${bytes} bytes` });
      }
    }
  }
  return issues;
}

function checkReferences(scenario: ScenarioConfig): ScenarioIssue[] {
  const issues: ScenarioIssue[] = [];
  const exists = (id: string | undefined): boolean => id === undefined || id in scenario.steps;
  const missing = (stepId: string | undefined, field: string, target: string): void => {
    issues.push({ code: 'MISSING_TARGET', ...(stepId ? { stepId } : {}), detail: `${field} → "${target}"` });
  };

  if (!exists(scenario.entryStepId)) missing(undefined, 'entryStepId', scenario.entryStepId);
  if (!exists(scenario.menuStepId)) missing(undefined, 'menuStepId', scenario.menuStepId);

  for (const step of steps(scenario)) {
    if (!exists(step.defaultNextStepId)) missing(step.id, 'defaultNextStepId', step.defaultNextStepId ?? '');
    if (!exists(step.hubParentId)) missing(step.id, 'hubParentId', step.hubParentId ?? '');
    if (step.condition && !exists(step.condition.skipToStepId)) {
      missing(step.id, 'condition.skipToStepId', step.condition.skipToStepId);
    }
    for (const option of optionsOf(step)) {
      if (!exists(option.nextStepId)) missing(step.id, `${option.id}.nextStepId`, option.nextStepId ?? '');
      if (!exists(option.subCategoryId)) missing(step.id, `${option.id}.subCategoryId`, option.subCategoryId ?? '');
    }
  }
  return issues;
}

// Every step type must have a way forward (P39): otherwise the user would get stuck
function checkStepShapes(scenario: ScenarioConfig): ScenarioIssue[] {
  const issues: ScenarioIssue[] = [];
  const push = (step: StepNode, code: string, detail: string): void => {
    issues.push({ code, stepId: step.id, detail });
  };

  for (const step of steps(scenario)) {
    const options = optionsOf(step);
    const doneButtons = options.filter((o) => o.isDoneButton === true);

    if (step.type !== 'multi_choice' && options.some((o) => o.exclusive === true)) {
      push(step, 'EXCLUSIVE_OUTSIDE_MULTI', 'exclusive is only valid in multi_choice');
    }

    switch (step.type) {
      case 'single_choice':
      case 'portfolio_category':
      case 'final_complete':
      case 'text_input':
        if (step.type === 'single_choice' && options.length === 0) push(step, 'NO_OPTIONS', 'no buttons');
        if (step.type === 'portfolio_category' && step.portfolioSphereId === undefined) {
          push(step, 'PORTFOLIO_SPHERE_MISSING', 'portfolioSphereId is required');
        }
        if (step.type === 'text_input' && (step.saveKey === undefined || step.defaultNextStepId === undefined)) {
          push(step, 'TEXT_INPUT_INCOMPLETE', 'saveKey and defaultNextStepId are required');
        }
        for (const option of options) {
          if (option.url === undefined && (option.nextStepId ?? step.defaultNextStepId) === undefined) {
            push(step, 'NO_WAY_FORWARD', `button ${option.id} has no target step`);
          }
        }
        break;

      case 'multi_choice': {
        if (options.length === 0) push(step, 'NO_OPTIONS', 'no buttons');
        if (doneButtons.length !== 1) push(step, 'DONE_BUTTON_COUNT', `"Done" buttons: ${doneButtons.length}`);
        const done = doneButtons[0];
        if (done && (done.nextStepId ?? step.defaultNextStepId ?? step.hubParentId) === undefined) {
          push(step, 'NO_WAY_FORWARD', `button ${done.id} has no target step`);
        }
        break;
      }

      case 'sections_hub': {
        if (doneButtons.length !== 1) push(step, 'DONE_BUTTON_COUNT', `"Done" buttons: ${doneButtons.length}`);
        const done = doneButtons[0];
        if (done && (done.nextStepId ?? step.defaultNextStepId) === undefined) {
          push(step, 'NO_WAY_FORWARD', `button ${done.id} has no target step`);
        }
        for (const option of options) {
          if (option.isDoneButton === true || option.followUpPrompt !== undefined) continue;
          const sub = option.subCategoryId === undefined ? undefined : scenario.steps[option.subCategoryId];
          if (sub === undefined || sub.type !== 'multi_choice') {
            push(step, 'HUB_OPTION_INVALID', `${option.id}: hub category must point to a multi_choice step`);
          }
        }
        break;
      }
    }
  }
  return issues;
}

// Conditions compare only option IDs (T1): both key and ID must exist
function checkConditions(scenario: ScenarioConfig): ScenarioIssue[] {
  const issues: ScenarioIssue[] = [];
  const optionIdsByKey = new Map<string, Set<string>>();
  for (const step of steps(scenario)) {
    if (step.saveKey !== undefined) {
      optionIdsByKey.set(step.saveKey, new Set(optionsOf(step).map((o) => o.id)));
    }
  }

  const checkMatch = (stepId: string, where: string, key: string, allowed: string[]): void => {
    const known = optionIdsByKey.get(key);
    if (known === undefined) {
      issues.push({ code: 'UNKNOWN_CONDITION_KEY', stepId, detail: `${where}: no step with saveKey "${key}"` });
      return;
    }
    for (const id of allowed) {
      if (!known.has(id)) {
        issues.push({ code: 'UNKNOWN_CONDITION_OPTION', stepId, detail: `${where}: "${key}" has no option "${id}"` });
      }
    }
  };

  for (const step of steps(scenario)) {
    if (step.condition) {
      checkMatch(step.id, 'condition', step.condition.dependsOnKey, step.condition.allowedOptionIds);
    }
    for (const option of optionsOf(step)) {
      if (option.visibleIf) {
        checkMatch(step.id, `${option.id}.visibleIf`, option.visibleIf.dependsOnKey, option.visibleIf.allowedOptionIds);
      }
    }
  }
  return issues;
}

// Each lead field is filled by exactly one step of the matching type
const LEAD_FIELD_TYPES: Record<LeadField, StepType> = {
  name: 'text_input',
  phone: 'text_input',
  messengers: 'multi_choice',
  time: 'single_choice',
};

function checkLeadFields(scenario: ScenarioConfig): ScenarioIssue[] {
  const issues: ScenarioIssue[] = [];
  const owners = new Map<LeadField, string>();
  for (const step of steps(scenario)) {
    if (step.leadField === undefined) continue;
    const owner = owners.get(step.leadField);
    if (owner !== undefined) {
      issues.push({ code: 'DUPLICATE_LEAD_FIELD', stepId: step.id, detail: `"${step.leadField}" is already used by ${owner}` });
    }
    owners.set(step.leadField, step.id);
    if (step.type !== LEAD_FIELD_TYPES[step.leadField] || step.saveKey === undefined) {
      issues.push({
        code: 'LEAD_FIELD_SHAPE',
        stepId: step.id,
        detail: `"${step.leadField}" requires ${LEAD_FIELD_TYPES[step.leadField]} with saveKey`,
      });
    }
  }
  return issues;
}

// Client edits texts in the spreadsheet: empty, overlong, and typos in {placeholder} are caught before Telegram
function checkTexts(scenario: ScenarioConfig): ScenarioIssue[] {
  const issues: ScenarioIssue[] = [];
  const known = new Set<string>(KNOWN_PLACEHOLDERS);
  for (const [key, value] of Object.entries(scenario.texts)) {
    if (value.trim() === '') issues.push({ code: 'EMPTY_TEXT', detail: `system text ${key}` });
  }
  for (const step of steps(scenario)) {
    if (step.text.trim() === '') issues.push({ code: 'EMPTY_TEXT', stepId: step.id, detail: 'empty step text' });
    if (step.text.length > MESSAGE_TEXT_MAX_CHARS) {
      issues.push({ code: 'TEXT_TOO_LONG', stepId: step.id, detail: `${step.text.length} > ${MESSAGE_TEXT_MAX_CHARS}` });
    }
    for (const name of placeholdersIn(step.text)) {
      if (!known.has(name)) issues.push({ code: 'UNKNOWN_PLACEHOLDER', stepId: step.id, detail: `{${name}}` });
    }
    for (const option of optionsOf(step)) {
      if (option.label.trim() === '') issues.push({ code: 'EMPTY_LABEL', stepId: step.id, detail: option.id });
      if (option.replyText?.trim() === '') issues.push({ code: 'EMPTY_TEXT', stepId: step.id, detail: `${option.id}.replyText` });
      for (const url of [option.url, option.imageUrl]) {
        if (url !== undefined && !URL_PATTERN.test(url)) {
          issues.push({ code: 'BAD_URL', stepId: step.id, detail: `${option.id}: "${url}"` });
        }
      }
    }
  }
  if (scenario.privacyPolicyUrl !== undefined && !URL_PATTERN.test(scenario.privacyPolicyUrl)) {
    issues.push({ code: 'BAD_URL', detail: `privacyPolicyUrl: "${scenario.privacyPolicyUrl}"` });
  }
  return issues;
}

function checkPortfolio(scenario: ScenarioConfig): ScenarioIssue[] {
  const issues: ScenarioIssue[] = [];
  const spheres = new Set(steps(scenario).flatMap((s) => (s.portfolioSphereId ? [s.portfolioSphereId] : [])));
  for (const card of scenario.portfolio) {
    if (!spheres.has(card.sphereId)) {
      issues.push({ code: 'ORPHAN_PORTFOLIO_CARD', detail: `"${card.title}": no step for industry "${card.sphereId}"` });
    }
    for (const url of [card.siteUrl, card.imageUrl]) {
      if (url !== undefined && !URL_PATTERN.test(url)) {
        issues.push({ code: 'BAD_URL', detail: `card "${card.title}": "${url}"` });
      }
    }
  }
  return issues;
}

// Estimate and priority rules reference questions and buttons: a typo would silently make a rule dead
function checkRules(scenario: ScenarioConfig): ScenarioIssue[] {
  const issues: ScenarioIssue[] = [];
  const optionIdsByKey = new Map<string, Set<string>>();
  const textKeys = new Set<string>();
  for (const step of steps(scenario)) {
    if (step.saveKey === undefined) continue;
    optionIdsByKey.set(step.saveKey, new Set(optionsOf(step).map((o) => o.id)));
    if (step.type === 'text_input') textKeys.add(step.saveKey);
  }
  const checkWhen = (where: string, when: LeadCondition): void => {
    if (when.answer !== undefined) {
      const known = optionIdsByKey.get(when.answer.dependsOnKey);
      const unknown = when.answer.allowedOptionIds.filter((id) => !known?.has(id));
      if (known === undefined || unknown.length > 0) {
        issues.push({ code: 'RULE_UNKNOWN_ANSWER', detail: `${where}: ${when.answer.dependsOnKey} → ${unknown.join(', ') || '?'}` });
      }
    }
    if (when.filled !== undefined && !textKeys.has(when.filled)) {
      issues.push({ code: 'RULE_UNKNOWN_ANSWER', detail: `${where}: no text_input with saveKey "${when.filled}"` });
    }
  };

  const ids = new Set<string>();
  for (const rule of scenario.estimates) {
    if (!ID_PATTERN.test(rule.id) || ids.has(rule.id)) issues.push({ code: 'RULE_BAD_ID', detail: `estimate "${rule.id}"` });
    ids.add(rule.id);
    if (rule.minDays < 0 || rule.minDays > rule.maxDays) {
      issues.push({ code: 'RULE_BAD_DAYS', detail: `estimate ${rule.id}: ${rule.minDays}–${rule.maxDays}` });
    }
    if (rule.work.trim() === '') issues.push({ code: 'EMPTY_TEXT', detail: `estimate ${rule.id}: empty scope of work` });
    checkWhen(`estimate ${rule.id}`, rule.when);
  }
  for (const rule of scenario.priority.rules) checkWhen(`priority ${rule.id}`, rule.when);
  return issues;
}

function outgoing(step: StepNode): string[] {
  const targets = [step.defaultNextStepId, step.hubParentId, step.condition?.skipToStepId];
  for (const option of optionsOf(step)) targets.push(option.nextStepId, option.subCategoryId);
  return targets.filter((t): t is string => t !== undefined);
}

// A step unreachable from entry and menu is dead data
function checkReachability(scenario: ScenarioConfig): ScenarioIssue[] {
  const reached = new Set<string>();
  const queue = [scenario.entryStepId, scenario.menuStepId];
  while (queue.length > 0) {
    const id = queue.pop();
    if (id === undefined || reached.has(id)) continue;
    const step = scenario.steps[id];
    if (step === undefined) continue;
    reached.add(id);
    queue.push(...outgoing(step));
  }
  return steps(scenario)
    .filter((step) => !reached.has(step.id))
    .map((step) => ({ code: 'UNREACHABLE_STEP', stepId: step.id, detail: 'unreachable from entry and menu' }));
}
