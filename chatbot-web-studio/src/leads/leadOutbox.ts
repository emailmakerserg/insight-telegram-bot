import type { LeadDelivery, LeadDraft, UnitResult } from '../types/bot.types.js';
import type { Clock, Journal, LeadIntake, LeadReceipt } from '../engine/ports.js';
import { milestone } from '../observability/milestones.js';
import type { DeliveryState, LeadFiles, LeadRecord } from './leadFiles.js';

// Delivery target — external adapter (manager Telegram chat, Google Sheets)
export interface DeliveryTarget {
  readonly name: LeadDelivery;
  deliver(lead: LeadDraft, signal: AbortSignal): Promise<UnitResult<void>>;
}

export interface OutboxPolicy {
  attemptTimeoutMs: Record<LeadDelivery, number>;   // P23: per-target timeout budget for a single attempt
  waitFor: LeadDelivery[];     // client waits for the first attempt of these targets before seeing the final screen; others run in the background
  scanEveryMs: number;         // how often to scan for undelivered leads
  scanJitterMs: number;        // jitter so scan ticks do not fire in lockstep
  retryBaseMs: number;         // delay after the first failure, doubled on each retry
  retryCapMs: number;
  maxAttempts: number;         // after this, marked failed: visible in the file and journal
}

// P35 + P36: a lead is persisted to disk first, then delivered to each target with retries.
// Delivery guarantee is at-least-once: Telegram has no idempotency key, so a crash between
// sending and recording status may deliver a card twice (rare duplicate instead of data loss).
export class LeadOutbox implements LeadIntake {
  private readonly inFlight = new Set<string>();
  private readonly background = new Set<Promise<unknown>>();
  private readonly saves = new Map<string, Promise<void>>();
  private timer: NodeJS.Timeout | undefined;
  private scanning: Promise<void> | undefined;
  private stopped = false;

  constructor(
    private readonly files: LeadFiles,
    private readonly targets: DeliveryTarget[],
    private readonly policy: OutboxPolicy,
    private readonly journal: Journal,
    private readonly clock: Clock,
  ) {}

  async enqueue(draft: LeadDraft): Promise<UnitResult<LeadReceipt>> {
    const fresh: LeadRecord = {
      draft,
      deliveries: Object.fromEntries(
        this.targets.map((t): [LeadDelivery, DeliveryState] => [t.name, { status: 'pending', attempts: 0 }]),
      ),
    };
    try {
      if (await this.files.reserve(fresh)) {
        this.journal.publish(milestone('start', 'lead_queued', this.clock(), { leadId: draft.leadId, isTest: draft.isTest }));
      }
      const record = (await this.files.load(draft.leadId)) ?? fresh;
      if (this.inFlight.has(draft.leadId)) return { ok: true, value: receiptOf(record) };

      this.inFlight.add(draft.leadId);
      const waited = (t: DeliveryTarget): boolean => this.policy.waitFor.includes(t.name);
      const now = this.deliver(record, this.targets.filter(waited));
      const later = this.deliver(record, this.targets.filter((t) => !waited(t)));
      this.track(Promise.all([now, later]).finally(() => this.inFlight.delete(draft.leadId)));
      await now;
      return { ok: true, value: receiptOf(record) };
    } catch (error) {
      return { ok: false, code: 'LEAD_NOT_SAVED', detail: messageOf(error) };
    }
  }

  start(): void {
    this.stopped = false;
    this.schedule();
  }

  // P20: shutdown mirrors startup; in-flight deliveries finish within their timeouts
  async stop(): Promise<void> {
    this.stopped = true;
    clearTimeout(this.timer);
    await this.scanning;
    await Promise.allSettled([...this.background]);
  }

  private schedule(): void {
    if (this.stopped) return;
    const delay = this.policy.scanEveryMs + Math.round((Math.random() * 2 - 1) * this.policy.scanJitterMs);
    this.timer = setTimeout(() => {
      this.scanning = this.scan()
        .catch((error: unknown) => this.reportError('outbox_scan', error))
        .finally(() => {
          this.scanning = undefined;
          this.schedule();
        });
    }, delay);
  }

