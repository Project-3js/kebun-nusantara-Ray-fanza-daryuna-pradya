import { getCrop } from '../config/crops';
import { plotLayout } from '../config/gameConfig';
import { TOOLS, type Plot, type PlotState, type ToolId } from '../farming/farming';
import { validateContainer, type Container } from '../inventory/inventory';
import { TUTORIAL_STEPS, type TutorialEvent, type TutorialState } from '../tutorial/tutorial';
import type { GameSettings, GameState, GraphicsQuality } from '../game/state';
import { DEFAULT_SETTINGS } from '../game/state';

/** Bump when the shape of GameState changes, and add a migration from the old version. */
export const SCHEMA_VERSION = 1;

export type SaveSlot = 'main' | 'backup';

export interface SaveRecord {
  slot: SaveSlot;
  schemaVersion: number;
  appVersion: string;
  savedAt: number;
  checksum: string;
  data: unknown;
}

export type Migration = (data: Record<string, unknown>) => Record<string, unknown>;
/** Keyed by the version a migration upgrades FROM. */
export type MigrationTable = Readonly<Record<number, Migration>>;
export const MIGRATIONS: MigrationTable = {};

/** FNV-1a 32-bit hash, used to detect damaged save payloads. */
export function checksum(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function checksumOf(data: unknown): string {
  return checksum(JSON.stringify(data));
}

export function migrate(
  data: unknown,
  fromVersion: number,
  migrations: MigrationTable = MIGRATIONS,
  toVersion: number = SCHEMA_VERSION,
): { ok: true; data: unknown } | { ok: false; error: string } {
  if (!Number.isInteger(fromVersion) || fromVersion < 1) return { ok: false, error: `invalid schema version ${String(fromVersion)}` };
  if (fromVersion > toVersion) return { ok: false, error: `save is from a newer version (${fromVersion}) of the game` };
  let current = data;
  for (let v = fromVersion; v < toVersion; v++) {
    const step = migrations[v];
    if (!step) return { ok: false, error: `no migration from version ${v}` };
    if (!isRecord(current)) return { ok: false, error: `cannot migrate non-object data at version ${v}` };
    current = step(structuredClone(current));
  }
  return { ok: true, data: current };
}

// ---------- validation ----------

type Validation<T> = { ok: true; value: T } | { ok: false; errors: string[] };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

const isFiniteNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isTimestamp = (v: unknown): v is number => isFiniteNumber(v) && v >= 0;

function validateContainerShape(v: unknown, path: string, errors: string[]): Container | null {
  if (!isRecord(v) || !Array.isArray(v.stacks)) {
    errors.push(`${path} is not a container`);
    return null;
  }
  const stacks: Container['stacks'] = [];
  for (const s of v.stacks) {
    if (!isRecord(s) || typeof s.itemId !== 'string' || typeof s.quantity !== 'number') {
      errors.push(`${path} has a malformed stack`);
      return null;
    }
    stacks.push({ itemId: s.itemId, quantity: s.quantity });
  }
  const container: Container = { capacity: typeof v.capacity === 'number' ? v.capacity : -1, stacks };
  for (const problem of validateContainer(container)) errors.push(`${path}: ${problem}`);
  return container;
}

function validatePlotState(v: unknown, path: string, errors: string[]): PlotState | null {
  if (!isRecord(v)) {
    errors.push(`${path} is missing`);
    return null;
  }
  if (v.kind === 'wild' || v.kind === 'tilled') return { kind: v.kind };
  if (v.kind === 'planted') {
    const crop = typeof v.cropId === 'string' ? getCrop(v.cropId) : undefined;
    if (!crop || crop.plotType !== 'field') errors.push(`${path} has an unknown crop`);
    if (!isTimestamp(v.plantedAt)) errors.push(`${path} has an invalid planting time`);
    if (!(v.wateredAt === null || isTimestamp(v.wateredAt))) errors.push(`${path} has an invalid watering time`);
    if (typeof v.fertilized !== 'boolean') errors.push(`${path} has an invalid fertilizer flag`);
    if (!crop || !isTimestamp(v.plantedAt) || typeof v.fertilized !== 'boolean') return null;
    return {
      kind: 'planted',
      cropId: crop.id,
      plantedAt: v.plantedAt,
      wateredAt: isTimestamp(v.wateredAt) ? v.wateredAt : null,
      fertilized: v.fertilized,
    };
  }
  errors.push(`${path} has an unknown state`);
  return null;
}

const TUTORIAL_EVENTS = new Set<TutorialEvent>(TUTORIAL_STEPS.map((s) => s.event));

function validateTutorial(v: unknown, errors: string[]): TutorialState | null {
  if (!isRecord(v) || !Array.isArray(v.seen)) {
    errors.push('tutorial is malformed');
    return null;
  }
  if (v.status !== 'active' && v.status !== 'completed' && v.status !== 'skipped') errors.push('tutorial status is invalid');
  if (!Number.isInteger(v.stepIndex) || (v.stepIndex as number) < 0 || (v.stepIndex as number) > TUTORIAL_STEPS.length) errors.push('tutorial step is invalid');
  const seen = v.seen.filter((e): e is TutorialEvent => typeof e === 'string' && TUTORIAL_EVENTS.has(e as TutorialEvent));
  if (errors.length) return null;
  return { status: v.status as TutorialState['status'], stepIndex: v.stepIndex as number, seen };
}

/**
 * Full structural validation of loaded or about-to-be-saved data. Returns a clean copy
 * built only from validated fields, so unexpected properties never leak into the game.
 */
export function validateGameState(input: unknown): Validation<GameState> {
  const errors: string[] = [];
  if (!isRecord(input)) return { ok: false, errors: ['save data is not an object'] };

  if (!isTimestamp(input.createdAt)) errors.push('createdAt is invalid');
  if (!isTimestamp(input.lastSeenAt)) errors.push('lastSeenAt is invalid');
  if (!isFiniteNumber(input.playTimeSec) || input.playTimeSec < 0) errors.push('playTimeSec is invalid');

  const p = input.player;
  if (!isRecord(p) || !isFiniteNumber(p.x) || !isFiniteNumber(p.z) || !isFiniteNumber(p.facing)) errors.push('player is invalid');

  const backpack = validateContainerShape(input.backpack, 'backpack', errors);

  const layout = plotLayout();
  const plots: Plot[] = [];
  if (!Array.isArray(input.plots) || input.plots.length !== layout.length) {
    errors.push('plots do not match the field layout');
  } else {
    input.plots.forEach((raw, i) => {
      const slot = layout[i];
      if (!isRecord(raw) || !slot || raw.id !== slot.id) {
        errors.push(`plot ${i} has the wrong id`);
        return;
      }
      const state = validatePlotState(raw.state, `plot ${slot.id}`, errors);
      if (state) plots.push({ id: slot.id, state });
    });
  }

  const tool = input.selectedTool;
  if (typeof tool !== 'string' || !TOOLS.includes(tool as ToolId)) errors.push('selected tool is invalid');
  const seed = input.selectedSeedCropId;
  if (!(seed === null || (typeof seed === 'string' && getCrop(seed)))) errors.push('selected seed is invalid');

  const tutorial = validateTutorial(input.tutorial, errors);

  const st = input.stats;
  const statKeys = ['tilled', 'planted', 'watered', 'fertilized', 'harvested'] as const;
  if (!isRecord(st) || !statKeys.every((k) => Number.isInteger(st[k]) && (st[k] as number) >= 0)) errors.push('stats are invalid');

  if (errors.length || !isRecord(p) || !backpack || !tutorial || !isRecord(st)) return { ok: false, errors };

  return {
    ok: true,
    value: {
      createdAt: input.createdAt as number,
      lastSeenAt: input.lastSeenAt as number,
      playTimeSec: input.playTimeSec as number,
      player: { x: p.x as number, z: p.z as number, facing: p.facing as number },
      backpack,
      plots,
      selectedTool: tool as ToolId,
      selectedSeedCropId: seed as string | null,
      tutorial,
      stats: {
        tilled: st.tilled as number,
        planted: st.planted as number,
        watered: st.watered as number,
        fertilized: st.fertilized as number,
        harvested: st.harvested as number,
      },
    },
  };
}

const QUALITIES: readonly GraphicsQuality[] = ['auto', 'high', 'balanced', 'low'];

/** Settings are forgiving: any invalid field falls back to its default. */
export function sanitizeSettings(input: unknown): GameSettings {
  if (!isRecord(input)) return { ...DEFAULT_SETTINGS };
  const q = input.graphicsQuality;
  const sens = input.cameraSensitivity;
  return {
    graphicsQuality: typeof q === 'string' && QUALITIES.includes(q as GraphicsQuality) ? (q as GraphicsQuality) : DEFAULT_SETTINGS.graphicsQuality,
    cameraSensitivity: isFiniteNumber(sens) ? Math.min(2, Math.max(0.4, sens)) : DEFAULT_SETTINGS.cameraSensitivity,
    invertCameraY: typeof input.invertCameraY === 'boolean' ? input.invertCameraY : DEFAULT_SETTINGS.invertCameraY,
  };
}
