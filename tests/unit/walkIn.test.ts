import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { AssetCache } from '../../src/assets/AssetCache';
import { CameraRig } from '../../src/camera/CameraRig';
import { PLAYER, plotLayout } from '../../src/config/gameConfig';
import { NPCS } from '../../src/config/npcs';
import { DISCOVERIES, FORAGE_SPOTS } from '../../src/config/exploration';
import { NATURE_TREES, WEED_PATCHES } from '../../src/config/nature';
import { distanceToSegment } from '../../src/config/worldMap';
import { overlaps, resolveCollisions, type Collider, type Point2 } from '../../src/world/colliders';
import { WALK_IN_BUILDINGS } from '../../src/world/buildings';
import { FACILITY_SITES, FENCE, facilityFront } from '../../src/world/layout';
import { groundUnder, terrainHeight } from '../../src/world/terrain';
import { buildVegetation } from '../../src/world/vegetation';
import { Frame, WalkInBuilding, toWorldColliders, type WalkInDefinition } from '../../src/world/walkIn';
import { BarnContents } from '../../src/world/buildings/barn';
import { MillContents } from '../../src/world/buildings/mill';
import { KitchenContents } from '../../src/world/buildings/kitchen';
import { REST_SPOTS, WORK_SPOTS, groundFrame } from '../../src/world/buildings';
import { BARN_SLOTS, KITCHEN_SLOTS, MILL_SLOTS } from '../../src/world/buildings/stock';

const cache = new AssetCache();
const vegetation = buildVegetation(cache, 1);
const noBounds = (p: Point2): Point2 => p;

/** Builds a building with its contents shown as full as they get (every slot taken). */
function build(def: WalkInDefinition): WalkInBuilding {
  const site = FACILITY_SITES[def.id];
  const b = new WalkInBuilding(cache, def, site, groundUnder(site.x, site.z, Math.max(site.width, site.depth) / 2));
  if (def.id === 'barn') {
    const c = new BarnContents(cache);
    c.show({ gabahSacks: 8, berasSacks: 4, corn: BARN_SLOTS.corn, baskets: Array.from({ length: BARN_SLOTS.baskets }, (_, i) => ({ itemId: `x${i}`, color: '#cc3333', fill: 1 })) });
    b.detail.add(c.group);
  } else if (def.id === 'corn-mill') {
    const c = new MillContents(cache, b.interior);
    c.show({ waiting: Array(MILL_SLOTS.waiting).fill('#b08a52'), done: Array(MILL_SLOTS.done).fill('#f1ece0') });
    b.detail.add(c.group);
  } else if (def.id === 'sambal-kitchen') {
    const c = new KitchenContents(cache);
    c.show(Array.from({ length: KITCHEN_SLOTS }, (_, i) => ({ shape: i % 2 ? 'jar' : 'bottle', color: '#cc3333' })));
    b.detail.add(c.group);
  }
  b.root.updateMatrixWorld(true);
  return b;
}

/** The square around a facility where nothing could ever be built (structures/placement.ts). */
function blocker(id: WalkInDefinition['id']) {
  const s = FACILITY_SITES[id];
  const r = Math.max(s.width, s.depth) / 2 + 1.2;
  return { minX: s.x - r, maxX: s.x + r, minZ: s.z - r, maxZ: s.z + r };
}

function colliderPoints(c: Collider): Point2[] {
  if (c.kind === 'circle') return [{ x: c.x - c.r, z: c.z }, { x: c.x + c.r, z: c.z }, { x: c.x, z: c.z - c.r }, { x: c.x, z: c.z + c.r }];
  if (c.kind === 'segment') return [{ x: c.ax, z: c.az }, { x: c.bx, z: c.bz }];
  return [{ x: c.minX, z: c.minZ }, { x: c.maxX, z: c.maxZ }];
}

/** Walks in a straight line toward `to` in small steps, colliding like the farmer does. */
function walk(from: Point2, to: Point2, colliders: readonly Collider[], steps = 600): Point2 {
  let p = { ...from };
  for (let i = 0; i < steps; i++) {
    const dx = to.x - p.x;
    const dz = to.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.02) break;
    const s = Math.min(0.05, d);
    p = resolveCollisions({ x: p.x + (dx / d) * s, z: p.z + (dz / d) * s }, PLAYER.radius, colliders, noBounds);
  }
  return p;
}

const buildings = WALK_IN_BUILDINGS.map(build);

