import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { ScenarioConfig } from '../types/bot.types.js';
import { defaultScenario } from '../data/defaultScenario.js';
import { stepScreen } from '../engine/screens.js';
import { newSession } from '../engine/session.js';
import { applySheets } from './scenarioOverlay.js';
import { COLUMNS, SHEETS, type SheetTables } from './sheetLayout.js';

const NOW = new Date('2026-10-21T12:00:00.000Z');
const T = COLUMNS.texts;
const B = COLUMNS.buttons;
const P = COLUMNS.portfolio;
const S = COLUMNS.settings;

function step(scenario: ScenarioConfig, id: string) {
  const found = scenario.steps[id];
  assert.ok(found, `missing step ${id}`);
  return found;
}

function option(scenario: ScenarioConfig, stepId: string, optionId: string) {
  const found = step(scenario, stepId).options?.find((o) => o.id === optionId);
  assert.ok(found, `missing button ${stepId}/${optionId}`);
  return found;
}

test('sheet texts and labels override defaults; empty cell keeps default', () => {
  const originalLabel = option(defaultScenario, 'main_menu', 'm_new').label;
  const tables: SheetTables = {
    [SHEETS.texts]: {
      headers: [T.stepId, T.title, T.text],
      rows: [
        ['main_menu', '', 'Good afternoon! How can we help?'],
        ['revamp_cms', 'Site CMS', ''],
      ],
    },
    [SHEETS.buttons]: {
      headers: [B.stepId, B.optionId, B.label, B.prompt, B.reply],
      rows: [
        ['main_menu', 'm_new', 'I want a new website', '', ''],
        ['revamp_cms', 'rc_other', '', 'What platform is the site built on?', ''],
        ['revamp_cms', 'rc_wp', '', '', 'WordPress — great choice!'],
      ],
    },
  };
  const { scenario, notes } = applySheets(defaultScenario, tables, NOW);
  assert.deepEqual(notes, []);
  assert.equal(step(scenario, 'main_menu').text, 'Good afternoon! How can we help?');
  assert.equal(step(scenario, 'revamp_cms').sectionTitle, 'Site CMS');
  assert.equal(step(scenario, 'revamp_cms').text, step(defaultScenario, 'revamp_cms').text);
  assert.equal(option(scenario, 'main_menu', 'm_new').label, 'I want a new website');
  assert.equal(option(scenario, 'revamp_cms', 'rc_other').followUpPrompt, 'What platform is the site built on?');
  assert.equal(option(scenario, 'revamp_cms', 'rc_wp').replyText, 'WordPress — great choice!');
  assert.equal(option(defaultScenario, 'main_menu', 'm_new').label, originalLabel, 'default scenario is not mutated');
});

test('reordered columns are still read by header name', () => {
  const tables: SheetTables = {
    [SHEETS.texts]: { headers: [T.text, T.stepId], rows: [['Hello!', 'main_menu']] },
  };
  assert.equal(step(applySheets(defaultScenario, tables, NOW).scenario, 'main_menu').text, 'Hello!');
});

test('invalid rows are skipped and reported in notes with row numbers', () => {
  const tables: SheetTables = {
    [SHEETS.texts]: {
      headers: [T.stepId, T.title, T.text],
      rows: [
        ['main_menu', '', 'Hello, {nmae}!'],
        ['no_such_step', '', 'Text'],
      ],
    },
    [SHEETS.buttons]: {
      headers: [B.stepId, B.optionId, B.label, B.prompt, B.reply],
      rows: [['revamp_cms', 'rc_wp', '', 'Which version?', '']],
    },
  };
  const { scenario, notes } = applySheets(defaultScenario, tables, NOW);
  assert.equal(step(scenario, 'main_menu').text, step(defaultScenario, 'main_menu').text);
  assert.deepEqual(notes, [
    'Texts, row 2: unknown placeholder {nmae} — keeping previous text',
    'Texts, row 3: step "no_such_step" not found — row skipped',
    'Buttons, row 2: this button has no text input — prompt not applied',
  ]);
});

