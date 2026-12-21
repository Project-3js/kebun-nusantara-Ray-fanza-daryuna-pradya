import { getCrop } from '../config/crops';
import { isLanguage } from '../i18n/i18n';
import { plotLayout } from '../config/gameConfig';
import { TOOLS, type Plot, type PlotState, type ToolId } from '../farming/farming';
import { applyDeltas, validateContainer, type Container } from '../inventory/inventory';
import { migrateV14Tutorial, TUTORIAL_STEPS, V12_STEP_TO_V13, V13_STEP_TO_V14, type TutorialEvent, type TutorialState } from '../tutorial/tutorial';
import { ORDERS, STARTING_COINS, WAREHOUSE_LEVELS } from '../config/economy';
import { getItem } from '../config/items';
import { BUILDINGS, getRecipe } from '../config/production';
import type { BuildingState, GameSettings, GameState, GraphicsQuality, Order, ProductionJob } from '../game/state';
import { DEFAULT_SETTINGS, PRODUCTION_STORAGE_SLOTS, createBuildingStates, emptyQuests } from '../game/state';
import type { QuestsState, WorkerState } from '../game/state';
import { REGIONS } from '../config/regions';
import { DAILY_COUNT, DAILY_POOL, MAIN_QUESTS, MAX_ACTIVE_SIDE_QUESTS, SIDE_QUESTS } from '../config/quests';
import { DISCOVERIES, FORAGE_SPOTS } from '../config/exploration';
import { KEEP_OPTIONS, WORKER_LEVELS } from '../config/workers';
import { MAX_LEVEL, convertLegacyXp } from '../config/progression';
import { MAX_PECKED, cropFitsPlot } from '../farming/farming';
import { levelForXp } from '../progression/progression';
import { BACKPACK_LEVELS, STRUCTURES, getStructure } from '../config/structures';
import type { PlacedStructure } from '../game/state';
import { validatePlacement } from '../structures/placement';
import { clearTheWay, migrateTo11 } from './v11';
import { getFish, getFishingSpot } from '../config/fishing';
import type { FishingState } from '../fishing/fishing';
import { NATURE_TREES, TREE_SPECIES, WEED_PATCHES } from '../config/nature';
import { fullCan, isValidCan } from '../farming/wateringCan';
import type { NatureState, TreeState } from '../game/state';

/** Bump when the shape of GameState changes, and add a migration from the old version. */
export const SCHEMA_VERSION = 15;

/** Where the main quest "Secrets of the lowland" stood in MAIN_QUESTS until v1.13 removed it. */
export const RETIRED_EXPLORE_INDEX = 9;

