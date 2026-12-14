import type { RegionId } from '../config/crops';
import { DEFAULT_LANGUAGE, type Language } from '../i18n/i18n';
import { STARTING_COINS, WAREHOUSE_LEVELS } from '../config/economy';
import { BACKPACK_CAPACITY, PLAYER, STARTER_KIT, plotLayout } from '../config/gameConfig';
import { BUILDINGS, type BuildingDefinition, type ItemAmount } from '../config/production';
import type { Plot, ToolId } from '../farming/farming';
import { fullCan, type WateringCan } from '../farming/wateringCan';
import { applyDeltas, createContainer, type Container } from '../inventory/inventory';
import { createTutorialState, type TutorialState } from '../tutorial/tutorial';
import { createFishingState, type FishingState } from '../fishing/fishing';

export interface ProductionJob {
  /** Unique, never reused: makes completion idempotent. */
  id: string;
  recipeId: string;
  /** Set for the job at the head of the queue; null while waiting behind it. */
  startedAt: number | null;
  /** When the finished job first found storage full; null if it never did. */
  blockedAt: number | null;
  /** Fixed when queued, from the recipe and the building’s speed at that time. */
  durationMs: number;
}

export interface BuildingState {
  id: string;
  owned: boolean;
  /** 1-based upgrade level. */
  level: number;
  queue: ProductionJob[];
  /** Production storage: finished goods waiting to be collected. */
  storage: Container;
}

export interface Order {
  id: string;
  requester: string;
  items: ItemAmount[];
  reward: number;
  createdAt: number;
}

export interface OrderBoardState {
  active: Order[];
  /** Times at which empty order slots receive a new order. */
  refillAt: number[];
  /** Counter for order ids and deterministic order generation. */
  seq: number;
}

export interface GameStats {
  tilled: number;
  planted: number;
  watered: number;
  fertilized: number;
  harvested: number;
  sold: number;
  ordersDelivered: number;
  produced: number;
  foraged: number;
  discovered: number;
  questsClaimed: number;
}

export interface QuestProgress {
  id: string;
  progress: number;
}

export interface QuestsState {
  /** Index into MAIN_QUESTS of the current main quest. */
  mainIndex: number;
  /** Counter for the current main quest’s objective (event-based objectives). */
  mainProgress: number;
  /** Accepted side quests. */
  side: QuestProgress[];
  /** Side quests already rewarded; never offered again. */
  sideDone: string[];
  daily: { day: string; items: Array<QuestProgress & { claimed: boolean }> };
}

export interface WorkerState {
  id: string;
  kind: 'field' | 'production' | 'warehouse';
  name: string;
  level: number;
  /** Region id (field), building id (production) or 'barn' (warehouse); null when idle. */
  assignment: string | null;
  replant: boolean;
  recipeId: string | null;
  keep: number;
  /** Time of the last completed work round; rounds are processed exactly once from here. */
  lastRoundAt: number;
  rounds: number;
}

export interface AnimalHouseState {
  level: number;
  /** One entry per animal; fedAt is set while it is turning feed into a product. */
  animals: Array<{ fedAt: number | null }>;
  storage: Container;
}

export interface PlacedStructure {
  id: string;
  kind: string;
  /** Grid cell of the footprint’s minimum corner, in metres. */
  gx: number;
  gz: number;
  /** Quarter turns. */
  rot: 0 | 1 | 2 | 3;
  house?: AnimalHouseState;
}

/** A harvestable tree’s progress. Missing entries are standing trees with no chops yet. */
export interface TreeState {
  /** Chops so far on the standing tree. */
  hits: number;
  /** When it was felled; null while standing. */
  felledAt: number | null;
  /** Wood left at the stump because the backpack was full. */
  logs: number;
}

export interface NatureState {
  trees: Record<string, TreeState>;
  /** Cleared weed patches (v1.1 module 2). */
  weeds: Record<string, { clearedAt: number }>;
}

export interface ExplorationState {
  discovered: string[];
  /** Last time each forage spot was picked. */
  forage: Record<string, number>;
}

/** Everything that defines a farm. This is exactly what gets saved. */
export interface GameState {
  createdAt: number;
  /** Latest wall-clock time the game has seen; protects against device clock rollback. */
  lastSeenAt: number;
  playTimeSec: number;
  player: { x: number; z: number; facing: number };
  coins: number;
  backpack: Container;
  warehouse: { level: number; storage: Container };
  plots: Plot[];
  buildings: BuildingState[];
  orders: OrderBoardState;
  jobSeq: number;
  xp: number;
  /** Highest level whose one-time reward has been paid. */
  levelRewardsClaimed: number;
  regions: RegionId[];
  quests: QuestsState;
  workers: { list: WorkerState[]; seq: number };
  exploration: ExplorationState;
  structures: PlacedStructure[];
  structureSeq: number;
  /** Put-away structures that can be placed again for free. */
  storedStructures: Record<string, number>;
  backpackLevel: number;
  nature: NatureState;
  /** How far this farm’s clock runs ahead of the device clock, from sleeping (v1.1). */
  clockOffsetMs: number;
  /** Water left in the farmer's watering can, filled at the well (v1.2). */
  wateringCan: WateringCan;
  selectedTool: ToolId;
  selectedSeedCropId: string | null;
  tutorial: TutorialState;
  stats: GameStats;
  /** Fishing (v1.10, schema 12): the fish caught, and what each spot has given today. */
  fishing: FishingState;
}

