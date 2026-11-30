import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * Helpers for building stylized low-poly props from primitives. Every part gets a baked
 * vertex colour so a whole prop renders with one shared flat-shaded material.
 */

export type Vec3 = readonly [number, number, number];

export interface Transform {
  position?: Vec3;
  rotation?: Vec3;
  scale?: number | Vec3;
}

const tmpMatrix = new THREE.Matrix4();
const tmpQuat = new THREE.Quaternion();
const tmpEuler = new THREE.Euler();
const tmpPos = new THREE.Vector3();
const tmpScale = new THREE.Vector3();

export function transformGeometry(geometry: THREE.BufferGeometry, t: Transform): THREE.BufferGeometry {
  const [px, py, pz] = t.position ?? [0, 0, 0];
  const [rx, ry, rz] = t.rotation ?? [0, 0, 0];
  const s = t.scale ?? 1;
  const [sx, sy, sz] = typeof s === 'number' ? [s, s, s] : s;
  tmpQuat.setFromEuler(tmpEuler.set(rx, ry, rz));
  tmpMatrix.compose(tmpPos.set(px, py, pz), tmpQuat, tmpScale.set(sx, sy, sz));
  geometry.applyMatrix4(tmpMatrix);
  return geometry;
}

/**
 * Converts to non-indexed geometry, drops UVs (so parts merge cleanly) and bakes a colour.
 * `variation` randomly shifts the lightness of each triangle for a hand-made look.
 */
export function paint(
  geometry: THREE.BufferGeometry,
  color: THREE.ColorRepresentation,
  transform?: Transform,
  variation = 0,
  rng: () => number = Math.random,
): THREE.BufferGeometry {
  const g = geometry.index ? geometry.toNonIndexed() : geometry;
  if (g !== geometry) geometry.dispose();
  if (g.getAttribute('uv')) g.deleteAttribute('uv');
  const base = new THREE.Color(color);
  const count = g.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < count; i += 3) {
    c.copy(base);
    if (variation > 0) c.offsetHSL(0, 0, (rng() - 0.5) * variation);
    for (let v = 0; v < 3 && i + v < count; v++) {
      colors[(i + v) * 3] = c.r;
      colors[(i + v) * 3 + 1] = c.g;
      colors[(i + v) * 3 + 2] = c.b;
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  if (transform) transformGeometry(g, transform);
  return g;
}

export function mergeParts(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  if (!merged) throw new Error('Could not merge geometry parts');
  for (const p of parts) p.dispose();
  merged.computeVertexNormals();
  merged.computeBoundingSphere();
  merged.computeBoundingBox();
  return merged;
}

export function createLowPolyMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0 });
}
