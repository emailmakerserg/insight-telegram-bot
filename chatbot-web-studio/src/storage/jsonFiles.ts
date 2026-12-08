import { randomBytes } from 'node:crypto';
import { link, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

// Single file-writing convention across the project (P41): sessions and leads are persisted identically.

export async function readJson(path: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(path, 'utf8')) as unknown;
  } catch (error) {
    if (isCode(error, 'ENOENT')) return undefined;
    throw error;
  }
}

// All-or-nothing write: a reader will never observe a half-written file
export async function writeJsonAtomic(path: string, data: unknown): Promise<void> {
  const tmp = await writeTemp(path, data);
  await rename(tmp, path);
}

// P36: atomic key reservation. Hard-linking fails if the target already exists —
// two concurrent calls cannot create two files, and the file appears complete immediately.
export async function createJsonExclusive(path: string, data: unknown): Promise<boolean> {
  const tmp = await writeTemp(path, data);
  try {
    await link(tmp, path);
    return true;
  } catch (error) {
    if (isCode(error, 'EEXIST')) return false;
    throw error;
  } finally {
    await unlink(tmp).catch(() => undefined);
  }
}

async function writeTemp(path: string, data: unknown): Promise<string> {
  await mkdir(dirname(path), { recursive: true });
  const tmp = `${path}.${randomBytes(6).toString('hex')}.tmp`;
  await writeFile(tmp, JSON.stringify(data, null, 2), 'utf8');
  return tmp;
}

function isCode(error: unknown, code: string): boolean {
  return error instanceof Error && 'code' in error && error.code === code;
}