describe('walk-in buildings: the frame', () => {
  it('turns local points into the world and back, for any turn', () => {
    for (const rot of [0, Math.PI / 2, -0.5, Math.PI, 2.3]) {
      const f = new Frame(3, -4, 0.2, rot);
      for (const [x, z] of [[0, 0], [1.5, -2], [-0.7, 3.1]] as const) {
        const w = f.toWorld(x, z);
        const back = f.toLocal(w.x, w.z);
        expect(back.x).toBeCloseTo(x, 9);
        expect(back.z).toBeCloseTo(z, 9);
      }
    }
    // As three.js turns an object: a quarter turn takes local +z to world +x.
    const q = new Frame(0, 0, 0, Math.PI / 2).toWorld(0, 1);
    expect(q.x).toBeCloseTo(1, 9);
    expect(q.z).toBeCloseTo(0, 9);
  });

  it('a turned box becomes four segments; a quarter-turned one stays a box', () => {
    const box = [{ kind: 'box' as const, minX: -1, maxX: 1, minZ: -0.5, maxZ: 0.5 }];
    expect(toWorldColliders(new Frame(0, 0, 0, -0.5), box)).toHaveLength(4);
    const quarter = toWorldColliders(new Frame(10, 0, 0, Math.PI / 2), box);
    expect(quarter).toEqual([{ kind: 'box', minX: 9.5, maxX: 10.5, minZ: -1, maxZ: 1 }]);
  });
});

