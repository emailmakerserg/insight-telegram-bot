import type {
  AwaitingInputState,
  FollowUpTask,
  ProjectBrief,
  MilestoneKind,
  MilestoneType,
  ScenarioConfig,
  StepNode,
  StepOption,
  SystemTexts,
  TransitionEffect,
  TransitionEvent,
  TransitionPlan,
  UiAction,
  UserSession,
} from '../types/bot.types.js';
import { followUpKey, matchesAnswers, visibleOptions } from './answerQueries.js';
import { checkInput } from './inputRules.js';
import { briefText } from './leadAssessment.js';
import { composeLead } from './leadComposer.js';
import { clearRun } from './session.js';

export interface DecisionPolicy {
  inputTtlMs: number;          // how long to wait for a text answer (P38)
  maxInputChars: number;
  maxHistoryDepth: number;     // Back stack does not grow unboundedly (P1-12)
}

type CallbackEvent = Extract<TransitionEvent, { kind: 'callback' }>;

// P15: transition decision is a pure function. No network calls, no clock reads (now is passed in),
// and does not mutate the input session: the plan carries its updated copy, UI actions, and effects.
export class TransitionDecision {
  constructor(private readonly policy: DecisionPolicy) {}

  decide(scenario: ScenarioConfig, session: UserSession, event: TransitionEvent, now: Date): TransitionPlan {
    const fromButton = event.kind === 'callback' || event.kind === 'unknown_button';
    const turn = new Turn(scenario, structuredClone(session), now, this.policy, fromButton);
    turn.run(event);
    return turn.plan();
  }
}

// P16: per-decision state lives in a Turn instance rather than the long-lived TransitionDecision
class Turn {
  private readonly ui: UiAction[] = [];
  private readonly effects: TransitionEffect[] = [];

  constructor(
    private readonly scenario: ScenarioConfig,
    private readonly session: UserSession,
    private readonly now: Date,
    private readonly policy: DecisionPolicy,
    private readonly fromButton: boolean,
  ) {}

  plan(): TransitionPlan {
    return { updatedSession: this.session, ui: this.ui, effects: this.effects };
  }

  run(event: TransitionEvent): void {
    this.session.lastActivityAt = this.now.toISOString();
    if (event.kind === 'command' && event.name === 'start') return this.restart();
    if (!(this.session.currentStepId in this.scenario.steps)) {
      return this.goTo(this.scenario.menuStepId);   // step disappeared after a scenario update
    }
    switch (event.kind) {
      case 'command':
        return event.name === 'menu' ? this.goTo(this.scenario.menuStepId) : this.reshow();
      case 'callback':
        return this.onCallback(event);
      case 'unknown_button':
        return this.onStaleButton();
      case 'text':
        return this.onText(event.text);
      case 'document':
        return this.onDocument(event.fileId, event.fileName);
      case 'unsupported_message':
        return this.onUnsupported();
    }
  }

  // ── Events ──────────────────────────────────────────────────────────────

  private restart(): void {
    clearRun(this.session);
    this.session.startedAt = this.now.toISOString();
    this.session.currentStepId = this.scenario.entryStepId;
    this.milestone('start', 'session_started');
    this.arrive(this.scenario.entryStepId);
  }

  private onCallback(event: CallbackEvent): void {
    if (event.stepId !== this.session.currentStepId) return this.onStaleButton();
    const step = this.current();
    const option = event.optionId === undefined
      ? undefined
      : visibleOptions(step, this.session).find((o) => o.id === event.optionId);
    if (event.optionId !== undefined && option === undefined) return this.onStaleButton();

    delete this.session.awaitingInput;   // clicking a button on the current step cancels pending input (P39)

    switch (event.action) {
      case 'back':
        return this.goBack();
      case 'home':
        return this.goTo(this.scenario.menuStepId);
      case 'cancel_input':
        return step.type === 'text_input' ? this.goBack() : this.redraw();
      case 'done': {
        const done = step.options?.find((o) => o.isDoneButton === true);
        return done ? this.onOption(step, done) : this.redraw();
      }
    }
    return option ? this.onOption(step, option) : this.redraw();
  }

  // Double clicks and clicks on older messages: session stays unchanged, current step is shown again
  private onStaleButton(): void {
    this.toast('staleButton');
    this.reshow(false);
  }

