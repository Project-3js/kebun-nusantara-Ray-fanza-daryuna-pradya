import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import { createRng } from '../core/rng';
import { mergeParts, paint } from '../rendering/geometry';
import { resolveCollisions, type Collider, type Point2 } from '../world/colliders';

/**
 * Kang Asep's goats (v1.6). They walk in his footsteps (so they go only where he could walk),
 * and graze around where he stops.
 */

const COATS: ReadonlyArray<[string, string]> = [
  ['#f0ead8', '#e8e0c8'],
  ['#7a5236', '#8c6444'],
  ['#2f2a26', '#efe8d6'],
];

function goatGeometry(body: string, head: string): THREE.BufferGeometry {
  return mergeParts([
    paint(new THREE.BoxGeometry(0.34, 0.32, 0.7), body, { position: [0, 0.55, 0] }),
    paint(new THREE.BoxGeometry(0.22, 0.24, 0.3), head, { position: [0, 0.78, 0.42] }),
    paint(new THREE.ConeGeometry(0.03, 0.18, 4), '#6a5a48', { position: [0.06, 0.95, 0.38], rotation: [-0.5, 0, 0] }),
    paint(new THREE.ConeGeometry(0.03, 0.18, 4), '#6a5a48', { position: [-0.06, 0.95, 0.38], rotation: [-0.5, 0, 0] }),
    ...[-1, 1].flatMap((sx) => [-1, 1].map((sz) => paint(new THREE.CylinderGeometry(0.04, 0.035, 0.4, 5), '#d8d0b8', { position: [sx * 0.12, 0.2, sz * 0.25] }))),
    paint(new THREE.ConeGeometry(0.04, 0.12, 4), head, { position: [0, 0.68, 0.58], rotation: [Math.PI, 0, 0] }),
    paint(new THREE.BoxGeometry(0.06, 0.12, 0.06), body, { position: [0, 0.68, -0.38], rotation: [0.6, 0, 0] }),
  ]);
}

interface Goat {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  yaw: number;
  /** Where it ambles to while grazing, relative to its place in the line. */
  wander: Point2;
  wanderIn: number;
  graze: number;
  bob: number;
}

const RADIUS = 0.3;
const SPACING = 1.25;
/** Grazing goats keep at least this far from the herder. */
const KEEP_OFF = 1.0;
const TRAIL_STEP = 0.2;

export class GoatHerd {
  readonly group = new THREE.Group();
  private readonly goats: Goat[] = [];
  /** The leader's footsteps, newest first. */
  private trail: Point2[] = [];
  private still = 0;
  private readonly rng = createRng(1606);

  constructor(cache: AssetCache) {
    this.group.name = 'goats';
    COATS.forEach(([body, head], i) => {
      const mesh = new THREE.Mesh(cache.geometry(`npc:goat:${i}`, () => goatGeometry(body, head)), cache.lowPoly);
      mesh.castShadow = true;
      mesh.userData.goat = i;
      this.group.add(mesh);
      this.goats.push({ mesh, x: 0, z: 0, yaw: 0, wander: { x: 0, z: 0 }, wanderIn: 0, graze: 0, bob: 0 });
    });
  }

  get visible(): boolean {
    return this.group.visible;
  }

  setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  /** Puts the goats in a line behind the leader at once (after a load or when he arrives). */
  place(leader: Point2, facing: number, colliders: readonly Collider[], bounds: (p: Point2) => Point2, heightAt: (x: number, z: number) => number): void {
    this.trail = [];
    const back = { x: -Math.sin(facing), z: -Math.cos(facing) };
    for (let d = 0; d <= SPACING * (this.goats.length + 1); d += TRAIL_STEP) {
      this.trail.push(resolveCollisions({ x: leader.x + back.x * d, z: leader.z + back.z * d }, RADIUS, colliders, bounds));
    }
    this.goats.forEach((g, i) => {
      const p = this.along(SPACING * (i + 1));
      g.x = p.x;
      g.z = p.z;
      g.yaw = facing;
      this.pose(g, heightAt, 0);
    });
  }

