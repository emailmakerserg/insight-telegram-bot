import type { LeadField, SystemTexts } from '../types/bot.types.js';

export type InputVerdict = { ok: true } | { ok: false; reason: keyof SystemTexts };

const PHONE_CHARS = /^[+\d\s().-]+$/;

// P14: input rule returns a verdict with a reason; reason is a SystemTexts key
export function checkInput(value: string, field: LeadField | undefined, maxChars: number): InputVerdict {
  if (value === '') return { ok: false, reason: 'sendText' };
  if (value.length > maxChars) return { ok: false, reason: 'inputTooLong' };
  if (field === 'phone' && !isPhone(value)) return { ok: false, reason: 'invalidPhone' };
  return { ok: true };
}

// D4: phone is required; the lead gets the client's Telegram handle automatically from the profile
function isPhone(value: string): boolean {
  const digits = value.replace(/\D/g, '');
  return PHONE_CHARS.test(value) && digits.length >= 10 && digits.length <= 15;
}