describe.each(buildings.map((b) => [b.id, b] as const))('walk-in building: %s', (id, b) => {
  const site = FACILITY_SITES[id];
  const square = blocker(id);
  const stand = facilityFront(site, 1.0);
  const door = facilityFront(site, 0);
  const others = [...vegetation.colliders];

  it('stays inside the square where nothing could be built, so no saved building is in the way', () => {
    const margin = 0.02;
    for (const c of b.colliders) {
      for (const p of colliderPoints(c)) {
        expect(p.x, JSON.stringify(c)).toBeGreaterThan(square.minX + margin);
        expect(p.x, JSON.stringify(c)).toBeLessThan(square.maxX - margin);
        expect(p.z, JSON.stringify(c)).toBeGreaterThan(square.minZ + margin);
        expect(p.z, JSON.stringify(c)).toBeLessThan(square.maxZ - margin);
      }
    }
    // Every mesh too (roof eaves included), on the ground plane.
    const box = new THREE.Box3();
    for (const mesh of [b.exterior, b.interior, ...b.root.children.filter((o): o is THREE.Mesh => o instanceof THREE.Mesh)]) {
      box.setFromObject(mesh);
      expect(box.min.x, mesh.name).toBeGreaterThan(square.minX);
      expect(box.max.x, mesh.name).toBeLessThan(square.maxX);
      expect(box.min.z, mesh.name).toBeGreaterThan(square.minZ);
      expect(box.max.z, mesh.name).toBeLessThan(square.maxZ);
    }
  });

  it('keeps clear of villagers, their walks, the fence, plots, trees, weeds and scattered plants', () => {
    const solid = (p: Point2, r: number): boolean => b.colliders.some((c) => overlaps(p, r, c)) || b.floorAt(p.x, p.z) !== null;
    for (const n of NPCS) expect(solid(n.home, 0.6), n.id).toBe(false);
    for (const n of NPCS) {
      const route = n.route ?? [];
      for (let i = 0; i < route.length; i++) {
        const a = route[i]!;
        const c = route[(i + 1) % route.length]!;
        for (let t = 0; t <= 1; t += 0.01) {
          const p = { x: a[0] + (c[0] - a[0]) * t, z: a[1] + (c[1] - a[1]) * t };
          expect(solid(p, 0.5), `${n.id} route at ${p.x.toFixed(2)}, ${p.z.toFixed(2)}`).toBe(false);
        }
      }
    }
    for (const p of plotLayout()) expect(solid(p, 1.2), p.id).toBe(false);
    for (const t of NATURE_TREES) expect(solid(t, 1), t.id).toBe(false);
    for (const w of WEED_PATCHES) expect(solid(w, 1), w.id).toBe(false);
    for (const d of [...DISCOVERIES, ...FORAGE_SPOTS]) expect(solid(d, 1), d.id).toBe(false);
    for (const c of vegetation.colliders) if (c.kind === 'circle') expect(solid(c, c.r + 0.1), `plant at ${c.x}, ${c.z}`).toBe(false);
    const fence = { ax: FENCE.minX, az: FENCE.minZ, bx: FENCE.maxX, bz: FENCE.minZ, halfWidth: 0 };
    expect(distanceToSegment(site.x, site.z, fence).d).toBeGreaterThan(1);
  });

  it('the spot in front, where the panel opens with E, is outside and still free to stand on', () => {
    expect(b.contains(stand.x, stand.z)).toBe(false);
    expect(b.contains(door.x, door.z)).toBe(false);
    expect([...b.colliders, ...others].some((c) => overlaps(stand, PLAYER.radius, c))).toBe(false);
    expect(Math.hypot(stand.x - door.x, stand.z - door.z)).toBeLessThan(2);
  });

  it('the farmer walks from the front through the door to the place inside where the panel opens', () => {
    const t = b.interiorTargetWorld();
    const all = [...b.colliders, ...others];
    const inside = b.frame.toWorld(b.definition.interiorTarget.x, Math.min(b.layout.room.maxZ - 0.6, b.definition.interiorTarget.z + 0.6));
    const doorIn = b.frame.toWorld(0, b.layout.room.maxZ - 0.5);
    const doorOut = b.frame.toWorld(0, b.layout.room.maxZ + 0.6);
    const end = [doorOut, doorIn, inside].reduce((p, q) => walk(p, q, all), stand);
    expect(b.contains(end.x, end.z)).toBe(true);
    expect(Math.hypot(end.x - t.x, end.z - t.z)).toBeLessThan(t.reach);
    // And back out again.
    const out = [doorIn, doorOut, stand].reduce((p, q) => walk(p, q, all), end);
    expect(Math.hypot(out.x - stand.x, out.z - stand.z)).toBeLessThan(0.1);
  });

  it('from outside, the walls are solid: no way in but the door', () => {
    const all = [...b.colliders, ...others];
    const centre = b.frame.toWorld(0, (b.layout.room.minZ + b.layout.room.maxZ) / 2);
    for (const [lx, lz] of [[0, b.layout.room.minZ - 2.2], [b.layout.room.minX - 2.2, -0.5], [b.layout.room.maxX + 2.2, -0.5]] as const) {
      const from = b.frame.toWorld(lx, lz);
      const end = walk(from, centre, all);
      expect(b.contains(end.x, end.z), `from ${lx}, ${lz}`).toBe(false);
    }
  });

  it('inside, the panel opens wherever the farmer stands (the whole room is in reach)', () => {
    const t = b.interiorTargetWorld();
    const L = b.layout;
    let n = 0;
    for (let lx = L.room.minX + 0.2; lx < L.room.maxX; lx += 0.25) {
      for (let lz = L.room.minZ + 0.2; lz < L.room.maxZ; lz += 0.25) {
        const p = b.frame.toWorld(lx, lz);
        if (!b.contains(p.x, p.z)) continue;
        n++;
        expect(Math.hypot(p.x - t.x, p.z - t.z), `${lx}, ${lz}`).toBeLessThanOrEqual(t.reach);
      }
    }
    expect(n).toBeGreaterThan(20);
  });

  it('workers who work here stand inside, clear of the furniture, and can walk between their spots', () => {
    const spots = WORK_SPOTS[id];
    if (!spots) return;
    const frame = groundFrame(id);
    const all = [...b.colliders, ...others];
    const world = spots.map((s) => frame.toWorld(s.x, s.z));
    for (const p of world) {
      expect(b.contains(p.x, p.z)).toBe(true);
      expect(all.some((c) => overlaps(p, PLAYER.radius, c)), JSON.stringify(p)).toBe(false);
    }
    const end = walk(world[0]!, world[1]!, all);
    expect(Math.hypot(end.x - world[1]!.x, end.z - world[1]!.z)).toBeLessThan(0.1);
  });

  it('floors and steps: the steps ramp up smoothly; the floor is level', () => {
    const L = b.layout;
    const mid = b.frame.toWorld(0, (L.room.minZ + L.room.maxZ) / 2);
    expect(b.floorAt(mid.x, mid.z)).toBeCloseTo(b.frame.y + L.floorY, 9);
    if (L.steps) {
      let last = -Infinity;
      for (let z = L.steps.bottomZ - 0.01; z > L.steps.topZ; z -= 0.05) {
        const p = b.frame.toWorld(L.steps.x, z);
        const h = b.floorAt(p.x, p.z)!;
        expect(h).toBeGreaterThanOrEqual(last - 1e-9);
        last = h;
      }
      expect(last).toBeLessThanOrEqual(b.frame.y + L.floorY + 1e-9);
    }
  });

  it('inside, the farmer’s head is always in view of the camera (roof and upper walls faded)', () => {
    b.setOpen(true);
    const solid = [b.exterior, b.interior, ...b.detail.children.filter((o) => o !== b.interior)];
    b.root.updateMatrixWorld(true);
    const heightAt = (x: number, z: number): number => Math.max(terrainHeight(x, z), b.floorAt(x, z) ?? -Infinity);
    const L = b.layout;
    const ray = new THREE.Raycaster();
    let samples = 0;
    const blocked: string[] = [];
    for (let lx = L.room.minX + 0.3; lx < L.room.maxX - 0.3; lx += 0.3) {
      for (let lz = L.room.minZ + 0.3; lz < L.room.maxZ - 0.2; lz += 0.3) {
        const p = b.frame.toWorld(lx, lz);
        if (!b.contains(p.x, p.z) || b.colliders.some((c) => overlaps(p, PLAYER.radius, c))) continue;
        const target = new THREE.Vector3(p.x, heightAt(p.x, p.z), p.z);
        const head = target.clone().add(new THREE.Vector3(0, 1.5, 0));
        for (let yaw = 0; yaw < Math.PI * 2; yaw += Math.PI / 6) {
          for (const pitch of [0.74, 0.4, 0.1]) {
            for (const zoom of [0, -620]) {
              const rig = new CameraRig(16 / 9);
              rig.yaw = yaw;
              rig.pitch = pitch;
              rig.update(10, target, { lookX: 0, lookY: 0, zoom }, [], heightAt);
              rig.update(10, target, { lookX: 0, lookY: 0, zoom: 0 }, [], heightAt);
              const from = rig.camera.position.clone();
              const dir = head.clone().sub(from);
              const dist = dir.length();
              ray.set(from, dir.normalize());
              ray.far = dist - 0.25;
              samples++;
              const hit = ray.intersectObjects(solid, true)[0];
              if (hit) blocked.push(`(${lx.toFixed(1)}, ${lz.toFixed(1)}) yaw ${yaw.toFixed(1)} pitch ${pitch} zoom ${zoom}: ${hit.object.name}`);
            }
          }
        }
      }
    }
    b.setOpen(false);
    expect(samples).toBeGreaterThan(100);
    expect(blocked.length, blocked.slice(0, 12).join('\n')).toBe(0);
  });
});