  /** A point on the trail this far behind the leader. */
  private along(distance: number): Point2 {
    let left = distance;
    for (let i = 1; i < this.trail.length; i++) {
      const a = this.trail[i - 1]!;
      const b = this.trail[i]!;
      const seg = Math.hypot(b.x - a.x, b.z - a.z);
      if (seg >= left) return { x: a.x + ((b.x - a.x) * left) / (seg || 1), z: a.z + ((b.z - a.z) * left) / (seg || 1) };
      left -= seg;
    }
    return this.trail.at(-1) ?? { x: 0, z: 0 };
  }

  private pose(g: Goat, heightAt: (x: number, z: number) => number, moving: number): void {
    g.mesh.position.set(g.x, heightAt(g.x, g.z) + Math.abs(Math.sin(g.bob)) * 0.04 * moving, g.z);
    g.mesh.rotation.set(g.graze * 0.32, g.yaw, 0, 'YXZ');
  }

  update(dt: number, leader: Point2, colliders: readonly Collider[], bounds: (p: Point2) => Point2, heightAt: (x: number, z: number) => number): void {
    const keepOff = (p: Point2): Point2 => {
      const dx = p.x - leader.x;
      const dz = p.z - leader.z;
      const d = Math.hypot(dx, dz);
      if (d >= KEEP_OFF) return p;
      if (d < 1e-3) return { x: leader.x + KEEP_OFF, z: leader.z };
      return { x: leader.x + (dx / d) * KEEP_OFF, z: leader.z + (dz / d) * KEEP_OFF };
    };
    if (!this.group.visible) return;
    const head = this.trail[0];
    if (!head || Math.hypot(leader.x - head.x, leader.z - head.z) >= TRAIL_STEP) {
      this.trail.unshift({ x: leader.x, z: leader.z });
      if (this.trail.length > 80) this.trail.length = 80;
      this.still = 0;
    } else this.still += dt;
    const grazing = this.still > 1.2;
    this.goats.forEach((g, i) => {
      const spot = this.along(SPACING * (i + 1));
      if (grazing) {
        g.wanderIn -= dt;
        if (g.wanderIn <= 0) {
          g.wanderIn = 3 + this.rng() * 4;
          const a = this.rng() * Math.PI * 2;
          const r = 0.25 + this.rng() * 0.5;
          g.wander = { x: Math.cos(a) * r, z: Math.sin(a) * r };
        }
      } else g.wander = { x: 0, z: 0 };
      const target = keepOff({ x: spot.x + g.wander.x, z: spot.z + g.wander.z });
      const tx = target.x;
      const tz = target.z;
      const dx = tx - g.x;
      const dz = tz - g.z;
      const d = Math.hypot(dx, dz);
      const speed = grazing ? 0.35 : Math.min(2.4, 0.8 + d * 1.6);
      let moving = 0;
      if (d > 0.05) {
        const step = Math.min(d, speed * dt);
        const next = resolveCollisions({ x: g.x + (dx / d) * step, z: g.z + (dz / d) * step }, RADIUS, colliders, bounds);
        moving = Math.min(1, Math.hypot(next.x - g.x, next.z - g.z) / Math.max(1e-6, dt) / 1.5);
        g.x = next.x;
        g.z = next.z;
        if (d > 0.12) g.yaw = Math.atan2(dx, dz);
      }
      g.bob += dt * 9 * moving;
      g.graze += ((grazing && d < 0.2 ? 1 : 0) - g.graze) * Math.min(1, dt * 3);
      this.pose(g, heightAt, moving);
    });
  }

  /** Goat positions (tests). */
  positions(): Point2[] {
    return this.goats.map((g) => ({ x: g.x, z: g.z }));
  }
}
