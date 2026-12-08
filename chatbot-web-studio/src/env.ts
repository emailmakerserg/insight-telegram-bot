import type { UnitResult } from './types/bot.types.js';

export interface AppEnv {
  botToken: string;
  adminChatId: number;
  managerChatId: number;
  googleScriptWebAppUrl?: string;
  webhookSecret?: string;
  telegramApiRoot?: string;
}

// @BotFather token format: "digits:string". The token itself is never printed in error messages.
const TOKEN_PATTERN = /^\d{5,}:[A-Za-z0-9_-]{30,}$/;

function toChatId(raw: string | undefined, name: string, issues: string[]): number | undefined {
  if (raw === undefined || raw.trim() === '') return undefined;
  const value = Number(raw.trim());
  // Groups and supergroups have negative chat_id (-100…), private chats have positive chat_id
  if (!Number.isSafeInteger(value) || value === 0) {
    issues.push(`${name}: expected a non-zero integer, got "${raw.trim()}"`);
    return undefined;
  }
  return value;
}

export function parseEnv(source: Record<string, string | undefined>): UnitResult<AppEnv> {
  const issues: string[] = [];

  const botToken = source['BOT_TOKEN']?.trim() ?? '';
  if (botToken === '') {
    issues.push('BOT_TOKEN: required (token from @BotFather)');
  } else if (!TOKEN_PATTERN.test(botToken)) {
    issues.push(
      botToken.includes('=')
        ? 'BOT_TOKEN: value contains the variable name — the line must be BOT_TOKEN=<token>, without repeating it'
        : 'BOT_TOKEN: does not look like a @BotFather token (expected format 123456789:AA…)',
    );
  }

  const adminChatId = toChatId(source['ADMIN_CHAT_ID'], 'ADMIN_CHAT_ID', issues);
  if (adminChatId === undefined) {
    issues.push('ADMIN_CHAT_ID: required (integer chat_id of the owner)');
  }

  const managerChatId =
    toChatId(source['MANAGER_CHAT_ID'], 'MANAGER_CHAT_ID', issues) ?? adminChatId;

  const googleScriptWebAppUrl = source['GOOGLE_SCRIPT_WEBAPP_URL']?.trim() || undefined;
  if (googleScriptWebAppUrl !== undefined && !googleScriptWebAppUrl.startsWith('https://')) {
    issues.push(
      googleScriptWebAppUrl.startsWith('AKfycb')
        ? 'GOOGLE_SCRIPT_WEBAPP_URL: deployment ID provided — full URL https://script.google.com/macros/s/<ID>/exec is required'
        : 'GOOGLE_SCRIPT_WEBAPP_URL: must start with https:// (or leave empty)',
    );
  }

  const webhookSecret = source['WEBHOOK_SECRET']?.trim() || undefined;
  if (googleScriptWebAppUrl !== undefined && (webhookSecret ?? '').length < 16) {
    issues.push('WEBHOOK_SECRET: required (at least 16 characters) when GOOGLE_SCRIPT_WEBAPP_URL is set');
  }

  // Optional custom Bot API proxy URL if the VPS provider blocks api.telegram.org (see docs/DEPLOY_VDS.md)
  const telegramApiRoot = source['TELEGRAM_API_ROOT']?.trim().replace(/\/+$/, '') || undefined;
  if (telegramApiRoot !== undefined && !telegramApiRoot.startsWith('https://')) {
    issues.push('TELEGRAM_API_ROOT: must start with https:// (or leave empty)');
  }

  if (issues.length > 0 || adminChatId === undefined) {
    return { ok: false, code: 'ENV_INVALID', detail: issues.join('; ') };
  }

  return {
    ok: true,
    value: {
      botToken,
      adminChatId,
      managerChatId: managerChatId ?? adminChatId,
      googleScriptWebAppUrl,
      webhookSecret,
      telegramApiRoot,
    },
  };
}
