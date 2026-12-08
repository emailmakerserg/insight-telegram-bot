import { escapeHtml } from './html.js';

// Texts from the spreadsheet are plain text (R4). The bot escapes them itself and injects pre-rendered HTML placeholders,
// so a broken tag typed by the client will never break message delivery.
export const KNOWN_PLACEHOLDERS = [
  'name',
  'phone',
  'telegram',
  'email',
  'privacy_link',
  'delivery_status',
  'cards',
] as const;

export type Placeholder = (typeof KNOWN_PLACEHOLDERS)[number];
export type TemplateVars = Partial<Record<Placeholder, string>>;   // values are pre-rendered HTML

const PLACEHOLDER = /\{([a-z_]+)\}/g;

export function placeholdersIn(text: string): string[] {
  return [...text.matchAll(PLACEHOLDER)].map((m) => m[1] ?? '');
}

export function fillTemplate(text: string, vars: TemplateVars): string {
  let html = '';
  let last = 0;
  for (const match of text.matchAll(PLACEHOLDER)) {
    html += escapeHtml(text.slice(last, match.index));
    const value = vars[match[1] as Placeholder];
    html += value ?? escapeHtml(match[0]);
    last = match.index + match[0].length;
  }
  return html + escapeHtml(text.slice(last));
}