  private onText(text: string): void {
    const waiting = this.session.awaitingInput;
    if (waiting === undefined) return this.onFreeText(text);
    if (new Date(waiting.expiresAt) <= this.now) {
      delete this.session.awaitingInput;
      this.milestone('fail', 'input_expired', { stepId: waiting.stepId });
      this.notice('inputExpired');
      return this.reshow(false);
    }
    const step = this.step(waiting.stepId);
    const value = text.trim();
    const field = this.isOwnInput(step, waiting) ? step.leadField : undefined;
    const verdict = checkInput(value, field, this.policy.maxInputChars);
    if (!verdict.ok) {
      this.notice(verdict.reason);
      return this.repeatPrompt(step, waiting);
    }
    this.acceptInput(step, waiting, value);
  }

  // S45: "write here, the bot is always online" — where the step promises this, text is relayed to the manager;
  // mid-questionnaire, prompt the user to use buttons
  private onFreeText(text: string): void {
    const step = this.current();
    const message = text.trim();
    if (step.acceptsMessages === true && message !== '') {
      this.effects.push({ type: 'relay_message', text: message.slice(0, this.policy.maxInputChars), stepTitle: step.sectionTitle });
      return;
    }
    this.notice('useButtons');
    this.reshow(false);
  }

  private onDocument(fileId: string, fileName: string): void {
    const waiting = this.session.awaitingInput;
    const step = waiting ? this.scenario.steps[waiting.stepId] : undefined;
    if (waiting === undefined || step?.allowFileUpload !== true) {
      this.notice('fileNotExpected');
      return this.reshow(false);
    }
    this.session.uploadedFiles.push({ fileId, fileName, stepId: step.id });
    this.acceptInput(step, waiting, `📎 ${fileName}`);
  }

  private onUnsupported(): void {
    const waiting = this.session.awaitingInput;
    if (waiting === undefined) {
      this.notice('useButtons');
      return this.reshow(false);
    }
    this.notice('sendText');
    this.repeatPrompt(this.step(waiting.stepId), waiting);
  }

  // ── Buttons by step type ────────────────────────────────────────────────

  private onOption(step: StepNode, option: StepOption): void {
    switch (step.type) {
      case 'multi_choice':
        return option.isDoneButton === true ? this.finishMulti(step, option) : this.toggle(step, option);
      case 'sections_hub':
        return this.onHubOption(step, option);
      default:
        return this.chooseOne(step, option);
    }
  }

  private chooseOne(step: StepNode, option: StepOption): void {
    const target = option.nextStepId ?? step.defaultNextStepId;
    if (step.type === 'final_complete') this.closeRun();
    else this.record(step, [option]);
    if (option.setBranch !== undefined) this.session.selectedBranch = option.setBranch;
    if (option.setSubBranch !== undefined) this.session.subBranch = option.setSubBranch;
    this.reply(option);
    if (target === undefined) return this.redraw();
    if (option.followUpPrompt !== undefined) return this.askFollowUps(step, [this.task(step, option)], target);
    this.goTo(target);
  }

  private toggle(step: StepNode, option: StepOption): void {
    const options = step.options ?? [];
    const selected = new Set(this.session.multiSelectBuffer[step.id] ?? []);
    if (selected.has(option.id)) {
      selected.delete(option.id);
    } else {
      // "None" clears all other checkboxes; any other checkbox clears "None"
      if (option.exclusive === true) selected.clear();
      else for (const o of options) if (o.exclusive === true) selected.delete(o.id);
      selected.add(option.id);
    }
    this.session.multiSelectBuffer[step.id] = options.map((o) => o.id).filter((id) => selected.has(id));
    this.ui.push({ type: 'edit_markup', stepId: step.id });
  }

  private finishMulti(step: StepNode, done: StepOption): void {
    const ids = this.session.multiSelectBuffer[step.id] ?? [];
    const chosen = visibleOptions(step, this.session).filter((o) => ids.includes(o.id) && o.isDoneButton !== true);
    // a hub subcategory may be left empty; a regular multi_choice cannot
    if (chosen.length === 0 && step.hubParentId === undefined) return this.toast('chooseAtLeastOne');
    this.record(step, chosen);
    this.reply(done);
    const target = done.nextStepId ?? step.defaultNextStepId ?? step.hubParentId;
    if (target === undefined) return this.redraw();
    const tasks = chosen.filter((o) => o.followUpPrompt !== undefined).map((o) => this.task(step, o));
    this.askFollowUps(step, tasks, target);
  }