/** Rice seedlings every farm gets with the paddies (v1.4), to try them straight away. */
export const PADDY_GIFT = { itemId: 'seed-rice', quantity: 4 } as const;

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
  /**
   * v2 → v3 (Phase 3): adds the new regions’ plots (wild), XP and levels, regions, quests,
   * workers and exploration. Work already done counts toward XP.
   */
  2: (d) => {
    const plots = Array.isArray(d.plots) ? d.plots : [];
    const extra = plotLayout().slice(plots.length).map((slot) => ({ id: slot.id, state: { kind: 'wild' } }));
    const st = isRecord(d.stats) ? d.stats : {};
    const n = (k: string): number => (typeof st[k] === 'number' ? (st[k] as number) : 0);
    const retroXp = n('tilled') + n('planted') + n('watered') + 3 * n('harvested') + 10 * n('ordersDelivered') + 3 * n('produced') + Math.floor(n('sold') / 2);
    return {
      ...d,
      plots: [...plots, ...extra],
      xp: retroXp,
      levelRewardsClaimed: 1,
      regions: ['tropical-lowland'],
      quests: emptyQuests(),
      workers: { list: [], seq: 0 },
      exploration: { discovered: [], forage: {} },
      stats: { ...st, foraged: 0, discovered: 0, questsClaimed: 0 },
    };
  },
  /**
   * v3 → v4 (Phase 4): placed structures, stored structures and backpack level start empty;
   * queued production jobs keep the duration they were queued with (base recipe time).
   */
  3: (d) => {
    const buildings = Array.isArray(d.buildings) ? d.buildings : [];
    return {
      ...d,
      buildings: buildings.map((b) =>
        isRecord(b) && Array.isArray(b.queue)
          ? { ...b, queue: b.queue.map((j) => (isRecord(j) && typeof j.recipeId === 'string' ? { ...j, durationMs: (getRecipe(j.recipeId)?.durationSec ?? 0) * 1000 } : j)) }
          : b,
      ),
      structures: [],
      structureSeq: 0,
      storedStructures: {},
      backpackLevel: 1,
    };
  },
  /** v4 → v5 (Phase 5 balancing): XP moves to the steeper curve; level and progress are kept. */
  4: (d) => ({ ...d, xp: typeof d.xp === 'number' && Number.isFinite(d.xp) && d.xp >= 0 ? convertLegacyXp(d.xp) : d.xp }),
  /** v5 → v6 (v1.1): nature state starts empty; every tree stands and nothing is cleared. */
  5: (d) => ({ ...d, nature: { trees: {}, weeds: {} }, clockOffsetMs: 0 }),
  /**
   * v6 → v7 (v1.2): the watering can now holds water. Existing farms get a full can, so
   * nobody loads into a farm they suddenly cannot water.
   */
  6: (d) => ({ ...d, wateringCan: fullCan() }),
  /**
   * v7 → v8 (v1.3): the guided tutorial has more steps (info steps between the old ones), so
   * the step a farm was on moves to the same step in the new list. Nothing else changes.
   */
  7: (d) => {
    const tut = d.tutorial;
    if (!isRecord(tut) || !Number.isInteger(tut.stepIndex)) return d;
    const mapped = V12_STEP_TO_V13[tut.stepIndex as number];
    return mapped === undefined ? d : { ...d, tutorial: { ...tut, stepIndex: mapped } };
  },
  /**
   * v8 → v9 (v1.4): the rice paddies. Adds the six paddies (fallow) after the existing plots,
   * moves the tutorial step past the two new rice steps (V13_STEP_TO_V14), and gives four
   * rice seedlings: into the backpack, or the barn if the backpack is full, or not at all if
   * both are full. Nothing else changes; seasons and market prices are worked out from time.
   */
  8: (d) => {
    const plots = Array.isArray(d.plots) ? d.plots : [];
    const extra = plotLayout().slice(plots.length).map((slot) => ({ id: slot.id, state: { kind: 'wild' } }));
    let out: Record<string, unknown> = { ...d, plots: [...plots, ...extra] };
    const tut = d.tutorial;
    if (isRecord(tut) && Number.isInteger(tut.stepIndex)) {
      const mapped = V13_STEP_TO_V14[tut.stepIndex as number];
      if (mapped !== undefined) out = { ...out, tutorial: { ...tut, stepIndex: mapped } };
    }
    const gift = [{ itemId: PADDY_GIFT.itemId, delta: PADDY_GIFT.quantity }];
    const pack = containerOrNull(d.backpack);
    const backpack = pack ? applyDeltas(pack, gift) : null;
    if (backpack?.ok) return { ...out, backpack: backpack.container };
    const warehouse = d.warehouse;
    const storage = isRecord(warehouse) ? containerOrNull(warehouse.storage) : null;
    if (isRecord(warehouse) && storage) {
      const barn = applyDeltas(storage, gift);
      if (barn.ok) return { ...out, warehouse: { ...warehouse, storage: barn.container } };
    }
    return out;
  },
  /**
   * v9 → v10 (v1.7): birds can eat from ripening rice. A planted plot may now carry `pecked`
   * (how many times a flock ate from it unchased, 0–2); saves before have none, which means
   * none was eaten, so nothing needs changing. The version moves on so an older game, which
   * doesn't know the field, refuses these saves instead of dropping it.
   */
  9: (d) => d,
  /**
   * v10 → v11 (v1.9): a workshop in each outer region (not built), and room for what v1.9 adds
   * to the world: anything built in the way is moved aside or put away (see v11.ts).
   */
  10: (d) => migrateTo11(d),
  /** v11 → v12 (v1.10): fishing. Nothing caught yet, and every spot full of fish. */
  11: (d) => ({ ...d, fishing: { caught: {}, day: -1, bySpot: {} } }),
  /**
   * v12 → v13 (v1.12): the tutorial is only the core of farming now (nine steps instead of
   * eighteen, one of them new: choosing the seeds). A farm in the middle of it carries on at the
   * first core step it hasn't done (migrateV14Tutorial); finished or skipped stays so. Nothing
   * else changes.
   */
  12: (d) => {
    const tut = d.tutorial;
    if (!isRecord(tut) || typeof tut.status !== 'string' || !Number.isInteger(tut.stepIndex) || !Array.isArray(tut.seen)) return d;
    return { ...d, tutorial: migrateV14Tutorial({ status: tut.status, stepIndex: tut.stepIndex as number, seen: tut.seen.filter((e): e is string => typeof e === 'string') }) };
  },
  /**
   * v13 → v14 (v1.13): the main quest "Secrets of the lowland" (discover two hidden places out
   * of the village) is no longer in the chain. A farm past it keeps its place (one step back in
   * the shorter list); a farm on it moves on to the next main quest, from the start; before it,
   * nothing changes. Nothing else changes.
   */
  13: (d) => {
    const q = d.quests;
    if (!isRecord(q) || !Number.isInteger(q.mainIndex)) return d;
    const at = q.mainIndex as number;
    if (at < RETIRED_EXPLORE_INDEX) return d;
    if (at === RETIRED_EXPLORE_INDEX) return { ...d, quests: { ...q, mainProgress: 0 } };
    return { ...d, quests: { ...q, mainIndex: at - 1 } };
  },
  /**
   * v14 → v15 (v1.14): the market moved west to a square of its own by the gapura (Bu Sari's
   * stall, the new seed kiosk, Mbok Ijah's warung, a fruit stall). Anything the player built
   * there is moved aside (an animal house, with everything in it) or put away to be placed again
   * for free, as v1.9 did (clearTheWay, v11.ts). Nothing else changes.
   */
  14: (d) => clearTheWay(d).data,
};

