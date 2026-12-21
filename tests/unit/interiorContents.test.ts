import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { AssetCache } from '../../src/assets/AssetCache';
import { CameraRig } from '../../src/camera/CameraRig';
import { PLAYER } from '../../src/config/gameConfig';
import { getItem } from '../../src/config/items';
import { machineLevel } from '../../src/game/Game';
import { createContainer } from '../../src/inventory/inventory';
import { overlaps } from '../../src/world/colliders';
import { BARN_SLOTS, KITCHEN_SLOTS, MILL_SLOTS, PER_CORN_BUNCH, PER_SACK, barnStock, basketFill, kitchenShelf, millStock, sackColour } from '../../src/world/buildings/stock';
import { buildFacilities } from '../../src/world/facilities';
import { Farmhouse, bedSideSpot, farmhouseColliders, farmhouseFloorAt, isOnFarmhouse } from '../../src/world/farmhouse';
import { FACILITY_SITES, HOUSE } from '../../src/world/layout';
import { terrainHeight } from '../../src/world/terrain';

const bag = (stacks: Array<{ itemId: string; quantity: number }>, capacity = 40) => createContainer(capacity, stacks);

describe('what the rooms show (v1.5)', () => {
  it('the barn fills as the lumbung fills: a sack for every few gabah or beras, corn bunches, baskets', () => {
    expect(barnStock(bag([]))).toEqual({ gabahSacks: 0, berasSacks: 0, corn: 0, baskets: [] });
    const s = barnStock(bag([{ itemId: 'rice', quantity: 12 }, { itemId: 'rice-grain', quantity: 3 }, { itemId: 'corn', quantity: 7 }, { itemId: 'chili', quantity: 9 }, { itemId: 'tomato', quantity: 20 }]));
    expect(s.gabahSacks).toBe(Math.ceil(12 / PER_SACK));
    expect(s.berasSacks).toBe(1);
    expect(s.corn).toBe(Math.ceil(7 / PER_CORN_BUNCH));
    // One basket per other kind of item, the most plentiful first, in its own colour.
    expect(s.baskets.map((b) => b.itemId)).toEqual(['tomato', 'chili']);
    expect(s.baskets[0]!.color).toBe(getItem('tomato')!.color);
    // A single item already shows; the rack and the sack pile have room for only so much.
    expect(barnStock(bag([{ itemId: 'rice', quantity: 1 }])).gabahSacks).toBe(1);
    const full = barnStock(bag([{ itemId: 'rice', quantity: 200 }, { itemId: 'rice-grain', quantity: 200 }, { itemId: 'corn', quantity: 200 }, ...['chili', 'tomato', 'banana', 'mango', 'egg', 'coffee', 'cacao', 'ginger', 'turmeric', 'durian'].map((itemId) => ({ itemId, quantity: 5 }))]));
    expect(full.gabahSacks + full.berasSacks).toBe(BARN_SLOTS.sacks);
    expect(full.corn).toBe(BARN_SLOTS.corn);
    expect(full.baskets).toHaveLength(BARN_SLOTS.baskets);
    // More stored, fuller baskets, up to brim-full.
    expect(basketFill(1)).toBeLessThan(basketFill(10));
    expect(basketFill(500)).toBe(1);
  });

  it('the mill: a sack waiting by the hopper for each job, finished sacks by the outlet', () => {
    const m = millStock({ queue: [{ recipeId: 'rice-grain' }, { recipeId: 'corn-flour' }], storage: bag([{ itemId: 'rice-grain', quantity: 2 }], 10) });
    expect(m.waiting).toEqual([sackColour('rice'), sackColour('corn')]);
    expect(m.done).toEqual([sackColour('rice-grain'), sackColour('rice-grain')]);
    expect(sackColour('rice')).not.toBe(sackColour('rice-grain'));
    const lots = millStock({ queue: Array(9).fill({ recipeId: 'rice-grain' }), storage: bag([{ itemId: 'rice-grain', quantity: 30 }], 10) });
    expect(lots.waiting).toHaveLength(MILL_SLOTS.waiting);
    expect(lots.done).toHaveLength(MILL_SLOTS.done);
  });

  it('the kitchen shelf: sauces and drinks in bottles, sambal and snacks in jars', () => {
    const items = kitchenShelf(bag([{ itemId: 'sambal', quantity: 2 }, { itemId: 'tomato-sauce', quantity: 1 }, { itemId: 'ginger-drink', quantity: 1 }], 10));
    expect(items.map((i) => i.shape)).toEqual(['jar', 'jar', 'bottle', 'bottle']);
    expect(kitchenShelf(bag([{ itemId: 'sambal', quantity: 50 }], 10))).toHaveLength(KITCHEN_SLOTS);
  });

  it('the mill can be heard from nearby, louder the closer, silent from across the farm', () => {
    const mill = FACILITY_SITES['corn-mill'];
    expect(machineLevel({ x: mill.x, z: mill.z }, mill)).toBe(1);
    expect(machineLevel({ x: mill.x + 8, z: mill.z }, mill)).toBeGreaterThan(0);
    expect(machineLevel({ x: mill.x + 8, z: mill.z }, mill)).toBeLessThan(machineLevel({ x: mill.x + 4, z: mill.z }, mill));
    expect(machineLevel({ x: mill.x + 20, z: mill.z }, mill)).toBe(0);
    expect(machineLevel(undefined, mill)).toBe(0);
  });
});

