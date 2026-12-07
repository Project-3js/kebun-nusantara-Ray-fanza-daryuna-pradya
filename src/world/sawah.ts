import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import { FIELD, SAWAH_CENTRE } from '../config/gameConfig';
import { createRng } from '../core/rng';
import { mergeParts, paint } from '../rendering/geometry';
import { animalGeometry } from './structureModels';
import { SAWAH } from './layout';

/**
 * The rice paddies' setting (v1.4): two raised earth terraces stepping down towards the
 * embung, grassy dikes (pematang) between the paddies, and a bamboo pipe that brings water to
 * the upper terrace, from where it spills to the lower one and on into the embung. The
 * paddies themselves (mud, water and rice) are drawn by the plot renderer.
 */

const STEP = FIELD.plotSize + FIELD.gap;
const HALF = FIELD.plotSize / 2;
/** The terraces' banks are grassed over, as on real terraces; the mud shows in the paddies. */
const BANK = '#5f8a37';
const DIKE = '#77a446';
const BAMBOO = '#b9a24c';

/** Where the paddy rows and columns are (plot centres). */
const COLS = [-1, 0, 1].map((c) => SAWAH_CENTRE.x + c * STEP);
const ROWS = [SAWAH_CENTRE.z - STEP / 2, SAWAH_CENTRE.z + STEP / 2];

function box(parts: THREE.BufferGeometry[], color: string, minX: number, maxX: number, minY: number, maxY: number, minZ: number, maxZ: number, rng: () => number, variation = 0.06): void {
  parts.push(paint(new THREE.BoxGeometry(maxX - minX, maxY - minY, maxZ - minZ), color, { position: [(minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2] }, variation, rng));
}

function terracesGeometry(): THREE.BufferGeometry {
  const rng = createRng(1404);
  const parts: THREE.BufferGeometry[] = [];
  const terraces = [
    { level: SAWAH.upper, minZ: SAWAH.minZ, maxZ: SAWAH.splitZ, row: ROWS[0]! },
    { level: SAWAH.lower, minZ: SAWAH.splitZ, maxZ: SAWAH.maxZ, row: ROWS[1]! },
  ];
  for (const t of terraces) {
    // The earth block, reaching down below the surrounding ground.
    box(parts, BANK, SAWAH.minX, SAWAH.maxX, -0.9, t.level - 0.03, t.minZ, t.maxZ, rng, 0.08);
    const top = t.level + 0.11;
    const bottom = t.level - 0.04;
    // Dikes across the terrace: the outer edges and between the paddies.
    const xs = [SAWAH.minX, COLS[0]! - HALF, COLS[0]! + HALF, COLS[1]! - HALF, COLS[1]! + HALF, COLS[2]! - HALF, COLS[2]! + HALF, SAWAH.maxX];
    for (let i = 0; i < xs.length; i += 2) box(parts, DIKE, xs[i]!, xs[i + 1]!, bottom, top, t.minZ, t.maxZ, rng, 0.08);
    // Dikes along the terrace: front and back of its row of paddies.
    box(parts, DIKE, SAWAH.minX, SAWAH.maxX, bottom, top, t.minZ, t.row - HALF, rng, 0.08);
    box(parts, DIKE, SAWAH.minX, SAWAH.maxX, bottom, top, t.row + HALF, t.maxZ, rng, 0.08);
  }
  // Notches where water spills from paddy to paddy, and from the lower terrace to the embung.
  for (const x of [COLS[1]!, COLS[2]!]) box(parts, '#6d9ab0', x - 0.1, x + 0.1, SAWAH.lower + 0.02, SAWAH.lower + 0.08, SAWAH.splitZ - 0.05, SAWAH.splitZ + 0.35, rng, 0.02);
  return mergeParts(parts);
}

/**
 * A bamboo pipe on a forked post, from a spring box just north of the paddies to the upper
 * terrace. Kept short so it stays inside the old pond's no-build circle (see POND).
 */
function pipeGeometry(): { geometry: THREE.BufferGeometry; spout: THREE.Vector3 } {
  const rng = createRng(1405);
  const parts: THREE.BufferGeometry[] = [];
  const x = COLS[1]!;
  const fromZ = SAWAH.minZ - 1.7;
  const toZ = SAWAH.minZ + 0.6;
  const y = SAWAH.upper + 0.55;
  // The spring box: a little stone cistern where the water comes out of the hill.
  box(parts, '#8e8a80', x - 0.45, x + 0.45, -0.3, 0.55, fromZ - 0.45, fromZ + 0.45, rng, 0.1);
  box(parts, '#5f9fb8', x - 0.33, x + 0.33, 0.5, 0.56, fromZ - 0.33, fromZ + 0.33, rng, 0.02);
  // The pipe, in lengths with nodes.
  const len = toZ - fromZ;
  parts.push(paint(new THREE.CylinderGeometry(0.07, 0.07, len, 7), BAMBOO, { position: [x, y, (fromZ + toZ) / 2], rotation: [Math.PI / 2, 0, 0] }, 0.05, rng));
  for (let k = 1; k < 3; k++) parts.push(paint(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 7), '#8f7c34', { position: [x, y, fromZ + (len * k) / 3], rotation: [Math.PI / 2, 0, 0] }));
  // Forked posts.
  for (const z of [fromZ + len * 0.45]) {
    const ground = z < SAWAH.minZ ? 0 : SAWAH.upper;
    box(parts, '#7a5230', x - 0.04, x + 0.04, ground - 0.1, y - 0.04, z - 0.04, z + 0.04, rng, 0.05);
    for (const s of [-1, 1]) parts.push(paint(new THREE.BoxGeometry(0.04, 0.22, 0.04), '#7a5230', { position: [x + s * 0.07, y + 0.02, z], rotation: [0, 0, s * 0.5] }));
  }
  return { geometry: mergeParts(parts), spout: new THREE.Vector3(x, y - 0.05, toZ + 0.02) };
}

