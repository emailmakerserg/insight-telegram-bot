import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCHEMA_VERSION, type ScenarioConfig, type StepNode } from '../types/bot.types.js';
import { defaultScenario } from '../data/defaultScenario.js';
import { systemTexts } from '../data/systemTexts.js';
import { checkScenario, validateScenario } from './scenarioValidator.js';

// Small but complete scenario: all step types, hub, conditional button, portfolio
function tinyScenario(): ScenarioConfig {
  return {
    schemaVersion: SCHEMA_VERSION,
    updatedAt: '2026-10-21T00:00:00.000Z',
    entryStepId: 'welcome',
    menuStepId: 'menu',
    contacts: { telegram: '@studio', phone: '+1 555 000-0000', email: 'studio@example.com' },
    texts: { ...systemTexts },
    portfolio: [{ sphereId: 'build', title: 'Site #1 – Turnkey Homes', order: 1 }],
    estimates: [],
    priority: { rules: [], hotScore: 2, consultScore: -2 },
    steps: {
      welcome: {
        id: 'welcome', sectionTitle: 'Privacy', text: 'Before we begin', type: 'single_choice',
        hideBackButton: true, options: [{ id: 'start', label: 'Start', nextStepId: 'menu' }],
      },
      menu: {
        id: 'menu', sectionTitle: 'Main Menu', text: 'How can we help?', type: 'single_choice',
        hideBackButton: true,
        options: [
          { id: 'm_new', label: 'Order a new website', nextStepId: 'order_type', setBranch: 'new_site' },
          { id: 'm_portf', label: 'Our portfolio', nextStepId: 'portf_build', setBranch: 'portfolio' },
        ],
      },
      order_type: {
        id: 'order_type', sectionTitle: 'Website Type', text: 'What will you showcase?', type: 'single_choice',
        saveKey: 'order_type', defaultNextStepId: 'hub',
        options: [
          { id: 'ot_prod', label: 'Products', setSubBranch: 'products' },
          { id: 'ot_srv', label: 'Services', setSubBranch: 'services' },
        ],
      },
      hub: {
        id: 'hub', sectionTitle: 'Site Sections', text: 'Which sections do you need?', type: 'sections_hub',
        saveKey: 'sections',
        options: [
          {
            id: 'hub_cat', label: 'Products & Services', subCategoryId: 'sec_cat',
            visibleIf: { dependsOnKey: 'order_type', allowedOptionIds: ['ot_prod'] },
          },
          { id: 'hub_other', label: 'Other', followUpPrompt: 'What other pages do you need?' },
          { id: 'hub_done', label: 'Done', isDoneButton: true, nextStepId: 'features' },
        ],
      },
      sec_cat: {
        id: 'sec_cat', sectionTitle: 'Products & Services', text: 'Select what you need', type: 'multi_choice',
        saveKey: 'sec_cat', hubParentId: 'hub',
        options: [
          { id: 'goods', label: 'Products (catalog)' },
          { id: 'save', label: 'Save and return', isDoneButton: true },
        ],
      },
      features: {
        id: 'features', sectionTitle: 'Features', text: 'Which features do you need?', type: 'multi_choice',
        saveKey: 'features', defaultNextStepId: 'name',
        options: [
          { id: 'search', label: 'Search' },
          { id: 'none', label: 'None', exclusive: true },
          { id: 'done', label: 'Done', isDoneButton: true },
        ],
      },
      name: {
        id: 'name', sectionTitle: 'Name', text: 'Your name:', type: 'text_input',
        saveKey: 'name', defaultNextStepId: 'complete',
      },
      complete: {
        id: 'complete', sectionTitle: 'Complete', text: 'Thank you for your request, {name}!', type: 'final_complete',
        hideBackButton: true, options: [{ id: 'to_menu', label: 'Back to main menu', nextStepId: 'menu' }],
      },
      portf_build: {
        id: 'portf_build', sectionTitle: 'Portfolio: Construction', text: 'Examples:', type: 'portfolio_category',
        portfolioSphereId: 'build',
        options: [
          { id: 'order', label: 'Order a service', nextStepId: 'order_type' },
          { id: 'open', label: 'Open website', url: 'https://example.com' },
        ],
      },
    },
  };
}

function stepOf(scenario: ScenarioConfig, id: string): StepNode {
  const step = scenario.steps[id];
  assert.ok(step, `fixture is missing step ${id}`);
  return step;
}

