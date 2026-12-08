// P24: Boundary where an error becomes a result
export type UnitResult<T> =
  | { ok: true; value: T }
  | { ok: false; code: string; detail: string };

export const SCHEMA_VERSION = 1;

// P41: one concept — one name
export type Branch = 'new_site' | 'promo' | 'revamp' | 'portfolio' | 'contacts';
export type SubBranch = 'products' | 'services' | 'hybrid';

export type StepType =
  | 'single_choice'
  | 'multi_choice'
  | 'text_input'
  | 'sections_hub'
  | 'portfolio_category'
  | 'final_complete';

// Answer condition: "answerIds[dependsOnKey] contains at least one of allowedOptionIds"
export interface AnswerMatch {
  dependsOnKey: string;
  allowedOptionIds: string[];
}

export interface StepOption {
  id: string;
  label: string;
  nextStepId?: string;
  followUpPrompt?: string;
  isDoneButton?: boolean;
  subCategoryId?: string;
  exclusive?: boolean;
  setBranch?: Branch;
  setSubBranch?: SubBranch;
  visibleIf?: AnswerMatch;      // T13: button is visible only on match (S5: "Products" in hub is hidden for services)
  replyText?: string;           // T22: immediate bot reply after clicking (S8 "Thank you! Moving on to the next question.")
  url?: string;
  imageUrl?: string;
}

// T21: which lead field the step fills — the engine does not know final-block step names
export type LeadField = 'name' | 'phone' | 'messengers' | 'time';

export interface StepCondition extends AnswerMatch {
  skipToStepId: string;
}

export interface StepNode {
  id: string;
  sectionTitle: string;
  text: string;
  type: StepType;
  saveKey?: string;
  options?: StepOption[];
  defaultNextStepId?: string;
  hubParentId?: string;
  hideBackButton?: boolean;
  allowFileUpload?: boolean;
  condition?: StepCondition;
  portfolioSphereId?: string;   // T14: which ScenarioConfig.portfolio cards a portfolio_category step displays
  leadField?: LeadField;        // T21
  acceptsMessages?: boolean;    // S45: free-form text on this step is relayed to the manager
}

// Lead rule condition: all specified parts must match
export interface LeadCondition {
  branch?: Branch;
  subBranch?: SubBranch;
  answer?: AnswerMatch;
  hasFile?: boolean;            // client uploaded a spec/brief file
  filled?: string;              // saveKey of a text_input step answered by the client with text
}

// Extra feature: timeline estimate rule. Base rules (with title) define the project type; others are add-ons.
// Days and scope of work are edited by the client in the "Estimates" sheet.
export interface EstimateRule {
  id: string;
  when: LeadCondition;
  title?: string;
  minDays: number;
  maxDays: number;
  work: string;                 // "What's included in Phase 1" line
}

// Lead priority rule for the manager: +1 = readiness, -1 = uncertainty
export interface PriorityRule {
  id: string;
  when: LeadCondition;
  weight: 1 | -1;
  reason: string;
}

export interface ProjectBrief {
  title: string;
  work: string[];
  minDays: number;
  maxDays: number;
}

export interface LeadPriority {
  level: 'hot' | 'standard' | 'consult';
  reasons: string[];
}

export interface FollowUpTask {
  stepId: string;
  optionId: string;
  optionLabel: string;
  promptText: string;
  saveKey: string;
}

export interface AwaitingInputState {
  stepId: string;
  saveKey: string;
  promptText: string;           // T15: repeat the question if a non-text message arrives
  queue: FollowUpTask[];
  returnStepId: string;
  targetNextStepId: string;
  expiresAt: string;
}

export interface UploadedFile {
  fileId: string;
  fileName: string;
  stepId: string;
}

export interface UserSession {
  schemaVersion: number;
  userId: number;
  username?: string;
  firstName?: string;
  startedAt: string;
  lastActivityAt: string;
  currentStepId: string;
  selectedBranch: Branch | '';
  subBranch: SubBranch | '';
  runId?: string;
  historyStack: string[];
  answerIds: Record<string, string | string[]>;
  answers: Record<string, string | string[]>;
  customInputs: Record<string, string>;
  uploadedFiles: UploadedFile[];
  multiSelectBuffer: Record<string, string[]>;
  awaitingInput?: AwaitingInputState;
}

export type TransitionEvent =
  | { kind: 'callback'; stepId: string; optionId?: string; action?: 'done' | 'back' | 'home' | 'cancel_input' }
  | { kind: 'text'; text: string }
  | { kind: 'document'; fileId: string; fileName: string }
  | { kind: 'command'; name: string }
  | { kind: 'unsupported_message' }      // sticker, photo, voice: bot asks for text or a button
  | { kind: 'unknown_button' };          // unrecognized callback_data (older bot version) — treated as stale button

