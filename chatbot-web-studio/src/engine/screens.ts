import type { ScenarioConfig, StepNode, StepOption, UserSession } from '../types/bot.types.js';
import { followUpKey, stepWithLeadField, textAnswer, visibleOptions } from './answerQueries.js';
import { encodeCallback } from './callbackData.js';
import { escapeHtml } from './html.js';
import { fillTemplate, type TemplateVars } from './template.js';

// Matches Telegram's InlineKeyboardButton shape, keeping the core free of grammY (P9)
export type InlineButton = { text: string; callback_data: string } | { text: string; url: string };

export interface Screen {
  html: string;
  keyboard: InlineButton[][];
}

export function stepScreen(scenario: ScenarioConfig, session: UserSession, stepId: string, extra: TemplateVars = {}): Screen {
  const step = stepOf(scenario, stepId);
  const vars: TemplateVars = { ...baseVars(scenario, session), ...extra };
  if (step.type === 'portfolio_category') vars.cards = portfolioCards(scenario, step);
  return { html: fillTemplate(step.text, vars), keyboard: stepKeyboard(scenario, session, step) };
}

// "Other" follow-up prompt over a step: exit is in the same channel via a button (P39)
export function promptScreen(scenario: ScenarioConfig, stepId: string, promptText: string): Screen {
  const cancel = encodeCallback({ kind: 'callback', stepId, action: 'cancel_input' });
  return {
    html: escapeHtml(promptText),
    keyboard: [[{ text: scenario.texts.cancelInputButton, callback_data: cancel }]],
  };
}

export function stepKeyboard(scenario: ScenarioConfig, session: UserSession, step: StepNode): InlineButton[][] {
  const rows = visibleOptions(step, session).map((option) => [optionButton(session, step, option)]);
  const nav = navigationRow(scenario, session, step);
  return nav.length > 0 ? [...rows, nav] : rows;
}

function optionButton(session: UserSession, step: StepNode, option: StepOption): InlineButton {
  if (option.url !== undefined) return { text: option.label, url: option.url };
  const callback_data = encodeCallback({ kind: 'callback', stepId: step.id, optionId: option.id });
  return { text: optionText(session, step, option), callback_data };
}

function optionText(session: UserSession, step: StepNode, option: StepOption): string {
  if (step.type === 'multi_choice') {
    const selected = session.multiSelectBuffer[step.id] ?? [];
    if (option.isDoneButton === true) return selected.length > 0 ? `${option.label} (${selected.length})` : option.label;
    return `${selected.includes(option.id) ? '✅' : '⬜'} ${option.label}`;
  }
  if (step.type === 'sections_hub' && option.isDoneButton !== true) {
    const count = option.subCategoryId !== undefined
      ? (session.multiSelectBuffer[option.subCategoryId] ?? []).length
      : Number(session.customInputs[followUpKey(step.id, option.id)] !== undefined);
    return count > 0 ? `✅ ${option.label} (${count})` : option.label;
  }
  return option.label;
}

// S29: "Back" everywhere unless hidden by the step; "Main Menu" when depth >= 2 steps
function navigationRow(scenario: ScenarioConfig, session: UserSession, step: StepNode): InlineButton[] {
  if (step.hideBackButton === true) return [];
  const row: InlineButton[] = [
    { text: scenario.texts.backButton, callback_data: encodeCallback({ kind: 'callback', stepId: step.id, action: 'back' }) },
  ];
  if (session.historyStack.length >= 2) {
    row.push({ text: scenario.texts.menuButton, callback_data: encodeCallback({ kind: 'callback', stepId: step.id, action: 'home' }) });
  }
  return row;
}

function baseVars(scenario: ScenarioConfig, session: UserSession): TemplateVars {
  const nameKey = stepWithLeadField(scenario, 'name')?.saveKey;
  const name = nameKey ? textAnswer(session, nameKey) : undefined;
  const policyLabel = escapeHtml(scenario.texts.privacyLinkLabel);
  return {
    name: escapeHtml(name ?? session.firstName ?? ''),
    telegram: escapeHtml(scenario.contacts.telegram),
    phone: escapeHtml(scenario.contacts.phone),
    email: escapeHtml(scenario.contacts.email),
    // D3: privacy policy URL is set by the client in the spreadsheet; until then, plain label without a link
    privacy_link: scenario.privacyPolicyUrl
      ? `<a href="${escapeHtml(scenario.privacyPolicyUrl)}">${policyLabel}</a>`
      : policyLabel,
  };
}

// D5: card title from defaults; website URL can be added by the client in the spreadsheet
function portfolioCards(scenario: ScenarioConfig, step: StepNode): string {
  return scenario.portfolio
    .filter((card) => card.sphereId === step.portfolioSphereId)
    .sort((a, b) => a.order - b.order)
    .map((card) => {
      const title = escapeHtml(card.title);
      const site = card.siteUrl ? `<a href="${escapeHtml(card.siteUrl)}">${title}</a>` : title;
      const shot = card.imageUrl ? ` · <a href="${escapeHtml(card.imageUrl)}">screenshot</a>` : '';
      const head = `• ${site}${shot}`;
      return card.description ? `${head}\n${escapeHtml(card.description)}` : head;
    })
    .join('\n');
}

function stepOf(scenario: ScenarioConfig, stepId: string): StepNode {
  const step = scenario.steps[stepId];
  if (step === undefined) throw new Error(`Step "${stepId}" is missing from the scenario`);
  return step;
}
