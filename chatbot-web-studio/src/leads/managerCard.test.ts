import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { LeadDraft } from '../types/bot.types.js';
import { managerCard } from './managerCard.js';

function lead(overrides: Partial<LeadDraft> = {}): LeadDraft {
  const base: LeadDraft = {
    leadId: '7:abc',
    isTest: false,
    createdAt: '2026-10-21T10:00:00.000Z',
    user: { id: 7, username: 'client' },
    branch: 'revamp',
    branchTitle: '🛠 Improve existing website',
    subBranch: '',
    contact: { name: 'John <b>', phone: '8 999 123-45-67', messengerIds: ['fm_whatsapp'] },
    lines: [{ stepId: 'revamp_cms', title: 'Website platform', value: 'Other: <Webflow>' }],
    answerIds: {},
    customInputs: {},
    uploadedFiles: [],
    priority: { level: 'standard', reasons: [] },
  };
  return Object.assign(base, overrides);
}

test('card escapes client input and provides one-click contact links', () => {
  const card = managerCard(lead());
  assert.match(card, /New lead: <b>🛠 Improve existing website<\/b>/);
  assert.match(card, /👤 John &lt;b&gt;/);
  assert.match(card, /<a href="https:\/\/wa\.me\/79991234567">WhatsApp<\/a>/);
  assert.match(card, /Telegram: @client/);
  assert.match(card, /<b>Website platform:<\/b> Other: &lt;Webflow&gt;/);
});

test('without username — links to profile by user ID', () => {
  const card = managerCard(lead({ user: { id: 7, firstName: 'John' } }));
  assert.match(card, /<a href="tg:\/\/user\?id=7">John<\/a>/);
});

test('long lead fits within Telegram message limit', () => {
  const lines = Array.from({ length: 40 }, (_, i) => ({ stepId: `s${i}`, title: `Question ${i}`, value: 'x'.repeat(500) }));
  const card = managerCard(lead({ lines }));
  assert.ok(card.length <= 4096, `length ${card.length}`);
  assert.match(card, /remaining answers are in the lead file/);
});

test('card displays priority with reasons and the estimate shown to the client', () => {
  const card = managerCard(
    lead({
      priority: { level: 'hot', reasons: ['uploaded a spec file', 'has a reference site or spec'] },
      brief: { title: 'Online store', work: [], minDays: 25, maxDays: 40 },
    }),
  );
  assert.match(card, /🔥 Hot: uploaded a spec file, has a reference site or spec/);
  assert.match(card, /⏱ Client estimate: Online store, 25–40 business days/);
});
