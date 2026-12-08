import type { Bot } from 'grammy';
import type { Clock, Journal } from '../engine/ports.js';
import { milestone } from '../observability/milestones.js';

// Leads go to the managers' group chat. Its ID is inconvenient to look up manually, so the bot reports it:
// logs every group addition to the journal, and when added by the owner, posts the ID directly in the group.
// The bot does not run the questionnaire in groups — the main transport only handles private chats.
export function attachGroupMembership(bot: Bot, journal: Journal, clock: Clock, adminChatId: number, managerChatId: number): void {
  bot.on('my_chat_member', async (ctx) => {
    const chat = ctx.myChatMember.chat;
    if (chat.type === 'private') return;
    const status = ctx.myChatMember.new_chat_member.status;
    const title = 'title' in chat ? chat.title : '';
    journal.publish(
      milestone('update', 'chat_membership', clock(), { chatId: chat.id, title, status, by: ctx.myChatMember.from.id }),
    );
    const joined = status === 'member' || status === 'administrator';
    if (joined && ctx.myChatMember.from.id === adminChatId) {
      await ctx.api.sendMessage(chat.id, groupIdNotice(chat.id, managerChatId));
    }
  });

  // Group upgraded to a supergroup — its ID changed, so leads sent to the old ID will stop arriving
  bot.on('message:migrate_to_chat_id', (ctx) => {
    const from = ctx.chat.id;
    const to = ctx.message.migrate_to_chat_id;
    const isManagerChat = from === managerChatId;
    journal.publish(milestone(isManagerChat ? 'fail' : 'update', 'chat_membership', clock(), { migratedFrom: from, chatId: to, isManagerChat }));
  });
}

export function groupIdNotice(chatId: number, managerChatId: number): string {
  if (chatId === managerChatId) return `Bot is in the group. Leads are already being delivered here (MANAGER_CHAT_ID=${chatId}).`;
  return [
    `Bot is in the group. This group's ID: ${chatId}`,
    '',
    'To deliver leads here, set this in .env on the server:',
    `MANAGER_CHAT_ID=${chatId}`,
    'and restart the service: systemctl restart studio-bot',
  ].join('\n');
}
