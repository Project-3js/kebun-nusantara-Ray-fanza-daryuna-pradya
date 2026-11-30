import * as THREE from 'three';
import { smoothstep } from '../core/math';
import { createRng } from '../core/rng';
import { FACILITY_SITES, FENCE, POND, distanceToPath } from './layout';

export const TERRAIN_SIZE = 180;

/**
 * Deterministic height field. The farm clearing is kept flat so farming stays readable;
 * the land rolls gently beyond it and rises into hills at the edge of the region.
 */
export function terrainHeight(x: number, z: number): number {
  const rolling =
    0.55 * Math.sin(x * 0.075) * Math.cos(z * 0.068) +
    0.4 * Math.sin(x * 0.13 + 1.3) +
    0.32 * Math.cos(z * 0.11 + 0.7) +
    0.22 * Math.sin((x + z) * 0.2);
  const farmDist = Math.hypot(x + 3, z);
  const flatten = smoothstep(16, 30, farmDist);
  const r = Math.hypot(x, z);
  const angle = Math.atan2(z, x);
  const hills = smoothstep(46, 80, r) * (7 + 3 * Math.sin(angle * 3 + 0.6) + 2 * Math.sin(angle * 7));
  const pondDist = Math.hypot(x - POND.x, z - POND.z);
  const pond = (1 - smoothstep(POND.radius - 3, POND.radius + 1.5, pondDist)) * 1.5;
  return rolling * flatten + hills - pond;
}

const GRASS_A = new THREE.Color('#78b04a');
const GRASS_B = new THREE.Color('#5d9a3c');
const GRASS_DRY = new THREE.Color('#a4b85a');
const DIRT = new THREE.Color('#b08a5a');
const FIELD_FLOOR = new THREE.Color('#8fa850');
const SAND = new THREE.Color('#d9c48d');
const HILL = new THREE.Color('#4f8a3a');

export function buildTerrain(): THREE.Mesh {
  const segments = 90;
  const plane = new THREE.PlaneGeometry(TERRAIN_SIZE, TERRAIN_SIZE, segments, segments);
  plane.rotateX(-Math.PI / 2);
  const pos = plane.getAttribute('position');
  const rng = createRng(7);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i) + (rng() - 0.5) * 0.6;
    const z = pos.getZ(i) + (rng() - 0.5) * 0.6;
    pos.setXYZ(i, x, terrainHeight(x, z), z);
  }
  const geo = plane.toNonIndexed();
  plane.dispose();
  geo.deleteAttribute('uv');

  const p = geo.getAttribute('position');
  const colors = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) {
    const cx = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3;
    const cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    const cz = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
    c.copy(GRASS_A).lerp(GRASS_B, 0.5 + 0.5 * Math.sin(cx * 0.31 + cz * 0.17) * Math.cos(cz * 0.23));
    c.lerp(GRASS_DRY, 0.25 * (0.5 + 0.5 * Math.sin(cx * 0.05 - cz * 0.09)));
    if (cy > 2.5) c.lerp(HILL, Math.min(1, (cy - 2.5) / 5));
    const inField = cx > FENCE.minX && cx < FENCE.maxX && cz > FENCE.minZ && cz < FENCE.maxZ;
    if (inField) c.lerp(FIELD_FLOOR, 0.55);
    const pathD = distanceToPath(cx, cz);
    if (pathD < 1.25) c.lerp(DIRT, 1 - smoothstep(0.7, 1.25, pathD) * 0.6);
    for (const site of Object.values(FACILITY_SITES)) {
      const d = Math.hypot(cx - site.x, cz - site.z);
      const r = Math.max(site.width, site.depth) / 2 + 1.2;
      if (d < r) c.lerp(DIRT, (1 - smoothstep(r - 1.2, r, d)) * 0.45);
    }
    const pondD = Math.hypot(cx - POND.x, cz - POND.z);
    if (pondD < POND.radius + 1.6) c.lerp(SAND, 1 - smoothstep(POND.radius - 0.5, POND.radius + 1.6, pondD));
    c.offsetHSL(0, 0, (rng() - 0.5) * 0.035);
    for (let v = 0; v < 3; v++) colors.set([c.r, c.g, c.b], (i + v) * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1, metalness: 0 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'terrain';
  mesh.receiveShadow = true;
  return mesh;
}

export function buildWater(): THREE.Mesh {
  const geo = new THREE.CircleGeometry(POND.radius + 0.6, 28);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ color: '#4fa8c7', roughness: 0.25, metalness: 0.05, transparent: true, opacity: 0.86, flatShading: true });
  const water = new THREE.Mesh(geo, mat);
  water.position.set(POND.x, -0.62, POND.z);
  water.name = 'pond';
  return water;
}
