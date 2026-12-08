import type { ScenarioConfig, UnitResult } from '../types/bot.types.js';
import type { Clock, Journal, ScenarioSource } from '../engine/ports.js';
import { checkScenario } from '../engine/scenarioValidator.js';
import { milestone } from '../observability/milestones.js';
import { applySheets } from './scenarioOverlay.js';
import { SHEETS, type SheetTables } from './sheetLayout.js';
import { missingSeed, type SeedTable } from './sheetSeed.js';

// What synchronization needs from the spreadsheet; implemented by SheetsGateway
export interface ConfigSheets {
  readTables(names: string[]): Promise<UnitResult<SheetTables>>;
  seed(tables: SeedTable[]): Promise<UnitResult<number>>;
}

export interface SyncPolicy {
  everyMs: number;              // how often to pull client edits automatically without a command
  jitterMs: number;
}

export interface SyncReport {
  seededRows: number;
  notes: string[];
}

const CONFIG_SHEETS = [SHEETS.texts, SHEETS.buttons, SHEETS.portfolio, SHEETS.settings, SHEETS.estimates];

// Bot scenario = default scenario + edits from the spreadsheet. While the spreadsheet is unavailable
// or edits break the scenario, the bot keeps running on the last valid version (P24).
export class ScenarioSync implements ScenarioSource {
  private scenario: ScenarioConfig;
  private running: Promise<UnitResult<SyncReport>> | undefined;
  private timer: NodeJS.Timeout | undefined;
  private stopped = false;

  constructor(
    private readonly base: ScenarioConfig,
    private readonly gateway: ConfigSheets,
    private readonly policy: SyncPolicy,
    private readonly journal: Journal,
    private readonly clock: Clock,
  ) {
    this.scenario = base;
  }

  current(): ScenarioConfig {
    return this.scenario;
  }

  // /reload and scheduled sync do not run concurrently: the second caller gets the first call's result
  reload(): Promise<UnitResult<SyncReport>> {
    this.running ??= this.pull().finally(() => {
      this.running = undefined;
    });
    return this.running;
  }

  start(): void {
    this.stopped = false;
    this.schedule();
  }

  async stop(): Promise<void> {
    this.stopped = true;
    clearTimeout(this.timer);
    await this.running;
  }

  private async pull(): Promise<UnitResult<SyncReport>> {
    const read = await this.gateway.readTables(CONFIG_SHEETS);
    if (!read.ok) return this.failed(read.code, read.detail);

    const notes: string[] = [];
    let seededRows = 0;
    const seed = missingSeed(this.base, read.value);
    if (seed.length > 0) {
      const seeded = await this.gateway.seed(seed);
      if (seeded.ok) seededRows = seeded.value;
      else notes.push(`Failed to append new rows to the spreadsheet: ${seeded.detail || seeded.code}`);
    }

    const overlay = applySheets(this.base, read.value, this.clock());
    const checked = checkScenario(overlay.scenario);
    if (!checked.ok) return this.failed('SHEET_SCENARIO_INVALID', checked.detail);

    this.scenario = checked.value;
    notes.push(...overlay.notes);
    this.journal.publish(milestone('complete', 'sheets_synced', this.clock(), { seededRows, notes: notes.length }));
    return { ok: true, value: { seededRows, notes } };
  }

  private failed(code: string, detail: string): UnitResult<SyncReport> {
    this.journal.publish(milestone('fail', 'sheets_synced', this.clock(), { code, detail }));
    return { ok: false, code, detail };
  }

  private schedule(): void {
    if (this.stopped) return;
    const delay = this.policy.everyMs + Math.round((Math.random() * 2 - 1) * this.policy.jitterMs);
    this.timer = setTimeout(() => {
      void this.reload().finally(() => this.schedule());
    }, delay);
  }
}
