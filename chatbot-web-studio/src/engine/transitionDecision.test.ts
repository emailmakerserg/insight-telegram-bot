import { test } from 'node:test';
import assert from 'node:assert/strict';
import { defaultScenario } from '../data/defaultScenario.js';
import { Dialog, HOUR, decision } from '../testing/dialog.js';
import { newSession } from './session.js';

function stepTitle(stepId: string): string {
  return defaultScenario.steps[stepId]?.sectionTitle ?? '';
}

function optionLabel(stepId: string, optionId: string): string {
  return defaultScenario.steps[stepId]?.options?.find((o) => o.id === optionId)?.label ?? '';
}

// Shortcuts along the "Revamp" branch to the target step
function toRevampAccess(d: Dialog): Dialog {
  return d.start()
    .click('start', 'm_revamp', 'rc_wp', 'rt_bugs', 'rt_done')
    .type('https://site.example')
    .click('rr_no', 'rs_none', 'rs_done');
}

function toFinalTime(d: Dialog): Dialog {
  return toRevampAccess(d).click('ra_all').type('John').type('+1 555 123-4567').click('fm_telegram', 'fm_done');
}

test('full "Revamp" branch: follow-ups, URL, contacts, single lead', () => {
  const d = new Dialog().start().click('start', 'm_revamp', 'rc_other');
  assert.equal(d.session.awaitingInput?.saveKey, 'revamp_cms:rc_other');
  d.type('Webflow').click('rt_bugs', 'rt_other', 'rt_done').type('Speed up page load');
  assert.equal(d.step, 'revamp_link');
  d.type('https://site.example').click('rr_no', 'rs_none', 'rs_done', 'ra_all').type('John <b>');
  d.type('123');
  assert.equal(d.step, 'final_phone', 'invalid phone is rejected');
  assert.deepEqual(d.ui[0], { type: 'notice', text: defaultScenario.texts.invalidPhone });
  d.type('+1 555 123-4567').click('fm_telegram', 'fm_done', 'ft_day');

  assert.equal(d.step, 'final_complete');
  assert.equal(d.leads.length, 1);
  const lead = d.leads[0];
  assert.ok(lead);
  assert.match(lead.leadId, /^42:[0-9a-z]+$/);
  assert.equal(lead.branch, 'revamp');
  assert.equal(lead.branchTitle, optionLabel('main_menu', 'm_revamp'));
  assert.deepEqual(lead.user, { id: 42, username: 'client' });
  assert.deepEqual(lead.contact, {
    name: 'John <b>',
    phone: '+1 555 123-4567',
    messengerIds: ['fm_telegram'],
    preferredTimeId: 'ft_day',
  });
  assert.deepEqual(
    lead.lines.map((l) => [l.title, l.value]),
    [
      [stepTitle('revamp_cms'), `${optionLabel('revamp_cms', 'rc_other')}: Webflow`],
      [stepTitle('revamp_tasks'), `${optionLabel('revamp_tasks', 'rt_bugs')}, ${optionLabel('revamp_tasks', 'rt_other')}: Speed up page load`],
      [stepTitle('revamp_link'), 'https://site.example'],
      [stepTitle('revamp_rebuild'), optionLabel('revamp_rebuild', 'rr_no')],
      [stepTitle('revamp_seo'), optionLabel('revamp_seo', 'rs_none')],
      [stepTitle('revamp_access'), optionLabel('revamp_access', 'ra_all')],
      [stepTitle('final_messenger'), optionLabel('final_messenger', 'fm_telegram')],
      [stepTitle('final_time'), optionLabel('final_time', 'ft_day')],
    ],
  );
});

test('decision does not mutate the input session', () => {
  const session = newSession(42, new Date('2026-10-21T10:00:00.000Z'), defaultScenario.entryStepId);
  const before = structuredClone(session);
  decision.decide(defaultScenario, session, { kind: 'command', name: 'start' }, new Date());
  assert.deepEqual(session, before);
});

test('"Back" returns to the previous step and allows changing the answer', () => {
  const d = new Dialog().start().click('start', 'm_revamp', 'rc_wp');
  assert.equal(d.step, 'revamp_tasks');
  d.press('back');
  assert.equal(d.step, 'revamp_cms');
  assert.deepEqual(d.ui, [{ type: 'render_step', stepId: 'revamp_cms', editInPlace: true }]);
  d.click('rc_tilda');
  assert.equal(d.session.answerIds['revamp_cms'], 'rc_tilda');
  assert.deepEqual(d.session.historyStack, ['main_menu', 'revamp_cms']);   // menu starts a fresh run
});

test('"Main menu" starts a new run: answers and history are cleared', () => {
  const d = new Dialog().start().click('start', 'm_revamp', 'rc_wp', 'rt_bugs').press('home');
  assert.equal(d.step, 'main_menu');
  assert.deepEqual(d.session.answerIds, {});
  assert.deepEqual(d.session.multiSelectBuffer, {});
  assert.deepEqual(d.session.historyStack, []);
});

test('clicking a button on an older message does not mutate the session', () => {
  const d = new Dialog().start().click('start', 'm_revamp', 'rc_wp');
  const before = structuredClone(d.session);
  d.send({ kind: 'callback', stepId: 'revamp_cms', optionId: 'rc_tilda' });
  assert.deepEqual({ ...d.session, lastActivityAt: '' }, { ...before, lastActivityAt: '' });
  assert.deepEqual(d.ui[0], { type: 'toast', text: defaultScenario.texts.staleButton });
});

