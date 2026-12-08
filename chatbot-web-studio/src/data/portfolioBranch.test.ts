import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Dialog } from '../testing/dialog.js';
import { defaultScenario } from './defaultScenario.js';

function toSpheres(): Dialog {
  return new Dialog().start().click('start', 'm_portfolio');
}

test('industry card: PDF sites, style adaptation phrase, two buttons', () => {
  const d = toSpheres().click('psp_build');
  assert.equal(d.step, 'portf_build');
  assert.equal(
    d.html,
    'Here are a few website examples in construction and landscaping:\n' +
      '• Website #1 – Turnkey Homes\n• Website #2 – Paving &amp; Landscaping\n• Website #3 – Facade Insulation\n\n' +
      'Each website was built for specific client goals. We can adapt the style to your niche.',
  );
  assert.deepEqual(d.buttons, ['Order a service', 'Back to industries']);
});

test('S28: "Sports" has its own topic phrase and PDF titles (S37)', () => {
  const d = toSpheres().click('psp_sport');
  assert.match(d.html, /in sports and leisure/);
  assert.match(d.html, /Website #2 – Fitness Club/);
});

test('"Back to industries" returns to the list without growing history', () => {
  const d = toSpheres().click('psp_auto', 'to_spheres', 'psp_food', 'to_spheres');
  assert.equal(d.step, 'portfolio_spheres');
  assert.deepEqual(d.session.historyStack, ['main_menu']);
});

test('"Order a service" → service router → questionnaire; lead remembers portfolio industry', () => {
  const d = toSpheres().click('psp_repair', 'order');
  assert.equal(d.step, 'order_service_router');
  assert.equal(d.html, 'Great! Let’s figure out what you need:');
  d.click('revamp', 'rc_wp', 'rt_bugs', 'rt_done', 'rl_forgot', 'rr_yes', 'rs_none', 'rs_done', 'ra_all').leaveContacts();
  assert.equal(d.lastLead.branchTitle, '🛠 Improve an existing website');
  assert.equal(d.lastLead.lines.find((l) => l.title === 'Portfolio Industry')?.value, 'Renovation & Repair');
});

test('S43: "Other" request goes to manager as a standalone lead without contacts', () => {
  const d = toSpheres().click('psp_other');
  assert.equal(d.ui[0]?.type, 'prompt_input');
  d.type('Website for a vet clinic');
  assert.equal(d.step, 'portfolio_request');
  assert.equal(d.leads.length, 1);
  const lead = d.lastLead;
  assert.equal(lead.branchTitle, '📂 Our portfolio');
  assert.deepEqual(lead.contact, { name: '', phone: '', messengerIds: [] });
  assert.deepEqual(lead.user, { id: 42, username: 'client' });
  assert.deepEqual(lead.lines.map((l) => [l.title, l.value]), [['Portfolio Industry', 'Other: Website for a vet clinic']]);

  d.click('order');
  assert.equal(d.step, 'order_service_router');
  assert.deepEqual(d.session.customInputs, {}, 'request sent — session pass is closed');
});

test('from final questionnaire screen to portfolio', () => {
  const d = new Dialog().start().click('start', 'm_revamp', 'rc_wp', 'rt_bugs', 'rt_done', 'rl_forgot', 'rr_yes');
  d.click('rs_none', 'rs_done', 'ra_all').leaveContacts();
  assert.deepEqual(d.buttons, ['Return to main menu', 'Our portfolio', 'Contact directly']);
  d.click('fc_portfolio');
  assert.equal(d.step, 'portfolio_spheres');
  assert.equal(d.session.selectedBranch, 'portfolio');
});

test('D5: website link and screenshot from spreadsheet appear in card', () => {
  const scenario = structuredClone(defaultScenario);
  const card = scenario.portfolio.find((c) => c.sphereId === 'auto' && c.order === 1);
  assert.ok(card);
  card.siteUrl = 'https://auto.example.com';
  card.imageUrl = 'https://img.example.com/auto.png';
  const d = new Dialog(scenario).start().click('start', 'm_portfolio', 'psp_auto');
  assert.match(
    d.html,
    /• <a href="https:\/\/auto\.example\.com">Website #1 – Auto Repair Shop<\/a> · <a href="https:\/\/img\.example\.com\/auto\.png">screenshot<\/a>/,
  );
});
