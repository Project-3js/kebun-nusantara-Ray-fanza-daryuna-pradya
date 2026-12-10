import { FIELD } from '../config/gameConfig';
import { REGION_AREAS, distanceToSegment as segDistance } from '../config/worldMap';
import type { RegionId } from '../config/crops';
import { SAWAH_CENTRE, plotLayout as allPlots } from '../config/gameConfig';
import { NPCS } from '../config/npcs';
import { DISCOVERIES, FORAGE_SPOTS } from '../config/exploration';

/** Fixed positions of the starting farm, shared by world building, collisions and logic. */

const step = FIELD.plotSize + FIELD.gap;
const halfW = ((FIELD.cols - 1) / 2) * step + FIELD.plotSize / 2;
const halfD = ((FIELD.rows - 1) / 2) * step + FIELD.plotSize / 2;

export const FENCE = {
  minX: FIELD.originX - halfW - 1.3,
  maxX: FIELD.originX + halfW + 1.3,
  minZ: FIELD.originZ - halfD - 1.1,
  maxZ: FIELD.originZ + halfD + 1.3,
  /** Gate opening on the north (−z) side, centred on the first column. */
  gateMinX: -3.2,
  gateMaxX: -0.6,
} as const;

export const HOUSE = { x: -13, z: -9, width: 5.6, depth: 4.6 } as const;
export const WELL = { x: -7.2, z: -4.2 } as const;
export const SEED_CRATE_POS = { x: -4.4, z: -2.3 } as const;
export const COMPOST_BIN_POS = { x: 0.6, z: -2.4 } as const;
/**
 * The embung: a small farm pond that keeps water for the paddies. Until v1.3 a larger pond
 * filled this spot; since v1.4 the paddy terraces take its north-west part. Everything here
 * stays inside the old pond's no-build circle (centre 17, 15, radius 8), so no building a
 * player placed before v1.4 can be in the way.
 */
export const POND = { x: 19.8, z: 18.4, radius: 3.0 } as const;

/**
 * The pond as it was until v1.3. Scenery is still scattered around this footprint, so every
 * palm, bush and rock elsewhere grows exactly where it did before (buildings players placed
 * were kept clear of them); plants that would now stand on the paddies are left out.
 */
export const POND_BEFORE_V14 = { x: 17, z: 15, radius: 6.5 } as const;

/**
 * The rice paddies (v1.4): two terraces of three paddies, stepping down towards the embung.
 * Levels are ground heights; the north terrace is the higher one. The rectangle includes the
 * outer dikes.
 */
export const SAWAH = (() => {
  const step = FIELD.plotSize + FIELD.gap;
  const halfW = step + FIELD.plotSize / 2 + 0.45;
  const halfD = step / 2 + FIELD.plotSize / 2 + 0.45;
  return {
    minX: SAWAH_CENTRE.x - halfW,
    maxX: SAWAH_CENTRE.x + halfW,
    minZ: SAWAH_CENTRE.z - halfD,
    maxZ: SAWAH_CENTRE.z + halfD,
    /** Where the two terraces meet (the dike between the rows). */
    splitZ: SAWAH_CENTRE.z,
    upper: 0.48,
    lower: 0.22,
  } as const;
})();

/** Ground height of the paddy terraces at a point and how much it applies (0 outside, 1 on them). */
export function sawahGround(x: number, z: number): { level: number; weight: number } {
  const dx = Math.max(SAWAH.minX - x, 0, x - SAWAH.maxX);
  const dz = Math.max(SAWAH.minZ - z, 0, z - SAWAH.maxZ);
  const outside = Math.hypot(dx, dz);
  // A short bank down to the surrounding ground.
  const weight = outside <= 0 ? 1 : Math.max(0, 1 - outside / 0.9);
  const t = Math.min(1, Math.max(0, (z - (SAWAH.splitZ - 0.2)) / 0.4));
  return { level: SAWAH.upper + (SAWAH.lower - SAWAH.upper) * t, weight };
}

export function insideSawah(x: number, z: number, margin = 0): boolean {
  return x > SAWAH.minX - margin && x < SAWAH.maxX + margin && z > SAWAH.minZ - margin && z < SAWAH.maxZ + margin;
}
export const GATE_SIGN = { x: -26, z: 18 } as const;

/** Dirt path from the house steps to the field gate. */
export const PATH_POINTS: ReadonlyArray<readonly [number, number]> = [
  [HOUSE.x + 0.2, HOUSE.z + HOUSE.depth / 2 + 1.2],
  [-9.5, -4.5],
  [-5.5, -3.2],
  [-1.9, FENCE.minZ - 0.6],
  [-1.9, FENCE.minZ + 0.6],
];

export function distanceToPath(x: number, z: number): number {
  let best = Infinity;
  for (let i = 0; i < PATH_POINTS.length - 1; i++) {
    const a = PATH_POINTS[i]!;
    const b = PATH_POINTS[i + 1]!;
    const vx = b[0] - a[0];
    const vz = b[1] - a[1];
    const len2 = vx * vx + vz * vz;
    const t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / len2));
    best = Math.min(best, Math.hypot(x - (a[0] + vx * t), z - (a[1] + vz * t)));
  }
  return best;
}

export function insideFarmClearing(x: number, z: number, margin = 0): boolean {
  const inField = x > FENCE.minX - 2 - margin && x < FENCE.maxX + 2 + margin && z > FENCE.minZ - 4 - margin && z < FENCE.maxZ + 2 + margin;
  const nearHouse = Math.hypot(x - HOUSE.x, z - HOUSE.z) < 6.5 + margin;
  const nearWell = Math.hypot(x - WELL.x, z - WELL.z) < 2.5 + margin;
  return inField || nearHouse || nearWell || nearFacility(x, z, margin) || distanceToPath(x, z) < 1.8 + margin;
}

