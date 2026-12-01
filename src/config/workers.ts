/** Semi-automatic workers. One-time hiring cost; no wages. */

export type WorkerKind = 'field' | 'production' | 'warehouse';

export interface WorkerKindDefinition {
  kind: WorkerKind;
  title: string;
  description: string;
  hireCost: number;
}

export const WORKER_KINDS: readonly WorkerKindDefinition[] = [
  { kind: 'field', title: 'Field worker', description: 'Waters and harvests one region’s plots into the barn, and replants with seeds from the barn.', hireCost: 120 },
  { kind: 'production', title: 'Production worker', description: 'Collects one building’s goods into the barn and keeps a chosen recipe going with barn ingredients.', hireCost: 150 },
  { kind: 'warehouse', title: 'Warehouse assistant', description: 'Sells harvest and products from the barn above the amount you want to keep.', hireCost: 100 },
];

export interface WorkerLevel {
  /** Time between work rounds. */
  intervalMs: number;
  /** Tasks per round (plots, jobs, or tens of items sold). */
  capacity: number;
  upgradeCost: number | null;
}

export const WORKER_LEVELS: readonly WorkerLevel[] = [
  { intervalMs: 90_000, capacity: 2, upgradeCost: 150 },
  { intervalMs: 60_000, capacity: 3, upgradeCost: 300 },
  { intervalMs: 40_000, capacity: 4, upgradeCost: null },
];

/** Most work rounds processed in one catch-up, so a long absence can’t stall the game. */
export const MAX_CATCH_UP_ROUNDS = 720;

export const WORKER_NAMES: readonly string[] = ['Pak Joko', 'Mbak Rini', 'Mas Agus', 'Bu Wati', 'Kak Dewi', 'Bang Ucok', 'Teh Neng', 'Om Frans'];

export const KEEP_OPTIONS: readonly number[] = [10, 20, 50, 100];
