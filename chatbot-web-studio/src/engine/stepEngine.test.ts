import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { LeadDraft, Milestone, UnitResult, UserSession } from '../types/bot.types.js';
import { defaultScenario } from '../data/defaultScenario.js';
import type { Journal, LeadIntake, LeadReceipt, MessageRelay, ScreenPort, SessionStore, UserRef } from './ports.js';
import type { InlineButton, Screen } from './screens.js';
import { newSession } from './session.js';
import { StepEngine } from './stepEngine.js';
import { TransitionDecision } from './transitionDecision.js';

const NOW = new Date('2026-10-21T10:00:00.000Z');

class MemorySessions implements SessionStore {
  readonly byUser = new Map<number, UserSession>();
  async load(userId: number): Promise<UserSession | undefined> {
    return structuredClone(this.byUser.get(userId));
  }
  async save(session: UserSession): Promise<void> {
    this.byUser.set(session.userId, structuredClone(session));
  }
}

class FakeIntake implements LeadIntake {
  readonly drafts: LeadDraft[] = [];
  constructor(private readonly reachesManager: boolean) {}
  async enqueue(draft: LeadDraft): Promise<UnitResult<LeadReceipt>> {
    this.drafts.push(draft);
    const delivered = this.reachesManager ? (['manager_chat'] as const) : [];
    return { ok: true, value: { leadId: draft.leadId, delivered: [...delivered], pending: [] } };
  }
}

class RecordingPort implements ScreenPort {
  readonly shown: { screen: Screen; editInPlace: boolean }[] = [];
  readonly notices: string[] = [];
  async show(screen: Screen, editInPlace: boolean): Promise<void> {
    this.shown.push({ screen, editInPlace });
  }
  async updateKeyboard(_keyboard: InlineButton[][]): Promise<void> {}
  async notice(text: string): Promise<void> {
    this.notices.push(text);
  }
  async toast(_text: string): Promise<void> {}
}

class FakeRelay implements MessageRelay {
  readonly forwarded: { user: UserRef; text: string; stepTitle: string }[] = [];
  constructor(private readonly works: boolean) {}
  async forward(user: UserRef, text: string, stepTitle: string): Promise<UnitResult<void>> {
    this.forwarded.push({ user, text, stepTitle });
    return this.works ? { ok: true, value: undefined } : { ok: false, code: 'DOWN', detail: 'no connection' };
  }
}

class MemoryJournal implements Journal {
  readonly entries: Milestone[] = [];
  publish(milestone: Milestone): void {
    this.entries.push(milestone);
  }
}

function engineWith(
  sessions: SessionStore,
  intake: LeadIntake,
  journal = new MemoryJournal(),
  relay: MessageRelay = new FakeRelay(true),
): StepEngine {
  return new StepEngine(
    { current: () => defaultScenario },
    new TransitionDecision({ inputTtlMs: 60_000, maxInputChars: 1000, maxHistoryDepth: 50 }),
    sessions,
    intake,
    relay,
    journal,
    () => NOW,
  );
}

// Client is on the last question of the questionnaire
function sessionAtFinalTime(name: string): UserSession {
  const session = newSession(7, NOW, 'final_time');
  session.historyStack = ['main_menu', 'revamp_cms', 'final_name'];
  session.selectedBranch = 'revamp';
  session.answers['final_name'] = name;
  return session;
}

async function finishAnketa(reachesManager: boolean): Promise<{ port: RecordingPort; intake: FakeIntake }> {
  const sessions = new MemorySessions();
  await sessions.save(sessionAtFinalTime('John <script>'));
  const intake = new FakeIntake(reachesManager);
  const port = new RecordingPort();
  await engineWith(sessions, intake).handle({ id: 7 }, { kind: 'callback', stepId: 'final_time', optionId: 'ft_day' }, port);
  return { port, intake };
}

test('final screen: name is HTML-escaped, "forwarded" status shown after delivery to manager', async () => {
  const { port, intake } = await finishAnketa(true);
  assert.equal(intake.drafts.length, 1);
  const html = port.shown[0]?.screen.html ?? '';
  assert.ok(html.includes('John &lt;script&gt;'));
  assert.ok(html.includes(defaultScenario.texts.leadDelivered));
});

test('final screen: if lead card did not reach manager, honest delayed-delivery text is shown (S31)', async () => {
  const { port } = await finishAnketa(false);
  const html = port.shown[0]?.screen.html ?? '';
  assert.ok(html.includes(defaultScenario.texts.leadDelayed));
  assert.ok(!html.includes(defaultScenario.texts.leadDelivered));
});

test('session with outdated schema restarts and logs a fail milestone', async () => {
  const sessions = new MemorySessions();
  const old = { ...sessionAtFinalTime('John'), schemaVersion: 0 };
  await sessions.save(old);
  const journal = new MemoryJournal();
  await engineWith(sessions, new FakeIntake(true), journal).handle({ id: 7 }, { kind: 'text', text: 'hello' }, new RecordingPort());
  assert.equal(sessions.byUser.get(7)?.currentStepId, defaultScenario.entryStepId);
  assert.ok(journal.entries.some((m) => m.type === 'fail' && m.payload['reason'] === 'session_schema_changed'));
});

test('new user, /start: privacy screen shows plain label without link until policy URL is set (D3)', async () => {
  const port = new RecordingPort();
  await engineWith(new MemorySessions(), new FakeIntake(true)).handle({ id: 9, username: 'new' }, { kind: 'command', name: 'start' }, port);
  const screen = port.shown[0]?.screen;
  const startLabel = defaultScenario.steps['welcome_privacy']?.options?.find((o) => o.id === 'start')?.label ?? '';
  assert.ok(screen?.html.endsWith(defaultScenario.texts.privacyLinkLabel));
  assert.ok(!screen?.html.includes('<a href='));
  assert.deepEqual(screen?.keyboard, [[{ text: startLabel, callback_data: 'o:welcome_privacy:start' }]]);
});

test('S45: message from the menu is relayed to the manager and client receives confirmation', async () => {
  const sessions = new MemorySessions();
  await sessions.save(newSession(7, NOW, 'main_menu'));
  const relay = new FakeRelay(true);
  const port = new RecordingPort();
  await engineWith(sessions, new FakeIntake(true), new MemoryJournal(), relay).handle(
    { id: 7, username: 'client' },
    { kind: 'text', text: 'How much does a landing page cost?' },
    port,
  );
  const menuTitle = defaultScenario.steps['main_menu']?.sectionTitle ?? '';
  assert.deepEqual(relay.forwarded, [{ user: { id: 7, username: 'client' }, text: 'How much does a landing page cost?', stepTitle: menuTitle }]);
  assert.deepEqual(port.notices, [defaultScenario.texts.messageRelayed]);
  assert.equal(port.shown.length, 0, 'screen is not re-rendered — buttons stay above');
});

test('S45: manager unreachable — client is told how to reach out directly', async () => {
  const sessions = new MemorySessions();
  await sessions.save(newSession(7, NOW, 'contacts_screen'));
  const port = new RecordingPort();
  await engineWith(sessions, new FakeIntake(true), new MemoryJournal(), new FakeRelay(false)).handle(
    { id: 7 },
    { kind: 'text', text: 'Hello' },
    port,
  );
  assert.deepEqual(port.notices, [defaultScenario.texts.messageNotRelayed]);
});
