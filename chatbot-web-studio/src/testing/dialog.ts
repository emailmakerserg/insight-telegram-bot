import type { LeadDraft, ScenarioConfig, TransitionEvent, TransitionPlan, UserSession } from '../types/bot.types.js';
import { defaultScenario } from '../data/defaultScenario.js';
import { stepKeyboard, stepScreen } from '../engine/screens.js';
import { newSession } from '../engine/session.js';
import { TransitionDecision } from '../engine/transitionDecision.js';

export const HOUR = 60 * 60 * 1000;
export const decision = new TransitionDecision({ inputTtlMs: 24 * HOUR, maxInputChars: 1000, maxHistoryDepth: 50 });

// Event-driven dialog runner: tests an entire branch end-to-end without Telegram or mocks
export class Dialog {
  session: UserSession;
  now = new Date('2026-10-21T10:00:00.000Z');
  plan: TransitionPlan | undefined;
  readonly leads: LeadDraft[] = [];

  constructor(readonly scenario: ScenarioConfig = defaultScenario) {
    this.session = newSession(42, this.now, scenario.entryStepId);
    this.session.username = 'client';
  }

  get step(): string {
    return this.session.currentStepId;
  }

  get ui(): TransitionPlan['ui'] {
    return this.plan?.ui ?? [];
  }

  get lastLead(): LeadDraft {
    const lead = this.leads.at(-1);
    if (lead === undefined) throw new Error('no leads recorded');
    return lead;
  }

  // Button labels on the current screen — as seen by the client
  get buttons(): string[] {
    const step = this.scenario.steps[this.step];
    if (step === undefined) throw new Error(`unknown step ${this.step}`);
    return stepKeyboard(this.scenario, this.session, step).flat().map((b) => b.text);
  }

  // HTML of the current screen — as sent by the transport
  get html(): string {
    return stepScreen(this.scenario, this.session, this.step).html;
  }

  send(event: TransitionEvent): this {
    this.now = new Date(this.now.getTime() + 1000);
    this.plan = decision.decide(this.scenario, this.session, event, this.now);
    this.session = this.plan.updatedSession;
    for (const effect of this.plan.effects) if (effect.type === 'enqueue_lead') this.leads.push(effect.draft);
    return this;
  }

  start(): this {
    return this.send({ kind: 'command', name: 'start' });
  }

  click(...optionIds: string[]): this {
    for (const optionId of optionIds) this.send({ kind: 'callback', stepId: this.step, optionId });
    return this;
  }

  press(action: 'back' | 'home' | 'cancel_input' | 'done'): this {
    return this.send({ kind: 'callback', stepId: this.step, action });
  }

  type(text: string): this {
    return this.send({ kind: 'text', text });
  }

  later(ms: number): this {
    this.now = new Date(this.now.getTime() + ms);
    return this;
  }

  // Shared final contact block
  leaveContacts(name = 'John', phone = '+1 555 123-4567'): this {
    return this.type(name).type(phone).click('fm_telegram', 'fm_done', 'ft_day');
  }
}
