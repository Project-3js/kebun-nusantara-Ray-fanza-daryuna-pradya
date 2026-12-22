import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { AssetCache } from '../../src/assets/AssetCache';
import { PLAYER, plotLayout } from '../../src/config/gameConfig';
import { getNpc } from '../../src/config/npcs';
import { DISCOVERIES, FORAGE_SPOTS } from '../../src/config/exploration';
import { NATURE_TREES, WEED_PATCHES } from '../../src/config/nature';
import { buildLowlandGrid, ROADS_HOME } from '../../src/npc/lowland';
import { colliderDistance } from '../../src/npc/navGrid';
import { DARTO_POST, GRAZING, HUT_FRONT, INSPECTION, MARKET, MILL, SHELTERS, STROLL, SWEEP_LINE, UMBRELLA, WARUNG } from '../../src/npc/places';
import type { Collider, Point2 } from '../../src/world/colliders';
import { buildFacilities } from '../../src/world/facilities';
import { WARUNG_FRAME, WARUNG_RADIUS, buildWarung, warungColliders, warungPlayerColliders } from '../../src/world/warung';
import { World } from '../../src/world/World';

const cache = new AssetCache();
const world = new World(cache, 1);
const grid = buildLowlandGrid(world.npcColliders);
const home = getNpc('mbok-ijah')!.home;

function colliderPoints(c: Collider): Point2[] {
  if (c.kind === 'circle') return [{ x: c.x - c.r, z: c.z }, { x: c.x + c.r, z: c.z }, { x: c.x, z: c.z - c.r }, { x: c.x, z: c.z + c.r }];
  if (c.kind === 'segment') return [{ x: c.ax, z: c.az }, { x: c.bx, z: c.bz }];
  return [{ x: c.minX, z: c.minZ }, { x: c.maxX, z: c.minZ }, { x: c.minX, z: c.maxZ }, { x: c.maxX, z: c.maxZ }];
}

describe('Warung Mbok Ijah (v1.6)', () => {
  it('stays inside the circle round her spot where nothing could ever be built', () => {
    for (const c of [...warungColliders(), ...warungPlayerColliders()]) for (const p of colliderPoints(c)) expect(Math.hypot(p.x - home.x, p.z - home.z), JSON.stringify(c)).toBeLessThan(WARUNG_RADIUS);
    const mesh = buildWarung(cache);
    mesh.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(mesh);
    for (const [x, z] of [[box.min.x, box.min.z], [box.max.x, box.min.z], [box.min.x, box.max.z], [box.max.x, box.max.z]] as const) {
      // The bounding box of a quarter-turned square is the square itself.
      expect(Math.hypot(x - home.x, z - home.z)).toBeLessThan(1.5);
    }
  });

  it('is clear of trees, weeds, plants, plots, discoveries and the other buildings', () => {
    const solid = (p: Point2, r: number): boolean => warungColliders().some((c) => colliderDistance(p.x, p.z, c) < r);
    for (const t of NATURE_TREES) expect(solid(t, 1), t.id).toBe(false);
    for (const w of WEED_PATCHES) expect(solid(w, 1), w.id).toBe(false);
    for (const p of plotLayout()) expect(solid(p, 1.2), p.id).toBe(false);
    for (const d of [...DISCOVERIES, ...FORAGE_SPOTS]) expect(solid(d, 1), d.id).toBe(false);
    const mine = [...warungColliders(), ...warungPlayerColliders()].map((c) => JSON.stringify(c));
    const others = world.colliders.filter((c) => !mine.includes(JSON.stringify(c)));
    for (const w of warungColliders()) for (const p of colliderPoints(w)) for (const o of others) expect(colliderDistance(p.x, p.z, o), JSON.stringify(o)).toBeGreaterThan(0.05);
  });

  it('the farmer stays out from under the tarp; the seats’ standing spots are open to everyone', () => {
    const block = warungPlayerColliders();
    const under = (p: Point2): boolean => block.some((c) => colliderDistance(p.x, p.z, c) < PLAYER.radius);
    expect(under(WARUNG.cook)).toBe(true);
    expect(under({ x: home.x, z: home.z })).toBe(true);
    for (const s of WARUNG.seats) expect(under(s.stand), s.id).toBe(false);
  });

  it('Mbok Ijah has room to cook, and each seat has room to sit down and stand up', () => {
    const all = world.npcColliders;
    const free = (p: Point2): boolean => all.every((c) => colliderDistance(p.x, p.z, c) >= PLAYER.radius);
    expect(free(WARUNG.cook)).toBe(true);
    for (const s of WARUNG.seats) {
      expect(free(s.stand), s.id).toBe(true);
      expect(Math.hypot(s.stand.x - home.x, s.stand.z - home.z)).toBeLessThan(1.45);
    }
    expect(Math.hypot(WARUNG.cook.x - WARUNG_FRAME.x, WARUNG.cook.z - WARUNG_FRAME.z)).toBeLessThan(1.1);
  });
});

