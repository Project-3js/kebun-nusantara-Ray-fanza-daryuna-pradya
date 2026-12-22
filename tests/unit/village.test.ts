import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { AssetCache } from '../../src/assets/AssetCache';
import { GAPURAS, STREET_LAMPS, VILLAGE_ROADS, distanceToRoadEdge, gapuraPillars, nearestOnRoad, villageGround } from '../../src/world/village';
import { VillageView, boundaryStones, villageDecor } from '../../src/world/villageView';
import { FACILITY_SITES, FENCE, HOUSE, POND, WELL, SEED_CRATE_POS, COMPOST_BIN_POS, insideSawah } from '../../src/world/layout';
import { plotLayout } from '../../src/config/gameConfig';
import { NPCS } from '../../src/config/npcs';
import { DISCOVERIES, FORAGE_SPOTS } from '../../src/config/exploration';
import { WEED_PATCHES } from '../../src/config/nature';
import { ROADS_HOME } from '../../src/npc/lowland';
import { nearKali } from '../../src/world/kali';
import { naturalHeight } from '../../src/world/terrain';
import { constrainToWorld } from '../../src/world/walkable';
import { FISHING_SPOTS } from '../../src/config/fishing';
import { validatePlacement } from '../../src/structures/placement';
import { createNewGameState } from '../../src/game/state';

/** Everything of the farm a lamp, pillar or stone must keep clear of. */
function clashes(x: number, z: number, r: number): string[] {
  const out: string[] = [];
  for (const s of Object.values(FACILITY_SITES)) {
    const half = Math.max(s.width, s.depth) / 2;
    if (Math.hypot(x - s.x, z - s.z) < half + r + 0.3) out.push(`facility ${s.id}`);
  }
  if (x > FENCE.minX - r - 0.3 && x < FENCE.maxX + r + 0.3 && z > FENCE.minZ - r - 0.3 && z < FENCE.maxZ + r + 0.3) out.push('field');
  if (Math.abs(x - HOUSE.x) < HOUSE.width / 2 + r + 0.5 && Math.abs(z - HOUSE.z) < HOUSE.depth / 2 + r + 1.2) out.push('house');
  for (const [name, p, rr] of [
    ['well', WELL, 1.6],
    ['seed crate', SEED_CRATE_POS, 1.2],
    ['compost bin', COMPOST_BIN_POS, 1.3],
  ] as const) {
    if (Math.hypot(x - p.x, z - p.z) < rr + r) out.push(name);
  }
  if (Math.hypot(x - POND.x, z - POND.z) < POND.radius + 1.5 + r) out.push('embung');
  if (insideSawah(x, z, r + 0.5)) out.push('sawah');
  for (const p of plotLayout()) if (Math.hypot(x - p.x, z - p.z) < 2 + r) out.push(`plot ${p.id}`);
  for (const n of NPCS) if (Math.hypot(x - n.home.x, z - n.home.z) < 1.5 + r) out.push(`home of ${n.id}`);
  for (const d of DISCOVERIES) if (Math.hypot(x - d.x, z - d.z) < 2.5 + r) out.push(`discovery ${d.id}`);
  for (const f of FORAGE_SPOTS) if (Math.hypot(x - f.x, z - f.z) < 1.8 + r) out.push(`forage ${f.id}`);
  for (const w of WEED_PATCHES) if (Math.hypot(x - w.x, z - w.z) < 1.3 + r + 0.3) out.push(`weeds ${w.id}`);
  for (const f of FISHING_SPOTS) if (Math.hypot(x - f.stand.x, z - f.stand.z) < 1.5 + r) out.push(`fishing ${f.id}`);
  const k = nearKali(x, z, naturalHeight);
  if (k && k.d < k.w + 1) out.push('kali');
  return out;
}

