import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Milestone, UnitResult } from '../types/bot.types.js';
import { defaultScenario } from '../data/defaultScenario.js';
import { COLUMNS, SHEETS, type SheetTables } from './sheetLayout.js';
import { ScenarioSync, type ConfigSheets } from './scenarioSync.js';
import type { SeedTable } from './sheetSeed.js';

class FakeSheets implements ConfigSheets {
  reads = 0;
  seeded: SeedTable[] = [];
  constructor(
    public tables: UnitResult<SheetTables>,
    private readonly seedResult: UnitResult<number> = { ok: true, value: 0 },
  ) {}
  async readTables(): Promise<UnitResult<SheetTables>> {
    this.reads += 1;
    return this.tables;
  }
  async seed(tables: SeedTable[]): Promise<UnitResult<number>> {
    this.seeded.push(...tables);
    return this.seedResult.ok ? { ok: true, value: tables.reduce((n, t) => n + t.rows.length, 0) } : this.seedResult;
  }
}

function syncWith(sheets: FakeSheets, journal: Milestone[] = []): ScenarioSync {
  return new ScenarioSync(defaultScenario, sheets, { everyMs: 60_000, jitterMs: 0 }, { publish: (m) => journal.push(m) }, () => new Date());
}

const T = COLUMNS.texts;
const editedMenu: SheetTables = {
  [SHEETS.texts]: { headers: [T.stepId, T.title, T.text], rows: [['main_menu', '', 'Good afternoon!']] },
};

test('reload applies edits and seeds missing rows into the spreadsheet', async () => {
  const sheets = new FakeSheets({ ok: true, value: editedMenu });
  const sync = syncWith(sheets);
  const result = await sync.reload();
  assert.ok(result.ok);
  assert.ok(result.value.seededRows > 0);
  assert.equal(sync.current().steps['main_menu']?.text, 'Good afternoon!');
  const seededTexts = sheets.seeded.find((t) => t.name === SHEETS.texts);
  assert.ok(seededTexts, 'remaining texts were seeded');
  assert.ok(!seededTexts.rows.some((row) => row[0] === 'main_menu'), 'client row is not written again');
});

test('unavailable spreadsheet: bot keeps the previous scenario and logs fail', async () => {
  const journal: Milestone[] = [];
  const sheets = new FakeSheets({ ok: true, value: editedMenu });
  const sync = syncWith(sheets, journal);
  await sync.reload();
  sheets.tables = { ok: false, code: 'SHEETS_UNREACHABLE', detail: 'timeout' };
  const result = await sync.reload();
  assert.equal(result.ok, false);
  assert.equal(sync.current().steps['main_menu']?.text, 'Good afternoon!');
  assert.ok(journal.some((m) => m.type === 'fail' && m.kind === 'sheets_synced'));
});

test('seeding failure produces a note, but edits are still applied', async () => {
  const sheets = new FakeSheets({ ok: true, value: editedMenu }, { ok: false, code: 'SCRIPT_ERROR', detail: 'quota' });
  const sync = syncWith(sheets);
  const result = await sync.reload();
  assert.ok(result.ok);
  assert.match(result.value.notes[0] ?? '', /quota/);
  assert.equal(sync.current().steps['main_menu']?.text, 'Good afternoon!');
});

test('concurrent /reload and scheduled sync read the spreadsheet only once', async () => {
  const sheets = new FakeSheets({ ok: true, value: editedMenu });
  const sync = syncWith(sheets);
  await Promise.all([sync.reload(), sync.reload()]);
  assert.equal(sheets.reads, 1);
});
