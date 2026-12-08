import type { TransitionEvent, UnitResult } from '../types/bot.types.js';

// Telegram limits callback_data to 64 bytes
export const CALLBACK_DATA_MAX_BYTES = 64;

// Step and option IDs use only these characters so the ':' separator never appears inside an ID
export const ID_PATTERN = /^[a-z0-9_]+$/;

export type CallbackEvent = Extract<TransitionEvent, { kind: 'callback' }>;
type CallbackAction = NonNullable<CallbackEvent['action']>;

const ACTION_CODES: Record<CallbackAction, string> = {
  done: 'd',
  back: 'b',
  home: 'h',
  cancel_input: 'c',
};
const OPTION_CODE = 'o';

const ACTIONS_BY_CODE = new Map<string, CallbackAction>(
  Object.entries(ACTION_CODES).map(([action, code]) => [code, action as CallbackAction]),
);

// stepId travels in every button: a click on an older message is detected by a mismatch with currentStepId
export function encodeCallback(event: CallbackEvent): string {
  if (event.optionId !== undefined) return `${OPTION_CODE}:${event.stepId}:${event.optionId}`;
  return `${ACTION_CODES[event.action ?? 'done']}:${event.stepId}`;
}

export function decodeCallback(data: string): UnitResult<CallbackEvent> {
  const [code, stepId, optionId, ...rest] = data.split(':');
  if (rest.length > 0 || code === undefined || stepId === undefined || !ID_PATTERN.test(stepId)) {
    return { ok: false, code: 'CALLBACK_MALFORMED', detail: data };
  }
  if (code === OPTION_CODE) {
    if (optionId === undefined || !ID_PATTERN.test(optionId)) {
      return { ok: false, code: 'CALLBACK_MALFORMED', detail: data };
    }
    return { ok: true, value: { kind: 'callback', stepId, optionId } };
  }
  const action = ACTIONS_BY_CODE.get(code);
  if (action === undefined || optionId !== undefined) {
    return { ok: false, code: 'CALLBACK_UNKNOWN_ACTION', detail: data };
  }
  return { ok: true, value: { kind: 'callback', stepId, action } };
}

// The longest button on a step is an option; the scenario validator checks it before startup
export function optionCallbackBytes(stepId: string, optionId: string): number {
  return Buffer.byteLength(encodeCallback({ kind: 'callback', stepId, optionId }), 'utf8');
}
