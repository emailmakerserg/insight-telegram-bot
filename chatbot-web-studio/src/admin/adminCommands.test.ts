import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { LeadDraft, UnitResult } from '../types/bot.types.js';
import type { LeadIntake, LeadReceipt } from '../engine/ports.js';
import type { SyncReport } from '../cms/scenarioSync.js';
import { leadRow } from '../leads/sheetsLeadDelivery.js';
import { AdminCommands, testLeadDraft } from './adminCommands.js';

const NOW = new Date('2026-10-21T10:00:00.000Z');

const intake: LeadIntake & { drafts: LeadDraft[] } = {
  drafts: [],
  async enqueue(draft: LeadDraft): Promise<UnitResult<LeadReceipt>> {
    this.drafts.push(draft);
    return { ok: true, value: { leadId: draft.leadId, delivered: ['manager_chat'], pending: ['sheets'] } };
  },
};

const reloader = (result: UnitResult<SyncReport>) => ({ reload: async () => result });

test('/reload without a connected spreadsheet explains what to configure', async () => {
  const text = await new AdminCommands(undefined, intake, () => NOW).reload();
  assert.match(text, /GOOGLE_SCRIPT_WEBAPP_URL/);
});

test('/reload: reports applied changes and skipped rows', async () => {
  const admin = new AdminCommands(reloader({ ok: true, value: { seededRows: 3, notes: ['Texts, row 5: …'] } }), intake, () => NOW);
  const text = await admin.reload();
  assert.match(text, /✅ Changes from the spreadsheet have been applied/);
  assert.match(text, /New rows added to the spreadsheet: 3/);
  assert.match(text, /• Texts, row 5/);
});

test('/reload: on error, keeps previous texts and reports the reason', async () => {
  const admin = new AdminCommands(reloader({ ok: false, code: 'SHEETS_NOT_JSON', detail: 'check "Anyone" access' }), intake, () => NOW);
  assert.match(await admin.reload(), /❌ Changes were not applied[\s\S]*check "Anyone" access/);
});

test('/testlead: enqueues flagged lead into Outbox and reports delivery targets', async () => {
  const text = await new AdminCommands(undefined, intake, () => NOW).testLead({ id: 5, username: 'owner' });
  const draft = intake.drafts.at(-1);
  assert.equal(draft?.isTest, true);
  assert.match(text, /Delivered: manager chat/);
  assert.match(text, /Queued: spreadsheet/);
});

test('lead row for spreadsheet: Moscow time, test flag, line-by-line answers', () => {
  const draft = testLeadDraft({ id: 5, username: 'owner' }, NOW);
  const row = leadRow({ ...draft, lines: [...draft.lines, { stepId: 'x', title: 'Industry', value: 'Auto' }] }, 'Europe/Moscow');
  assert.deepEqual(row, [
    '21/10/2026, 13:00',
    draft.leadId,
    'yes',
    'Delivery check',
    '⚡ Standard',
    '',
    'Test client',
    '+1 555 000-0000',
    '@owner',
    'Check: Lead created via /testlead\nIndustry: Auto',
    '',
  ]);
});