export type MilestoneType = 'start' | 'update' | 'complete' | 'fail';

export type MilestoneKind =
  | 'bot_started'
  | 'session_started'
  | 'step_changed'
  | 'lead_queued'
  | 'lead_delivered'
  | 'sheets_synced'
  | 'input_expired'
  | 'chat_membership'          // bot added to or removed from a group; group ID for MANAGER_CHAT_ID
  | 'error';

export interface Milestone {
  type: MilestoneType;
  kind: MilestoneKind;
  at: string;
  payload: Record<string, string | number | boolean>;
}

export type LeadDelivery = 'sheets' | 'manager_chat';

// P40: summary line is a human-readable projection of answers; answerIds is the source of truth
export interface LeadAnswerLine {
  stepId: string;
  title: string;                // step's sectionTitle
  value: string;                // selected button labels + custom input
}

// T16: lead carries client identity and contacts as explicit fields rather than keys inside answers
export interface LeadDraft {
  leadId: string;
  isTest: boolean;
  createdAt: string;
  user: { id: number; username?: string; firstName?: string };
  branch: Branch | '';
  branchTitle: string;          // label of the menu button that opened the branch — "Branch" column in the sheet
  subBranch: SubBranch | '';
  contact: { name: string; phone: string; messengerIds: string[]; preferredTimeId?: string };
  lines: LeadAnswerLine[];      // only visited steps, in traversal order
  answerIds: Record<string, string | string[]>;
  customInputs: Record<string, string>;
  uploadedFiles: UploadedFile[];
  brief?: ProjectBrief;         // extra feature: estimate for the client; no base rule means no brief
  priority: LeadPriority;       // extra feature: priority for the manager
}

// Delivery targets are known by Outbox (P2: parent decides), not by the transition decision
export type TransitionEffect =
  | { type: 'enqueue_lead'; draft: LeadDraft }
  | { type: 'relay_message'; text: string; stepTitle: string }    // S45
  | { type: 'publish_milestone'; milestone: Milestone };

// T12: plan executes multiple actions in order ("Thank you! Moving on..." + next step)
export type UiAction =
  | { type: 'render_step'; stepId: string; editInPlace: boolean }
  | { type: 'edit_markup'; stepId: string }
  | { type: 'prompt_input'; promptText: string; stepId: string; editInPlace: boolean }
  | { type: 'notice'; text: string }       // separate chat message
  | { type: 'toast'; text: string };      // button press feedback (answerCallbackQuery)

export interface TransitionPlan {
  updatedSession: UserSession;
  ui: UiAction[];
  effects: TransitionEffect[];
}

export interface PortfolioCard {
  sphereId: string;
  title: string;
  description?: string;
  imageUrl?: string;
  siteUrl?: string;
  order: number;
}

// T23: bot system texts — also editable by the client in the spreadsheet
export interface SystemTexts {
  backButton: string;
  menuButton: string;
  cancelInputButton: string;
  privacyLinkLabel: string;
  useButtons: string;
  sendText: string;
  chooseAtLeastOne: string;
  staleButton: string;
  invalidPhone: string;
  inputTooLong: string;
  inputExpired: string;
  fileNotExpected: string;
  leadDelivered: string;        // substituted into {delivery_status} on the final screen (S31)
  leadDelayed: string;
  briefTitle: string;           // extra feature: client brief after lead submission
  briefWork: string;
  briefTimeline: string;
  briefDays: string;
  briefDisclaimer: string;
  messageRelayed: string;       // S45: reply after a message is relayed to the manager
  messageNotRelayed: string;
}

export interface ScenarioConfig {
  schemaVersion: number;
  updatedAt: string;
  entryStepId: string;          // T14: where /start leads — the engine does not know step names (P9)
  menuStepId: string;           // where "🏠 Main menu" and /menu lead
  privacyPolicyUrl?: string;
  contacts: {
    telegram: string;
    phone: string;
    email: string;
  };
  texts: SystemTexts;
  portfolio: PortfolioCard[];
  estimates: EstimateRule[];         // edited in the "Estimates" sheet
  // Code-only: studio rules for the manager, not client-facing text.
  // Sum of weights >= hotScore -> hot lead; <= consultScore -> needs consultation
  priority: { rules: PriorityRule[]; hotScore: number; consultScore: number };
  steps: Record<string, StepNode>;
}