  private onHubOption(hub: StepNode, option: StepOption): void {
    if (option.isDoneButton === true) {
      this.reply(option);
      const target = option.nextStepId ?? hub.defaultNextStepId;
      return target === undefined ? this.redraw() : this.goTo(target);
    }
    if (option.subCategoryId !== undefined) return this.goTo(option.subCategoryId);
    if (option.followUpPrompt !== undefined) return this.askFollowUps(hub, [this.task(hub, option)], hub.id);
    this.redraw();
  }

  // ── Pending input (P38): every wait has an owner, expiry, and exit ──────

  private askFollowUps(step: StepNode, tasks: FollowUpTask[], target: string): void {
    const [first, ...rest] = tasks;
    if (first === undefined) return this.goTo(target);
    this.session.awaitingInput = {
      stepId: step.id,
      saveKey: first.saveKey,
      promptText: first.promptText,
      queue: rest,
      returnStepId: step.id,
      targetNextStepId: target,
      expiresAt: this.expiry(),
    };
    this.ui.push({ type: 'prompt_input', promptText: first.promptText, stepId: step.id, editInPlace: this.canEdit() });
  }

  private acceptInput(step: StepNode, waiting: AwaitingInputState, value: string): void {
    if (this.isOwnInput(step, waiting)) {
      this.session.answers[waiting.saveKey] = value;
      delete this.session.answerIds[waiting.saveKey];
    } else {
      this.session.customInputs[waiting.saveKey] = value;
    }
    const [next, ...rest] = waiting.queue;
    if (next !== undefined) {
      this.session.awaitingInput = {
        ...waiting,
        saveKey: next.saveKey,
        promptText: next.promptText,
        queue: rest,
        expiresAt: this.expiry(),
      };
      this.ui.push({ type: 'prompt_input', promptText: next.promptText, stepId: step.id, editInPlace: false });
      return;
    }
    delete this.session.awaitingInput;
    this.goTo(waiting.targetNextStepId);
  }

  private repeatPrompt(step: StepNode, waiting: AwaitingInputState): void {
    if (this.isOwnInput(step, waiting)) {
      this.ui.push({ type: 'render_step', stepId: step.id, editInPlace: false });
    } else {
      this.ui.push({ type: 'prompt_input', promptText: waiting.promptText, stepId: step.id, editInPlace: false });
    }
  }

  // A text_input step awaits its own answer; an "Other" follow-up awaits input on top of a button step
  private isOwnInput(step: StepNode, waiting: AwaitingInputState): boolean {
    return step.type === 'text_input' && waiting.stepId === step.id && waiting.saveKey === step.saveKey;
  }

  // ── Navigation ──────────────────────────────────────────────────────────

  private goTo(targetId: string): void {
    const target = this.skipUnmet(targetId);
    if (target === this.scenario.menuStepId) clearRun(this.session);   // menu starts a fresh run
    else if (target !== this.session.currentStepId) this.pushOrRewind(target);
    this.session.currentStepId = target;
    this.arrive(target);
  }

  private goBack(): void {
    const previous = this.session.historyStack.pop();
    if (previous === undefined || previous === this.scenario.menuStepId || !(previous in this.scenario.steps)) {
      return this.goTo(this.scenario.menuStepId);
    }
    this.session.currentStepId = previous;
    this.prepare(this.step(previous));
    this.ui.push({ type: 'render_step', stepId: previous, editInPlace: this.canEdit() });
  }

  private arrive(stepId: string): void {
    const step = this.step(stepId);
    delete this.session.awaitingInput;
    const brief = step.type === 'final_complete' ? this.submitLead() : undefined;
    this.prepare(step);
    this.ui.push({ type: 'render_step', stepId, editInPlace: this.canEdit() });
    // Extra feature: brief is sent as the next message after the final screen
    if (brief !== undefined) this.ui.push({ type: 'notice', text: briefText(brief, this.scenario.texts) });
  }

  // Re-render current screen without transitioning: if an "Other" follow-up is active, show it
  private reshow(editInPlace = this.canEdit()): void {
    const step = this.current();
    const waiting = this.session.awaitingInput;
    if (waiting !== undefined && !this.isOwnInput(step, waiting)) {
      this.ui.push({ type: 'prompt_input', promptText: waiting.promptText, stepId: step.id, editInPlace });
      return;
    }
    this.prepare(step);
    this.ui.push({ type: 'render_step', stepId: step.id, editInPlace });
  }