/** A container from saved data, if it is a sound one (the full check comes after migrating). */
function containerOrNull(value: unknown): Container | null {
  if (!isRecord(value) || !Number.isInteger(value.capacity) || !Array.isArray(value.stacks)) return null;
  if (!value.stacks.every((s) => isRecord(s) && typeof s.itemId === 'string' && Number.isInteger(s.quantity))) return null;
  const c = value as unknown as Container;
  return validateContainer(c).length === 0 ? c : null;
}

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

function validatePlotState(v: unknown, path: string, slotId: string, errors: string[]): PlotState | null {
  if (!isRecord(v)) {
    errors.push(`${path} is missing`);
    return null;
  }
  if (v.kind === 'wild' || v.kind === 'tilled') return { kind: v.kind };
  if (v.kind === 'planted') {
    const crop = typeof v.cropId === 'string' ? getCrop(v.cropId) : undefined;
    if (!crop || !cropFitsPlot(crop, slotId)) errors.push(`${path} has a crop that can’t grow there`);
    if (!isTimestamp(v.plantedAt)) errors.push(`${path} has an invalid planting time`);
    if (!(v.wateredAt === null || isTimestamp(v.wateredAt))) errors.push(`${path} has an invalid watering time`);
    if (typeof v.fertilized !== 'boolean') errors.push(`${path} has an invalid fertilizer flag`);
    const peckedOk = v.pecked === undefined || (Number.isInteger(v.pecked) && (v.pecked as number) >= 0 && (v.pecked as number) <= MAX_PECKED);
    if (!peckedOk) errors.push(`${path} has an invalid count of what birds ate`);
    if (!crop || !isTimestamp(v.plantedAt) || typeof v.fertilized !== 'boolean' || !peckedOk) return null;
    const state: PlotState = {
      kind: 'planted',
      cropId: crop.id,
      plantedAt: v.plantedAt,
      wateredAt: isTimestamp(v.wateredAt) ? v.wateredAt : null,
      fertilized: v.fertilized,
    };
    // Only kept when birds ate something, so saves stay as they were otherwise.
    if (typeof v.pecked === 'number' && v.pecked > 0) state.pecked = v.pecked;
    return state;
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
      // A job can be no faster than the building’s best speed allows, and no slower than the base recipe.
      const fastest = recipe ? Math.floor((recipe.durationSec * 1000) / Math.max(...def.levels.map((l) => l.speed))) : 0;
      const durationOk = isRecord(job) && Number.isInteger(job.durationMs) && recipe !== undefined && (job.durationMs as number) >= fastest && (job.durationMs as number) <= recipe.durationSec * 1000;
      if (!isRecord(job) || typeof job.id !== 'string' || !recipe || recipe.buildingId !== def.id || !isTimestampOrNull(job.startedAt) || !isTimestampOrNull(job.blockedAt) || !durationOk) {
        errors.push(`${path} has an invalid job`);
        return;
      }
      if (jobIds.has(job.id)) errors.push(`duplicate job id ${job.id}`);
      jobIds.add(job.id);
      if (j > 0 && job.startedAt !== null) errors.push(`${path} has a waiting job marked as started`);
      queue.push({ id: job.id, recipeId: recipe.id, startedAt: job.startedAt, blockedAt: job.blockedAt, durationMs: job.durationMs as number });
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

const REGION_IDS = new Set<string>(REGIONS.map((r) => r.id));

function uniqueStrings(v: unknown, allowed: Set<string>, path: string, errors: string[]): string[] | null {
  if (!Array.isArray(v) || !v.every((x) => typeof x === 'string' && allowed.has(x)) || new Set(v).size !== v.length) {
    errors.push(`${path} is invalid`);
    return null;
  }
  return v.slice() as string[];
}

function validateQuests(v: unknown, errors: string[]): QuestsState | null {
  if (!isRecord(v) || !isRecord(v.daily)) {
    errors.push('quests are malformed');
    return null;
  }
  const mainIndex = v.mainIndex;
  if (!Number.isInteger(mainIndex) || (mainIndex as number) < 0 || (mainIndex as number) > MAIN_QUESTS.length) errors.push('main quest index is invalid');
  if (!isCount(v.mainProgress)) errors.push('main quest progress is invalid');
  const sideIds = new Set(SIDE_QUESTS.map((q) => q.id));
  const side: QuestsState['side'] = [];
  if (!Array.isArray(v.side) || v.side.length > MAX_ACTIVE_SIDE_QUESTS) errors.push('side quests are invalid');
  else
    for (const q of v.side) {
      if (!isRecord(q) || typeof q.id !== 'string' || !sideIds.has(q.id) || !isCount(q.progress) || side.some((x) => x.id === q.id)) errors.push('a side quest is invalid');
      else side.push({ id: q.id, progress: q.progress });
    }
  const sideDone = uniqueStrings(v.sideDone, sideIds, 'completed side quests', errors);
  if (sideDone && side.some((q) => sideDone.includes(q.id))) errors.push('a side quest is both active and done');
  const d = v.daily;
  const dailyIds = new Set(DAILY_POOL.map((q) => q.id));
  const items: QuestsState['daily']['items'] = [];
  if (typeof d.day !== 'string' || !(d.day === '' || /^\d{4}-\d{2}-\d{2}$/.test(d.day)) || !Array.isArray(d.items) || d.items.length > DAILY_COUNT) errors.push('daily quests are invalid');
  else
    for (const q of d.items) {
      if (!isRecord(q) || typeof q.id !== 'string' || !dailyIds.has(q.id) || !isCount(q.progress) || typeof q.claimed !== 'boolean' || items.some((x) => x.id === q.id)) errors.push('a daily quest is invalid');
      else items.push({ id: q.id, progress: q.progress, claimed: q.claimed });
    }
  if (errors.length || !sideDone) return null;
  return { mainIndex: mainIndex as number, mainProgress: v.mainProgress as number, side, sideDone, daily: { day: d.day as string, items } };
}

function validateWorkers(v: unknown, errors: string[]): GameState['workers'] | null {
  if (!isRecord(v) || !Array.isArray(v.list) || !isCount(v.seq) || v.list.length > 4 || (v.seq as number) < v.list.length) {
    errors.push('workers are malformed');
    return null;
  }
  const list: WorkerState[] = [];
  for (const w of v.list) {
    const recipeOk = isRecord(w) && (w.recipeId === null || (typeof w.recipeId === 'string' && getRecipe(w.recipeId) !== undefined));
    if (
      !isRecord(w) ||
      typeof w.id !== 'string' ||
      list.some((x) => x.id === w.id) ||
      (w.kind !== 'field' && w.kind !== 'production' && w.kind !== 'warehouse') ||
      typeof w.name !== 'string' ||
      !Number.isInteger(w.level) ||
      (w.level as number) < 1 ||
      (w.level as number) > WORKER_LEVELS.length ||
      !(w.assignment === null || typeof w.assignment === 'string') ||
      typeof w.replant !== 'boolean' ||
      !recipeOk ||
      typeof w.keep !== 'number' ||
      !KEEP_OPTIONS.includes(w.keep) ||
      !isTimestamp(w.lastRoundAt) ||
      !isCount(w.rounds)
    ) {
      errors.push('a worker is invalid');
      continue;
    }
    list.push({ id: w.id, kind: w.kind, name: w.name, level: w.level as number, assignment: w.assignment as string | null, replant: w.replant, recipeId: w.recipeId as string | null, keep: w.keep, lastRoundAt: w.lastRoundAt, rounds: w.rounds });
  }
  return { list, seq: v.seq };
}

function validateExploration(v: unknown, errors: string[]): GameState['exploration'] | null {
  if (!isRecord(v) || !isRecord(v.forage)) {
    errors.push('exploration is malformed');
    return null;
  }
  const discovered = uniqueStrings(v.discovered, new Set(DISCOVERIES.map((d) => d.id)), 'discoveries', errors);
  const spots = new Set(FORAGE_SPOTS.map((f) => f.id));
  const forage: Record<string, number> = {};
  for (const [k, t] of Object.entries(v.forage)) {
    if (!spots.has(k) || !isTimestamp(t)) errors.push('forage times are invalid');
    else forage[k] = t;
  }
  return discovered ? { discovered, forage } : null;
}

const STRUCTURE_IDS = new Set(STRUCTURES.map((s) => s.id));

function validateStructures(v: unknown, seq: unknown, errors: string[]): PlacedStructure[] | null {
  if (!Array.isArray(v) || !isCount(seq)) {
    errors.push('structures are malformed');
    return null;
  }
  const out: PlacedStructure[] = [];
  for (const raw of v) {
    const def = isRecord(raw) && typeof raw.kind === 'string' ? getStructure(raw.kind) : undefined;
    if (!isRecord(raw) || typeof raw.id !== 'string' || !def || !Number.isInteger(raw.gx) || !Number.isInteger(raw.gz) || ![0, 1, 2, 3].includes(raw.rot as number) || out.some((x) => x.id === raw.id)) {
      errors.push('a placed structure is invalid');
      continue;
    }
    const placed: PlacedStructure = { id: raw.id, kind: def.id, gx: raw.gx as number, gz: raw.gz as number, rot: raw.rot as 0 | 1 | 2 | 3 };
    if (def.animal) {
      const h = raw.house;
      const level = isRecord(h) ? h.level : undefined;
      if (!isRecord(h) || !Number.isInteger(level) || (level as number) < 1 || (level as number) > (def.levels?.length ?? 1) || !Array.isArray(h.animals)) {
        errors.push(`${def.name} is invalid`);
        continue;
      }
      const lvl = def.levels![(level as number) - 1]!;
      if (h.animals.length > lvl.capacity || !h.animals.every((a) => isRecord(a) && isTimestampOrNull(a.fedAt))) errors.push(`${def.name} animals are invalid`);
      const storage = validateContainerShape(h.storage, `${def.name} storage`, errors);
      if (storage && storage.maxItems !== lvl.storageItems) errors.push(`${def.name} storage does not match its level`);
      if (storage) placed.house = { level: level as number, animals: (h.animals as Array<{ fedAt: number | null }>).map((a) => ({ fedAt: a.fedAt })), storage };
    } else if (raw.house !== undefined) errors.push('a decoration cannot hold animals');
    out.push(placed);
  }
  if ((seq as number) < out.length) errors.push('structure counter is behind');
  return out;
}

function validateNature(v: unknown, errors: string[]): NatureState | null {
  if (!isRecord(v) || !isRecord(v.trees) || !isRecord(v.weeds)) {
    errors.push('nature is malformed');
    return null;
  }
  const trees: Record<string, TreeState> = {};
  for (const [id, raw] of Object.entries(v.trees)) {
    const tree = NATURE_TREES.find((t) => t.id === id && t.category === 'harvestable');
    const species = tree ? TREE_SPECIES[tree.species] : undefined;
    if (!species || !isRecord(raw) || !Number.isInteger(raw.hits) || !isTimestampOrNull(raw.felledAt) || !Number.isInteger(raw.logs)) {
      errors.push(`tree ${id} is invalid`);
      continue;
    }
    const hits = raw.hits as number;
    const logs = raw.logs as number;
    const standing = raw.felledAt === null && hits >= 0 && hits < species.hits && logs === 0;
    const felled = raw.felledAt !== null && hits === species.hits && logs >= 0 && logs <= species.wood;
    if (!standing && !felled) {
      errors.push(`tree ${id} has an impossible state`);
      continue;
    }
    trees[id] = { hits, felledAt: raw.felledAt as number | null, logs };
  }
  const weeds: Record<string, { clearedAt: number }> = {};
  for (const [id, raw] of Object.entries(v.weeds)) {
    if (!WEED_PATCHES.some((w) => w.id === id) || !isRecord(raw) || !isTimestamp(raw.clearedAt)) {
      errors.push(`weed patch ${id} is invalid`);
      continue;
    }
    weeds[id] = { clearedAt: raw.clearedAt };
  }
  return { trees, weeds };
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

  if (!isCount(input.xp)) errors.push('xp is invalid');
  const claimed = input.levelRewardsClaimed;
  if (!Number.isInteger(claimed) || (claimed as number) < 1 || (claimed as number) > MAX_LEVEL || (isCount(input.xp) && (claimed as number) > levelForXp(input.xp))) errors.push('level rewards are invalid');
  const regions = uniqueStrings(input.regions, REGION_IDS, 'regions', errors);
  if (regions && !regions.includes('tropical-lowland')) errors.push('regions must include the lowland');
  const quests = validateQuests(input.quests, errors);
  const workers = validateWorkers(input.workers, errors);
  const exploration = validateExploration(input.exploration, errors);
  const structures = validateStructures(input.structures, input.structureSeq, errors);
  const nature = validateNature(input.nature, errors);
  const offset = input.clockOffsetMs;
  // Sleeping moves time forward a day at most per sleep; ten years is far beyond any real farm.
  if (!Number.isInteger(offset) || (offset as number) < 0 || (offset as number) > 10 * 365 * 24 * 3600_000) errors.push('clock offset is invalid');
  if (!isValidCan(input.wateringCan)) errors.push('watering can is invalid');
  const stored: Record<string, number> = {};
  if (!isRecord(input.storedStructures)) errors.push('stored structures are invalid');
  else
    for (const [k, n] of Object.entries(input.storedStructures)) {
      if (!STRUCTURE_IDS.has(k) || !Number.isInteger(n) || (n as number) <= 0) errors.push('stored structures are invalid');
      else stored[k] = n as number;
    }
  const backpackLevel = input.backpackLevel;
  if (!Number.isInteger(backpackLevel) || (backpackLevel as number) < 1 || (backpackLevel as number) > BACKPACK_LEVELS.length) errors.push('backpack level is invalid');
  else if (backpack && backpack.capacity !== BACKPACK_LEVELS[(backpackLevel as number) - 1]!.capacity) errors.push('backpack capacity does not match its level');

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
      const state = validatePlotState(raw.state, `plot ${slot.id}`, slot.id, errors);
      if (state) plots.push({ id: slot.id, state });
    });
  }

  const tool = input.selectedTool;
  if (typeof tool !== 'string' || !TOOLS.includes(tool as ToolId)) errors.push('selected tool is invalid');
  const seed = input.selectedSeedCropId;
  if (!(seed === null || (typeof seed === 'string' && getCrop(seed)))) errors.push('selected seed is invalid');

  const tutorial = validateTutorial(input.tutorial, errors);

  const fishing = validateFishing(input.fishing, errors);

  const st = input.stats;
  const statKeys = ['tilled', 'planted', 'watered', 'fertilized', 'harvested', 'sold', 'ordersDelivered', 'produced', 'foraged', 'discovered', 'questsClaimed'] as const;
  if (!isRecord(st) || !statKeys.every((k) => Number.isInteger(st[k]) && (st[k] as number) >= 0)) errors.push('stats are invalid');

  if (errors.length || !fishing || !isRecord(p) || !backpack || !tutorial || !isRecord(st) || !warehouse || !buildings || !orders || !regions || !quests || !workers || !exploration || !structures || !nature) return { ok: false, errors };

  const value = {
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
      xp: input.xp as number,
      levelRewardsClaimed: claimed as number,
      regions: regions as GameState['regions'],
      quests,
      workers,
      exploration,
      structures,
      structureSeq: input.structureSeq as number,
      storedStructures: stored,
      backpackLevel: backpackLevel as number,
      nature,
      clockOffsetMs: offset as number,
      wateringCan: { water: (input.wateringCan as { water: number }).water },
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
        foraged: st.foraged as number,
        discovered: st.discovered as number,
        questsClaimed: st.questsClaimed as number,
      },
      fishing,
  } satisfies GameState;
  for (const placed of value.structures) {
    const check = validatePlacement(value, placed.kind, placed.gx, placed.gz, placed.rot, { ignoreId: placed.id });
    if (!check.ok) return { ok: false, errors: [`structure ${placed.id}: ${check.reason}`] };
  }
  return { ok: true, value };
}

