import { FIELD, PLAYER, plotLayout } from '../config/gameConfig';
import { REGION_AREAS, distanceToSegment } from '../config/worldMap';
import type { Collider, Point2 } from '../world/colliders';
import { POND, SAWAH, distanceToPath, insideSawah } from '../world/layout';
import { constrainToWorld } from '../world/walkable';
import { CROSSINGS, nearKali, onCrossing } from '../world/kali';
import { naturalHeight } from '../world/terrain';
import { NavGrid, type NavArea, type NavBase, type NavMasks } from './navGrid';

/**
 * The lowland as villagers and workers walk it (v1.6): the grid's extent, what counts as crops
 * and paths, and the roads out of the farm that villagers take home at night.
 */

export const NAV_AREA: NavArea = { minX: -47, maxX: 47, minZ: -47, maxZ: 47, cell: 0.5 };

/** Villagers and workers are as wide as the farmer. */
export const NPC_RADIUS = PLAYER.radius;

const FIELD_HALF = FIELD.plotSize / 2 + 0.15;
const LOWLAND_PLOTS = plotLayout().filter((s) => s.region === 'tropical-lowland');
/** Everything that grows, as one box (a quick no for most of the farm). */
const CROP_BOX = {
  minX: Math.min(SAWAH.minX, ...LOWLAND_PLOTS.map((s) => s.x)) - 2,
  maxX: Math.max(SAWAH.maxX, ...LOWLAND_PLOTS.map((s) => s.x)) + 2,
  minZ: Math.min(SAWAH.minZ, ...LOWLAND_PLOTS.map((s) => s.z)) - 2,
  maxZ: Math.max(SAWAH.maxZ, ...LOWLAND_PLOTS.map((s) => s.z)) + 2,
};

function outside(x: number, z: number): boolean {
  const p = constrainToWorld({ x, z });
  return Math.abs(p.x - x) > 1e-6 || Math.abs(p.z - z) > 1e-6;
}

/** Water and ground outside the world (v1.9: the kali too, but not its crossings). */
export function solidGround(x: number, z: number): boolean {
  return outside(x, z) || Math.hypot(x - POND.x, z - POND.z) < POND.radius + 0.45 || inKali(x, z);
}

function inKali(x: number, z: number): boolean {
  const k = nearKali(x, z, naturalHeight);
  if (!k || k.d > k.w + 0.1) return false;
  return !CROSSINGS.some((c) => onCrossing(c, x, z) !== null);
}

/** The crops: field plots, the orchard's tree slots and the rice paddies (grown by `margin`). */
export function cropGround(x: number, z: number, margin = 0): boolean {
  if (x < CROP_BOX.minX - margin || x > CROP_BOX.maxX + margin || z < CROP_BOX.minZ - margin || z > CROP_BOX.maxZ + margin) return false;
  if (insideSawah(x, z, 0.25 + margin)) return true;
  for (const s of LOWLAND_PLOTS) {
    if (s.type === 'field' && Math.abs(x - s.x) < FIELD_HALF + margin && Math.abs(z - s.z) < FIELD_HALF + margin) return true;
    if (s.type === 'orchard' && Math.hypot(x - s.x, z - s.z) < 1.25 + margin) return true;
  }
  return false;
}

/** Half a cell's diagonal: a cell counts as crops if any of it is. */
const CELL_REACH = (NAV_AREA.cell * Math.SQRT2) / 2;

/** The farm's dirt path and the roads out to the other regions. */
export function pathGround(x: number, z: number): boolean {
  if (distanceToPath(x, z) < 0.9) return true;
  return REGION_AREAS.some((r) => r.corridor && distanceToSegment(x, z, r.corridor).d < 1.6);
}

const MASKS: NavMasks = { solid: solidGround, plot: (x, z) => cropGround(x, z, CELL_REACH), path: pathGround };
/** The ground never changes: worked out once, then each rebuild only marks the colliders. */
let ground: NavBase | null = null;

export function buildLowlandGrid(colliders: readonly Collider[]): NavGrid {
  ground ??= NavGrid.ground(NAV_AREA, MASKS);
  return new NavGrid(NAV_AREA, NPC_RADIUS, colliders, MASKS, ground);
}

/** The roads home: where villagers leave the farm, and where they are out of sight. */
export interface RoadHome {
  /** On the road at the edge of the farm. */
  edge: Point2;
  /** Further along, where they leave the world for the night. */
  away: Point2;
}

export const ROADS_HOME = {
  west: { edge: { x: -36, z: 4.2 }, away: { x: -46, z: 4.4 } },
  east: { edge: { x: 36, z: 4.2 }, away: { x: 46, z: 4.4 } },
  north: { edge: { x: 0, z: -36 }, away: { x: 0, z: -46 } },
} as const satisfies Record<string, RoadHome>;

export type RoadId = keyof typeof ROADS_HOME;
