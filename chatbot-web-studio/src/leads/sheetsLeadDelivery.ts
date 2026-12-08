import type { LeadDraft, UnitResult } from '../types/bot.types.js';
import { SHEETS } from '../cms/sheetLayout.js';
import type { SheetsGateway } from '../cms/sheetsGateway.js';
import type { DeliveryTarget } from './leadOutbox.js';
import { estimateTitle, priorityTitle } from './managerCard.js';

// Columns of the "Leads" sheet. New columns appear automatically: the script appends missing headers.
export const LEAD_COLUMNS = [
  'Date', 'Lead ID', 'Test', 'Branch', 'Priority', 'Timeline Estimate', 'Name', 'Phone', 'Telegram', 'Answers', 'Files',
];
const UNIQUE_COLUMN = 'Lead ID';

// P40: a spreadsheet row is a human-readable projection of the lead; the source of truth is the file in data/leads
export function leadRow(lead: LeadDraft, timeZone: string): string[] {
  const date = new Intl.DateTimeFormat('en-GB', { timeZone, dateStyle: 'short', timeStyle: 'short' }).format(
    new Date(lead.createdAt),
  );
  const telegram = lead.user.username ? `@${lead.user.username}` : `id ${lead.user.id}`;
  return [
    date,
    lead.leadId,
    lead.isTest ? 'yes' : '',                      // D28: test leads can be filtered out using this column
    lead.branchTitle,
    priorityTitle(lead.priority),
    estimateTitle(lead),
    lead.contact.name,
    lead.contact.phone,
    telegram,
    lead.lines.map((l) => `${l.title}: ${l.value}`).join('\n'),
    lead.uploadedFiles.map((f) => f.fileName).join(', '),
  ];
}

export class SheetsLeadDelivery implements DeliveryTarget {
  readonly name = 'sheets' as const;

  constructor(
    private readonly gateway: SheetsGateway,
    private readonly timeZone: string,
  ) {}

  async deliver(lead: LeadDraft, signal: AbortSignal): Promise<UnitResult<void>> {
    const result = await this.gateway.appendRow(SHEETS.leads, LEAD_COLUMNS, leadRow(lead, this.timeZone), UNIQUE_COLUMN, signal);
    return result.ok ? { ok: true, value: undefined } : result;
  }
}
