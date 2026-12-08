import { join } from 'node:path';
import type { UserSession } from '../types/bot.types.js';
import type { SessionStore } from '../engine/ports.js';
import { readJson, writeJsonAtomic } from './jsonFiles.js';

// One file per user. grammY processes long-polling updates sequentially, so there is no
// concurrent write race on the same session; moving to @grammyjs/runner would require sequentialize.
export class FileSessionStore implements SessionStore {
  constructor(private readonly dir: string) {}

  async load(userId: number): Promise<UserSession | undefined> {
    const data = await readJson(this.fileOf(userId));
    // the engine validates the shape via schemaVersion; unrecognized file contents are treated as no session
    if (typeof data !== 'object' || data === null || !('schemaVersion' in data)) return undefined;
    return data as UserSession;
  }

  async save(session: UserSession): Promise<void> {
    await writeJsonAtomic(this.fileOf(session.userId), session);
  }

  private fileOf(userId: number): string {
    return join(this.dir, `${userId}.json`);
  }
}
