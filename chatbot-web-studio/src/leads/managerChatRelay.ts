import type { Api } from 'grammy';
import type { UnitResult } from '../types/bot.types.js';
import type { MessageRelay, UserRef } from '../engine/ports.js';
import { clientMessageCard } from './managerCard.js';

type GrammySignal = Parameters<Api['sendMessage']>[3];

// S45: single attempt with a timeout. This is not a lead — the client immediately sees the outcome
// and, on failure, gets direct contact info; no retry queue is needed here (P34).
export class ManagerChatRelay implements MessageRelay {
  constructor(
    private readonly api: Api,
    private readonly chatId: number,
    private readonly timeoutMs: number,
  ) {}

  async forward(user: UserRef, text: string, stepTitle: string): Promise<UnitResult<void>> {
    try {
      await this.api.sendMessage(
        this.chatId,
        clientMessageCard(user, text, stepTitle),
        { parse_mode: 'HTML', link_preview_options: { is_disabled: true } },
        AbortSignal.timeout(this.timeoutMs) as unknown as GrammySignal,
      );
      return { ok: true, value: undefined };
    } catch (error) {
      return { ok: false, code: 'TELEGRAM_SEND_FAILED', detail: error instanceof Error ? error.message : String(error) };
    }
  }
}
