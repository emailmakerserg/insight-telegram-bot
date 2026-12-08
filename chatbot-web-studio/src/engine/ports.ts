import type { LeadDelivery, LeadDraft, Milestone, ScenarioConfig, UnitResult, UserSession } from '../types/bot.types.js';
import type { InlineButton, Screen } from './screens.js';

// Contracts the engine requires from the outside world. Declared on the consumer side:
// spreadsheet, files, and Telegram are wired via adapters at the composition root (P8, P9).

export type Clock = () => Date;

export interface ScenarioSource {
  current(): ScenarioConfig;
}

export interface SessionStore {
  load(userId: number): Promise<UserSession | undefined>;
  save(session: UserSession): Promise<void>;
}

export interface LeadReceipt {
  leadId: string;
  delivered: LeadDelivery[];
  pending: LeadDelivery[];
}

export interface LeadIntake {
  enqueue(draft: LeadDraft): Promise<UnitResult<LeadReceipt>>;
}

// S45: client message outside the questionnaire — forwarded to the manager
export interface MessageRelay {
  forward(user: UserRef, text: string, stepTitle: string): Promise<UnitResult<void>>;
}

export interface Journal {
  publish(milestone: Milestone): void;
}

// Screen for a single Telegram update: created by the transport for each incoming event
export interface ScreenPort {
  show(screen: Screen, editInPlace: boolean): Promise<void>;
  updateKeyboard(keyboard: InlineButton[][]): Promise<void>;
  notice(text: string): Promise<void>;
  toast(text: string): Promise<void>;
}

export interface UserRef {
  id: number;
  username?: string;
  firstName?: string;
}
