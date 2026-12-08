import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Dialog } from '../testing/dialog.js';

function toOrderType(): Dialog {
  return new Dialog().start().click('start', 'm_new');
}

// Products up to the hub: payments, shipping, inventory, CRM, features with "Other", variations, count, import
function productsToHub(d: Dialog): Dialog {
  d.click('yes', 'no', 'yes', 'no', 'pf_search', 'pf_other', 'pf_done').type('Product comparison');
  return d.click('pv_color', 'pv_done', 'pc_1k', 'pi_excel');
}

function lineValue(d: Dialog, title: string): string | undefined {
  return d.lastLead.lines.find((l) => l.title === title)?.value;
}

test('Products: full walkthrough with sections hub, skipping flows question', () => {
  const d = productsToHub(toOrderType().click('ot_prod'));
  assert.equal(d.step, 'site_sections_hub');
  assert.ok(d.buttons.includes('Services & Products'));
  assert.ok(!d.buttons.includes('Services'), 'S5: "Services" category is only for the services branch');

  d.click('hub_catalog', 'cat_goods', 'sec_catalog_save');
  assert.equal(d.step, 'site_sections_hub');
  assert.ok(d.buttons.includes('✅ Services & Products (1)'));

  d.click('hub_other').type('Blog').click('hub_done');
  assert.deepEqual(d.ui, [
    { type: 'notice', text: 'Thank you! Moving on to the next question.' },
    { type: 'render_step', stepId: 'design_style', editInPlace: false },
  ]);

  d.click('ds_modern');
  assert.equal(d.step, 'site_reference', 'hyb_flows skipped: branch is not hybrid');
  d.click('sr_help').leaveContacts();

  const lead = d.lastLead;
  assert.equal(lead.branchTitle, '🌐 Order a new website');
  assert.equal(lead.subBranch, 'products');
  assert.equal(lineValue(d, 'Store Features'), 'Product search, Other (enter manually): Product comparison');
  assert.equal(lineValue(d, 'Website Sections'), 'Services & Products: Products (if you have a catalog); ➕ Other: Blog');
  assert.equal(lineValue(d, '"Buy" and "Order" Flows'), undefined);
});

test('Services: "Other" industry, pop-up with details, hub without products, design question (S40)', () => {
  const d = toOrderType().click('ot_srv', 'sp_other').type('Vet clinic');
  d.click('ss_landing', 'sc_all', 'sc_done', 'no', 'no', 'pu_prices').type('3 pricing pop-ups');
  assert.equal(d.step, 'site_sections_hub');
  assert.ok(d.buttons.includes('Services'));
  assert.ok(!d.buttons.includes('Services & Products'));

  d.click('hub_services', 'svc_certs', 'sec_services_save', 'hub_done');
  assert.equal(d.step, 'design_style');
  d.click('ds_consult', 'sr_help').leaveContacts();

  assert.equal(d.lastLead.subBranch, 'services');
  assert.equal(lineValue(d, 'Service Industry'), 'Other: Vet clinic');
  assert.equal(lineValue(d, 'Pop-up Windows'), 'Yes, pop-ups with service details/pricing (specify how many): 3 pricing pop-ups');
  assert.equal(lineValue(d, 'Website Sections'), 'Services: Certificates');
  assert.equal(lineValue(d, 'Design'), 'I would like a consultation');
});

test('Products & Services: priority, industry, products sub-branch, and flows question (D10)', () => {
  const d = toOrderType().click('ot_hyb', 'hp_equal', 'sp_food');
  assert.equal(d.step, 'prod_payment');
  productsToHub(d).click('hub_done', 'ds_template');
  assert.equal(d.step, 'hyb_flows');
  d.click('hf_two', 'sr_help').leaveContacts();

  assert.equal(d.lastLead.subBranch, 'hybrid');
  assert.equal(lineValue(d, 'Business Industry'), 'Food / Delivery / Culinary');
  assert.equal(lineValue(d, '"Buy" and "Order" Flows'), 'Yes, two separate pages');
});

test('"Other" in site type leads straight to the hub with the full set of categories', () => {
  const d = toOrderType().click('ot_other').type('Online school');
  assert.equal(d.step, 'site_sections_hub');
  assert.ok(d.buttons.includes('Services & Products'));
});

test('spec file: accepted in response to "I have a detailed specification" and attached to the lead', () => {
  const d = toOrderType().click('ot_other').type('Online school').click('hub_done', 'ds_modern', 'sr_spec');
  assert.equal(d.ui[0]?.type, 'prompt_input');
  d.send({ kind: 'document', fileId: 'FILE-1', fileName: 'spec.pdf' });
  assert.equal(d.step, 'final_name');
  d.leaveContacts();
  assert.deepEqual(d.lastLead.uploadedFiles, [{ fileId: 'FILE-1', fileName: 'spec.pdf', stepId: 'site_reference' }]);
  assert.equal(lineValue(d, 'Reference Site / Spec'), 'I have a detailed specification: 📎 spec.pdf');
});

test('unsolicited file is rejected', () => {
  const d = toOrderType().send({ kind: 'document', fileId: 'FILE-1', fileName: 'spec.pdf' });
  assert.equal(d.step, 'order_type');
  assert.equal(d.session.uploadedFiles.length, 0);
});

test('"Back" from site_reference returns to design_style, skipping the bypassed flows question', () => {
  const d = productsToHub(toOrderType().click('ot_prod')).click('hub_done', 'ds_modern');
  assert.equal(d.step, 'site_reference');
  d.press('back');
  assert.equal(d.step, 'design_style');
});

test('hub subcategory can be closed empty', () => {
  const d = toOrderType().click('ot_srv', 'sp_auto', 'ss_multi', 'sc_copy', 'sc_done', 'yes', 'no', 'pu_callback');
  d.click('hub_legal', 'sec_legal_save');
  assert.equal(d.step, 'site_sections_hub');
  assert.ok(!d.ui.some((a) => a.type === 'toast'));
});

test('switching site type after "Back": answers from the abandoned branch do not leak into the lead', () => {
  const d = toOrderType().click('ot_prod', 'yes', 'yes').press('back').press('back').press('back');
  assert.equal(d.step, 'order_type');
  d.click('ot_srv', 'sp_build', 'ss_landing', 'sc_all', 'sc_done', 'no', 'no', 'pu_callback', 'hub_done', 'ds_modern', 'sr_help');
  d.leaveContacts();
  assert.equal(lineValue(d, 'Online Payments'), 'No');                 // srv_payment, not abandoned prod_payment
  assert.equal(d.lastLead.lines.filter((l) => l.title === 'Online Payments').length, 1);
  assert.equal(lineValue(d, 'Shipping Calculation'), undefined);
});