  private redraw(): void {
    const step = this.current();
    this.prepare(step);
    this.ui.push({ type: 'render_step', stepId: step.id, editInPlace: this.canEdit() });
  }

  private prepare(step: StepNode): void {
    if (step.type !== 'text_input' || step.saveKey === undefined || step.defaultNextStepId === undefined) return;
    this.session.awaitingInput = {
      stepId: step.id,
      saveKey: step.saveKey,
      promptText: step.text,
      queue: [],
      returnStepId: this.session.historyStack.at(-1) ?? this.scenario.menuStepId,
      targetNextStepId: step.defaultNextStepId,
      expiresAt: this.expiry(),
    };
  }

  private skipUnmet(stepId: string): string {
    let target = stepId;
    for (let hop = 0; hop < Object.keys(this.scenario.steps).length; hop++) {
      const condition = this.scenario.steps[target]?.condition;
      if (condition === undefined || matchesAnswers(this.session, condition)) return target;
      target = condition.skipToStepId;
    }
    return target;
  }

  private pushOrRewind(target: string): void {
    const history = this.session.historyStack;
    const at = history.lastIndexOf(target);
    if (at >= 0) {
      history.splice(at);   // jumping to an already-visited step rewinds instead of creating a new history loop
      return;
    }
    history.push(this.session.currentStepId);
    if (history.length > this.policy.maxHistoryDepth) history.splice(0, history.length - this.policy.maxHistoryDepth);
  }

  // ── Lead ────────────────────────────────────────────────────────────────

  // Every entry to the final step gets a new runId: a repeat questionnaire in the same session produces a new lead (T3)
  private submitLead(): ProjectBrief | undefined {
    this.session.runId = this.now.getTime().toString(36);
    const draft = composeLead(this.scenario, this.session, this.now);
    this.effects.push({ type: 'enqueue_lead', draft });
    return draft.brief;
  }

  // Leaving the final screen closes the run so a new questionnaire does not inherit old answers
  private closeRun(): void {
    clearRun(this.session);
    this.session.currentStepId = this.scenario.menuStepId;
  }

  // ── Helpers ─────────────────────────────────────────────────────────────

  private record(step: StepNode, chosen: StepOption[]): void {
    if (step.saveKey === undefined) return;
    if (step.type === 'multi_choice') {
      this.session.answerIds[step.saveKey] = chosen.map((o) => o.id);
      this.session.answers[step.saveKey] = chosen.map((o) => o.label);
      return;
    }
    const [option] = chosen;
    if (option === undefined) return;
    this.session.answerIds[step.saveKey] = option.id;
    this.session.answers[step.saveKey] = option.label;
  }

  private task(step: StepNode, option: StepOption): FollowUpTask {
    return {
      stepId: step.id,
      optionId: option.id,
      optionLabel: option.label,
      promptText: option.followUpPrompt ?? option.label,
      saveKey: followUpKey(step.id, option.id),
    };
  }

  private reply(option: StepOption): void {
    if (option.replyText !== undefined) this.ui.push({ type: 'notice', text: option.replyText });
  }

  private notice(key: keyof SystemTexts): void {
    this.ui.push({ type: 'notice', text: this.scenario.texts[key] });
  }

  private toast(key: keyof SystemTexts): void {
    this.ui.push({ type: 'toast', text: this.scenario.texts[key] });
  }

  private milestone(type: MilestoneType, kind: MilestoneKind, payload: Record<string, string> = {}): void {
    const milestone = { type, kind, at: this.now.toISOString(), payload: { userId: this.session.userId, ...payload } };
    this.effects.push({ type: 'publish_milestone', milestone });
  }

  // Cannot edit an older message after sending a separate notice — it would scramble chat order
  private canEdit(): boolean {
    return this.fromButton && !this.ui.some((a) => a.type === 'notice');
  }

  private expiry(): string {
    return new Date(this.now.getTime() + this.policy.inputTtlMs).toISOString();
  }

  private current(): StepNode {
    return this.step(this.session.currentStepId);
  }

  private step(id: string): StepNode {
    const step = this.scenario.steps[id];
    if (step === undefined) throw new Error(`Step "${id}" is missing from the scenario`);
    return step;
  }
}
