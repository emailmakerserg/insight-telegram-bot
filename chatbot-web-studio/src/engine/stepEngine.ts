import {
  SCHEMA_VERSION,
  type ScenarioConfig,
  type TransitionEffect,
  type TransitionEvent,
  type TransitionPlan,
  type UserSession,
} from '../types/bot.types.js';
import { milestone } from '../observability/milestones.js';
import { escapeHtml } from './html.js';
import type { Clock, Journal, LeadIntake, MessageRelay, ScenarioSource, ScreenPort, SessionStore, UserRef } from './ports.js';
import { promptScreen, stepScreen } from './screens.js';
import { newSession } from './session.js';
import type { TemplateVars } from './template.js';
import type { TransitionDecision } from './transitionDecision.js';

// Thin orchestrator for a single event: open session -> decide -> apply effects -> save -> render.
// TransitionDecision decides, the transport renders; this layer only owns the order of application (P15).
export class StepEngine {
  constructor(
    private readonly scenarios: ScenarioSource,
    private readonly decision: TransitionDecision,
    private readonly sessions: SessionStore,
    private readonly leads: LeadIntake,
    private readonly relay: MessageRelay,
    private readonly journal: Journal,
    private readonly clock: Clock,
  ) {}

  async handle(user: UserRef, event: TransitionEvent, port: ScreenPort): Promise<void> {
    const scenario = this.scenarios.current();
    const now = this.clock();
    const session = await this.openSession(user, scenario, now);
    const plan = this.decision.decide(scenario, session, event, now);

    // Lead is saved before the session: if the process crashes between them, a retry still records the lead instead of losing it
    const applied = await this.applyEffects(scenario, user, plan.effects);
    await this.sessions.save(plan.updatedSession);

    const from = session.currentStepId;
    const to = plan.updatedSession.currentStepId;
    if (from !== to) this.journal.publish(milestone('update', 'step_changed', now, { userId: user.id, from, to }));

    await this.show(scenario, plan, applied.vars, port);
    for (const text of applied.notices) await port.notice(text);
  }

  private async openSession(user: UserRef, scenario: ScenarioConfig, now: Date): Promise<UserSession> {
    const stored = await this.sessions.load(user.id);
    let session: UserSession;
    if (stored !== undefined && stored.schemaVersion === SCHEMA_VERSION) {
      session = stored;
    } else {
      // T6/P26: an outdated session schema is not migrated, it restarts with a journal entry
      if (stored !== undefined) {
        this.journal.publish(milestone('fail', 'error', now, { userId: user.id, reason: 'session_schema_changed' }));
      }
      session = newSession(user.id, now, scenario.entryStepId);
    }
    if (user.username !== undefined) session.username = user.username;
    else delete session.username;
    if (user.firstName !== undefined) session.firstName = user.firstName;
    else delete session.firstName;
    return session;
  }

  // Effect outcome determines what the client sees: final screen placeholder or message relay confirmation
  private async applyEffects(
    scenario: ScenarioConfig,
    user: UserRef,
    effects: TransitionEffect[],
  ): Promise<{ vars: TemplateVars; notices: string[] }> {
    const vars: TemplateVars = {};
    const notices: string[] = [];
    for (const effect of effects) {
      if (effect.type === 'publish_milestone') {
        this.journal.publish(effect.milestone);
        continue;
      }
      if (effect.type === 'relay_message') {
        const relayed = await this.relay.forward(user, effect.text, effect.stepTitle);
        if (!relayed.ok) {
          this.journal.publish(milestone('fail', 'error', this.clock(), { userId: user.id, where: 'relay', code: relayed.code }));
        }
        notices.push(relayed.ok ? scenario.texts.messageRelayed : scenario.texts.messageNotRelayed);
        continue;
      }
      const receipt = await this.leads.enqueue(effect.draft);
      if (!receipt.ok) {
        this.journal.publish(
          milestone('fail', 'error', this.clock(), { leadId: effect.draft.leadId, code: receipt.code, detail: receipt.detail }),
        );
      }
      // S31: "forwarded to a specialist" is shown only if the lead card was already delivered to the manager
      const reached = receipt.ok && receipt.value.delivered.includes('manager_chat');
      vars.delivery_status = escapeHtml(reached ? scenario.texts.leadDelivered : scenario.texts.leadDelayed);
    }
    return { vars, notices };
  }

  private async show(scenario: ScenarioConfig, plan: TransitionPlan, vars: TemplateVars, port: ScreenPort): Promise<void> {
    const session = plan.updatedSession;
    for (const action of plan.ui) {
      switch (action.type) {
        case 'render_step':
          await port.show(stepScreen(scenario, session, action.stepId, vars), action.editInPlace);
          break;
        case 'edit_markup':
          await port.updateKeyboard(stepScreen(scenario, session, action.stepId, vars).keyboard);
          break;
        case 'prompt_input':
          await port.show(promptScreen(scenario, action.stepId, action.promptText), action.editInPlace);
          break;
        case 'notice':
          await port.notice(action.text);
          break;
        case 'toast':
          await port.toast(action.text);
          break;
      }
    }
  }
}
