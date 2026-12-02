/**
 * Pointing at the ground to place a building: where a tap or click lands on the terrain,
 * which grid cell that puts the building in, and whether a press grabs the preview.
 */

export interface Point3 {
  x: number;
  y: number;
  z: number;
}

/** A tap further than this from the farmer is refused; a drag stops at this distance. */
export const PLACE_REACH = 25;
/** A press this close around the preview's footprint grabs it (fingers are not precise). */
export const GRAB_MARGIN = 0.75;

const STEP = 0.5;

/**
 * The first point where a ray from the camera meets the ground, or null when it only meets
 * sky within `maxDistance`. `dir` need not be normalised.
 */
export function groundOnRay(origin: Point3, dir: Point3, heightAt: (x: number, z: number) => number, maxDistance = 160): Point3 | null {
  const len = Math.hypot(dir.x, dir.y, dir.z);
  if (len < 1e-9) return null;
  const dx = dir.x / len;
  const dy = dir.y / len;
  const dz = dir.z / len;
  const above = (t: number): number => origin.y + dy * t - heightAt(origin.x + dx * t, origin.z + dz * t);
  if (above(0) <= 0) return { x: origin.x, y: heightAt(origin.x, origin.z), z: origin.z };
  let prev = 0;
  for (let t = STEP; t <= maxDistance + 1e-9; t += STEP) {
    if (above(t) > 0) {
      prev = t;
      continue;
    }
    // Crossed the ground between prev and t: narrow it down.
    let lo = prev;
    let hi = t;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (above(mid) > 0) lo = mid;
      else hi = mid;
    }
    const x = origin.x + dx * hi;
    const z = origin.z + dz * hi;
    return { x, y: heightAt(x, z), z };
  }
  return null;
}

/** The grid cell (footprint minimum corner) that centres a w×d footprint on a point. */
export function cellForCentre(x: number, z: number, w: number, d: number): { gx: number; gz: number } {
  return { gx: Math.round(x - w / 2), gz: Math.round(z - d / 2) };
}

/** Whether a press on the ground at (x, z) grabs a preview covering `rect`. */
export function grabsPreview(x: number, z: number, rect: { minX: number; maxX: number; minZ: number; maxZ: number }, margin = GRAB_MARGIN): boolean {
  return x >= rect.minX - margin && x <= rect.maxX + margin && z >= rect.minZ - margin && z <= rect.maxZ + margin;
}

/** Keeps a point within `reach` of the farmer (on the line towards it). */
export function withinReach(x: number, z: number, from: { x: number; z: number }, reach = PLACE_REACH): { x: number; z: number } {
  const dx = x - from.x;
  const dz = z - from.z;
  const d = Math.hypot(dx, dz);
  if (d <= reach) return { x, z };
  return { x: from.x + (dx / d) * reach, z: from.z + (dz / d) * reach };
}
