import type { Bot, Context, NextFunction } from 'grammy';
import type { AdminCommands } from '../admin/adminCommands.js';

// Admin commands are accepted only from the owner's private chat (ADMIN_CHAT_ID).
// For all other users they fall through and are handled as regular text.
// Registered before the main transport so the text handler does not intercept commands.
export function attachAdminCommands(bot: Bot, admin: AdminCommands, adminChatId: number): void {
  const only = (run: (ctx: Context) => Promise<string>) => async (ctx: Context, next: NextFunction): Promise<void> => {
    if (ctx.chat?.type !== 'private' || ctx.chat.id !== adminChatId) return next();
    await ctx.reply(await run(ctx), { link_preview_options: { is_disabled: true } });
  };

  bot.command('admin', only(async () => admin.help()));
  bot.command('reload', only(() => admin.reload()));
  bot.command('testlead', only((ctx) => {
    const from = ctx.from;
    return admin.testLead({
      id: from?.id ?? adminChatId,
      ...(from?.username !== undefined ? { username: from.username } : {}),
      ...(from?.first_name !== undefined ? { firstName: from.first_name } : {}),
    });
  }));
}