describe('the facilities with walk-in buildings', () => {
  it('the sambal kitchen: its pegged-out site blocks the way until built, then its walls do', () => {
    const f = buildFacilities(new AssetCache());
    const kitchen = f.buildings.find((b) => b.id === 'sambal-kitchen')!;
    const site = FACILITY_SITES['sambal-kitchen'];
    expect(kitchen.enabled).toBe(false);
    // First the kitchen's site, then (v1.9) the three region workshops' sites.
    expect(f.dynamicColliders[0]).toEqual({ kind: 'circle', x: site.x, z: site.z, r: 1.45 });
    expect(f.dynamicColliders).toHaveLength(4);
    expect(kitchen.floorAt(site.x, site.z)).toBeNull();
    f.setBuilt('sambal-kitchen', true);
    expect(kitchen.enabled).toBe(true);
    expect(f.dynamicColliders.slice(0, kitchen.colliders.length)).toEqual(kitchen.colliders);
    expect(f.dynamicColliders).toHaveLength(kitchen.colliders.length + 3);
    expect(kitchen.floorAt(site.x, site.z)).not.toBeNull();
    expect(f.visuals['sambal-kitchen'].pick).toBe(kitchen.exterior);
    f.setBuilt('sambal-kitchen', false);
    expect(kitchen.enabled).toBe(false);
  });

  it('a region workshop (v1.9): pegged out until built, then its model and its walls', () => {
    const f = buildFacilities(new AssetCache());
    const site = FACILITY_SITES['spice-shed'];
    const peg = { kind: 'circle', x: site.x, z: site.z, r: 1.45 };
    expect(f.dynamicColliders).toContainEqual(peg);
    const before = f.visuals['spice-shed'].pick;
    f.setBuilt('spice-shed', true);
    expect(f.dynamicColliders).not.toContainEqual(peg);
    const walls = f.dynamicColliders.find((c) => c.kind === 'box' && c.minX < site.x && c.maxX > site.x && c.minZ < site.z && c.maxZ > site.z);
    expect(walls).toBeDefined();
    expect(f.visuals['spice-shed'].pick).not.toBe(before);
    expect(f.visuals['spice-shed'].pick.visible).toBe(true);
    expect(before.visible).toBe(false);
    // Far away behind the hills it is not drawn.
    f.updateDetail(0, 0);
    expect(f.visuals['spice-shed'].root.visible).toBe(false);
    f.updateDetail(site.x, site.z + 6);
    expect(f.visuals['spice-shed'].root.visible).toBe(true);
  });

  it('a building’s sparkle hides while the farmer is inside, where it would hang in the camera’s view', () => {
    const f = buildFacilities(new AssetCache());
    const mill = f.buildings.find((b) => b.id === 'corn-mill')!;
    const sparkle = (): THREE.Object3D => mill.root.getObjectByName('sparkle:corn-mill')!;
    f.setActivity('corn-mill', false, true);
    f.update(1, 0.016);
    expect(sparkle().visible).toBe(true);
    mill.setOpen(true);
    f.update(1.1, 0.016);
    expect(sparkle().visible).toBe(false);
  });

  it('the old collider boxes of the barn, mill and hut are gone; market, seed kiosk (v1.14) and order board keep theirs', () => {
    const f = buildFacilities(new AssetCache());
    expect(f.colliders).toHaveLength(3);
    expect(f.buildings.map((b) => b.id)).toEqual(['barn', 'corn-mill', 'sambal-kitchen', 'worker-hut']);
  });
});

