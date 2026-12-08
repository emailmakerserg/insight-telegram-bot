import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SheetsGateway, sheetCell } from './sheetsGateway.js';

type Call = { url: string; body: Record<string, unknown> };

function gatewayReplying(reply: () => Response | Promise<Response>, calls: Call[] = []): SheetsGateway {
  const fakeFetch = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), body: JSON.parse(String(init?.body)) as Record<string, unknown> });
    return reply();
  }) as typeof fetch;
  return new SheetsGateway('https://script.google.com/macros/s/X/exec', 'secret-123', 1000, fakeFetch);
}

const json = (body: unknown, status = 200): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

test('request includes secret and action; { ok, value } reply becomes a result', async () => {
  const calls: Call[] = [];
  const gateway = gatewayReplying(() => json({ ok: true, value: { Texts: { headers: ['Step ID'], rows: [] } } }), calls);
  const result = await gateway.readTables(['Texts']);
  assert.deepEqual(result, { ok: true, value: { Texts: { headers: ['Step ID'], rows: [] } } });
  assert.deepEqual(calls[0]?.body, { secret: 'secret-123', action: 'read', sheets: ['Texts'] });
});

test('Google sign-in page instead of JSON produces a clear deployment permissions error', async () => {
  const result = await gatewayReplying(() => new Response('<html>Sign in</html>')).readTables([]);
  assert.equal(result.ok, false);
  if (!result.ok) assert.equal(result.code, 'SHEETS_NOT_JSON');
});

test('script rejection, HTTP error, and network failure return results instead of throwing', async () => {
  const forbidden = await gatewayReplying(() => json({ ok: false, code: 'FORBIDDEN', detail: 'invalid secret' })).readTables([]);
  assert.deepEqual(forbidden, { ok: false, code: 'FORBIDDEN', detail: 'invalid secret' });
  const http = await gatewayReplying(() => json({}, 500)).readTables([]);
  assert.equal(!http.ok && http.code, 'SHEETS_HTTP');
  const down = await gatewayReplying(() => Promise.reject(new Error('ECONNRESET'))).readTables([]);
  assert.equal(!down.ok && down.code, 'SHEETS_UNREACHABLE');
});

test('values that Sheets would treat as formulas are escaped as text', async () => {
  const calls: Call[] = [];
  const gateway = gatewayReplying(() => json({ ok: true, value: { duplicate: false } }), calls);
  await gateway.appendRow('Leads', ['Name', 'Phone'], ['=HYPERLINK("x")', '+1 555 123-4567'], 'Lead ID');
  assert.deepEqual(calls[0]?.body['row'], ['\'=HYPERLINK("x")', "'+1 555 123-4567"]);
  assert.equal(sheetCell('John'), 'John');
  assert.equal(sheetCell('-'), "'-");
});