test('settings: contacts and privacy policy URL appear on bot screens', () => {
  const tables: SheetTables = {
    [SHEETS.settings]: {
      headers: [S.key, S.value, S.hint],
      rows: [
        ['contacts.phone', '+1 555 000-0000', ''],
        ['privacy_url', 'https://studio.example/privacy', ''],
        ['text.backButton', '← Go back', ''],
      ],
    },
  };
  const { scenario, notes } = applySheets(defaultScenario, tables, NOW);
  assert.deepEqual(notes, []);
  const session = newSession(1, NOW, 'welcome_privacy');
  assert.match(stepScreen(scenario, session, 'contacts_screen').html, /\+1 555 000-0000/);
  assert.ok(
    stepScreen(scenario, session, 'welcome_privacy').html.includes(
      `<a href="https://studio.example/privacy">${scenario.texts.privacyLinkLabel}</a>`,
    ),
  );
  assert.equal(scenario.texts.backButton, '← Go back');
});

test('URL without https is not applied', () => {
  const tables: SheetTables = {
    [SHEETS.settings]: { headers: [S.key, S.value, S.hint], rows: [['privacy_url', 'studio.example/privacy', '']] },
  };
  const { scenario, notes } = applySheets(defaultScenario, tables, NOW);
  assert.equal(scenario.privacyPolicyUrl, undefined);
  assert.equal(notes.length, 1);
});

test('portfolio from the sheet completely replaces default cards', () => {
  const tables: SheetTables = {
    [SHEETS.portfolio]: {
      headers: [P.sphere, P.order, P.title, P.description, P.site, P.image],
      rows: [
        ['build', '2', 'Site #2 – Saunas', '', 'https://saunas.example', ''],
        ['build', '1', 'Site #1 – Cottages', 'Project catalog', '', 'ftp://bad'],
        ['space', '1', 'Space website', '', '', ''],
        ['', '', '', '', '', ''],
      ],
    },
  };
  const { scenario, notes } = applySheets(defaultScenario, tables, NOW);
  assert.deepEqual(scenario.portfolio, [
    { sphereId: 'build', title: 'Site #2 – Saunas', order: 2, siteUrl: 'https://saunas.example' },
    { sphereId: 'build', title: 'Site #1 – Cottages', order: 1, description: 'Project catalog' },
  ]);
  assert.equal(notes.length, 2, 'invalid link and unknown industry');
  const html = stepScreen(scenario, newSession(1, NOW, 'portf_build'), 'portf_build').html;
  assert.match(html, /• Site #1 – Cottages\nProject catalog\n• <a href="https:\/\/saunas\.example">Site #2 – Saunas<\/a>/);
});

test('Estimates sheet: studio updates days, scope of work, and project type; invalid days produce a note', () => {
  const E = COLUMNS.estimates;
  const tables: SheetTables = {
    [SHEETS.estimates]: {
      headers: [E.ruleId, E.when, E.title, E.minDays, E.maxDays, E.work],
      rows: [
        ['shop', '…', 'Turnkey online store', '25', '35', ''],
        ['erp', '…', 'ignored: add-on has no project type', '10', '7', 'ERP inventory sync'],
        ['landing', '…', '', '', '', ''],
      ],
    },
  };
  const { scenario, notes } = applySheets(defaultScenario, tables, NOW);
  const rule = (id: string) => scenario.estimates.find((r) => r.id === id);
  assert.deepEqual(
    { title: rule('shop')?.title, min: rule('shop')?.minDays, max: rule('shop')?.maxDays },
    { title: 'Turnkey online store', min: 25, max: 35 },
  );
  assert.equal(rule('erp')?.work, 'ERP inventory sync');
  assert.equal(rule('erp')?.title, undefined);
  assert.equal(rule('erp')?.minDays, 5, 'invalid days are not applied');
  assert.equal(rule('landing')?.minDays, 7, 'empty cells keep default values');
  assert.deepEqual(notes, ['Estimates, row 3: days must be integers with min <= max — keeping previous values']);
});
