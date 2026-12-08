import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { LeadDelivery, LeadDraft } from '../types/bot.types.js';
import { createJsonExclusive, readJson, writeJsonAtomic } from '../storage/jsonFiles.js';

export interface DeliveryState {
  status: 'pending' | 'delivered' | 'failed';
  attempts: number;
  nextAttemptAt?: string;
  lastError?: string;
}

// Lead and its delivery state per target. The file serves as both the Outbox queue and the local lead archive (R6).
export interface LeadRecord {
  draft: LeadDraft;
  deliveries: Partial<Record<LeadDelivery, DeliveryState>>;
}

export class LeadFiles {
  constructor(private readonly dir: string) {}

  // false — a lead with this leadId already exists (duplicate submission)
  reserve(record: LeadRecord): Promise<boolean> {
    return createJsonExclusive(this.fileOf(record.draft.leadId), record);
  }

  async load(leadId: string): Promise<LeadRecord | undefined> {
    return (await readJson(this.fileOf(leadId))) as LeadRecord | undefined;
  }

  save(record: LeadRecord): Promise<void> {
    return writeJsonAtomic(this.fileOf(record.draft.leadId), record);
  }

  async listAll(): Promise<LeadRecord[]> {
    let names: string[];
    try {
      names = await readdir(this.dir);
    } catch {
      return [];
    }
    const records = await Promise.all(
      names.filter((n) => n.endsWith('.json')).map((n) => readJson(join(this.dir, n)) as Promise<LeadRecord | undefined>),
    );
    return records.filter((r): r is LeadRecord => r !== undefined);
  }

  // leadId = "userId:runId"; colons are not allowed in Windows filenames
  private fileOf(leadId: string): string {
    return join(this.dir, `${leadId.replace(/[^\w-]/g, '_')}.json`);
  }
}
