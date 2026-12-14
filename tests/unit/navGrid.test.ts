import { describe, expect, it } from 'vitest';
import { AssetCache } from '../../src/assets/AssetCache';
import { NavGrid, colliderDistance } from '../../src/npc/navGrid';
import { buildLowlandGrid, cropGround, ROADS_HOME } from '../../src/npc/lowland';
import type { Collider, Point2 } from '../../src/world/colliders';
import { World } from '../../src/world/World';

const AREA = { minX: -10, maxX: 10, minZ: -10, maxZ: 10, cell: 0.5 };

function clearance(path: Point2[], from: Point2, colliders: readonly Collider[]): number {
  let min = Infinity;
  let a = from;
  for (const b of path) {
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    for (let t = 0; t <= d; t += 0.05) {
      const x = a.x + ((b.x - a.x) * t) / (d || 1);
      const z = a.z + ((b.z - a.z) * t) / (d || 1);
      for (const c of colliders) min = Math.min(min, colliderDistance(x, z, c));
    }
    a = b;
  }
  return min;
}

describe('the walking grid (v1.6)', () => {
  it('goes straight when nothing is in the way', () => {
    const g = new NavGrid(AREA, 0.35, []);
    expect(g.findPath({ x: -5, z: 0 }, { x: 5, z: 0 })).toEqual([{ x: 5, z: 0 }]);
  });

  it('goes around a wall, keeping a body clear of it', () => {
    const wall: Collider[] = [{ kind: 'box', minX: -0.5, maxX: 0.5, minZ: -6, maxZ: 6 }];
    const g = new NavGrid(AREA, 0.35, wall);
    const from = { x: -5, z: 0 };
    const path = g.findPath(from, { x: 5, z: 0 })!;
    expect(path).not.toBeNull();
    expect(path.length).toBeGreaterThan(1);
    expect(path.at(-1)).toEqual({ x: 5, z: 0 });
    expect(clearance(path, from, wall)).toBeGreaterThanOrEqual(0.35);
  });

  it('finds the way through a gap, and reports no way when it is closed', () => {
    const open: Collider[] = [
      { kind: 'segment', ax: 0, az: -10, bx: 0, bz: -0.8, r: 0.1 },
      { kind: 'segment', ax: 0, az: 0.8, bx: 0, bz: 10, r: 0.1 },
    ];
    const from = { x: -4, z: 5 };
    const through = new NavGrid(AREA, 0.35, open).findPath(from, { x: 4, z: 5 });
    expect(through).not.toBeNull();
    expect(clearance(through!, from, open)).toBeGreaterThanOrEqual(0.35);
    const closed = new NavGrid(AREA, 0.35, [{ kind: 'segment', ax: 0, az: -10, bx: 0, bz: 10, r: 0.1 }]);
    expect(closed.findPath(from, { x: 4, z: 5 })).toBeNull();
  });

  it('villagers keep off the crops; workers may cross them', () => {
    const crops = (x: number, z: number): boolean => Math.abs(x) < 2 && Math.abs(z) < 9;
    const g = new NavGrid(AREA, 0.35, [], { plot: crops });
    const villager = g.findPath({ x: -5, z: 0 }, { x: 5, z: 0 }, 'villager')!;
    let a = { x: -5, z: 0 };
    for (const b of villager) {
      for (let t = 0; t <= 1; t += 0.02) expect(crops(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)).toBe(false);
      a = b;
    }
    expect(g.findPath({ x: -5, z: 0 }, { x: 5, z: 0 }, 'worker')).toEqual([{ x: 5, z: 0 }]);
  });

  it('a goal inside something ends at the nearest free spot', () => {
    const g = new NavGrid(AREA, 0.35, [{ kind: 'circle', x: 5, z: 0, r: 1 }]);
    const path = g.findPath({ x: -5, z: 0 }, { x: 5, z: 0 })!;
    const end = path.at(-1)!;
    expect(Math.hypot(end.x - 5, end.z)).toBeLessThan(2.2);
    expect(g.isFree(end.x, end.z)).toBe(true);
  });
});

describe('the lowland grid', () => {
  const world = new World(new AssetCache(), 1);
  const t0 = performance.now();
  const grid = buildLowlandGrid(world.colliders);
  const buildMs = performance.now() - t0;

  it('builds quickly from the world’s colliders, and a rebuild (a building put down) is quicker still', () => {
    expect(buildMs).toBeLessThan(1500);
    expect(grid.cols * grid.rows).toBeGreaterThan(30_000);
    const t1 = performance.now();
    for (let i = 0; i < 10; i++) buildLowlandGrid([...world.colliders, { kind: 'box', minX: 20 + i, maxX: 22 + i, minZ: -20, maxZ: -18 }]);
    const rebuildMs = (performance.now() - t1) / 10;
    expect(rebuildMs).toBeLessThan(buildMs);
    expect(rebuildMs).toBeLessThan(40);
  });

  it('the farm’s main places are connected, and the roads home lead out of every corner', () => {
    const places: Point2[] = [
      { x: -8, z: 5 }, // in front of the barn and market
      { x: -6, z: -2 }, // by the order board
      { x: 5, z: -3.5 }, // in front of the mill
      { x: 15, z: 0 }, // the east meadow
      { x: -20, z: -4 },
      ROADS_HOME.west.away,
      ROADS_HOME.east.away,
      ROADS_HOME.north.away,
    ];
    for (const a of places) {
      for (const b of places) {
        if (a === b) continue;
        const path = grid.findPath(a, b, 'villager');
        expect(path, `${JSON.stringify(a)} → ${JSON.stringify(b)}`).not.toBeNull();
        expect(Math.hypot(path!.at(-1)!.x - b.x, path!.at(-1)!.z - b.z)).toBeLessThan(0.8);
        let p = a;
        for (const q of path!) {
          for (let t = 0; t <= 1; t += 0.02) expect(cropGround(p.x + (q.x - p.x) * t, p.z + (q.z - p.z) * t)).toBe(false);
          p = q;
        }
        expect(clearance(path!, a, world.colliders)).toBeGreaterThan(0.3);
      }
    }
  });
});