describe('the village (v1.13)', () => {
  it('has bare earth inside and grass outside, with the farm, the market and the workers inside', () => {
    for (const p of [{ x: 0, z: 4 }, { x: HOUSE.x, z: HOUSE.z }, { x: -10.2, z: 9.4 }, { x: 15.6, z: 12.4 }, { x: -17.6, z: 3.4 }]) expect(villageGround(p.x, p.z)).toBeGreaterThan(0.95);
    // The meadow's weed patches, the woodlot, the old shrine and the far kali stay in the grass.
    for (const w of WEED_PATCHES.filter((w) => w.id.startsWith('meadow-'))) expect(villageGround(w.x, w.z)).toBe(0);
    for (const p of [{ x: -34, z: -22 }, { x: -14, z: -35 }, { x: 34, z: 16.6 }, { x: 25.5, z: -11.6 }]) expect(villageGround(p.x, p.z)).toBe(0);
  });

  it('lays every road inside the world, off the water, and joins the main ones to the roads home', () => {
    for (const r of VILLAGE_ROADS) {
      for (let i = 0; i < r.points.length - 1; i++) {
        const [ax, az] = r.points[i]!;
        const [bx, bz] = r.points[i + 1]!;
        for (let t = 0; t <= 1; t += 0.05) {
          const x = ax + (bx - ax) * t;
          const z = az + (bz - az) * t;
          const k = nearKali(x, z, naturalHeight);
          expect(k === null || k.d > k.w + r.width / 2, `${r.id} at ${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(true);
          expect(Math.hypot(x - POND.x, z - POND.z), `${r.id} in the embung`).toBeGreaterThan(POND.radius + 0.5);
          expect(insideSawah(x, z), `${r.id} on the paddies`).toBe(false);
        }
      }
    }
    // The villagers' roads home run along the new roads.
    for (const road of Object.values(ROADS_HOME)) expect(distanceToRoadEdge(road.edge.x, road.edge.z)).toBeLessThan(0);
  });

  it('puts the lamps beside the roads and clear of everything the farm has there', () => {
    expect(STREET_LAMPS.length).toBeGreaterThanOrEqual(10);
    for (const l of STREET_LAMPS) {
      expect(clashes(l.x, l.z, 0.2), l.id).toEqual([]);
      const edge = distanceToRoadEdge(l.x, l.z);
      expect(edge, `${l.id} on a road`).toBeGreaterThan(0.2);
      expect(edge, `${l.id} far from the road`).toBeLessThan(1.6);
      expect(villageGround(l.x, l.z), l.id).toBeGreaterThan(0.9);
      const p = constrainToWorld(l);
      expect(Math.hypot(p.x - l.x, p.z - l.z)).toBe(0);
    }
  });

  it('stands a gapura over each main road at the edge of the village', () => {
    for (const g of GAPURAS) {
      const road = VILLAGE_ROADS.find((r) => r.id === `${g.id}-road`)!;
      expect(nearestOnRoad(road, g.x, g.z).d, g.id).toBeLessThan(0.05);
      // On the edge: earth a few metres in, grass a few metres out along the road.
      expect(villageGround(g.x - Math.sin(g.rotY) * 3, g.z - Math.cos(g.rotY) * 3), `${g.id} inside`).toBeGreaterThan(0.9);
      const out = { x: g.x + Math.sin(g.rotY) * 4, z: g.z + Math.cos(g.rotY) * 4 };
      expect(villageGround(out.x, out.z), `${g.id} outside`).toBeLessThan(0.1);
      for (const p of gapuraPillars(g)) {
        // Either side of the road, not on it.
        expect(distanceToRoadEdge(p.x, p.z), `${g.id} pillar`).toBeGreaterThan(0.3);
        expect(clashes(p.x, p.z, 0.4), `${g.id} pillar`).toEqual([]);
      }
    }
  });

  it('rings the village with boundary stones, none on a road or anything of the farm', () => {
    const stones = boundaryStones();
    expect(stones.length).toBeGreaterThan(30);
    for (const s of stones) {
      expect(distanceToRoadEdge(s.x, s.z), s.id).toBeGreaterThan(0.8);
      expect(clashes(s.x, s.z, 0.25), s.id).toEqual([]);
    }
  });

  it('makes way for a building a farm saved before v1.13 has where a lamp now stands', () => {
    const view = new VillageView(new AssetCache(), new THREE.MeshBasicMaterial());
    const all = villageDecor();
    expect(view.lights.length).toBe(STREET_LAMPS.length + GAPURAS.length);
    expect(view.colliders.length).toBe(all.length);
    const lamp = STREET_LAMPS.find((l) => l.id === 'east-road')!;
    // A 3×3 coop over the lamp: the lamp, its light and its collider go; nothing else does.
    view.sync([{ minX: lamp.x - 1.5, maxX: lamp.x + 1.5, minZ: lamp.z - 1.5, maxZ: lamp.z + 1.5 }]);
    expect(view.lights.map((l) => l.id)).not.toContain('village:lamp:east-road');
    expect(view.lights.length).toBe(STREET_LAMPS.length + GAPURAS.length - 1);
    expect(view.colliders.length).toBe(all.length - 1);
    expect(view.obstacles.some((o) => Math.hypot(o.x - lamp.x, o.z - lamp.z) < 0.01)).toBe(false);
    // One pillar under a building takes the whole gapura (both pillars and its lantern).
    const g = GAPURAS[0]!;
    const p = gapuraPillars(g)[0]!;
    view.sync([{ minX: p.x - 1, maxX: p.x + 1, minZ: p.z - 1, maxZ: p.z + 1 }]);
    expect(view.lights.map((l) => l.id)).not.toContain(`village:gapura:${g.id}`);
    expect(view.colliders.length).toBe(all.length - 2);
    // Moved away again: everything is back.
    view.sync([]);
    expect(view.lights.length).toBe(STREET_LAMPS.length + GAPURAS.length);
    expect(view.colliders.length).toBe(all.length);
  });

  it('never stops a saved building from loading: placement rules are as before', () => {
    // A coop where the east-road lamp now stands was a valid place before v1.13 and still is
    // (the lamp gives way); only new buildings are kept off the lamps (Game adds them as obstacles).
    const state = { ...createNewGameState(Date.now()), coins: 9999 };
    const lamp = STREET_LAMPS.find((l) => l.id === 'east-road')!;
    const check = validatePlacement(state, 'chicken-coop', Math.floor(lamp.x) - 1, Math.floor(lamp.z) - 1, 0);
    expect(check).toEqual({ ok: true });
    const blocked = validatePlacement(state, 'chicken-coop', Math.floor(lamp.x) - 1, Math.floor(lamp.z) - 1, 0, { extraCircles: villageDecor() });
    expect(blocked.ok).toBe(false);
  });
});
