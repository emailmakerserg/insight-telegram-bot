import type { SystemTexts } from '../types/bot.types.js';

// Default system texts; the client can override them in the spreadsheet (T23)
export const systemTexts: SystemTexts = {
  backButton: '⬅️ Back',
  menuButton: '🏠 Main Menu',
  cancelInputButton: '⬅️ Cancel input',
  privacyLinkLabel: 'Privacy Policy',
  useButtons: 'Please choose an option using the buttons below the message.',
  sendText: 'Please send your answer as text.',
  chooseAtLeastOne: 'Please select at least one option',
  staleButton: 'That button is from a previous step — let’s continue from here',
  invalidPhone: 'That phone number looks invalid. Please enter a phone number, e.g.: +1 555 123-4567',
  inputTooLong: 'Your answer is too long — please shorten it.',
  inputExpired: 'A lot of time has passed — let’s repeat the question.',
  fileNotExpected: 'No file is needed right now — please choose an option using the buttons.',
  leadDelivered: 'All your information has been sent directly to a specialist — no middlemen or delays.',
  leadDelayed: 'Your request has been saved and will be passed to a specialist shortly.',
  briefTitle: '📋 Preliminary Brief for Your Project',
  briefWork: 'What will be included in the first stage:',
  briefTimeline: 'Estimated timeline:',
  briefDays: 'business days',
  briefDisclaimer:
    'This is a preliminary estimate based on your answers. A specialist will provide exact timelines and pricing after discussing the details.',
  messageRelayed: 'We have forwarded your message to a specialist — they will contact you on Telegram.',
  messageNotRelayed: 'Could not forward your message. Please contact us directly — details are in the "Contact Us" section.',
};

// Hints for the client in the "Settings" sheet: where each text appears in the bot
export const systemTextHints: Record<keyof SystemTexts, string> = {
  backButton: 'Button to return to the previous question',
  menuButton: 'Button to return to the main menu',
  cancelInputButton: 'Button shown under a text input prompt',
  privacyLinkLabel: 'Privacy policy link text in the first message',
  useButtons: 'Reply when the client sends text instead of clicking a button',
  sendText: 'Reply when a sticker or photo is sent instead of text',
  chooseAtLeastOne: 'Hint when nothing is selected in a multi-choice question',
  staleButton: 'Hint when clicking a button from an older message',
  invalidPhone: 'Reply for an invalid phone number',
  inputTooLong: 'Reply when the text input is too long',
  inputExpired: 'Reply if the client returns to a question after 24 hours',
  fileNotExpected: 'Reply when a file is sent unexpectedly',
  leadDelivered: 'Final screen line when the lead has reached the specialist',
  leadDelayed: 'Final screen line when the lead will be delivered shortly',
  briefTitle: 'Title of the brief the client receives after submitting a request',
  briefWork: 'Subtitle for the scope of work list in the brief',
  briefTimeline: 'Timeline label in the brief',
  briefDays: 'Timeline unit in the brief',
  briefDisclaimer: 'Disclaimer at the end of the brief',
  messageRelayed: 'Reply to the client when their message is forwarded to a specialist',
  messageNotRelayed: 'Reply to the client if forwarding the message failed',
};
