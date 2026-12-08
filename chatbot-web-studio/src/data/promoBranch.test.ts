import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Dialog } from '../testing/dialog.js';

function toPromo(): Dialog {
  return new Dialog().start().click('start', 'm_promo');
}

function lineValue(d: Dialog, title: string): string | undefined {
  return d.lastLead.lines.find((l) => l.title === title)?.value;
}

function prompts(d: Dialog): string[] {
  return d.ui.flatMap((a) => (a.type === 'prompt_input' ? [a.promptText] : []));
}

test('Promotion: full walkthrough, platform links are prompted one by one', () => {
  const d = toPromo().click('pt_site', 'pt_2gis', 'pt_done');
  assert.deepEqual(prompts(d), ['Enter your website link:']);
  d.type('https://a.example');
  assert.deepEqual(prompts(d), ['Enter the link to your local directory profile:']);
  d.type('https://directory.example/a');
  assert.equal(d.step, 'promo_types');

  d.click('ptype_direct', 'ptype_seo', 'ptype_done', 'pcur_paid', 'pcur_done').type('Google Ads and Meta');
  assert.equal(d.step, 'promo_helped');
  d.click('phelp_no', 'phelp_done', 'pfmt_both', 'pgeo_city').type('Austin');
  d.click('pgoal_leads');
  assert.equal(d.step, 'promo_link');
  d.type('https://a.example').leaveContacts();

  assert.equal(d.lastLead.branchTitle, '📈 Website promotion');
  assert.equal(lineValue(d, 'What to Promote'), 'Website: https://a.example, Local directory profile: https://directory.example/a');
  assert.equal(lineValue(d, 'Promotion Types'), 'Search Ads (Google Ads / PPC), SEO promotion');
  assert.equal(lineValue(d, 'Current Promotion'), 'Yes, paid advertising: Google Ads and Meta');
  assert.equal(lineValue(d, 'Geography'), 'Single city: Austin');
  assert.equal(lineValue(d, 'Advertising Goals'), 'Leads');
  assert.equal(lineValue(d, 'Link for Analysis'), 'https://a.example');
});

test('S13: "Yes, but not sure" and "Promoted before" collect descriptions', () => {
  const d = toPromo().click('pt_unknown', 'pt_done', 'ptype_unknown', 'ptype_done', 'pcur_unsure', 'pcur_past', 'pcur_done');
  assert.deepEqual(prompts(d), ['Describe what you are currently doing:']);
  d.type('Someone manages our social media page');
  assert.deepEqual(prompts(d), ['Describe how you promoted previously:']);
  d.type('Flyers');
  assert.equal(d.step, 'promo_helped');
});

test('D9: newcomer after "Never promoted before" goes straight to contacts', () => {
  const d = toPromo().click('pt_none', 'pt_done', 'ptype_unknown', 'ptype_done', 'pcur_never', 'pcur_done');
  assert.equal(d.step, 'final_name');
  d.press('back');
  assert.equal(d.step, 'promo_current', '"Back" skips bypassed questions');
  d.click('pcur_done').leaveContacts();
  assert.equal(lineValue(d, 'Previous Promotion Help'), undefined);
  assert.equal(lineValue(d, 'Current Promotion'), 'Never promoted before, need help');
});

test('S41: "Never promoted before" clears "Yes, paid advertising" and vice versa', () => {
  const d = toPromo().click('pt_none', 'pt_done', 'ptype_seo', 'ptype_done', 'pcur_paid', 'pcur_seo', 'pcur_never');
  assert.deepEqual(d.session.multiSelectBuffer['promo_current'], ['pcur_never']);
  d.click('pcur_social');
  assert.deepEqual(d.session.multiSelectBuffer['promo_current'], ['pcur_social']);
});

test('"No website yet" clears selected platforms — no links are prompted', () => {
  const d = toPromo().click('pt_site', 'pt_social', 'pt_none', 'pt_done');
  assert.equal(d.step, 'promo_types');
  assert.deepEqual(d.session.answerIds['promo_targets'], ['pt_none']);
});

test('S42: link for analysis can be skipped via button', () => {
  const d = toPromo().click('pt_none', 'pt_done', 'ptype_seo', 'ptype_done', 'pcur_seo', 'pcur_done');
  d.click('phelp_yandex', 'phelp_done', 'pfmt_once', 'pgeo_russia', 'pgoal_all', 'plink_skip');
  assert.equal(d.step, 'final_name');
});

test('cancelling mid-link-queue returns to platforms with selections preserved', () => {
  const d = toPromo().click('pt_site', 'pt_2gis', 'pt_done').type('https://a.example').press('cancel_input');
  assert.equal(d.step, 'promo_targets');
  assert.equal(d.session.awaitingInput, undefined);
  assert.deepEqual(d.session.multiSelectBuffer['promo_targets'], ['pt_site', 'pt_2gis']);
  d.click('pt_done');
  assert.deepEqual(prompts(d), ['Enter your website link:'], 'queue starts over');
});

test('"Website promotion" button appears in main menu and on contacts screen', () => {
  const d = new Dialog().start().click('start');
  assert.ok(d.buttons.includes('📈 Website promotion'));
  d.click('m_contacts');
  assert.ok(d.buttons.includes('Website promotion'));
  d.click('c_promo');
  assert.equal(d.step, 'promo_targets');
});
