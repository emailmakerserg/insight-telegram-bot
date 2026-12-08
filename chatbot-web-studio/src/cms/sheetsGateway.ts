import type { UnitResult } from '../types/bot.types.js';
import type { SeedTable } from './sheetSeed.js';
import type { SheetTables } from './sheetLayout.js';

type Fetch = typeof fetch;

// Adapter for the Apps Script web app (google-apps-script.js). Google quirks live here (P41):
// - Apps Script replies to POST with a 302 redirect; fetch follows it with GET to receive the script response;
// - with wrong deployment permissions, Google returns an HTML sign-in page instead of JSON;
// - a string starting with = + - @ becomes a formula in Sheets: a leading apostrophe keeps it as text.
export class SheetsGateway {
  constructor(
    private readonly url: string,
    private readonly secret: string,
    private readonly timeoutMs: number,
    private readonly fetchFn: Fetch = fetch,
  ) {}

  readTables(names: string[]): Promise<UnitResult<SheetTables>> {
    return this.call<SheetTables>({ action: 'read', sheets: names });
  }

  async seed(tables: SeedTable[]): Promise<UnitResult<number>> {
    const payload = tables.map((t) => ({ ...t, rows: t.rows.map((row) => row.map(sheetCell)) }));
    const result = await this.call<Record<string, number>>({ action: 'seed', tables: payload });
    if (!result.ok) return result;
    return { ok: true, value: Object.values(result.value).reduce((sum, n) => sum + n, 0) };
  }

  // Retrying the same lead does not duplicate the row: the script checks for the key in uniqueColumn (P36)
  appendRow(
    sheet: string,
    headers: string[],
    row: string[],
    uniqueColumn: string,
    signal?: AbortSignal,
  ): Promise<UnitResult<{ duplicate: boolean }>> {
    return this.call({ action: 'append', sheet, headers, row: row.map(sheetCell), uniqueColumn }, signal);
  }

  private async call<T>(payload: Record<string, unknown>, signal?: AbortSignal): Promise<UnitResult<T>> {
    const timeout = AbortSignal.timeout(this.timeoutMs);
    try {
      const response = await this.fetchFn(this.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secret: this.secret, ...payload }),
        redirect: 'follow',
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
      });
      const text = await response.text();
      if (!response.ok) return { ok: false, code: 'SHEETS_HTTP', detail: `HTTP ${response.status}` };
      let data: unknown;
      try {
        data = JSON.parse(text);
      } catch {
        return {
          ok: false,
          code: 'SHEETS_NOT_JSON',
          detail: 'Google returned non-JSON — check that the web app is deployed with "Anyone" access',
        };
      }
      return toResult<T>(data);
    } catch (error) {
      return { ok: false, code: 'SHEETS_UNREACHABLE', detail: error instanceof Error ? error.message : String(error) };
    }
  }
}

function toResult<T>(data: unknown): UnitResult<T> {
  if (typeof data !== 'object' || data === null || !('ok' in data)) {
    return { ok: false, code: 'SHEETS_BAD_REPLY', detail: 'response is missing the ok field' };
  }
  if (data.ok === true && 'value' in data) return { ok: true, value: data.value as T };
  const code = 'code' in data && typeof data.code === 'string' ? data.code : 'SHEETS_ERROR';
  const detail = 'detail' in data && typeof data.detail === 'string' ? data.detail : '';
  return { ok: false, code, detail };
}

export function sheetCell(value: string): string {
  return /^[=+\-@]/.test(value) ? `'${value}` : value;
}
