import { APP_VERSION } from '../config/gameConfig';
import type { GameSettings, GameState } from '../game/state';
import { openDatabase, requestToPromise, transactionDone } from './db';
import {
  MIGRATIONS,
  SCHEMA_VERSION,
  checksumOf,
  migrate,
  sanitizeSettings,
  validateGameState,
  type MigrationTable,
  type SaveRecord,
} from './schema';

export const DB_NAME = 'kebun-nusantara';
const DB_VERSION = 1;
const SAVES = 'saves';
const SETTINGS = 'settings';

export type LoadResult =
  | { status: 'empty' }
  | { status: 'ok'; state: GameState; savedAt: number; recoveredFromBackup: boolean }
  | { status: 'corrupted'; message: string };

export interface SaveMetadata {
  savedAt: number;
}

export class SaveValidationError extends Error {
  readonly problems: string[];

  constructor(problems: string[]) {
    super(`Refusing to save invalid game state: ${problems.join('; ')}`);
    this.problems = problems;
  }
}

export interface SaveManagerOptions {
  dbName?: string;
  factory?: IDBFactory;
  migrations?: MigrationTable;
  schemaVersion?: number;
}

/**
 * Local save system on IndexedDB.
 *
 * - The current save and the previous good save (backup) are written in one transaction,
 *   so an interrupted write leaves the old save intact.
 * - State is validated before writing; an invalid state never overwrites a valid save.
 * - Loads verify a checksum, migrate old schema versions and validate the result. If the
 *   main save is damaged the backup is used instead.
 * - Saves are queued so two writes never race.
 */
export class SaveManager {
  private db: IDBDatabase | null = null;
  private closed = false;
  private queue: Promise<unknown> = Promise.resolve();
  private readonly dbName: string;
  private readonly factory: IDBFactory;
  private readonly migrations: MigrationTable;
  private readonly schemaVersion: number;

  constructor(options: SaveManagerOptions = {}) {
    this.dbName = options.dbName ?? DB_NAME;
    this.factory = options.factory ?? globalThis.indexedDB;
    this.migrations = options.migrations ?? MIGRATIONS;
    this.schemaVersion = options.schemaVersion ?? SCHEMA_VERSION;
  }

  async init(): Promise<void> {
    if (this.db) return;
    if (this.closed) throw new Error('Save manager has been closed');
    if (!this.factory) throw new Error('IndexedDB is not available in this browser');
    this.db = await openDatabase(this.factory, this.dbName, DB_VERSION, (db) => {
      if (!db.objectStoreNames.contains(SAVES)) db.createObjectStore(SAVES, { keyPath: 'slot' });
      if (!db.objectStoreNames.contains(SETTINGS)) db.createObjectStore(SETTINGS, { keyPath: 'key' });
    });
    this.db.onversionchange = () => {
      this.db?.close();
      this.db = null;
    };
  }

  private async database(): Promise<IDBDatabase> {
    if (!this.db) await this.init();
    if (!this.db) throw new Error('Save database is not open');
    return this.db;
  }

  save(state: GameState, savedAt: number): Promise<SaveMetadata> {
    const run = async (): Promise<SaveMetadata> => {
      const validated = validateGameState(state);
      if (!validated.ok) throw new SaveValidationError(validated.errors);
      const data = structuredClone(validated.value);
      const record: SaveRecord = {
        slot: 'main',
        schemaVersion: this.schemaVersion,
        appVersion: APP_VERSION,
        savedAt,
        checksum: checksumOf(data),
        data,
      };
      const db = await this.database();
      const tx = db.transaction(SAVES, 'readwrite');
      const done = transactionDone(tx);
      const store = tx.objectStore(SAVES);
      const previous = store.get('main');
      previous.onsuccess = () => {
        const old = previous.result as SaveRecord | undefined;
        // Only a save that still passes its checksum is kept as the backup.
        if (old && old.checksum === checksumOf(old.data)) store.put({ ...old, slot: 'backup' });
        store.put(record);
      };
      await done;
      return { savedAt };
    };
    const next = this.queue.then(run, run);
    this.queue = next.catch(() => undefined);
    return next;
  }

