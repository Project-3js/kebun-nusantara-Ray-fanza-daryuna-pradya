import { FIELD } from '../config/gameConfig';
import { REGION_AREAS, distanceToSegment as segDistance } from '../config/worldMap';
import { plotLayout as allPlots } from '../config/gameConfig';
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
export const POND = { x: 17, z: 15, radius: 6.5 } as const;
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

/** Phase 2 facilities around the farm. Models face +z before rotation. */
export type FacilityId = 'barn' | 'market' | 'order-board' | 'corn-mill' | 'sambal-kitchen' | 'worker-hut';

export interface FacilitySite {
  id: FacilityId;
  x: number;
  z: number;
  rotY: number;
  width: number;
  depth: number;
}

export const FACILITY_SITES: Readonly<Record<FacilityId, FacilitySite>> = {
  barn: { id: 'barn', x: -10.6, z: 3.2, rotY: Math.PI / 2, width: 3.6, depth: 2.8 },
  market: { id: 'market', x: -10.2, z: 9.4, rotY: Math.PI / 2, width: 3.4, depth: 2.2 },
  'order-board': { id: 'order-board', x: -7.4, z: -0.9, rotY: Math.PI / 2, width: 1.8, depth: 0.5 },
  'corn-mill': { id: 'corn-mill', x: 4.6, z: -6.6, rotY: 0, width: 3.2, depth: 2.6 },
  'sambal-kitchen': { id: 'sambal-kitchen', x: 10.6, z: -4.6, rotY: -0.5, width: 3.4, depth: 2.8 },
  'worker-hut': { id: 'worker-hut', x: -17.6, z: 3.4, rotY: Math.PI / 2, width: 3.4, depth: 2.8 },
};

/** Where the player stands to use a facility: just in front of it. */
export function facilityFront(site: FacilitySite, extra = 0.9): { x: number; z: number } {
  const d = site.depth / 2 + extra;
  return { x: site.x + Math.sin(site.rotY) * d, z: site.z + Math.cos(site.rotY) * d };
}

export function nearFacility(x: number, z: number, margin = 0): boolean {
  return Object.values(FACILITY_SITES).some((s) => Math.hypot(x - s.x, z - s.z) < Math.max(s.width, s.depth) / 2 + 2.2 + margin);
}


/** Places that must stay clear of decorative vegetation: plots, paths, NPCs, discoveries. */
export function isReserved(x: number, z: number, margin = 0): boolean {
  if (insideFarmClearing(x, z, margin)) return true;
  for (const r of REGION_AREAS) {
    if (r.corridor && segDistance(x, z, r.corridor).d < r.corridor.halfWidth + 2 + margin) return true;
    if (r.id !== 'tropical-lowland' && Math.hypot(x - r.cx, z - r.cz) < 9 + margin) return true;
  }
  for (const s of allPlots()) if (Math.hypot(x - s.x, z - s.z) < 2.6 + margin) return true;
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
