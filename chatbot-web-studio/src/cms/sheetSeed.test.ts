import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultScenario } from '../data/defaultScenario.js';
import { applySheets } from './scenarioOverlay.js';
import { COLUMNS, SETTINGS, SHEETS, type SheetTables } from './sheetLayout.js';
import { missingSeed, type SeedTable } from './sheetSeed.js';

const NOW = new Date('2026-10-21T12:00:00.000Z');

// Spreadsheet as read back by the bot after seeding
function asTables(seed: SeedTable[]): SheetTables {
  return Object.fromEntries(seed.map((t) => [t.name, { headers: t.headers, rows: t.rows }]));
}

function seedOf(seed: SeedTable[], name: string): SeedTable | undefined {
  return seed.find((t) => t.name === name);
}

test('empty spreadsheet receives all sheets and all rows', () => {
  const seed = missingSeed(defaultScenario, {});
  const steps = Object.values(defaultScenario.steps);
  assert.deepEqual(seed.map((t) => t.name), [SHEETS.texts, SHEETS.buttons, SHEETS.portfolio, SHEETS.settings, SHEETS.estimates]);
  assert.equal(seedOf(seed, SHEETS.texts)?.rows.length, steps.length);
  assert.equal(seedOf(seed, SHEETS.buttons)?.rows.length, steps.flatMap((s) => s.options ?? []).length);
  assert.equal(seedOf(seed, SHEETS.portfolio)?.rows.length, defaultScenario.portfolio.length);
  assert.equal(seedOf(seed, SHEETS.settings)?.rows.length, SETTINGS.length);
  assert.equal(seedOf(seed, SHEETS.estimates)?.rows.length, defaultScenario.estimates.length);
});

test('"When Applied" in the Estimates sheet uses human-readable labels', () => {
  const rows = seedOf(missingSeed(defaultScenario, {}), SHEETS.estimates)?.rows ?? [];
  const when = (id: string): string | undefined => rows.find((row) => row[0] === id)?.[1];
  const steps = Object.values(defaultScenario.steps);
  const erpStep = steps.find((s) => s.saveKey === 'prod_erp');
  const erpYes = erpStep?.options?.find((o) => o.id === 'yes')?.label;
  assert.equal(when('erp'), `"${erpStep?.sectionTitle}": ${erpYes}`);

  const servicesLabel = steps.flatMap((s) => s.options ?? []).find((o) => o.setSubBranch === 'services')?.label;
  const structStep = steps.find((s) => s.saveKey === 'srv_structure');
  const landingLabel = structStep?.options?.find((o) => o.id === 'ss_landing')?.label;
  assert.equal(when('landing'), `site: "${servicesLabel}"; "${structStep?.sectionTitle}": ${landingLabel}`);

  const revampLabel = defaultScenario.steps[defaultScenario.menuStepId]?.options?.find((o) => o.setBranch === 'revamp')?.label;
  assert.equal(when('revamp'), `branch "${revampLabel}"`);
});

// P40: seed -> read -> overlay = original scenario; the spreadsheet loses nothing and adds nothing
test('round-trip: scenario loaded from a seeded spreadsheet matches the default scenario', () => {
  const tables = asTables(missingSeed(defaultScenario, {}));
  const { scenario, notes } = applySheets(defaultScenario, tables, NOW);
  assert.deepEqual(notes, []);
  assert.deepEqual({ ...scenario, updatedAt: '' }, { ...defaultScenario, updatedAt: '' });
});

test('fully seeded spreadsheet receives no additional rows', () => {
  const tables = asTables(missingSeed(defaultScenario, {}));
  assert.deepEqual(missingSeed(defaultScenario, tables), []);
});

test('only missing rows are appended; client edits remain untouched', () => {
  const tables = asTables(missingSeed(defaultScenario, {}));
  const texts = tables[SHEETS.texts];
  assert.ok(texts);
  texts.rows = texts.rows.filter((row) => row[0] !== 'promo_link');       // a new step appeared in code
  const edited = texts.rows.find((row) => row[0] === 'main_menu');
  assert.ok(edited);
  edited[2] = 'Good afternoon! How can we help?';

  const seed = missingSeed(defaultScenario, tables);
  assert.deepEqual(seed.map((t) => t.name), [SHEETS.texts]);
  assert.deepEqual(seed[0]?.rows.map((row) => row[0]), ['promo_link']);
});

test('client-filled portfolio is not overwritten with default cards', () => {
  const tables = asTables(missingSeed(defaultScenario, {}));
  const P = COLUMNS.portfolio;
  tables[SHEETS.portfolio] = {
    headers: [P.sphere, P.order, P.title, P.description, P.site, P.image],
    rows: [['build', '1', 'Site #1 – Cottages', '', '', '']],
  };
  assert.deepEqual(missingSeed(defaultScenario, tables), []);
});
