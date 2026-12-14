import { BUILDINGS } from '../config/production';
import { getStructure } from '../config/structures';
import type { GameState, PlacedStructure } from '../game/state';
import { createBuildingState } from '../game/state';
import { structureRegion, validatePlacement, type Rotation } from '../structures/placement';

/**
 * Schema 10 → 11 (v1.9): the region workshops, and room for what v1.9 added to the world.
 *
 * - Each workshop gets its state, not built (farms saved before have only the mill and the
 *   sambal kitchen). States already there are kept as they are, in the building list's order.
 * - Anything the player built where the world now needs room (a workshop's site, the kali and
 *   its banks, a villager's way) is moved out of the way, as the save could not load otherwise:
 *   an animal house goes to the nearest free spot in the same region, keeping its animals,
 *   level and goods; anything else (a path, a fence, a bench) is put away, to be placed again
 *   for free from the build menu. An animal house with no free spot anywhere in its region is
 *   put away only if empty and not upgraded; otherwise it is left as it was and the farm would
 *   not load (the game then offers the backup), which needs a region filled to the last metre.
 */

type Raw = Record<string, unknown>;

export function addMissingBuildings(d: Raw): Raw {
  const have = Array.isArray(d.buildings) ? (d.buildings as Raw[]) : [];
  const byId = new Map(have.filter((b) => b && typeof b === 'object').map((b) => [b.id, b]));
  return { ...d, buildings: BUILDINGS.map((def) => byId.get(def.id) ?? createBuildingState(def)) };
}

/** Spots around (gx, gz), nearest first, out to `radius` metres. */
function* around(gx: number, gz: number, radius: number): Generator<{ gx: number; gz: number }> {
  for (let r = 1; r <= radius; r++) {
    const ring: Array<{ gx: number; gz: number; d: number }> = [];
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== r) continue;
        ring.push({ gx: gx + dx, gz: gz + dz, d: Math.hypot(dx, dz) });
      }
    }
    ring.sort((a, b) => a.d - b.d || a.gx - b.gx || a.gz - b.gz);
    yield* ring;
  }
}

/** The nearest spot in the same region where a structure may stand, turned as it was if it can. */
export function nearestFreeSpot(state: GameState, s: PlacedStructure, radius = 60): { gx: number; gz: number; rot: Rotation } | null {
  const region = structureRegion(s);
  const turns: Rotation[] = [s.rot, ...([0, 1, 2, 3] as Rotation[]).filter((r) => r !== s.rot)];
  for (const spot of around(s.gx, s.gz, radius)) {
    for (const rot of turns) {
      const moved = { ...s, gx: spot.gx, gz: spot.gz, rot };
      if (structureRegion(moved) !== region) continue;
      if (validatePlacement(state, s.kind, spot.gx, spot.gz, rot, { ignoreId: s.id }).ok) return { gx: spot.gx, gz: spot.gz, rot };
    }
  }
  return null;
}

export interface ClearedWay {
  data: Raw;
  moved: string[];
  stored: string[];
}

export function clearTheWay(d: Raw): ClearedWay {
  const out: ClearedWay = { data: d, moved: [], stored: [] };
  if (!Array.isArray(d.structures) || !Array.isArray(d.regions)) return out;
  const state = { ...d, structures: [...(d.structures as PlacedStructure[])], storedStructures: { ...((d.storedStructures as Record<string, number> | undefined) ?? {}) } } as unknown as GameState;
  const list = state.structures as PlacedStructure[];
  for (let i = 0; i < list.length; i++) {
    const s = list[i]!;
    const def = getStructure(s.kind);
    if (!def || !Number.isInteger(s.gx) || !Number.isInteger(s.gz)) continue;
    if (validatePlacement(state, s.kind, s.gx, s.gz, s.rot, { ignoreId: s.id }).ok) continue;
    if (def.animal) {
      const spot = nearestFreeSpot(state, s);
      if (spot) {
        list[i] = { ...s, ...spot };
        out.moved.push(s.id);
        continue;
      }
      const empty = !s.house || (s.house.animals.length === 0 && s.house.storage.stacks.length === 0 && s.house.level === 1);
      if (!empty) continue;
    }
    list.splice(i, 1);
    i--;
    (state.storedStructures as Record<string, number>)[s.kind] = (state.storedStructures[s.kind] ?? 0) + 1;
    out.stored.push(s.id);
  }
  out.data = { ...d, structures: list, storedStructures: state.storedStructures };
  return out;
}

export function migrateTo11(d: Raw): Raw {
  return clearTheWay(addMissingBuildings(d)).data;
}
