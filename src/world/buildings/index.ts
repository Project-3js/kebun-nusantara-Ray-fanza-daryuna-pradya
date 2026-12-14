import { FACILITY_SITES } from '../layout';
import { Frame, type BuildingId, type WalkInDefinition } from '../walkIn';
import { BARN_BUILDING, BARN_WORK_SPOTS } from './barn';
import { HUT_BUILDING, REST_SPOTS } from './hut';
import { KITCHEN_BUILDING, KITCHEN_WORK_SPOTS } from './kitchen';
import { MILL_BUILDING, MILL_WORK_SPOTS } from './mill';

/** Every walk-in building (v1.5), for the world and for tests. */
export const WALK_IN_BUILDINGS: readonly WalkInDefinition[] = [BARN_BUILDING, MILL_BUILDING, KITCHEN_BUILDING, HUT_BUILDING];

/** Where workers work inside a building (local spots with the way they face). */
export const WORK_SPOTS: Partial<Record<BuildingId, ReadonlyArray<{ x: number; z: number; yaw: number }>>> = {
  barn: BARN_WORK_SPOTS,
  'corn-mill': MILL_WORK_SPOTS,
  'sambal-kitchen': KITCHEN_WORK_SPOTS,
};

export { REST_SPOTS };

/** A building's frame on the ground plane (heights don't matter here): for villagers' spots. */
export function groundFrame(id: BuildingId): Frame {
  const s = FACILITY_SITES[id];
  return new Frame(s.x, s.z, 0, s.rotY);
}