/** Slot capacity of every production storage; the binding limit is `storageItems`. */
export const PRODUCTION_STORAGE_SLOTS = 10;

export function createBuildingState(b: BuildingDefinition): BuildingState {
  return {
    id: b.id,
    owned: b.buildCost === 0,
    level: 1,
    queue: [],
    storage: createContainer(PRODUCTION_STORAGE_SLOTS, [], b.levels[0]!.storageItems),
  };
}

export function createBuildingStates(): BuildingState[] {
  return BUILDINGS.map(createBuildingState);
}

export function emptyStats(): GameStats {
  return { tilled: 0, planted: 0, watered: 0, fertilized: 0, harvested: 0, sold: 0, ordersDelivered: 0, produced: 0, foraged: 0, discovered: 0, questsClaimed: 0 };
}

export function emptyQuests(): QuestsState {
  return { mainIndex: 0, mainProgress: 0, side: [], sideDone: [], daily: { day: '', items: [] } };
}

export function createNewGameState(now: number): GameState {
  const starter = applyDeltas(
    createContainer(BACKPACK_CAPACITY),
    STARTER_KIT.map((k) => ({ itemId: k.itemId, delta: k.quantity })),
  );
  if (!starter.ok) throw new Error(`Starter kit does not fit in the backpack: ${starter.error}`);
  return {
    createdAt: now,
    lastSeenAt: now,
    playTimeSec: 0,
    player: { x: PLAYER.spawn.x, z: PLAYER.spawn.z, facing: PLAYER.spawn.facing },
    coins: STARTING_COINS,
    backpack: starter.container,
    warehouse: { level: 1, storage: createContainer(WAREHOUSE_LEVELS[0]!.capacity) },
    plots: plotLayout().map((slot) => ({ id: slot.id, state: { kind: 'wild' } })),
    buildings: createBuildingStates(),
    // The first orders arrive immediately (see economy/orders.ts: refreshOrders).
    orders: { active: [], refillAt: [now, now, now], seq: 0 },
    jobSeq: 0,
    xp: 0,
    levelRewardsClaimed: 1,
    regions: ['tropical-lowland'],
    quests: emptyQuests(),
    workers: { list: [], seq: 0 },
    exploration: { discovered: [], forage: {} },
    structures: [],
    structureSeq: 0,
    storedStructures: {},
    backpackLevel: 1,
    nature: { trees: {}, weeds: {} },
    clockOffsetMs: 0,
    wateringCan: fullCan(),
    selectedTool: 'auto',
    selectedSeedCropId: 'corn',
    tutorial: createTutorialState(),
    stats: emptyStats(),
    fishing: createFishingState(),
  };
}

export type GraphicsQuality = 'auto' | 'high' | 'balanced' | 'low';

export interface GameSettings {
  graphicsQuality: GraphicsQuality;
  /** Multiplier for camera rotation speed. */
  cameraSensitivity: number;
  invertCameraY: boolean;
  /** 0 to 1. */
  masterVolume: number;
  ambienceVolume: number;
  muted: boolean;
  /** Shows frame rate, draw calls and resolution, for checking performance on a device. */
  showStats: boolean;
  /** Interface language (v1.3); Bahasa Indonesia unless the player picks English. */
  language: Language;
  /** Names float over the farm's places (v1.8). */
  placeLabels: boolean;
  /** Tips: what a place is the first time there, and what to do next (v1.8). */
  hints: boolean;
  /** Tips already given once on this device (v1.8), so they aren't repeated. */
  hintsSeen: string[];
  /** Nights lit by a brighter moon, so the farm stays easy to see (v1.10; on unless turned off). */
  brightNights: boolean;
}

export const DEFAULT_SETTINGS: GameSettings = {
  graphicsQuality: 'auto',
  cameraSensitivity: 1,
  invertCameraY: false,
  masterVolume: 0.7,
  ambienceVolume: 0.8,
  muted: false,
  showStats: false,
  language: DEFAULT_LANGUAGE,
  placeLabels: true,
  hints: true,
  hintsSeen: [],
  brightNights: true,
};
