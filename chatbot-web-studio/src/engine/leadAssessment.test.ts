import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultScenario } from '../data/defaultScenario.js';
import { Dialog } from '../testing/dialog.js';
import { briefText } from './leadAssessment.js';

function newSite(): Dialog {
  return new Dialog().start().click('start', 'm_new');
}

function estimateRule(id: string) {
  const found = defaultScenario.estimates.find((r) => r.id === id);
  assert.ok(found, `missing estimate rule ${id}`);
  return found;
}

function priorityReason(id: string): string {
  const found = defaultScenario.priority.rules.find((r) => r.id === id);
  assert.ok(found, `missing priority rule ${id}`);
  return found.reason;
}

test('online store with ERP, shipping, and custom design: timeline is the sum of matched rules', () => {
  const d = newSite().click('ot_prod', 'yes', 'yes', 'yes', 'no', 'pf_search', 'pf_done', 'pv_none', 'pv_done', 'pc_100', 'pi_excel');
  d.click('hub_done', 'ds_custom', 'sr_help').leaveContacts();
  assert.deepEqual(d.lastLead.brief, {
    title: estimateRule('shop').title,
    work: ['shop', 'payment', 'delivery', 'erp', 'design_custom'].map((id) => estimateRule(id).work),
    minDays: 20 + 2 + 3 + 5 + 5,
    maxDays: 30 + 3 + 5 + 10 + 10,
  });
});

test('brief is sent to the client as a message right after the final screen', () => {
  const d = new Dialog().start().click('start', 'm_promo', 'pt_none', 'pt_done', 'ptype_seo', 'ptype_done', 'pcur_never', 'pcur_done');
  d.leaveContacts();
  const brief = d.lastLead.brief;
  assert.ok(brief);
  assert.deepEqual(d.ui, [
    { type: 'render_step', stepId: 'final_complete', editInPlace: true },
    { type: 'notice', text: briefText(brief, defaultScenario.texts) },
  ]);
  const t = defaultScenario.texts;
  assert.equal(
    briefText(brief, t),
    [
      t.briefTitle,
      '',
      estimateRule('promo').title,
      t.briefWork,
      `• ${estimateRule('promo').work}`,
      `• ${estimateRule('seo').work}`,
      '',
      `${t.briefTimeline} 3–5 ${t.briefDays}`,
      '',
      t.briefDisclaimer,
    ].join('\n'),
  );
});

test('answers from a branch abandoned via Back do not affect the estimate', () => {
  const d = newSite().click('ot_prod', 'yes', 'yes', 'yes').press('back').press('back').press('back').press('back');
  assert.equal(d.step, 'order_type');
  d.click('ot_srv', 'sp_build', 'ss_landing', 'sc_all', 'sc_done', 'no', 'no', 'pu_callback', 'hub_done', 'ds_modern', 'sr_help');
  d.leaveContacts();
  assert.deepEqual(d.lastLead.brief, {
    title: estimateRule('landing').title,
    work: [estimateRule('landing').work],
    minDays: 7,
    maxDays: 12,
  });
  assert.equal(d.lastLead.answerIds['prod_erp'], undefined, 'lead does not contain answers from the abandoned branch');
});

test('priority: ready materials and clear task produce a hot lead with reasons', () => {
  const d = new Dialog().start().click('start', 'm_revamp', 'rc_wp', 'rt_bugs', 'rt_done').type('https://site.example');
  d.click('rr_no', 'rs_none', 'rs_done', 'ra_all').leaveContacts();
  assert.deepEqual(d.lastLead.priority, {
    level: 'hot',
    reasons: [priorityReason('revamp_link'), priorityReason('access')],
  });
});

test('priority: mostly "not sure" answers produce consult priority', () => {
  const d = new Dialog().start().click('start', 'm_promo', 'pt_unknown', 'pt_done', 'ptype_unknown', 'ptype_done', 'pcur_consult', 'pcur_done');
  d.leaveContacts();
  assert.equal(d.lastLead.priority.level, 'consult');
  assert.equal(d.lastLead.brief?.title, estimateRule('promo').title);
});

test('portfolio request: no brief, standard priority', () => {
  const d = new Dialog().start().click('start', 'm_portfolio', 'psp_other').type('Veterinary clinic website');
  assert.equal(d.lastLead.brief, undefined);
  assert.deepEqual(d.lastLead.priority, { level: 'standard', reasons: [] });
  assert.ok(!d.ui.some((a) => a.type === 'notice'));
});
