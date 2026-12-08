import { GrammyError, type Bot, type Context } from 'grammy';
import type { TransitionEvent } from '../types/bot.types.js';
import { decodeCallback } from '../engine/callbackData.js';
import type { Clock, Journal, ScreenPort, UserRef } from '../engine/ports.js';
import type { InlineButton, Screen } from '../engine/screens.js';
import type { StepEngine } from '../engine/stepEngine.js';
import { milestone } from '../observability/milestones.js';

// P9: thin transport — converts updates into TransitionEvent and renders plans via ScreenPort.
// No questionnaire logic lives here. The bot operates only in private chats; it only posts to the manager group.
export function attachTelegramTransport(bot: Bot, engine: StepEngine, journal: Journal, clock: Clock): void {
  const chats = bot.chatType('private');
  const run = (ctx: Context, event: TransitionEvent): Promise<void> => handle(engine, ctx, event);

  chats.command('start', (ctx) => run(ctx, { kind: 'command', name: 'start' }));
  chats.command('menu', (ctx) => run(ctx, { kind: 'command', name: 'menu' }));
  chats.on('callback_query:data', (ctx) => {
    const decoded = decodeCallback(ctx.callbackQuery.data);
    return run(ctx, decoded.ok ? decoded.value : { kind: 'unknown_button' });
  });
  chats.on('message:text', (ctx) => run(ctx, { kind: 'text', text: ctx.message.text }));
  chats.on('message:document', (ctx) =>
    run(ctx, { kind: 'document', fileId: ctx.message.document.file_id, fileName: ctx.message.document.file_name ?? 'file' }),
  );
  chats.on('message', (ctx) => run(ctx, { kind: 'unsupported_message' }));

  bot.catch((error) => {
    journal.publish(
      milestone('fail', 'error', clock(), { where: 'telegram_update', updateId: error.ctx.update.update_id, detail: error.message }),
    );
  });
}

async function handle(engine: StepEngine, ctx: Context, event: TransitionEvent): Promise<void> {
  const from = ctx.from;
  if (from === undefined) return;
  const user: UserRef = {
    id: from.id,
    ...(from.username !== undefined ? { username: from.username } : {}),
    firstName: from.first_name,
  };
  const port = new TelegramScreenPort(ctx);
  try {
    await engine.handle(user, event, port);
  } finally {
    await port.finish();   // always answer callback queries so the client's button does not stay spinning
  }
}

class TelegramScreenPort implements ScreenPort {
  private answered = false;

  constructor(private readonly ctx: Context) {}

  async show(screen: Screen, editInPlace: boolean): Promise<void> {
    const options = {
      parse_mode: 'HTML' as const,
      reply_markup: { inline_keyboard: screen.keyboard },
      link_preview_options: { is_disabled: true },
    };
    if (editInPlace && this.ctx.callbackQuery?.message !== undefined) {
      try {
        await this.ctx.editMessageText(screen.html, options);
        return;
      } catch (error) {
        if (isNotModified(error)) return;
        // old message cannot be edited (deleted or too old) — fall back to sending a new message
      }
    }
    await this.ctx.reply(screen.html, options);
  }

  async updateKeyboard(keyboard: InlineButton[][]): Promise<void> {
    try {
      await this.ctx.editMessageReplyMarkup({ reply_markup: { inline_keyboard: keyboard } });
    } catch (error) {
      if (!isNotModified(error)) throw error;
    }
  }

  async notice(text: string): Promise<void> {
    await this.ctx.reply(text, { link_preview_options: { is_disabled: true } });
  }

  async toast(text: string): Promise<void> {
    if (this.ctx.callbackQuery === undefined || this.answered) return;
    this.answered = true;
    await this.ctx.answerCallbackQuery({ text });
  }

  async finish(): Promise<void> {
    if (this.ctx.callbackQuery === undefined || this.answered) return;
    this.answered = true;
    await this.ctx.answerCallbackQuery().catch(() => undefined);
  }
}

function isNotModified(error: unknown): boolean {
  return error instanceof GrammyError && error.description.includes('message is not modified');
}