  private async scan(): Promise<void> {
    const now = this.clock();
    for (const record of await this.files.listAll()) {
      if (this.stopped) return;
      const id = record.draft.leadId;
      if (this.inFlight.has(id) || !Object.values(record.deliveries).some((s) => isDue(s, now))) continue;
      this.inFlight.add(id);
      try {
        await this.deliver(record, this.targets);
      } finally {
        this.inFlight.delete(id);
      }
    }
  }

  // Retries run as a separate pass over pending targets (P24); outcome reflects the latest state of each target
  private async deliver(record: LeadRecord, targets: DeliveryTarget[]): Promise<void> {
    for (const target of targets) {
      const state = record.deliveries[target.name];
      if (state === undefined || !isDue(state, this.clock())) continue;
      await this.attempt(target, record.draft, state);
      await this.save(record);   // outcome is persisted after each target
    }
  }

  private async attempt(target: DeliveryTarget, draft: LeadDraft, state: DeliveryState): Promise<void> {
    const result = await target
      .deliver(draft, AbortSignal.timeout(this.policy.attemptTimeoutMs[target.name]))
      .catch((error: unknown): UnitResult<void> => ({ ok: false, code: 'DELIVERY_THREW', detail: messageOf(error) }));
    const now = this.clock();
    state.attempts += 1;
    const payload = { leadId: draft.leadId, target: target.name, attempts: state.attempts };

    if (result.ok) {
      state.status = 'delivered';
      delete state.nextAttemptAt;
      delete state.lastError;
      this.journal.publish(milestone('complete', 'lead_delivered', now, payload));
      return;
    }
    state.lastError = `${result.code}: ${result.detail}`;
    if (state.attempts >= this.policy.maxAttempts) {
      state.status = 'failed';
      delete state.nextAttemptAt;
      this.journal.publish(milestone('fail', 'error', now, { ...payload, code: result.code, final: true }));
      return;
    }
    const backoff = Math.min(this.policy.retryBaseMs * 2 ** (state.attempts - 1), this.policy.retryCapMs);
    const jitter = Math.round(backoff * 0.2 * (Math.random() * 2 - 1));
    state.nextAttemptAt = new Date(now.getTime() + backoff + jitter).toISOString();
    this.journal.publish(milestone('fail', 'error', now, { ...payload, code: result.code }));
  }

  // Multiple targets for one lead write to the same file: serialize saves so the last write holds all outcomes
  private save(record: LeadRecord): Promise<void> {
    const id = record.draft.leadId;
    const next = (this.saves.get(id) ?? Promise.resolve())
      .catch(() => undefined)
      .then(() => this.files.save(record));
    this.saves.set(id, next);
    void next
      .finally(() => {
        if (this.saves.get(id) === next) this.saves.delete(id);
      })
      .catch(() => undefined);
    return next;
  }

  private track(work: Promise<unknown>): void {
    const tracked = work.catch((error: unknown) => this.reportError('outbox_delivery', error));
    this.background.add(tracked);
    void tracked.finally(() => this.background.delete(tracked));
  }

  private reportError(where: string, error: unknown): void {
    this.journal.publish(milestone('fail', 'error', this.clock(), { where, detail: messageOf(error) }));
  }
}

function isDue(state: DeliveryState, now: Date): boolean {
  return state.status === 'pending' && (state.nextAttemptAt === undefined || new Date(state.nextAttemptAt) <= now);
}

function receiptOf(record: LeadRecord): LeadReceipt {
  const entries = Object.entries(record.deliveries) as [LeadDelivery, DeliveryState][];
  return {
    leadId: record.draft.leadId,
    delivered: entries.filter(([, s]) => s.status === 'delivered').map(([name]) => name),
    pending: entries.filter(([, s]) => s.status !== 'delivered').map(([name]) => name),
  };
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
