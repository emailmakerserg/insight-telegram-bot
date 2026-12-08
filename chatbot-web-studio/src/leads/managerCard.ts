import type { LeadDraft, LeadPriority } from '../types/bot.types.js';
import { escapeHtml } from '../engine/html.js';

type Person = LeadDraft['user'];

const MESSAGE_LIMIT = 4000;     // Telegram limit is 4096 — leave headroom for the card footer
const VALUE_LIMIT = 300;        // long free-text input is stored in full in the lead file and spreadsheet

// Lead card for the manager: who, one-click contact links, and selected answers. Pure function — testable without Telegram.
export function managerCard(lead: LeadDraft): string {
  const head = [
    `${lead.isTest ? '🧪 Test lead' : '🆕 New lead'}: <b>${escapeHtml(lead.branchTitle || 'no branch')}</b>`,
    '',
    `👤 ${escapeHtml(lead.contact.name || '—')}`,
    `📞 ${escapeHtml(lead.contact.phone || '—')}${whatsAppLink(lead.contact.phone)}`,
    `✈️ Telegram: ${telegramLink(lead.user)}`,
    '',
    ...assessment(lead),
  ];
  const tail = [
    ...(lead.uploadedFiles.length > 0 ? ['', `📎 Files: ${lead.uploadedFiles.length} — sent in the following messages`] : []),
    '',
    `<code>${escapeHtml(lead.leadId)}</code>`,
  ];

  const body: string[] = [];
  let length = [...head, ...tail].join('\n').length;
  for (const line of lead.lines) {
    const html = `<b>${escapeHtml(line.title)}:</b> ${escapeHtml(truncate(line.value))}`;
    if (length + html.length + 1 > MESSAGE_LIMIT) {
      body.push('… remaining answers are in the lead file');
      break;
    }
    body.push(html);
    length += html.length + 1;
  }
  return [...head, ...body, ...tail].join('\n');
}

const PRIORITY_TITLES: Record<LeadPriority['level'], string> = {
  hot: '🔥 Hot',
  standard: '⚡ Standard',
  consult: '❄️ Consultation needed',
};

export function priorityTitle(priority: LeadPriority): string {
  return PRIORITY_TITLES[priority.level];
}

export function estimateTitle(lead: LeadDraft): string {
  const brief = lead.brief;
  if (brief === undefined) return '';
  const days = brief.minDays === brief.maxDays ? `${brief.minDays}` : `${brief.minDays}–${brief.maxDays}`;
  return `${brief.title}, ${days} business days`;
}

// Extra feature for the manager: conversation starter — priority with reasons and the estimate shown to the client
function assessment(lead: LeadDraft): string[] {
  const reasons = lead.priority.reasons.length > 0 ? `: ${lead.priority.reasons.join(', ')}` : '';
  const lines = [`${priorityTitle(lead.priority)}${escapeHtml(reasons)}`];
  const estimate = estimateTitle(lead);
  if (estimate !== '') lines.push(`⏱ Client estimate: ${escapeHtml(estimate)}`);
  return [...lines, ''];
}

// S45: free-form client message outside the questionnaire — forwarded to the manager with a reply link
export function clientMessageCard(user: Person, text: string, stepTitle: string): string {
  return [
    `💬 Message from client ${telegramLink(user)}`,
    `<i>Screen: ${escapeHtml(stepTitle)}</i>`,
    '',
    escapeHtml(text),
  ].join('\n');
}

function telegramLink(user: Person): string {
  if (user.username) return `@${escapeHtml(user.username)}`;
  const name = escapeHtml(user.firstName ?? 'profile');
  return `<a href="tg://user?id=${user.id}">${name}</a>`;
}

// WhatsApp expects "7..." instead of a leading domestic "8..." for 11-digit numbers
function whatsAppLink(phone: string): string {
  let digits = phone.replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('8')) digits = `7${digits.slice(1)}`;
  return digits.length >= 10 ? ` · <a href="https://wa.me/${digits}">WhatsApp</a>` : '';
}

function truncate(value: string): string {
  return value.length > VALUE_LIMIT ? `${value.slice(0, VALUE_LIMIT)}…` : value;
}
