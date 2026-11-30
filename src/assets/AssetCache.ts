import * as THREE from 'three';
import { createLowPolyMaterial } from '../rendering/geometry';

/**
 * Central registry for shared GPU resources. Every model is requested by a stable key
 * ("crop:corn:ready", "prop:house"), built once and reused. Phase 1 builds procedural
 * low-poly placeholders; when GLB assets arrive, the same keys will resolve to loaded
 * models without changing the systems that ask for them.
 */
export class AssetCache {
  private readonly geometries = new Map<string, THREE.BufferGeometry>();
  private readonly materials = new Map<string, THREE.Material>();

  geometry(key: string, build: () => THREE.BufferGeometry): THREE.BufferGeometry {
    let g = this.geometries.get(key);
    if (!g) {
      g = build();
      this.geometries.set(key, g);
    }
    return g;
  }

  material<T extends THREE.Material>(key: string, build: () => T): T {
    let m = this.materials.get(key) as T | undefined;
    if (!m) {
      m = build();
      this.materials.set(key, m);
    }
    return m;
  }

  /** The shared flat-shaded, vertex-coloured material used by nearly every prop. */
  get lowPoly(): THREE.MeshStandardMaterial {
    return this.material('lowpoly', createLowPolyMaterial);
  }

  get stats(): { geometries: number; materials: number } {
    return { geometries: this.geometries.size, materials: this.materials.size };
  }

  dispose(): void {
    for (const g of this.geometries.values()) g.dispose();
    for (const m of this.materials.values()) m.dispose();
    this.geometries.clear();
    this.materials.clear();
  }
}
