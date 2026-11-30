import { getCrop } from '../config/crops';
import { plotLayout } from '../config/gameConfig';
import { TOOLS, type Plot, type PlotState, type ToolId } from '../farming/farming';
import { validateContainer, type Container } from '../inventory/inventory';
import { TUTORIAL_STEPS, type TutorialEvent, type TutorialState } from '../tutorial/tutorial';
import { ORDERS, STARTING_COINS, WAREHOUSE_LEVELS } from '../config/economy';
import { getItem } from '../config/items';
import { BUILDINGS, getRecipe } from '../config/production';
import type { BuildingState, GameSettings, GameState, GraphicsQuality, Order, ProductionJob } from '../game/state';
import { DEFAULT_SETTINGS, PRODUCTION_STORAGE_SLOTS, createBuildingStates } from '../game/state';

/** Bump when the shape of GameState changes, and add a migration from the old version. */
export const SCHEMA_VERSION = 2;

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
export const MIGRATIONS: MigrationTable = {
  /** v1 → v2 (Phase 2): adds coins, the barn, production buildings, the order board and economy stats. */
  1: (d) => {
    const lastSeen = typeof d.lastSeenAt === 'number' && Number.isFinite(d.lastSeenAt) ? d.lastSeenAt : 0;
    const stats = isRecord(d.stats) ? d.stats : {};
    return {
      ...d,
      coins: STARTING_COINS,
      warehouse: { level: 1, storage: { capacity: WAREHOUSE_LEVELS[0]!.capacity, stacks: [] } },
      buildings: createBuildingStates(),
      orders: { active: [], refillAt: Array.from({ length: ORDERS.slots }, () => lastSeen), seq: 0 },
      jobSeq: 0,
      stats: { ...stats, sold: 0, ordersDelivered: 0, produced: 0 },
    };
  },
};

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
  if (v.maxItems !== undefined) container.maxItems = typeof v.maxItems === 'number' ? v.maxItems : -1;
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

const isTimestampOrNull = (v: unknown): v is number | null => v === null || isTimestamp(v);
const isCount = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

function validateBuildings(v: unknown, errors: string[]): BuildingState[] | null {
  if (!Array.isArray(v) || v.length !== BUILDINGS.length) {
    errors.push('buildings do not match the building list');
    return null;
  }
  const out: BuildingState[] = [];
  const jobIds = new Set<string>();
  BUILDINGS.forEach((def, i) => {
    const raw = v[i];
    const path = `building ${def.id}`;
    if (!isRecord(raw) || raw.id !== def.id) {
      errors.push(`${path} is missing`);
      return;
    }
    if (typeof raw.owned !== 'boolean') errors.push(`${path} ownership is invalid`);
    const level = raw.level;
    if (!Number.isInteger(level) || (level as number) < 1 || (level as number) > def.levels.length) {
      errors.push(`${path} level is invalid`);
      return;
    }
    const lvl = def.levels[(level as number) - 1]!;
    const storage = validateContainerShape(raw.storage, `${path} storage`, errors);
    if (storage && (storage.capacity !== PRODUCTION_STORAGE_SLOTS || storage.maxItems !== lvl.storageItems)) errors.push(`${path} storage limits do not match its level`);
    if (!Array.isArray(raw.queue)) {
      errors.push(`${path} queue is invalid`);
      return;
    }
    if (raw.queue.length > lvl.queueSlots) errors.push(`${path} queue is longer than allowed`);
    const queue: ProductionJob[] = [];
    raw.queue.forEach((job, j) => {
      const recipe = isRecord(job) && typeof job.recipeId === 'string' ? getRecipe(job.recipeId) : undefined;
      if (!isRecord(job) || typeof job.id !== 'string' || !recipe || recipe.buildingId !== def.id || !isTimestampOrNull(job.startedAt) || !isTimestampOrNull(job.blockedAt)) {
        errors.push(`${path} has an invalid job`);
        return;
      }
      if (jobIds.has(job.id)) errors.push(`duplicate job id ${job.id}`);
      jobIds.add(job.id);
      if (j > 0 && job.startedAt !== null) errors.push(`${path} has a waiting job marked as started`);
      queue.push({ id: job.id, recipeId: recipe.id, startedAt: job.startedAt, blockedAt: job.blockedAt });
    });
    if (raw.owned === false && (raw.level !== 1 || raw.queue.length > 0 || (storage && storage.stacks.length > 0))) errors.push(`${path} is not built but has contents`);
    if (storage && typeof raw.owned === 'boolean') out.push({ id: def.id, owned: raw.owned, level: level as number, queue, storage });
  });
  return out.length === BUILDINGS.length ? out : null;
}

