import type { ScenarioConfig, SystemTexts } from '../types/bot.types.js';
import { systemTextHints } from '../data/systemTexts.js';

// Client spreadsheet layout (D12): five configuration sheets and a leads sheet.
// Apps Script does not know the layout — the bot creates sheets and headers (R5).
export const SHEETS = {
  texts: 'Texts',
  buttons: 'Buttons',
  portfolio: 'Portfolio',
  settings: 'Settings',
  estimates: 'Estimates',
  leads: 'Leads',
} as const;

export const COLUMNS = {
  texts: { stepId: 'Step ID', title: 'Lead Title', text: 'Message Text' },
  buttons: {
    stepId: 'Step ID',
    optionId: 'Button ID',
    label: 'Button Label',
    prompt: 'Follow-up Prompt',
    reply: 'Bot Reply After Click',
  },
  portfolio: {
    sphere: 'Industry',
    order: 'Order',
    title: 'Title',
    description: 'Description',
    site: 'Website URL',
    image: 'Screenshot URL',
  },
  settings: { key: 'Key', value: 'Value', hint: 'Description' },
  estimates: {
    ruleId: 'Rule ID',
    when: 'When Applied',
    title: 'Project Type',
    minDays: 'Min Days',
    maxDays: 'Max Days',
    work: 'Scope of Work',
  },
} as const;

// Sheet as read by Apps Script: headers and displayed cell values
export interface SheetTable {
  headers: string[];
  rows: string[][];
}
export type SheetTables = Partial<Record<string, SheetTable>>;

export interface SheetRecord {
  rowNumber: number;            // spreadsheet row number — for clear client-facing notes
  cells: Record<string, string>;
}

// Cells are read by column header: the client may reorder columns freely
export function recordsOf(table: SheetTable | undefined): SheetRecord[] {
  if (table === undefined) return [];
  return table.rows.map((row, i) => ({
    rowNumber: i + 2,
    cells: Object.fromEntries(table.headers.map((h, col) => [h.trim(), String(row[col] ?? '').trim()])),
  }));
}

// Setting: key in the "Settings" sheet, description, and location in the scenario
export interface SettingDef {
  key: string;
  hint: string;
  isUrl?: boolean;
  read(scenario: ScenarioConfig): string;
  write(scenario: ScenarioConfig, value: string): void;
}

const textSetting = (key: keyof SystemTexts): SettingDef => ({
  key: `text.${key}`,
  hint: systemTextHints[key],
  read: (s) => s.texts[key],
  write: (s, v) => {
    s.texts[key] = v;
  },
});

export const SETTINGS: SettingDef[] = [
  {
    key: 'contacts.telegram',
    hint: 'Studio Telegram handle on the "Contact Us" screen',
    read: (s) => s.contacts.telegram,
    write: (s, v) => {
      s.contacts.telegram = v;
    },
  },
  {
    key: 'contacts.phone',
    hint: 'Studio phone number on the "Contact Us" screen',
    read: (s) => s.contacts.phone,
    write: (s, v) => {
      s.contacts.phone = v;
    },
  },
  {
    key: 'contacts.email',
    hint: 'Studio email on the "Contact Us" screen',
    read: (s) => s.contacts.email,
    write: (s, v) => {
      s.contacts.email = v;
    },
  },
  {
    key: 'privacy_url',
    hint: 'Privacy policy page URL (https://...). Leave blank to show the label without a link',
    isUrl: true,
    read: (s) => s.privacyPolicyUrl ?? '',
    write: (s, v) => {
      s.privacyPolicyUrl = v;
    },
  },
  ...(Object.keys(systemTextHints) as (keyof SystemTexts)[]).map(textSetting),
];
