import { describe, expect, it } from 'vitest';
import { AssetCache } from '../../src/assets/AssetCache';
import { INTERACTION, PLAYER } from '../../src/config/gameConfig';
import { noBuildAt } from '../../src/structures/placement';
import { colliderDistance } from '../../src/npc/navGrid';
import { POND } from '../../src/world/layout';
import { EMBUNG_LEVEL, POND_COLLIDER, PUMP, ROPE_POST, Sawah } from '../../src/world/sawah';
import { naturalHeight, terrainHeight } from '../../src/world/terrain';
import { World } from '../../src/world/World';
import { nearKali } from '../../src/world/kali';

/**
 * v1.7: the sawah's new scenery (the pump and its hoses, the drain chute, the saung, the
 * scarecrow, the tali kaleng's post and poles) stands only on ground where nothing could ever
 * be built, so no building in a saved farm is in its way; the farmer can reach the pump and the
 * post, and no longer walks into the embung.
 */
describe('the sawah’s scenery (v1.7)', () => {
  it('keeps to ground nothing can be built on', () => {
    const outside = Sawah.footprint().filter((p) => !noBuildAt(p.x, p.z));
    expect(outside).toEqual([]);
  });

  it('the farmer can stand at the pump and the post, within reach', () => {
    const world = new World(new AssetCache(), 1);
    for (const spot of [PUMP, ROPE_POST]) {
      const near = Math.min(...world.colliders.map((c) => colliderDistance(spot.stand.x, spot.stand.z, c)));
      expect(near, `${spot.x},${spot.z}`).toBeGreaterThanOrEqual(PLAYER.radius);
      expect(Math.hypot(spot.stand.x - spot.x, spot.stand.z - spot.z)).toBeLessThan(INTERACTION.propReach);
    }
  });

  it('the embung keeps the farmer on dry ground in every season', () => {
    const world = new World(new AssetCache(), 1);
    expect(world.colliders).toContainEqual(POND_COLLIDER);
    // Wherever the farmer can stand next to it, the ground is above the high water.
    const edge = POND_COLLIDER.r + PLAYER.radius;
    let mouths = 0;
    for (let k = 0; k < 64; k++) {
      const a = (k / 64) * Math.PI * 2;
      const x = POND.x + Math.cos(a) * edge;
      const z = POND.z + Math.sin(a) * edge;
      // v1.9: where the kali's two streams meet the embung, the farmer can't stand (their
      // water's edges are colliders, tests/unit/kali.test.ts).
      const k2 = nearKali(x, z, naturalHeight);
      if (k2 && k2.d < k2.w + 0.2) {
        mouths++;
        continue;
      }
      const h = terrainHeight(x, z);
      expect(h, `angle ${a.toFixed(2)}`).toBeGreaterThan(EMBUNG_LEVEL.rainy - 0.05);
    }
    expect(mouths).toBeLessThan(22);
    expect(EMBUNG_LEVEL.dry).toBeLessThan(EMBUNG_LEVEL.rainy);
  });
});
