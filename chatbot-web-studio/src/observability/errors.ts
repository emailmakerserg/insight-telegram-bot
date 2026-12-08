import { GrammyError, HttpError } from 'grammy';

// The bot token appears in every Telegram request URL and therefore in error messages.
// It must never reach logs: any "digits:string" pattern matching a token is masked.
const BOT_TOKEN = /\d{5,}:[A-Za-z0-9_-]{30,}/g;

export function withoutSecrets(text: string): string {
  return text.replace(BOT_TOKEN, '<token hidden>');
}

// Human-readable startup failure reason with a troubleshooting hint
export function describeStartupError(error: unknown): string {
  if (error instanceof HttpError) {
    const cause = error.error as { code?: unknown } | undefined;
    const code = typeof cause?.code === 'string' ? cause.code : 'network error';
    return withoutSecrets(
      `cannot reach Telegram API (${code}). Check from the server: curl -sS -m 10 https://api.telegram.org ` +
        '— see docs/DEPLOY_VDS.md, section "If the bot fails to start"',
    );
  }
  if (error instanceof GrammyError) {
    const hint = error.error_code === 401 || error.error_code === 404 ? ' — check BOT_TOKEN' : '';
    return withoutSecrets(`Telegram responded with error ${error.error_code}: ${error.description}${hint}`);
  }
  return withoutSecrets(error instanceof Error ? error.message : String(error));
}
