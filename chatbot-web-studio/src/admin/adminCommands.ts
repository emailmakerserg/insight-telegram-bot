import type { LeadDelivery, LeadDraft, UnitResult } from '../types/bot.types.js';
import type { Clock, LeadIntake, UserRef } from '../engine/ports.js';
import type { SyncReport } from '../cms/scenarioSync.js';

export interface ScenarioReloader {
  reload(): Promise<UnitResult<SyncReport>>;
}

const TARGET_NAMES: Record<LeadDelivery, string> = { manager_chat: 'manager chat', sheets: 'spreadsheet' };
const MAX_NOTES = 15;

// R3: administration from Telegram — apply spreadsheet changes and verify lead delivery.
// Statistics live in the "Leads" sheet, so no separate screen in the bot is needed. Responses are plain text.
export class AdminCommands {
  constructor(
    private readonly sync: ScenarioReloader | undefined,
    private readonly intake: LeadIntake,
    private readonly clock: Clock,
  ) {}

  help(): string {
    return [
      'Admin commands:',
      '/reload — apply changes from Google Sheets now (otherwise applied automatically every few minutes)',
      '/testlead — send a test lead to verify delivery to the manager chat and spreadsheet',
    ].join('\n');
  }

  async reload(): Promise<string> {
    if (this.sync === undefined) {
      return 'Spreadsheet is not connected: set GOOGLE_SCRIPT_WEBAPP_URL and WEBHOOK_SECRET in .env and restart the bot.';
    }
    const result = await this.sync.reload();
    if (!result.ok) {
      return `❌ Changes were not applied; the bot is still running on previous texts.\nReason: ${result.detail || result.code}`;
    }
    const { seededRows, notes } = result.value;
    const lines = ['✅ Changes from the spreadsheet have been applied.'];
    if (seededRows > 0) lines.push(`New rows added to the spreadsheet: ${seededRows}.`);
    if (notes.length > 0) {
      lines.push('', 'Not applied:', ...notes.slice(0, MAX_NOTES).map((n) => `• ${n}`));
      if (notes.length > MAX_NOTES) lines.push(`… and ${notes.length - MAX_NOTES} more`);
    }
    return lines.join('\n');
  }

  async testLead(admin: UserRef): Promise<string> {
    const draft = testLeadDraft(admin, this.clock());
    const receipt = await this.intake.enqueue(draft);
    if (!receipt.ok) return `❌ Test lead was not saved: ${receipt.detail || receipt.code}`;
    const names = (targets: LeadDelivery[]): string => targets.map((t) => TARGET_NAMES[t]).join(', ') || '—';
    return [
      `🧪 Test lead ${draft.leadId}`,
      `Delivered: ${names(receipt.value.delivered)}`,
      `Queued: ${names(receipt.value.pending)} (spreadsheet is updated in the background; failures retry automatically)`,
    ].join('\n');
  }
}

// D28: test lead is flagged both on the manager card and in the "Test" column of the spreadsheet
export function testLeadDraft(admin: UserRef, now: Date): LeadDraft {
  return {
    leadId: `test:${now.getTime().toString(36)}`,
    isTest: true,
    createdAt: now.toISOString(),
    user: { id: admin.id, ...(admin.username ? { username: admin.username } : {}), ...(admin.firstName ? { firstName: admin.firstName } : {}) },
    branch: '',
    branchTitle: 'Delivery check',
    subBranch: '',
    contact: { name: 'Test client', phone: '+1 555 000-0000', messengerIds: [] },
    lines: [{ stepId: 'test', title: 'Check', value: 'Lead created via /testlead' }],
    answerIds: {},
    customInputs: {},
    uploadedFiles: [],
    priority: { level: 'standard', reasons: [] },
  };
}
