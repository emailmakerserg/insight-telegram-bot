import type { LeadCondition, ScenarioConfig } from '../types/bot.types.js';
import { SPHERES } from '../data/spheres.js';
import { COLUMNS, recordsOf, SETTINGS, SHEETS, type SheetTables } from './sheetLayout.js';

// What to append to the spreadsheet: sheet name, headers, and rows in header order
export interface SeedTable {
  name: string;
  headers: string[];
  rows: string[][];
  protectColumns: number;                          // first N columns are IDs: warn on edit (D12)
  choices?: { column: string; values: string[] };   // dropdown list for a column
}

// R5: the bot appends rows missing from the spreadsheet and leaves client edits untouched.
// New steps added in code appear in the sheet automatically; an empty "Portfolio" sheet gets the default cards.
export function missingSeed(scenario: ScenarioConfig, tables: SheetTables): SeedTable[] {
  const steps = Object.values(scenario.steps);
  const has = (sheet: string, ...columns: string[]): Set<string> =>
    new Set(recordsOf(tables[sheet]).map((r) => columns.map((c) => r.cells[c] ?? '').join('/')));

  const T = COLUMNS.texts;
  const knownTexts = has(SHEETS.texts, T.stepId);
  const texts = steps.filter((s) => !knownTexts.has(s.id)).map((s) => [s.id, s.sectionTitle, s.text]);

  const B = COLUMNS.buttons;
  const knownButtons = has(SHEETS.buttons, B.stepId, B.optionId);
  const buttons = steps.flatMap((s) =>
    (s.options ?? [])
      .filter((o) => !knownButtons.has(`${s.id}/${o.id}`))
      .map((o) => [s.id, o.id, o.label, o.followUpPrompt ?? '', o.replyText ?? '']),
  );

  const P = COLUMNS.portfolio;
  const portfolio = recordsOf(tables[SHEETS.portfolio]).length > 0
    ? []
    : scenario.portfolio.map((c) => [c.sphereId, String(c.order), c.title, c.description ?? '', c.siteUrl ?? '', c.imageUrl ?? '']);

  const S = COLUMNS.settings;
  const knownSettings = has(SHEETS.settings, S.key);
  const settings = SETTINGS.filter((d) => !knownSettings.has(d.key)).map((d) => [d.key, d.read(scenario), d.hint]);

  const E = COLUMNS.estimates;
  const knownRules = has(SHEETS.estimates, E.ruleId);
  const estimates = scenario.estimates
    .filter((r) => !knownRules.has(r.id))
    .map((r) => [r.id, describe(scenario, r.when), r.title ?? '', String(r.minDays), String(r.maxDays), r.work]);

  const all: SeedTable[] = [
    { name: SHEETS.texts, headers: [T.stepId, T.title, T.text], rows: texts, protectColumns: 1 },
    { name: SHEETS.buttons, headers: [B.stepId, B.optionId, B.label, B.prompt, B.reply], rows: buttons, protectColumns: 2 },
    {
      name: SHEETS.portfolio,
      headers: [P.sphere, P.order, P.title, P.description, P.site, P.image],
      rows: portfolio,
      protectColumns: 0,
      choices: { column: P.sphere, values: SPHERES.map((s) => s.key) },
    },
    { name: SHEETS.settings, headers: [S.key, S.value, S.hint], rows: settings, protectColumns: 1 },
    {
      name: SHEETS.estimates,
      headers: [E.ruleId, E.when, E.title, E.minDays, E.maxDays, E.work],
      rows: estimates,
      protectColumns: 2,
    },
  ];
  // Even a sheet with no rows is still created if it does not exist yet
  return all.filter((t) => t.rows.length > 0 || tables[t.name] === undefined);
}

// "When Applied" in human-readable form: menu, question, and button labels from the scenario
function describe(scenario: ScenarioConfig, when: LeadCondition): string {
  const steps = Object.values(scenario.steps);
  const parts: string[] = [];
  if (when.branch !== undefined) {
    const option = scenario.steps[scenario.menuStepId]?.options?.find((o) => o.setBranch === when.branch);
    parts.push(`branch "${option?.label ?? when.branch}"`);
  }
  if (when.subBranch !== undefined) {
    const option = steps.flatMap((s) => s.options ?? []).find((o) => o.setSubBranch === when.subBranch);
    parts.push(`site: "${option?.label ?? when.subBranch}"`);
  }
  if (when.answer !== undefined) {
    const { dependsOnKey, allowedOptionIds } = when.answer;
    const step = steps.find((s) => s.saveKey === dependsOnKey);
    const labels = allowedOptionIds.map((id) => step?.options?.find((o) => o.id === id)?.label ?? id);
    parts.push(`"${step?.sectionTitle ?? dependsOnKey}": ${labels.join(' or ')}`);
  }
  if (when.hasFile === true) parts.push('client attached a spec file');
  if (when.filled !== undefined) {
    const step = steps.find((s) => s.saveKey === when.filled);
    parts.push(`text answer to "${step?.sectionTitle ?? when.filled}"`);
  }
  return parts.join('; ');
}
