import { join } from 'node:path';
import { Bot } from 'grammy';
import { AdminCommands } from './admin/adminCommands.js';
import { ScenarioSync } from './cms/scenarioSync.js';
import { SheetsGateway } from './cms/sheetsGateway.js';
import { defaultScenario } from './data/defaultScenario.js';
import type { Clock } from './engine/ports.js';
import { checkScenario } from './engine/scenarioValidator.js';
import { StepEngine } from './engine/stepEngine.js';
import { TransitionDecision } from './engine/transitionDecision.js';
import { parseEnv } from './env.js';
import { LeadFiles } from './leads/leadFiles.js';
import { LeadOutbox, type DeliveryTarget } from './leads/leadOutbox.js';
import { ManagerChatDelivery } from './leads/managerChatDelivery.js';
import { ManagerChatRelay } from './leads/managerChatRelay.js';
import { SheetsLeadDelivery } from './leads/sheetsLeadDelivery.js';
import { describeStartupError } from './observability/errors.js';
import { ConsoleJournal, milestone } from './observability/milestones.js';
import { FileSessionStore } from './storage/fileSessionStore.js';
import { attachAdminCommands } from './transport/adminTransport.js';
import { attachGroupMembership } from './transport/groupMembership.js';
import { attachTelegramTransport } from './transport/telegramTransport.js';

// P6: behavioral tuning constants live here in the composition root
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const HOUR = 60 * MINUTE;

const DATA_DIR = 'data';
const TIME_ZONE = 'Europe/Moscow';     // timezone for lead timestamps in the spreadsheet
const DECISION = {
  inputTtlMs: 24 * HOUR,               // text input timeout; after that, the question is asked again
  maxInputChars: 1000,
  maxHistoryDepth: 50,
};
const OUTBOX = {
  // P23: client waits for the final screen no longer than the manager-chat attempt; spreadsheet runs in background
  attemptTimeoutMs: { manager_chat: 5 * SECOND, sheets: 20 * SECOND },
  waitFor: ['manager_chat' as const],
  scanEveryMs: 15 * SECOND,
  scanJitterMs: 3 * SECOND,
  retryBaseMs: 30 * SECOND,
  retryCapMs: 30 * MINUTE,
  maxAttempts: 10,
};
const RELAY_TIMEOUT_MS = 5 * SECOND;   // S45: client waits for "forwarded to a specialist" confirmation
const SHEETS = {
  requestTimeoutMs: 20 * SECOND,       // Apps Script cold start takes a few seconds after idle
  sync: { everyMs: 3 * MINUTE, jitterMs: 30 * SECOND },
};

async function main(): Promise<void> {
  loadDotEnv();
  const env = parseEnv(process.env);
  if (!env.ok) return fail(`.env configuration: ${env.detail}`);
  const base = checkScenario(defaultScenario);
  if (!base.ok) return fail(`Scenario: ${base.detail}`);

  const clock: Clock = () => new Date();
  const journal = new ConsoleJournal();
  const apiRoot = env.value.telegramApiRoot;
  const bot = new Bot(env.value.botToken, apiRoot ? { client: { apiRoot } } : {});

  const { googleScriptWebAppUrl: sheetsUrl, webhookSecret } = env.value;
  const sheets = sheetsUrl && webhookSecret ? new SheetsGateway(sheetsUrl, webhookSecret, SHEETS.requestTimeoutMs) : undefined;
  const sync = sheets ? new ScenarioSync(base.value, sheets, SHEETS.sync, journal, clock) : undefined;

  const targets: DeliveryTarget[] = [new ManagerChatDelivery(bot.api, env.value.managerChatId)];
  if (sheets) targets.push(new SheetsLeadDelivery(sheets, TIME_ZONE));
  const outbox = new LeadOutbox(new LeadFiles(join(DATA_DIR, 'leads')), targets, OUTBOX, journal, clock);

  const engine = new StepEngine(
    sync ?? { current: () => base.value },
    new TransitionDecision(DECISION),
    new FileSessionStore(join(DATA_DIR, 'sessions')),
    outbox,
    new ManagerChatRelay(bot.api, env.value.managerChatId, RELAY_TIMEOUT_MS),
    journal,
    clock,
  );
  attachAdminCommands(bot, new AdminCommands(sync, outbox, clock), env.value.adminChatId);
  attachGroupMembership(bot, journal, clock, env.value.adminChatId, env.value.managerChatId);
  attachTelegramTransport(bot, engine, journal, clock);

  // P20: start bottom-up; if the spreadsheet is unavailable, the bot starts with the default scenario
  await sync?.reload();
  sync?.start();
  outbox.start();
  // OS signal stops polling; remaining services shut down below once the bot stops listening to Telegram
  process.once('SIGINT', () => void bot.stop());
  process.once('SIGTERM', () => void bot.stop());

  // Command menu hints in Telegram are a convenience, not a startup requirement: failures do not stop the bot
  await bot.api
    .setMyCommands([
      { command: 'start', description: 'Start over' },
      { command: 'menu', description: 'Main menu' },
    ])
    .catch((error: unknown) => {
      journal.publish(milestone('fail', 'error', clock(), { where: 'set_my_commands', detail: describeStartupError(error) }));
    });
  try {
    // Returns after bot.stop() on signal, or rejects if Telegram rejects the bot (e.g., revoked token)
    await bot.start({
      onStart: (me) => journal.publish(milestone('start', 'bot_started', clock(), { bot: me.username, sheets: sync !== undefined })),
    });
  } finally {
    // P20: shutdown mirrors startup. Once the bot stops listening for any reason, clear timers:
    // otherwise the process stays alive without polling and systemd will not restart it.
    await sync?.stop();
    await outbox.stop();
  }
}

function loadDotEnv(): void {
  try {
    process.loadEnvFile();
  } catch {
    // No .env file — configuration is read from the process environment
  }
}

function fail(message: string): void {
  console.error(message);
  process.exitCode = 1;
}

// Startup failure prints one readable line without the token; systemd will restart the process
await main().catch((error: unknown) => fail(`Bot stopped: ${describeStartupError(error)}`));
