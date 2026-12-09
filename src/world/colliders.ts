/** 2D collision on the ground plane. Cheap and predictable, which suits a farming game. */

export type Collider =
  | { kind: 'circle'; x: number; z: number; r: number }
  | { kind: 'segment'; ax: number; az: number; bx: number; bz: number; r: number }
  | { kind: 'box'; minX: number; maxX: number; minZ: number; maxZ: number };

export interface Point2 {
  x: number;
  z: number;
}

function pushOutOfCircle(p: Point2, cx: number, cz: number, minDist: number): boolean {
  const dx = p.x - cx;
  const dz = p.z - cz;
  const d = Math.hypot(dx, dz);
  if (d >= minDist) return false;
  if (d < 1e-6) {
    p.x = cx + minDist;
    return true;
  }
  p.x = cx + (dx / d) * minDist;
  p.z = cz + (dz / d) * minDist;
  return true;
}

function closestOnSegment(px: number, pz: number, c: Extract<Collider, { kind: 'segment' }>): Point2 {
  const vx = c.bx - c.ax;
  const vz = c.bz - c.az;
  const len2 = vx * vx + vz * vz;
  const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - c.ax) * vx + (pz - c.az) * vz) / len2)) : 0;
  return { x: c.ax + vx * t, z: c.az + vz * t };
}

function pushOutOfBox(p: Point2, c: Extract<Collider, { kind: 'box' }>, radius: number): boolean {
  const cx = Math.max(c.minX, Math.min(p.x, c.maxX));
  const cz = Math.max(c.minZ, Math.min(p.z, c.maxZ));
  const inside = p.x > c.minX && p.x < c.maxX && p.z > c.minZ && p.z < c.maxZ;
  if (inside) {
    const exits = [
      { d: p.x - c.minX, x: c.minX - radius, z: p.z },
      { d: c.maxX - p.x, x: c.maxX + radius, z: p.z },
      { d: p.z - c.minZ, x: p.x, z: c.minZ - radius },
      { d: c.maxZ - p.z, x: p.x, z: c.maxZ + radius },
    ].sort((a, b) => a.d - b.d);
    const e = exits[0]!;
    p.x = e.x;
    p.z = e.z;
    return true;
  }
  return pushOutOfCircle(p, cx, cz, radius);
}

export function overlaps(p: Point2, radius: number, c: Collider): boolean {
  switch (c.kind) {
    case 'circle':
      return Math.hypot(p.x - c.x, p.z - c.z) < c.r + radius;
    case 'segment': {
      const q = closestOnSegment(p.x, p.z, c);
      return Math.hypot(p.x - q.x, p.z - q.z) < c.r + radius;
    }
    case 'box':
      return p.x > c.minX - radius && p.x < c.maxX + radius && p.z > c.minZ - radius && p.z < c.maxZ + radius;
  }
}

/**
 * Moves a circle of `radius` out of every collider and back inside the world. `bounds` is
 * either a radius around the origin or a function that clamps a point to walkable ground.
 */
export function resolveCollisions(position: Point2, radius: number, colliders: readonly Collider[], bounds: number | ((p: Point2) => Point2)): Point2 {
  const p = { x: position.x, z: position.z };
  for (let iteration = 0; iteration < 3; iteration++) {
    let moved = false;
    for (const c of colliders) {
      switch (c.kind) {
        case 'circle':
          moved = pushOutOfCircle(p, c.x, c.z, c.r + radius) || moved;
          break;
        case 'segment': {
          // Nothing to do when the body is clear of the segment's box (v1.9: the kali has many).
          const reach = c.r + radius;
          if (p.x + reach < Math.min(c.ax, c.bx) || p.x - reach > Math.max(c.ax, c.bx) || p.z + reach < Math.min(c.az, c.bz) || p.z - reach > Math.max(c.az, c.bz)) break;
          const q = closestOnSegment(p.x, p.z, c);
          moved = pushOutOfCircle(p, q.x, q.z, c.r + radius) || moved;
          break;
        }
        case 'box':
          moved = pushOutOfBox(p, c, radius) || moved;
          break;
      }
    }
    if (!moved) break;
  }
  if (typeof bounds === 'function') return bounds(p);
  const d = Math.hypot(p.x, p.z);
  if (d > bounds) {
    p.x *= bounds / d;
    p.z *= bounds / d;
  }
  return p;
}
