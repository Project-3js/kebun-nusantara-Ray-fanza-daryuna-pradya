import { describe, expect, it } from 'vitest';
import { overlaps, resolveCollisions, type Collider } from '../../src/world/colliders';

describe('ground collisions', () => {
  it('pushes the player out of a circle', () => {
    const c: Collider = { kind: 'circle', x: 0, z: 0, r: 1 };
    const p = resolveCollisions({ x: 0.5, z: 0 }, 0.35, [c], 100);
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(1.35);
    expect(overlaps(p, 0.34, c)).toBe(false);
  });

  it('pushes the player out of a box through the nearest side', () => {
    const c: Collider = { kind: 'box', minX: -1, maxX: 1, minZ: -1, maxZ: 1 };
    const p = resolveCollisions({ x: 0.9, z: 0 }, 0.3, [c], 100);
    expect(p.x).toBeCloseTo(1.3);
    expect(p.z).toBeCloseTo(0);
  });

  it('keeps the player off a fence segment', () => {
    const c: Collider = { kind: 'segment', ax: -5, az: 0, bx: 5, bz: 0, r: 0.1 };
    const p = resolveCollisions({ x: 2, z: 0.2 }, 0.35, [c], 100);
    expect(p.z).toBeCloseTo(0.45);
  });

  it('keeps the player inside the world boundary', () => {
    const p = resolveCollisions({ x: 80, z: 0 }, 0.35, [], 50);
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(50);
  });

  it('leaves a free position untouched', () => {
    expect(resolveCollisions({ x: 3, z: 3 }, 0.35, [{ kind: 'circle', x: 0, z: 0, r: 1 }], 100)).toEqual({ x: 3, z: 3 });
  });
});
