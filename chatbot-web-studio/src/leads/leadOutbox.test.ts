import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { LeadDelivery, LeadDraft, Milestone, UnitResult } from '../types/bot.types.js';
import { LeadFiles } from './leadFiles.js';
import { LeadOutbox, type DeliveryTarget, type OutboxPolicy } from './leadOutbox.js';

const POLICY: OutboxPolicy = {
  attemptTimeoutMs: { manager_chat: 1000, sheets: 1000 },
  waitFor: ['manager_chat'],
  scanEveryMs: 60_000,
  scanJitterMs: 0,
  retryBaseMs: 30_000,
  retryCapMs: 600_000,
  maxAttempts: 3,
};

function draft(leadId = '7:abc'): LeadDraft {
  return {
    leadId,
    isTest: false,
    createdAt: '2026-10-21T10:00:00.000Z',
    user: { id: 7 },
    branch: 'revamp',
    branchTitle: 'Improve existing website',
    subBranch: '',
    contact: { name: 'John', phone: '+1 555 123-4567', messengerIds: [] },
    lines: [],
    answerIds: {},
    customInputs: {},
    uploadedFiles: [],
    priority: { level: 'standard', reasons: [] },
  };
}

// Target that fails a configured number of times, then succeeds
class FlakyTarget implements DeliveryTarget {
  calls = 0;
  constructor(
    private failuresLeft: number,
    readonly name: LeadDelivery = 'manager_chat',
    private readonly delayMs = 0,
  ) {}
  async deliver(): Promise<UnitResult<void>> {
    this.calls += 1;
    if (this.delayMs > 0) await new Promise((resolve) => setTimeout(resolve, this.delayMs));
    if (this.failuresLeft > 0) {
      this.failuresLeft -= 1;
      return { ok: false, code: 'DOWN', detail: 'temporarily unavailable' };
    }
    return { ok: true, value: undefined };
  }
}

async function withOutbox(
  target: FlakyTarget | FlakyTarget[],
  body: (outbox: LeadOutbox, clock: { now: Date }, dir: string, journal: Milestone[]) => Promise<void>,
): Promise<void> {
  const dir = await mkdtemp(join(tmpdir(), 'leads-'));
  const clock = { now: new Date('2026-10-21T10:00:00.000Z') };
  const journal: Milestone[] = [];
  const targets = Array.isArray(target) ? target : [target];
  const outbox = new LeadOutbox(new LeadFiles(dir), targets, POLICY, { publish: (m) => journal.push(m) }, () => clock.now);
  try {
    await body(outbox, clock, dir, journal);
    await outbox.stop();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test('lead is saved to disk and delivered immediately', async () => {
  await withOutbox(new FlakyTarget(0), async (outbox, _clock, dir) => {
    const receipt = await outbox.enqueue(draft());
    assert.deepEqual(receipt, { ok: true, value: { leadId: '7:abc', delivered: ['manager_chat'], pending: [] } });
    assert.deepEqual(await readdir(dir), ['7_abc.json']);
  });
});

test('re-enqueuing the same lead does not deliver it a second time (P36)', async () => {
  const target = new FlakyTarget(0);
  await withOutbox(target, async (outbox) => {
    await outbox.enqueue(draft());
    const again = await outbox.enqueue(draft());
    assert.equal(target.calls, 1);
    assert.ok(again.ok && again.value.delivered.includes('manager_chat'));
  });
});

test('delivery failure: lead waits for backoff and delivers on the next pass', async () => {
  const target = new FlakyTarget(1);
  await withOutbox(target, async (outbox, clock) => {
    const first = await outbox.enqueue(draft());
    assert.ok(first.ok && first.value.pending.includes('manager_chat'));

    await outbox.enqueue(draft());                        // backoff has not elapsed yet — no retry
    assert.equal(target.calls, 1);

    clock.now = new Date(clock.now.getTime() + 60_000);   // 30s ± 20% backoff has elapsed
    const later = await outbox.enqueue(draft());
    assert.equal(target.calls, 2);
    assert.ok(later.ok && later.value.delivered.includes('manager_chat'));
  });
});

test('after max attempts, delivery is marked failed and no longer retried', async () => {
  const target = new FlakyTarget(10);
  await withOutbox(target, async (outbox, clock, _dir, journal) => {
    for (let i = 0; i < 5; i++) {
      await outbox.enqueue(draft());
      clock.now = new Date(clock.now.getTime() + 3_600_000);
    }
    assert.equal(target.calls, POLICY.maxAttempts);
    assert.ok(journal.some((m) => m.type === 'fail' && m.payload['final'] === true));
  });
});

test('slow spreadsheet does not delay final screen: client only waits for manager chat', async () => {
  const manager = new FlakyTarget(0);
  const sheets = new FlakyTarget(0, 'sheets', 300);
  await withOutbox([manager, sheets], async (outbox, _clock, dir) => {
    const started = Date.now();
    const receipt = await outbox.enqueue(draft());
    assert.ok(Date.now() - started < 250, 'response returned before spreadsheet write finished');
    assert.deepEqual(receipt.ok && receipt.value, { leadId: '7:abc', delivered: ['manager_chat'], pending: ['sheets'] });

    await outbox.stop();                                   // wait for background delivery to finish
    const record = await new LeadFiles(dir).load('7:abc');
    assert.equal(record?.deliveries.sheets?.status, 'delivered');
    assert.equal(record?.deliveries.manager_chat?.status, 'delivered', 'outcomes of both targets stored in one file');
  });
});
