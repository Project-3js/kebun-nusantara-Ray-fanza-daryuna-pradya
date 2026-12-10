import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { AssetCache } from '../../src/assets/AssetCache';
import { FACILITY_SITES } from '../../src/world/layout';
import { groundUnder, groundUnderRect, terrainHeight } from '../../src/world/terrain';
import { buildVegetation } from '../../src/world/vegetation';

/** Radius (model units) of what touches the ground for each scattered kind. */
const FOOT: Record<string, number> = {
  'veg:rock': 0.6, 'veg:bush': 0.45, 'veg:palm': 0.2, 'veg:banana': 0.2, 'veg:bamboo': 0.35, 'veg:canopy': 0.3, 'veg:hill-canopy': 0.3,
  'veg:hill-palm': 0.2, 'veg:cemara': 0.2, 'veg:tea': 0.4, 'veg:fern': 0.3, 'veg:salak': 0.4, 'veg:fruit-orange': 0.2, 'veg:fruit-red': 0.2,
};

/** Largest gap between an object's base and the lowest ground under its footprint, per kind. */
function gaps(): Map<string, { count: number; max: number }> {
  const veg = buildVegetation(new AssetCache(), 1);
  const out = new Map<string, { count: number; max: number }>();
  veg.group.traverse((o) => {
    if (!(o instanceof THREE.InstancedMesh) || FOOT[o.name] === undefined) return;
    o.geometry.computeBoundingBox();
    const minY = o.geometry.boundingBox!.min.y;
    const m = new THREE.Matrix4();
    const p = new THREE.Vector3();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    let max = -Infinity;
    for (let i = 0; i < o.count; i++) {
      o.getMatrixAt(i, m);
      m.decompose(p, q, s);
      let low = Infinity;
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        low = Math.min(low, terrainHeight(p.x + Math.cos(a) * FOOT[o.name]! * s.x, p.z + Math.sin(a) * FOOT[o.name]! * s.z));
      }
      max = Math.max(max, p.y + minY * s.y - low);
    }
    out.set(o.name, { count: o.count, max });
  });
  return out;
}

describe('ground alignment', () => {
  const measured = gaps();

  it('measures every kind of scattered plant and rock', () => {
    expect([...measured.keys()].sort()).toEqual(Object.keys(FOOT).sort());
  });

  it('nothing scattered floats more than 6 cm above the ground under it (ferns, rocks and bushes on slopes included)', () => {
    for (const [name, g] of measured) expect(g.max, `${name} (${g.count})`).toBeLessThan(0.06);
  });

  it('ground under a footprint is never higher than the ground at its centre', () => {
    for (const [x, z] of [[0, 0], [-40, 52], [60, -30], [-110, 0], [5, -120]] as const) {
      expect(groundUnder(x, z, 1.2)).toBeLessThanOrEqual(terrainHeight(x, z));
      expect(groundUnderRect(x - 1, x + 2, z - 1.5, z + 1)).toBeLessThanOrEqual(terrainHeight(x + 0.5, z - 0.25));
    }
  });

  it('farm buildings stay where they were on the flat farm (within a centimetre)', () => {
    for (const site of Object.values(FACILITY_SITES)) {
      // v1.9: the region workshops stand on their plateaus, not on the farm.
      if (site.region) continue;
      expect(Math.abs(groundUnder(site.x, site.z, Math.max(site.width, site.depth) / 2)), site.id).toBeLessThan(0.01);
    }
  });
});
