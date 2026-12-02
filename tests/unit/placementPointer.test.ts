import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PLACE_REACH, cellForCentre, grabsPreview, groundOnRay, withinReach } from '../../src/structures/placementPointer';
import { terrainHeight } from '../../src/world/terrain';

const FLAT = (): number => 0;

describe('pointing at the ground', () => {
  it('finds where a ray from above meets flat ground', () => {
    const hit = groundOnRay({ x: 0, y: 10, z: 0 }, { x: 1, y: -1, z: 0 }, FLAT)!;
    expect(hit.x).toBeCloseTo(10, 4);
    expect(hit.z).toBeCloseTo(0, 6);
    expect(hit.y).toBe(0);
  });

  it('finds the hillside, not the flat ground behind it', () => {
    // A ridge rising 1 m per metre from x = 4.
    const hill = (x: number): number => Math.max(0, x - 4);
    const hit = groundOnRay({ x: 0, y: 6, z: 0 }, { x: 1, y: -0.25, z: 0 }, hill)!;
    // 6 − 0.25x = x − 4 → x = 8.
    expect(hit.x).toBeCloseTo(8, 3);
    expect(hit.y).toBeCloseTo(4, 3);
  });

  it('meets nothing when pointing at the sky or past the far limit', () => {
    expect(groundOnRay({ x: 0, y: 5, z: 0 }, { x: 0, y: 1, z: 1 }, FLAT)).toBeNull();
    expect(groundOnRay({ x: 0, y: 5, z: 0 }, { x: 1, y: -0.001, z: 0 }, FLAT, 100)).toBeNull();
    expect(groundOnRay({ x: 0, y: 5, z: 0 }, { x: 0, y: 0, z: 0 }, FLAT)).toBeNull();
  });

  it('a tap in the middle of the screen lands where the game camera looks, on the real terrain', () => {
    for (const [x, z] of [[0, 0], [24, -8], [-40, 52], [60, -30]] as const) {
      const ground = terrainHeight(x, z);
      const camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 600);
      camera.position.set(x - 6, ground + 7, z + 5);
      camera.lookAt(x, ground, z);
      camera.updateMatrixWorld();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2(0, 0), camera);
      const hit = groundOnRay(ray.ray.origin, ray.ray.direction, terrainHeight)!;
      // Rolling ground can rise to meet the ray a little early; never far off.
      expect(Math.hypot(hit.x - x, hit.z - z), `${x},${z}`).toBeLessThan(0.6);
      expect(Math.abs(hit.y - terrainHeight(hit.x, hit.z))).toBeLessThan(1e-3);
    }
  });
});

describe('putting the preview where the player points', () => {
  it('centres the footprint on the point, snapped to whole metres', () => {
    expect(cellForCentre(24.4, -7.8, 1, 1)).toEqual({ gx: 24, gz: -8 });
    expect(cellForCentre(24.4, -7.8, 3, 3)).toEqual({ gx: 23, gz: -9 });
    expect(cellForCentre(10, 10, 2, 4)).toEqual({ gx: 9, gz: 8 });
  });

  it('a press on or right around the preview grabs it; further away it turns the camera instead', () => {
    const rect = { minX: 23, maxX: 26, minZ: -9, maxZ: -6 };
    expect(grabsPreview(24.5, -7.5, rect)).toBe(true);
    expect(grabsPreview(22.4, -7.5, rect)).toBe(true);
    expect(grabsPreview(21.9, -7.5, rect)).toBe(false);
    expect(grabsPreview(24.5, -4.9, rect)).toBe(false);
  });

  it('a drag stops at the farmer’s reach', () => {
    const from = { x: 2, z: 3 };
    expect(withinReach(5, 7, from)).toEqual({ x: 5, z: 7 });
    const far = withinReach(2 + 100, 3, from);
    expect(far.x).toBeCloseTo(2 + PLACE_REACH, 9);
    expect(far.z).toBeCloseTo(3, 9);
  });
});
