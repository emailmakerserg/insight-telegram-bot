import type { Api } from 'grammy';
import type { LeadDraft, UnitResult } from '../types/bot.types.js';
import type { DeliveryTarget } from './leadOutbox.js';
import { managerCard } from './managerCard.js';

// grammY types AbortSignal via the abort-controller shim, while at runtime it accepts Node's native AbortSignal
type GrammySignal = Parameters<Api['sendMessage']>[3];

// Target adapter for manager_chat: sends the lead card and spec files to the manager chat (T9)
export class ManagerChatDelivery implements DeliveryTarget {
  readonly name = 'manager_chat' as const;

  constructor(
    private readonly api: Api,
    private readonly chatId: number,
  ) {}

  async deliver(lead: LeadDraft, abort: AbortSignal): Promise<UnitResult<void>> {
    const signal = abort as unknown as GrammySignal;
    try {
      await this.api.sendMessage(
        this.chatId,
        managerCard(lead),
        { parse_mode: 'HTML', link_preview_options: { is_disabled: true } },
        signal,
      );
      for (const file of lead.uploadedFiles) {
        await this.api.sendDocument(this.chatId, file.fileId, { caption: `${file.fileName} · ${lead.leadId}` }, signal);
      }
      return { ok: true, value: undefined };
    } catch (error) {
      return { ok: false, code: 'TELEGRAM_SEND_FAILED', detail: error instanceof Error ? error.message : String(error) };
    }
  }
}
