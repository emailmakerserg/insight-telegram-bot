import { SCHEMA_VERSION, type UserSession } from '../types/bot.types.js';

export function newSession(userId: number, now: Date, entryStepId: string): UserSession {
  const at = now.toISOString();
  return {
    schemaVersion: SCHEMA_VERSION,
    userId,
    startedAt: at,
    lastActivityAt: at,
    currentStepId: entryStepId,
    selectedBranch: '',
    subBranch: '',
    historyStack: [],
    answerIds: {},
    answers: {},
    customInputs: {},
    uploadedFiles: [],
    multiSelectBuffer: {},
  };
}

// Questionnaire run closed or restarted: answers, history, and pending input are cleared together
export function clearRun(session: UserSession): void {
  session.historyStack = [];
  session.answerIds = {};
  session.answers = {};
  session.customInputs = {};
  session.uploadedFiles = [];
  session.multiSelectBuffer = {};
  session.selectedBranch = '';
  session.subBranch = '';
  delete session.runId;
  delete session.awaitingInput;
}