describe('the worker hut: places to rest', () => {
  const hut = buildings.find((b) => b.id === 'worker-hut')!;

  it('has a place for each of the four workers there can be, all inside, none overlapping', () => {
    expect(REST_SPOTS).toHaveLength(4);
    const frame = groundFrame('worker-hut');
    const bodies = REST_SPOTS.map((s) => {
      const feet = frame.toWorld(s.x, s.z);
      // A lying body: from the feet back towards the head, about 1.6 m.
      const yaw = frame.yaw(s.yaw);
      const head = { x: feet.x - Math.sin(yaw) * 1.6, z: feet.z - Math.cos(yaw) * 1.6 };
      return { feet, head };
    });
    for (const { feet, head } of bodies) {
      expect(hut.contains(feet.x, feet.z)).toBe(true);
      expect(hut.contains(head.x, head.z)).toBe(true);
    }
    // Bodies are at least a shoulder's width apart.
    for (let i = 0; i < bodies.length; i++) {
      for (let j = i + 1; j < bodies.length; j++) {
        const a = bodies[i]!;
        const c = bodies[j]!;
        const d = segmentDistance(a.feet, a.head, c.feet, c.head);
        expect(d, `${i} and ${j}`).toBeGreaterThan(0.38);
      }
    }
  });
});

/** Shortest distance between two line segments (sampled finely, which is plenty here). */
function segmentDistance(a: Point2, b: Point2, c: Point2, d: Point2): number {
  let best = Infinity;
  for (let i = 0; i <= 40; i++) {
    const p = { x: a.x + ((b.x - a.x) * i) / 40, z: a.z + ((b.z - a.z) * i) / 40 };
    for (let j = 0; j <= 40; j++) {
      const q = { x: c.x + ((d.x - c.x) * j) / 40, z: c.z + ((d.z - c.z) * j) / 40 };
      best = Math.min(best, Math.hypot(p.x - q.x, p.z - q.z));
    }
  }
  return best;
}
