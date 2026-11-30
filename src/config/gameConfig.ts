import { FERTILIZER_ITEM_ID } from './items';

export const GAME_TITLE = 'Kebun Nusantara';
export const APP_VERSION = '0.1.0';

/** The starting field: a grid of farm plots in the Tropical Lowland. */
export const FIELD = {
  originX: 2,
  originZ: 4,
  cols: 4,
  rows: 3,
  plotSize: 2,
  gap: 0.6,
} as const;

export interface PlotSlot {
  id: string;
  x: number;
  z: number;
}

export function plotLayout(): PlotSlot[] {
  const slots: PlotSlot[] = [];
  const step = FIELD.plotSize + FIELD.gap;
  for (let r = 0; r < FIELD.rows; r++) {
    for (let c = 0; c < FIELD.cols; c++) {
      slots.push({
        id: `plot-${r}-${c}`,
        x: FIELD.originX + (c - (FIELD.cols - 1) / 2) * step,
        z: FIELD.originZ + (r - (FIELD.rows - 1) / 2) * step,
      });
    }
  }
  return slots;
}

export const PLAYER = {
  walkSpeed: 3.4,
  runSpeed: 5.8,
  radius: 0.35,
  /** Spawns just inside the field gate, facing the first plot. */
  spawn: { x: -1.9, z: -0.15, facing: 0 },
} as const;

export const WORLD = {
  radius: 54,
  seed: 20260417,
} as const;

export const INTERACTION = {
  /** Max distance from the player to a target's centre for an interaction. */
  plotReach: 2.05,
  propReach: 1.9,
  facilityReach: 2.0,
  /** Targets in front of the player win over targets behind them. */
  focusConeDot: 0.1,
  stuckTimeoutSec: 1.4,
} as const;

export const BACKPACK_CAPACITY = 12;

export const STARTER_KIT: ReadonlyArray<{ itemId: string; quantity: number }> = [
  { itemId: 'seed-corn', quantity: 6 },
  { itemId: 'seed-chili', quantity: 4 },
  { itemId: 'seed-tomato', quantity: 4 },
  { itemId: FERTILIZER_ITEM_ID, quantity: 4 },
];

/** Free seeds that guarantee the player can always plant again. */
export const SEED_CRATE = {
  cropId: 'corn',
  grantQuantity: 3,
  /** The crate only refills when the player holds fewer seeds than this, in total. */
  availableBelow: 3,
} as const;

/** Turns surplus harvest into compost fertilizer. */
export const COMPOST_RECIPE = {
  produceRequired: 4,
  fertilizerOutput: 1,
} as const;

/** Movement and camera changes are saved on this interval; item and plot changes save immediately. */
export const AUTOSAVE_INTERVAL_MS = 10_000;
