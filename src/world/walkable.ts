import { REGION_AREAS, distanceToSegment } from '../config/worldMap';
import type { Point2 } from './colliders';

/**
 * Where the farmer can walk: the lowland basin, the pass to each region and each region’s
 * plateau. Locked regions are closed by gate colliders, not by these zones.
 */

function inside(p: Point2): boolean {
  for (const r of REGION_AREAS) {
    if (Math.hypot(p.x - r.cx, p.z - r.cz) <= r.radius) return true;
    if (r.corridor && distanceToSegment(p.x, p.z, r.corridor).d <= r.corridor.halfWidth) return true;
  }
  return false;
}

/** Moves a point that left the walkable area back to the nearest walkable point. */
export function constrainToWorld(p: Point2): Point2 {
  if (inside(p)) return p;
  let best: Point2 = p;
  let bestD = Infinity;
  const consider = (q: Point2): void => {
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d < bestD) {
      bestD = d;
      best = q;
    }
  };
  for (const r of REGION_AREAS) {
    const dx = p.x - r.cx;
    const dz = p.z - r.cz;
    const d = Math.hypot(dx, dz) || 1;
    consider({ x: r.cx + (dx / d) * r.radius, z: r.cz + (dz / d) * r.radius });
    if (r.corridor) {
      const c = r.corridor;
      const { t } = distanceToSegment(p.x, p.z, c);
      const qx = c.ax + (c.bx - c.ax) * t;
      const qz = c.az + (c.bz - c.az) * t;
      const ox = p.x - qx;
      const oz = p.z - qz;
      const od = Math.hypot(ox, oz) || 1;
      consider({ x: qx + (ox / od) * c.halfWidth, z: qz + (oz / od) * c.halfWidth });
    }
  }
  return best;
}