describe('the market for villagers (v1.6)', () => {
  it('the farmer still meets the whole stall; Bu Sari can stand behind the counter', () => {
    const f = buildFacilities(cache);
    const vendorFree = (list: readonly Collider[]): boolean => list.every((c) => colliderDistance(MARKET.vendor.x, MARKET.vendor.z, c) >= PLAYER.radius);
    expect(vendorFree(f.colliders)).toBe(false);
    expect(vendorFree(f.npcColliders)).toBe(true);
  });
});

describe('where villagers go', () => {
  const spots: Array<[string, Point2]> = [
    ['market vendor', MARKET.vendor],
    ...MARKET.behind.map((s, i): [string, Point2] => [`behind the counter ${i}`, s]),
    ['market under the awning', MARKET.underAwning],
    ...UMBRELLA.map((s, i): [string, Point2] => [`under the umbrella ${i}`, s]),
    // v1.14: the buyers' line at the stall.
    ...MARKET.line.map((s, i): [string, Point2] => [`buyers' line ${i}`, s]),
    ...MARKET.customers.map((s, i): [string, Point2] => [`customer ${i}`, s]),
    ['delivery', MARKET.delivery],
    ['warung cook', WARUNG.cook],
    ['warung side', WARUNG.side],
    ...WARUNG.seats.map((s): [string, Point2] => [s.id, s.stand]),
    ['mill yard', MILL.yard],
    ['Pak Darto', DARTO_POST],
    ...INSPECTION.map((s, i): [string, Point2] => [`inspection ${i}`, s]),
    ...GRAZING.map((s, i): [string, Point2] => [`grazing ${i}`, s]),
    ['sweep start', SWEEP_LINE[0]],
    ['sweep end', SWEEP_LINE[1]],
    ...STROLL.map((s, i): [string, Point2] => [`stroll ${i}`, s]),
    ['hut front', HUT_FRONT],
    ...Object.entries(ROADS_HOME).flatMap(([id, r]): Array<[string, Point2]> => [[`${id} edge`, r.edge], [`${id} away`, r.away]]),
  ];

  it.each(spots)('%s is free to stand on', (_name, p) => {
    expect(grid.standable(p, 'villager')).toBe(true);
    for (const c of world.npcColliders) expect(colliderDistance(p.x, p.z, c), JSON.stringify(c)).toBeGreaterThanOrEqual(PLAYER.radius - 1e-9);
  });

  it('every spot can be walked to from the road home and back', () => {
    for (const [name, p] of spots) {
      const there = grid.findPath(ROADS_HOME.west.away, p, 'villager');
      expect(there, name).not.toBeNull();
      expect(Math.hypot(there!.at(-1)!.x - p.x, there!.at(-1)!.z - p.z), name).toBeLessThan(0.01);
      expect(grid.findPath(p, ROADS_HOME.east.away, 'villager'), name).not.toBeNull();
    }
  });

  it('the shelters are on the warung bench and under the fruit seller’s umbrella (v1.14: behind the market counter is where the farmer serves)', () => {
    expect(SHELTERS).toHaveLength(5);
    for (const s of SHELTERS) expect(grid.standable(s.spot)).toBe(true);
  });
});