function codes(scenario: ScenarioConfig): string[] {
  return validateScenario(scenario).map((issue) => issue.code);
}

test('valid scenario passes without issues', () => {
  assert.deepEqual(validateScenario(tinyScenario()), []);
});

test('default scenario passes the validator', () => {
  assert.deepEqual(validateScenario(defaultScenario), []);
});

test('typo in a placeholder from the spreadsheet', () => {
  const s = tinyScenario();
  stepOf(s, 'complete').text = 'Thank you, {nmae}!';
  assert.ok(codes(s).includes('UNKNOWN_PLACEHOLDER'));
});

test('two steps claiming the client name field', () => {
  const s = tinyScenario();
  stepOf(s, 'name').leadField = 'name';
  s.steps['name2'] = { ...stepOf(s, 'name'), id: 'name2', saveKey: 'name2' };
  stepOf(s, 'features').defaultNextStepId = 'name2';
  stepOf(s, 'name2').defaultNextStepId = 'name';
  assert.ok(codes(s).includes('DUPLICATE_LEAD_FIELD'));
});

test('reference to a non-existent step', () => {
  const s = tinyScenario();
  stepOf(s, 'name').defaultNextStepId = 'nowhere';
  assert.ok(codes(s).includes('MISSING_TARGET'));
});

test('unreachable step', () => {
  const s = tinyScenario();
  s.steps['orphan'] = { id: 'orphan', sectionTitle: 'Orphan', text: 'Nobody can reach this', type: 'final_complete' };
  assert.deepEqual(validateScenario(s).filter((i) => i.code === 'UNREACHABLE_STEP').map((i) => i.stepId), ['orphan']);
});

test('condition referencing a non-existent option', () => {
  const s = tinyScenario();
  const hubCat = stepOf(s, 'hub').options?.[0];
  assert.ok(hubCat?.visibleIf);
  hubCat.visibleIf.allowedOptionIds = ['ot_hybrid'];
  assert.ok(codes(s).includes('UNKNOWN_CONDITION_OPTION'));
});

test('callback_data exceeding 64 bytes', () => {
  const s = tinyScenario();
  stepOf(s, 'features').options?.push({ id: 'x'.repeat(60), label: 'Long' });
  assert.ok(codes(s).includes('CALLBACK_TOO_LONG'));
});

test('ID containing a colon breaks callback format', () => {
  const s = tinyScenario();
  const option = stepOf(s, 'features').options?.[0];
  assert.ok(option);
  option.id = 'a:b';
  assert.ok(codes(s).includes('BAD_ID'));
});

test('multi_choice without a Done button', () => {
  const s = tinyScenario();
  const features = stepOf(s, 'features');
  features.options = features.options?.filter((o) => o.isDoneButton !== true);
  assert.ok(codes(s).includes('DONE_BUTTON_COUNT'));
});

test('text_input without a next step', () => {
  const s = tinyScenario();
  delete stepOf(s, 'name').defaultNextStepId;
  assert.ok(codes(s).includes('TEXT_INPUT_INCOMPLETE'));
});

test('empty button label from the spreadsheet', () => {
  const s = tinyScenario();
  const option = stepOf(s, 'menu').options?.[0];
  assert.ok(option);
  option.label = '   ';
  assert.ok(codes(s).includes('EMPTY_LABEL'));
});

test('portfolio card without a matching industry step', () => {
  const s = tinyScenario();
  s.portfolio.push({ sphereId: 'food', title: 'Site #1 – Cafe / Menu', order: 1 });
  assert.ok(codes(s).includes('ORPHAN_PORTFOLIO_CARD'));
});

test('checkScenario returns a result at the boundary instead of throwing', () => {
  const s = tinyScenario();
  s.entryStepId = 'missing';
  const result = checkScenario(s);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'SCENARIO_INVALID');
});

test('estimate rule with a typo in button ID or minDays > maxDays', () => {
  const s = tinyScenario();
  s.estimates.push({ id: 'x', when: { answer: { dependsOnKey: 'order_type', allowedOptionIds: ['ot_goods'] } }, minDays: 5, maxDays: 3, work: 'Work' });
  s.priority.rules.push({ id: 'y', when: { filled: 'nope' }, weight: 1, reason: 'reason' });
  const found = codes(s);
  assert.ok(found.includes('RULE_UNKNOWN_ANSWER'));
  assert.ok(found.includes('RULE_BAD_DAYS'));
  assert.equal(found.filter((c) => c === 'RULE_UNKNOWN_ANSWER').length, 2);
});
