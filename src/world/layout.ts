import { FIELD } from '../config/gameConfig';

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
  return inField || nearHouse || nearWell || distanceToPath(x, z) < 1.8 + margin;
}
