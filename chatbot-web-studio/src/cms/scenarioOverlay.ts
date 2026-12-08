import type { PortfolioCard, ScenarioConfig } from '../types/bot.types.js';
import { MESSAGE_TEXT_MAX_CHARS, URL_PATTERN } from '../engine/scenarioValidator.js';
import { KNOWN_PLACEHOLDERS, placeholdersIn } from '../engine/template.js';
import { COLUMNS, recordsOf, SETTINGS, SHEETS, type SheetRecord, type SheetTables } from './sheetLayout.js';

export interface Overlay {
  scenario: ScenarioConfig;
  notes: string[];              // sheet entries that were not applied and why — for the /reload report
}

// Client edits overlaid on top of the default scenario. Structure (IDs, transitions, step types) lives only in code;
// the sheet supplies texts, labels, contacts, and portfolio. Empty cell = default value.
// Each value is validated independently: a typo in one row does not discard the remaining edits.
export function applySheets(base: ScenarioConfig, tables: SheetTables, now: Date): Overlay {
  const scenario = structuredClone(base);
  const notes: string[] = [];
  const note = (sheet: string, record: SheetRecord, message: string): void => {
    notes.push(`${sheet}, row ${record.rowNumber}: ${message}`);
  };

  const T = COLUMNS.texts;
  for (const record of recordsOf(tables[SHEETS.texts])) {
    const id = record.cells[T.stepId] ?? '';
    const step = scenario.steps[id];
    if (step === undefined) {
      if (id !== '') note(SHEETS.texts, record, `step "${id}" not found — row skipped`);
      continue;
    }
    const text = record.cells[T.text] ?? '';
    const problem = text === '' ? undefined : textProblem(text);
    if (problem !== undefined) note(SHEETS.texts, record, `${problem} — keeping previous text`);
    else if (text !== '') step.text = text;
    const title = record.cells[T.title] ?? '';
    if (title !== '') step.sectionTitle = title;
  }

  const B = COLUMNS.buttons;
  for (const record of recordsOf(tables[SHEETS.buttons])) {
    const stepId = record.cells[B.stepId] ?? '';
    const optionId = record.cells[B.optionId] ?? '';
    const option = scenario.steps[stepId]?.options?.find((o) => o.id === optionId);
    if (option === undefined) {
      if (stepId !== '' || optionId !== '') note(SHEETS.buttons, record, `button "${stepId} / ${optionId}" not found — row skipped`);
      continue;
    }
    const label = record.cells[B.label] ?? '';
    if (label !== '') option.label = label;
    const prompt = record.cells[B.prompt] ?? '';
    if (prompt !== '' && option.followUpPrompt === undefined) {
      note(SHEETS.buttons, record, 'this button has no text input — prompt not applied');
    } else if (prompt !== '') {
      option.followUpPrompt = prompt;
    }
    const reply = record.cells[B.reply] ?? '';
    if (reply !== '') option.replyText = reply;
  }

  const cards = portfolioCards(scenario, recordsOf(tables[SHEETS.portfolio]), (record, message) =>
    note(SHEETS.portfolio, record, message),
  );
  if (cards.length > 0) scenario.portfolio = cards;

  const S = COLUMNS.settings;
  const settings = new Map(SETTINGS.map((d) => [d.key, d]));
  for (const record of recordsOf(tables[SHEETS.settings])) {
    const key = record.cells[S.key] ?? '';
    const value = record.cells[S.value] ?? '';
    const setting = settings.get(key);
    if (setting === undefined) {
      if (key !== '') note(SHEETS.settings, record, `unknown key "${key}" — row skipped`);
      continue;
    }
    if (value === '') continue;
    if (setting.isUrl === true && !URL_PATTERN.test(value)) {
      note(SHEETS.settings, record, `"${value}" is not a valid https:// URL — not applied`);
      continue;
    }
    setting.write(scenario, value);
  }

  const E = COLUMNS.estimates;
  const rules = new Map(scenario.estimates.map((r) => [r.id, r]));
  for (const record of recordsOf(tables[SHEETS.estimates])) {
    const id = record.cells[E.ruleId] ?? '';
    const rule = rules.get(id);
    if (rule === undefined) {
      if (id !== '') note(SHEETS.estimates, record, `rule "${id}" not found — row skipped`);
      continue;
    }
    const minCell = record.cells[E.minDays] ?? '';
    const maxCell = record.cells[E.maxDays] ?? '';
    const min = days(minCell);
    const max = days(maxCell);
    if (minCell === '' && maxCell === '') {
      // empty — keep default timeline
    } else if (min === undefined || max === undefined || min > max) {
      note(SHEETS.estimates, record, 'days must be integers with min <= max — keeping previous values');
    } else {
      rule.minDays = min;
      rule.maxDays = max;
    }
    const work = record.cells[E.work] ?? '';
    if (work !== '') rule.work = work;
    const title = record.cells[E.title] ?? '';
    if (title !== '' && rule.title !== undefined) rule.title = title;   // project type applies only to base rules
  }

  scenario.updatedAt = now.toISOString();
  return { scenario, notes };
}

// Integer number of days from 0 to 999
function days(cell: string | undefined): number | undefined {
  const value = (cell ?? '').trim();
  return /^\d{1,3}$/.test(value) ? Number(value) : undefined;
}

function portfolioCards(
  scenario: ScenarioConfig,
  records: SheetRecord[],
  note: (record: SheetRecord, message: string) => void,
): PortfolioCard[] {
  const P = COLUMNS.portfolio;
  const spheres = new Set(Object.values(scenario.steps).flatMap((s) => (s.portfolioSphereId ? [s.portfolioSphereId] : [])));
  const cards: PortfolioCard[] = [];
  for (const record of records) {
    const sphereId = record.cells[P.sphere] ?? '';
    const title = record.cells[P.title] ?? '';
    if (sphereId === '' && title === '') continue;
    if (!spheres.has(sphereId)) {
      note(record, `unknown industry "${sphereId}" — card skipped`);
      continue;
    }
    if (title === '') {
      note(record, 'missing title — card skipped');
      continue;
    }
    const card: PortfolioCard = { sphereId, title, order: Number.parseInt(record.cells[P.order] ?? '', 10) || record.rowNumber };
    const description = record.cells[P.description] ?? '';
    if (description !== '') card.description = description;
    for (const [column, field] of [[P.site, 'siteUrl'], [P.image, 'imageUrl']] as const) {
      const url = record.cells[column] ?? '';
      if (url === '') continue;
      if (URL_PATTERN.test(url)) card[field] = url;
      else note(record, `"${url}" is not a valid https:// URL — link not applied`);
    }
    cards.push(card);
  }
  return cards;
}

function textProblem(text: string): string | undefined {
  if (text.length > MESSAGE_TEXT_MAX_CHARS) return `text exceeds ${MESSAGE_TEXT_MAX_CHARS} characters`;
  const known = new Set<string>(KNOWN_PLACEHOLDERS);
  const unknown = placeholdersIn(text).filter((p) => !known.has(p));
  if (unknown.length > 0) return `unknown placeholder {${unknown[0]}}`;
  return undefined;
}