  async load(): Promise<LoadResult> {
    const db = await this.database();
    const tx = db.transaction(SAVES, 'readonly');
    const store = tx.objectStore(SAVES);
    const [main, backup] = await Promise.all([
      requestToPromise(store.get('main')) as Promise<SaveRecord | undefined>,
      requestToPromise(store.get('backup')) as Promise<SaveRecord | undefined>,
    ]);
    if (!main && !backup) return { status: 'empty' };

    const fromMain = main ? this.decode(main) : null;
    if (fromMain?.ok) return { status: 'ok', state: fromMain.state, savedAt: main!.savedAt, recoveredFromBackup: false };

    const fromBackup = backup ? this.decode(backup) : null;
    if (fromBackup?.ok) return { status: 'ok', state: fromBackup.state, savedAt: backup!.savedAt, recoveredFromBackup: true };

    const reason = (fromMain && !fromMain.ok && fromMain.error) || (fromBackup && !fromBackup.ok && fromBackup.error) || 'unknown problem';
    return { status: 'corrupted', message: reason };
  }

  private decode(record: SaveRecord): { ok: true; state: GameState } | { ok: false; error: string } {
    if (typeof record !== 'object' || record === null) return { ok: false, error: 'save record is malformed' };
    if (record.checksum !== checksumOf(record.data)) return { ok: false, error: 'save data failed its integrity check' };
    const migrated = migrate(record.data, record.schemaVersion, this.migrations, this.schemaVersion);
    if (!migrated.ok) return { ok: false, error: migrated.error };
    const validated = validateGameState(migrated.data);
    if (!validated.ok) return { ok: false, error: validated.errors.join('; ') };
    return { ok: true, state: validated.value };
  }

  /** Cheap check for the main menu: is there anything to continue? */
  async metadata(): Promise<SaveMetadata | null> {
    const db = await this.database();
    const store = db.transaction(SAVES, 'readonly').objectStore(SAVES);
    const main = (await requestToPromise(store.get('main'))) as SaveRecord | undefined;
    if (main) return { savedAt: main.savedAt };
    const backup = (await requestToPromise(store.get('backup'))) as SaveRecord | undefined;
    return backup ? { savedAt: backup.savedAt } : null;
  }

  async loadSettings(): Promise<GameSettings> {
    const db = await this.database();
    const store = db.transaction(SETTINGS, 'readonly').objectStore(SETTINGS);
    const row = (await requestToPromise(store.get('settings'))) as { key: string; value: unknown } | undefined;
    return sanitizeSettings(row?.value);
  }

  async saveSettings(settings: GameSettings): Promise<void> {
    const db = await this.database();
    const tx = db.transaction(SETTINGS, 'readwrite');
    const done = transactionDone(tx);
    tx.objectStore(SETTINGS).put({ key: 'settings', value: sanitizeSettings(settings) });
    await done;
  }

  /** The record to export: the main save, or the backup if there is no main save. */
  async exportRecord(): Promise<SaveRecord | null> {
    return (await this.readRecord('main')) ?? (await this.readRecord('backup')) ?? null;
  }

  /** Test helper: raw access to a slot. */
  async readRecord(slot: 'main' | 'backup'): Promise<SaveRecord | undefined> {
    const db = await this.database();
    const store = db.transaction(SAVES, 'readonly').objectStore(SAVES);
    return (await requestToPromise(store.get(slot))) as SaveRecord | undefined;
  }

  /** Test helper: write a raw record, bypassing validation. */
  async writeRecord(record: SaveRecord): Promise<void> {
    const db = await this.database();
    const tx = db.transaction(SAVES, 'readwrite');
    const done = transactionDone(tx);
    tx.objectStore(SAVES).put(record);
    await done;
  }

  close(): void {
    this.closed = true;
    this.db?.close();
    this.db = null;
  }
}
