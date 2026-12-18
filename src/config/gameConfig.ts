import type { PlotType, RegionId } from './crops';
import { FERTILIZER_ITEM_ID } from './items';

export const GAME_TITLE = 'Kebun Nusantara';
export const APP_VERSION = '1.12.0';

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
  region: RegionId;
  /** Field plots take seeds; orchard slots take tree saplings; paddies take rice seedlings. */
  type: PlotType;
}

const PLOT_STEP = FIELD.plotSize + FIELD.gap;

/** Centre of the rice paddies (v1.4): two terraces of three, north-west of the embung. */
export const SAWAH_CENTRE = { x: 15.6, z: 12.4 } as const;

function grid(prefix: string, region: RegionId, type: PlotType, cx: number, cz: number, cols: number, rows: number, step: number): PlotSlot[] {
  const out: PlotSlot[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      out.push({ id: `${prefix}-${r * cols + c}`, x: cx + (c - (cols - 1) / 2) * step, z: cz + (r - (rows - 1) / 2) * step, region, type });
    }
  }
  return out;
}

/** Every plot in the world. The order is fixed: saves store plots in this order. */
export function plotLayout(): PlotSlot[] {
  const lowlandField: PlotSlot[] = [];
  for (let r = 0; r < FIELD.rows; r++) {
    for (let c = 0; c < FIELD.cols; c++) {
      lowlandField.push({
        id: `plot-${r}-${c}`,
        x: FIELD.originX + (c - (FIELD.cols - 1) / 2) * PLOT_STEP,
        z: FIELD.originZ + (r - (FIELD.rows - 1) / 2) * PLOT_STEP,
        region: 'tropical-lowland',
        type: 'field',
      });
    }
  }
  return [
    ...lowlandField,
    ...grid('lowland-tree', 'tropical-lowland', 'orchard', 2, 14.5, 4, 1, 4),
    ...grid('highland', 'highland-plantation', 'field', 0, -104, 3, 2, PLOT_STEP),
    ...grid('spice', 'spice-garden', 'field', -103, 4, 2, 2, PLOT_STEP),
    ...grid('spice-tree', 'spice-garden', 'orchard', -111, 4, 1, 2, 4.4),
    ...grid('orchard', 'fruit-orchard', 'field', 102, 11, 2, 1, PLOT_STEP),
    ...grid('orchard-tree', 'fruit-orchard', 'orchard', 109, 3, 2, 2, 4.4),
    // v1.4: two terraces of rice paddies beside the embung (see world/layout.ts SAWAH).
    ...grid('paddy', 'tropical-lowland', 'paddy', SAWAH_CENTRE.x, SAWAH_CENTRE.z, 3, 2, PLOT_STEP),
  ];
}

const SLOT_INDEX = new Map(plotLayout().map((s) => [s.id, s]));

export function slotFor(plotId: string): PlotSlot | undefined {
  return SLOT_INDEX.get(plotId);
}

export const PLAYER = {
  walkSpeed: 3.4,
  runSpeed: 5.8,
  radius: 0.35,
  /** Spawns just inside the field gate, facing the first plot. */
  spawn: { x: -1.9, z: -0.15, facing: 0 },
} as const;

export const WORLD = {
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
  { itemId: 'seed-rice', quantity: 4 },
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