/** Phase 2 facilities around the farm; v1.9 adds a workshop in each outer region. Models face +z before rotation. */
export type FarmFacilityId = 'barn' | 'market' | 'order-board' | 'corn-mill' | 'sambal-kitchen' | 'worker-hut';
export type WorkshopId = 'tea-house' | 'spice-shed' | 'fruit-kitchen';
export type FacilityId = FarmFacilityId | WorkshopId;

export interface FacilitySite {
  id: FacilityId;
  x: number;
  z: number;
  rotY: number;
  width: number;
  depth: number;
  /** The outer region a workshop stands in (v1.9); farm facilities have none. */
  region?: RegionId;
}

export const FACILITY_SITES: Readonly<Record<FacilityId, FacilitySite>> = {
  barn: { id: 'barn', x: -10.6, z: 3.2, rotY: Math.PI / 2, width: 3.6, depth: 2.8 },
  market: { id: 'market', x: -10.2, z: 9.4, rotY: Math.PI / 2, width: 3.4, depth: 2.2 },
  'order-board': { id: 'order-board', x: -7.4, z: -0.9, rotY: Math.PI / 2, width: 1.8, depth: 0.5 },
  'corn-mill': { id: 'corn-mill', x: 4.6, z: -6.6, rotY: 0, width: 3.2, depth: 2.6 },
  'sambal-kitchen': { id: 'sambal-kitchen', x: 10.6, z: -4.6, rotY: -0.5, width: 3.4, depth: 2.8 },
  'worker-hut': { id: 'worker-hut', x: -17.6, z: 3.4, rotY: Math.PI / 2, width: 3.4, depth: 2.8 },
  // v1.9: beside each region's field, facing it, clear of its plots, finds and villager.
  'tea-house': { id: 'tea-house', x: 7.6, z: -102.5, rotY: -Math.PI / 2, width: 3.8, depth: 3.0, region: 'highland-plantation' },
  'spice-shed': { id: 'spice-shed', x: -103, z: 13.2, rotY: Math.PI, width: 3.8, depth: 3.0, region: 'spice-garden' },
  'fruit-kitchen': { id: 'fruit-kitchen', x: 110.2, z: 13.5, rotY: -Math.PI / 2, width: 3.8, depth: 3.0, region: 'fruit-orchard' },
};

/** The region workshops (v1.9), in the order of the regions. */
export const WORKSHOP_IDS: readonly WorkshopId[] = ['tea-house', 'spice-shed', 'fruit-kitchen'];

export function isWorkshop(id: string): id is WorkshopId {
  return (WORKSHOP_IDS as readonly string[]).includes(id);
}

/** The farm's own facilities, as the scenery has always kept clear of them (v1.9: not the workshops). */
const FARM_SITES = Object.values(FACILITY_SITES).filter((s) => !s.region);

/** Where the player stands to use a facility: just in front of it. */
export function facilityFront(site: FacilitySite, extra = 0.9): { x: number; z: number } {
  const d = site.depth / 2 + extra;
  return { x: site.x + Math.sin(site.rotY) * d, z: site.z + Math.cos(site.rotY) * d };
}

export function nearFacility(x: number, z: number, margin = 0): boolean {
  // Only the farm's six: where scenery is scattered depends on this, and must not move.
  return FARM_SITES.some((s) => Math.hypot(x - s.x, z - s.z) < Math.max(s.width, s.depth) / 2 + 2.2 + margin);
}


/** Places that must stay clear of decorative vegetation: plots, paths, NPCs, discoveries. */
export function isReserved(x: number, z: number, margin = 0): boolean {
  return reserved(x, z, margin, allPlots());
}

/** Reserved ground as scenery saw it before v1.4 (without the paddies): see POND_BEFORE_V14. */
export function isReservedForScenery(x: number, z: number, margin = 0): boolean {
  return reserved(x, z, margin, SCENERY_PLOTS);
}

const SCENERY_PLOTS = allPlots().filter((s) => s.type !== 'paddy');

function reserved(x: number, z: number, margin: number, plots: ReadonlyArray<{ x: number; z: number }>): boolean {
  if (insideFarmClearing(x, z, margin)) return true;
  for (const r of REGION_AREAS) {
    if (r.corridor && segDistance(x, z, r.corridor).d < r.corridor.halfWidth + 2 + margin) return true;
    if (r.id !== 'tropical-lowland' && Math.hypot(x - r.cx, z - r.cz) < 9 + margin) return true;
  }
  for (const s of plots) if (Math.hypot(x - s.x, z - s.z) < 2.6 + margin) return true;
  for (const n of NPCS) {
    if (Math.hypot(x - n.home.x, z - n.home.z) < 2 + margin) return true;
    const route = n.route ?? [];
    for (let i = 0; i < route.length; i++) {
      const a = route[i]!;
      const b = route[(i + 1) % route.length]!;
      if (segDistance(x, z, { ax: a[0], az: a[1], bx: b[0], bz: b[1] }).d < 1.6 + margin) return true;
    }
  }
  for (const d of DISCOVERIES) if (Math.hypot(x - d.x, z - d.z) < 3.2 + margin) return true;
  for (const f of FORAGE_SPOTS) if (Math.hypot(x - f.x, z - f.z) < 2.6 + margin) return true;
  return false;
}