test('double-clicking the final questionnaire button produces only one lead', () => {
  const d = toFinalTime(new Dialog());
  d.send({ kind: 'callback', stepId: 'final_time', optionId: 'ft_day' });
  d.send({ kind: 'callback', stepId: 'final_time', optionId: 'ft_day' });
  assert.equal(d.leads.length, 1);
});

test('repeat questionnaire after completion creates a new lead with a new leadId and no stale answers', () => {
  const d = toFinalTime(new Dialog()).click('ft_day', 'fc_contacts');
  assert.equal(d.step, 'contacts_screen');
  assert.deepEqual(d.session.answerIds, {});
  d.click('c_revamp', 'rc_bitrix', 'rt_visual', 'rt_done', 'rl_down', 'rr_yes', 'rs_seo', 'rs_done', 'ra_none');
  d.type('Peter').type('+1 555 000-0000').click('fm_calls', 'fm_done', 'ft_any');
  assert.equal(d.leads.length, 2);
  const [first, second] = d.leads;
  assert.notEqual(first?.leadId, second?.leadId);
  assert.equal(second?.contact.name, 'Peter');
  assert.equal(second?.lines.find((l) => l.stepId === 'revamp_cms')?.value, optionLabel('revamp_cms', 'rc_bitrix'));
});

test('multi_choice: cannot proceed without selecting at least one option', () => {
  const d = new Dialog().start().click('start', 'm_revamp', 'rc_wp', 'rt_done');
  assert.equal(d.step, 'revamp_tasks');
  assert.deepEqual(d.ui, [{ type: 'toast', text: defaultScenario.texts.chooseAtLeastOne }]);
});

test('multi_choice: exclusive "None" clears other selections and is cleared by any other option', () => {
  const d = toRevampAccess(new Dialog()).press('back');
  assert.equal(d.step, 'revamp_seo');
  d.click('rs_none');                                  // uncheck previously selected "None"
  d.click('rs_direct', 'rs_seo');
  assert.deepEqual(d.session.multiSelectBuffer['revamp_seo'], ['rs_direct', 'rs_seo']);
  d.click('rs_none');
  assert.deepEqual(d.session.multiSelectBuffer['revamp_seo'], ['rs_none']);
  d.click('rs_direct');
  assert.deepEqual(d.session.multiSelectBuffer['revamp_seo'], ['rs_direct']);
  assert.deepEqual(d.ui, [{ type: 'edit_markup', stepId: 'revamp_seo' }]);
});

test('text_input with buttons: user can pick a button option instead of typing a URL', () => {
  const d = new Dialog().start().click('start', 'm_revamp', 'rc_wp', 'rt_bugs', 'rt_done', 'rl_forgot');
  assert.equal(d.step, 'revamp_rebuild');
  assert.equal(d.session.answerIds['revamp_link'], 'rl_forgot');
  assert.equal(d.session.awaitingInput, undefined);
});

test('canceling an "Other" follow-up returns to the step buttons (P39)', () => {
  const d = new Dialog().start().click('start', 'm_revamp', 'rc_other');
  assert.equal(d.ui[0]?.type, 'prompt_input');
  d.press('cancel_input');
  assert.equal(d.step, 'revamp_cms');
  assert.equal(d.session.awaitingInput, undefined);
  assert.deepEqual(d.ui, [{ type: 'render_step', stepId: 'revamp_cms', editInPlace: true }]);
});

test('free text mid-questionnaire: prompts to use buttons and resends the same step as a new message', () => {
  const d = new Dialog().start().click('start', 'm_revamp').type('how much does a website cost?');
  assert.equal(d.step, 'revamp_cms');
  assert.deepEqual(d.ui, [
    { type: 'notice', text: defaultScenario.texts.useButtons },
    { type: 'render_step', stepId: 'revamp_cms', editInPlace: false },
  ]);
  assert.deepEqual(d.plan?.effects, []);
});

test('S45: text in the main menu and after submitting a lead is relayed to the manager', () => {
  const d = new Dialog().start().click('start').type('  how much does a website cost?  ');
  assert.equal(d.step, 'main_menu');
  assert.deepEqual(d.ui, []);
  assert.deepEqual(d.plan?.effects, [{ type: 'relay_message', text: 'how much does a website cost?', stepTitle: stepTitle('main_menu') }]);
  toFinalTime(d.click('m_revamp').press('back').click('m_revamp')).click('ft_day').type('Can we do it faster?');
  assert.deepEqual(d.plan?.effects, [{ type: 'relay_message', text: 'Can we do it faster?', stepTitle: stepTitle('final_complete') }]);
});

test('expired input wait: question is asked again and the stale answer is not accepted', () => {
  const d = toRevampAccess(new Dialog()).click('ra_all').later(25 * HOUR).type('John');
  assert.equal(d.step, 'final_name');
  assert.equal(d.session.answers['final_name'], undefined);
  assert.equal(d.ui[0]?.type, 'notice');
  assert.ok(d.session.awaitingInput, 'input wait reopened');
  d.type('John');
  assert.equal(d.step, 'final_phone');
});

test('sticker during text input: asks for text and repeats the same prompt', () => {
  const d = new Dialog().start().click('start', 'm_revamp', 'rc_other').send({ kind: 'unsupported_message' });
  const prompt = defaultScenario.steps['revamp_cms']?.options?.find((o) => o.id === 'rc_other')?.followUpPrompt ?? '';
  assert.deepEqual(d.ui, [
    { type: 'notice', text: defaultScenario.texts.sendText },
    { type: 'prompt_input', promptText: prompt, stepId: 'revamp_cms', editInPlace: false },
  ]);
});
