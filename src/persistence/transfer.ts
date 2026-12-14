import { APP_VERSION } from '../config/gameConfig';
import type { GameState } from '../game/state';
import { playerLevel } from '../progression/progression';
import { MIGRATIONS, SCHEMA_VERSION, checksumOf, migrate, validateGameState, type MigrationTable, type SaveRecord } from './schema';
import { mark } from '../i18n/i18n';

/**
 * Save files for backup and recovery. An exported file carries the stored record unchanged
 * (with its checksum), so importing it runs the same checks as loading from IndexedDB:
 * integrity, migration from older versions, and full validation.
 */

export const SAVE_FILE_FORMAT = 'kebun-nusantara-save';

export interface SaveFile {
  format: typeof SAVE_FILE_FORMAT;
  exportedAt: number;
  appVersion: string;
  record: SaveRecord;
}

export function exportSaveText(record: SaveRecord, now: number): string {
  const file: SaveFile = { format: SAVE_FILE_FORMAT, exportedAt: now, appVersion: APP_VERSION, record };
  return JSON.stringify(file);
}

export interface ImportSummary {
  level: number;
  coins: number;
  savedAt: number;
}

export type ImportResult = { ok: true; state: GameState; summary: ImportSummary } | { ok: false; message: string };

export function parseSaveText(text: string, migrations: MigrationTable = MIGRATIONS, schemaVersion: number = SCHEMA_VERSION): ImportResult {
  let file: unknown;
  try {
    file = JSON.parse(text);
  } catch {
    return { ok: false, message: mark('That file isn’t a Kebun Nusantara save.') };
  }
  const f = file as Partial<SaveFile> | null;
  if (!f || typeof f !== 'object' || f.format !== SAVE_FILE_FORMAT || !f.record || typeof f.record !== 'object') return { ok: false, message: mark('That file isn’t a Kebun Nusantara save.') };
  const record = f.record as Partial<SaveRecord>;
  if (typeof record.schemaVersion !== 'number' || typeof record.savedAt !== 'number' || typeof record.checksum !== 'string') return { ok: false, message: mark('The save file is incomplete.') };
  if (record.checksum !== checksumOf(record.data)) return { ok: false, message: mark('The save file has been changed or damaged, so it can’t be loaded.') };
  const migrated = migrate(record.data, record.schemaVersion, migrations, schemaVersion);
  if (!migrated.ok) return { ok: false, message: record.schemaVersion > schemaVersion ? mark('This save is from a newer version of the game. Update the game first.') : mark('This save can’t be upgraded.') };
  const validated = validateGameState(migrated.data);
  if (!validated.ok) return { ok: false, message: mark('The save file failed its safety checks.') };
  return { ok: true, state: validated.value, summary: { level: playerLevel(validated.value), coins: validated.value.coins, savedAt: record.savedAt } };
}