describe('the farmhouse, furnished (v1.5)', () => {
  const house = new Farmhouse(new AssetCache(), () => new THREE.BoxGeometry(0.4, 0.1, 0.4));
  house.group.updateMatrixWorld(true);

  it('the bed’s side, where the farmer gets up, is still clear of the new furniture', () => {
    const spot = bedSideSpot();
    expect(farmhouseColliders().some((c) => overlaps(spot, PLAYER.radius, c))).toBe(false);
  });

  it('inside, the farmer’s head is always in view of the camera (roof and upper walls faded)', () => {
    house.setOpen(true);
    house.update(1);
    const solid = house.group.children.filter((o) => o.visible && (o as THREE.Mesh).isMesh && !((o as THREE.Mesh).material as THREE.Material).transparent);
    const heightAt = (x: number, z: number): number => Math.max(terrainHeight(x, z), farmhouseFloorAt(x, z) ?? -Infinity);
    const ray = new THREE.Raycaster();
    const blocked: string[] = [];
    let samples = 0;
    for (let x = HOUSE.x - 2.3; x <= HOUSE.x + 2.3; x += 0.3) {
      for (let z = HOUSE.z - 1.9; z <= HOUSE.z + 1.7; z += 0.3) {
        if (!isOnFarmhouse(x, z) || farmhouseColliders().some((c) => overlaps({ x, z }, PLAYER.radius, c))) continue;
        const target = new THREE.Vector3(x, heightAt(x, z), z);
        const head = target.clone().add(new THREE.Vector3(0, 1.5, 0));
        for (let yaw = 0; yaw < Math.PI * 2; yaw += Math.PI / 6) {
          for (const pitch of [0.74, 0.4, 0.1]) {
            const rig = new CameraRig(16 / 9);
            rig.yaw = yaw;
            rig.pitch = pitch;
            rig.update(10, target, { lookX: 0, lookY: 0, zoom: 0 }, [], heightAt);
            rig.update(10, target, { lookX: 0, lookY: 0, zoom: 0 }, [], heightAt);
            const from = rig.camera.position.clone();
            const dir = head.clone().sub(from);
            const dist = dir.length();
            ray.set(from, dir.normalize());
            ray.far = dist - 0.25;
            samples++;
            const hit = ray.intersectObjects(solid, true)[0];
            if (hit) blocked.push(`(${(x - HOUSE.x).toFixed(1)}, ${(z - HOUSE.z).toFixed(1)}) yaw ${yaw.toFixed(1)} pitch ${pitch}: ${hit.object.name}`);
          }
        }
      }
    }
    expect(samples).toBeGreaterThan(100);
    expect(blocked.length, blocked.slice(0, 10).join('\n')).toBe(0);
  });
});
