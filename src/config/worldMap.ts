import type { RegionId } from './crops';

/**
 * Physical layout of the semi-open world: the Tropical Lowland basin in the middle and
 * three regions beyond the hills, each reached through a pass with a gate.
 */

export interface Segment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
}

export interface RegionArea {
  id: RegionId;
  cx: number;
  cz: number;
  /** Walkable radius. */
  radius: number;
  /** Ground height of the region’s plateau. */
  height: number;
  /** Path from the lowland edge into the region; absent for the lowland itself. */
  corridor?: Segment & { halfWidth: number };
  /** Gate across the corridor while the region is locked. */
  gate?: Segment;
  /** Where the player stands to read the gate (lowland side). */
  gateFront?: { x: number; z: number };
}

export const REGION_AREAS: readonly RegionArea[] = [
  { id: 'tropical-lowland', cx: 0, cz: 0, radius: 52, height: 0 },
  {
    id: 'highland-plantation',
    cx: 0,
    cz: -108,
    radius: 28,
    height: 7,
    corridor: { ax: 0, az: -44, bx: 0, bz: -96, halfWidth: 3.4 },
    gate: { ax: -3.6, az: -58, bx: 3.6, bz: -58 },
    gateFront: { x: 0, z: -55.4 },
  },
  {
    id: 'spice-garden',
    cx: -108,
    cz: 6,
    radius: 28,
    height: 2,
    corridor: { ax: -44, az: 4, bx: -96, bz: 6, halfWidth: 3.4 },
    gate: { ax: -58, az: 0.9, bx: -58, bz: 8.6 },
    gateFront: { x: -55.4, z: 4.7 },
  },
  {
    id: 'fruit-orchard',
    cx: 108,
    cz: 6,
    radius: 28,
    height: 1,
    corridor: { ax: 44, az: 4, bx: 96, bz: 6, halfWidth: 3.4 },
    gate: { ax: 58, az: 0.9, bx: 58, bz: 8.6 },
    gateFront: { x: 55.4, z: 4.7 },
  },
];

export function regionArea(id: RegionId): RegionArea {
  return REGION_AREAS.find((r) => r.id === id)!;
}

export function distanceToSegment(x: number, z: number, s: Segment): { d: number; t: number } {
  const vx = s.bx - s.ax;
  const vz = s.bz - s.az;
  const len2 = vx * vx + vz * vz;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - s.ax) * vx + (z - s.az) * vz) / len2)) : 0;
  return { d: Math.hypot(x - (s.ax + vx * t), z - (s.az + vz * t)), t };
}

/** The region the point is in, judged by the nearest region centre within reach. */
export function regionAt(x: number, z: number): RegionId {
  for (const r of REGION_AREAS) {
    if (r.id !== 'tropical-lowland' && Math.hypot(x - r.cx, z - r.cz) < r.radius + 6) return r.id;
  }
  return 'tropical-lowland';
}