export class Sawah {
  readonly group = new THREE.Group();
  private readonly ducks: THREE.Mesh[] = [];
  private readonly stream: THREE.Mesh;

  constructor(cache: AssetCache) {
    this.group.name = 'sawah';
    const terraces = new THREE.Mesh(cache.geometry('sawah:terraces', terracesGeometry), cache.lowPoly);
    terraces.receiveShadow = true;
    const pipe = pipeGeometry();
    const pipeMesh = new THREE.Mesh(cache.geometry('sawah:pipe', () => pipe.geometry), cache.lowPoly);
    pipeMesh.castShadow = true;
    // The water falling from the pipe into the upper terrace.
    const fall = pipe.spout.y - SAWAH.upper;
    this.stream = new THREE.Mesh(
      cache.geometry('sawah:stream', () => new THREE.CylinderGeometry(0.035, 0.05, fall, 6)),
      cache.material('sawah:stream', () => new THREE.MeshStandardMaterial({ color: '#a9d6e6', transparent: true, opacity: 0.7, roughness: 0.2, depthWrite: false })),
    );
    this.stream.position.set(pipe.spout.x, SAWAH.upper + fall / 2, pipe.spout.z);
    this.group.add(terraces, pipeMesh, this.stream);
    const duckGeo = cache.geometry('animal:duck', () => animalGeometry('duck'));
    for (let i = 0; i < 3; i++) {
      const duck = new THREE.Mesh(duckGeo, cache.lowPoly);
      duck.castShadow = true;
      duck.visible = false;
      this.ducks.push(duck);
      this.group.add(duck);
    }
  }

  /**
   * Ducks the farmer keeps paddle in the flooded paddies (up to three), each circling in its
   * own paddy, bobbing on the water. They eat snails and weeds: see the rice harvest bonus.
   */
  update(time: number, duckCount: number, flooded: ReadonlyArray<{ x: number; z: number; y: number }>): void {
    const shown = flooded.length === 0 ? 0 : Math.min(this.ducks.length, duckCount);
    this.ducks.forEach((duck, i) => {
      duck.visible = i < shown;
      if (!duck.visible) return;
      const paddy = flooded[(i * 2) % flooded.length]!;
      const a = time * (0.35 + i * 0.07) + i * 2.1;
      const r = 0.5 + 0.08 * Math.sin(time * 0.6 + i);
      // y is the water surface; a duck sits a little in it.
      duck.position.set(paddy.x + Math.cos(a) * r, paddy.y - 0.09 + Math.sin(time * 2.6 + i) * 0.012, paddy.z + Math.sin(a) * r);
      // Facing along the circle.
      duck.rotation.y = -a;
    });
    this.stream.scale.x = 1 + Math.sin(time * 9) * 0.08;
  }
}