/** Fishing (v1.10): counts of known fish and spots, whole and not negative. */
function validateFishing(input: unknown, errors: string[]): FishingState | null {
  if (!isRecord(input) || !isRecord(input.caught) || !isRecord(input.bySpot) || !Number.isInteger(input.day)) {
    errors.push('fishing is invalid');
    return null;
  }
  const count = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;
  const caught: Record<string, number> = {};
  for (const [id, n] of Object.entries(input.caught)) {
    if (!getFish(id) || !count(n)) {
      errors.push(`fishing: bad catch ${id}`);
      return null;
    }
    caught[id] = n;
  }
  const bySpot: Record<string, number> = {};
  for (const [id, n] of Object.entries(input.bySpot)) {
    if (!getFishingSpot(id) || !count(n)) {
      errors.push(`fishing: bad spot ${id}`);
      return null;
    }
    bySpot[id] = n;
  }
  return { caught, day: input.day as number, bySpot };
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
    masterVolume: isFiniteNumber(input.masterVolume) ? Math.min(1, Math.max(0, input.masterVolume)) : DEFAULT_SETTINGS.masterVolume,
    ambienceVolume: isFiniteNumber(input.ambienceVolume) ? Math.min(1, Math.max(0, input.ambienceVolume)) : DEFAULT_SETTINGS.ambienceVolume,
    muted: typeof input.muted === 'boolean' ? input.muted : DEFAULT_SETTINGS.muted,
    showStats: typeof input.showStats === 'boolean' ? input.showStats : DEFAULT_SETTINGS.showStats,
    // Settings saved before v1.3 have no language: they get the default, Bahasa Indonesia.
    language: isLanguage(input.language) ? input.language : DEFAULT_SETTINGS.language,
    // v1.8: settings saved before have none of these, so labels and tips start on.
    placeLabels: typeof input.placeLabels === 'boolean' ? input.placeLabels : DEFAULT_SETTINGS.placeLabels,
    hints: typeof input.hints === 'boolean' ? input.hints : DEFAULT_SETTINGS.hints,
    hintsSeen: Array.isArray(input.hintsSeen)
      ? [...new Set(input.hintsSeen.filter((h): h is string => typeof h === 'string' && h.length > 0 && h.length <= 64))].slice(0, MAX_HINTS_SEEN)
      : [],
    // v1.10: settings saved before have none, so nights start bright.
    brightNights: typeof input.brightNights === 'boolean' ? input.brightNights : DEFAULT_SETTINGS.brightNights,
  };
}

/** More than every tip there is; a bound so a bad settings record stays small. */
export const MAX_HINTS_SEEN = 200;