function validateOrders(v: unknown, errors: string[]): GameState['orders'] | null {
  if (!isRecord(v) || !Array.isArray(v.active) || !Array.isArray(v.refillAt) || !isCount(v.seq)) {
    errors.push('orders are malformed');
    return null;
  }
  if (v.active.length + v.refillAt.length !== ORDERS.slots) errors.push('order slots do not add up');
  if (!v.refillAt.every(isTimestamp)) errors.push('order refill times are invalid');
  const ids = new Set<string>();
  const active: Order[] = [];
  for (const o of v.active) {
    if (!isRecord(o) || typeof o.id !== 'string' || typeof o.requester !== 'string' || !Array.isArray(o.items) || o.items.length === 0 || !Number.isInteger(o.reward) || (o.reward as number) <= 0 || !isTimestamp(o.createdAt)) {
      errors.push('an order is malformed');
      continue;
    }
    if (ids.has(o.id)) errors.push(`duplicate order ${o.id}`);
    ids.add(o.id);
    const items: Order['items'] = [];
    for (const it of o.items) {
      if (!isRecord(it) || typeof it.itemId !== 'string' || !getItem(it.itemId) || !Number.isInteger(it.quantity) || (it.quantity as number) <= 0) errors.push(`order ${o.id} has an invalid item`);
      else items.push({ itemId: it.itemId, quantity: it.quantity as number });
    }
    active.push({ id: o.id, requester: o.requester, items, reward: o.reward as number, createdAt: o.createdAt });
  }
  return { active, refillAt: (v.refillAt as number[]).slice(), seq: v.seq };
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
  if (!isCount(input.coins)) errors.push('coins are invalid');

  let warehouse: GameState['warehouse'] | null = null;
  const wh = input.warehouse;
  if (!isRecord(wh) || !Number.isInteger(wh.level) || (wh.level as number) < 1 || (wh.level as number) > WAREHOUSE_LEVELS.length) {
    errors.push('warehouse is invalid');
  } else {
    const storage = validateContainerShape(wh.storage, 'warehouse', errors);
    if (storage && storage.capacity !== WAREHOUSE_LEVELS[(wh.level as number) - 1]!.capacity) errors.push('warehouse capacity does not match its level');
    if (storage) warehouse = { level: wh.level as number, storage };
  }
  const buildings = validateBuildings(input.buildings, errors);
  const orders = validateOrders(input.orders, errors);
  if (!isCount(input.jobSeq)) errors.push('job counter is invalid');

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
  const statKeys = ['tilled', 'planted', 'watered', 'fertilized', 'harvested', 'sold', 'ordersDelivered', 'produced'] as const;
  if (!isRecord(st) || !statKeys.every((k) => Number.isInteger(st[k]) && (st[k] as number) >= 0)) errors.push('stats are invalid');

  if (errors.length || !isRecord(p) || !backpack || !tutorial || !isRecord(st) || !warehouse || !buildings || !orders) return { ok: false, errors };

  return {
    ok: true,
    value: {
      createdAt: input.createdAt as number,
      lastSeenAt: input.lastSeenAt as number,
      playTimeSec: input.playTimeSec as number,
      player: { x: p.x as number, z: p.z as number, facing: p.facing as number },
      coins: input.coins as number,
      backpack,
      warehouse,
      plots,
      buildings,
      orders,
      jobSeq: input.jobSeq as number,
      selectedTool: tool as ToolId,
      selectedSeedCropId: seed as string | null,
      tutorial,
      stats: {
        tilled: st.tilled as number,
        planted: st.planted as number,
        watered: st.watered as number,
        fertilized: st.fertilized as number,
        harvested: st.harvested as number,
        sold: st.sold as number,
        ordersDelivered: st.ordersDelivered as number,
        produced: st.produced as number,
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
