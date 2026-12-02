import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import { PLAYER } from '../config/gameConfig';
import { SWING_SECONDS } from '../nature/chopHold';
import { clamp, damp, lerpAngle } from '../core/math';
import { resolveCollisions, type Collider, type Point2 } from '../world/colliders';
import type { NpcLook } from '../config/npcs';
import { buildCharacter, type CharacterRig, type ToolVisual } from './characterModel';

export type ActionAnimation = 'till' | 'plant' | 'water' | 'fertilize' | 'harvest' | 'use' | 'chop' | 'clear';

/** Fraction of a chop or till swing at which the tool is raised highest. */
const CHOP_PEAK = 0.45;

const ACTION_DURATION: Record<ActionAnimation, number> = {
  till: 0.75,
  plant: 0.6,
  water: 0.8,
  fertilize: 0.6,
  harvest: 0.65,
  use: 0.5,
  chop: SWING_SECONDS,
  clear: 0.6,
};

/** Third-person farmer: movement, collision and procedural animation. */
export class Player {
  readonly rig: CharacterRig;
  readonly position = new THREE.Vector3();
  facing = 0;
  private velocity = new THREE.Vector2();
  private walkPhase = 0;
  private action: { kind: ActionAnimation; t: number; duration: number; rate: number } | null = null;
  private tool: ToolVisual = 'none';

  constructor(cache: AssetCache, look?: NpcLook, key?: string) {
    this.rig = buildCharacter(cache, look, key);
  }

  get object(): THREE.Object3D {
    return this.rig.root;
  }

  get isBusy(): boolean {
    return this.action !== null;
  }

  get speed(): number {
    return this.velocity.length();
  }

  place(x: number, z: number, facing: number, groundY: number): void {
    this.position.set(x, groundY, z);
    this.facing = facing;
    this.velocity.set(0, 0);
    this.syncTransform();
  }

  setTool(tool: ToolVisual): void {
    if (tool === this.tool) return;
    this.tool = tool;
    for (const [key, mesh] of Object.entries(this.rig.tools)) mesh.visible = key === tool;
  }

  playAction(kind: ActionAnimation): void {
    this.action = { kind, t: 0, duration: ACTION_DURATION[kind], rate: 1 };
    this.velocity.set(0, 0);
  }

  /**
   * Stops a chop swing that hasn't landed: the axe comes back down from wherever it is,
   * quickly and without a jump, and the swing does nothing.
   */
  cancelAction(): void {
    const a = this.action;
    if (!a || a.kind !== 'chop') return;
    const p = clamp(a.t / a.duration, 0, 1);
    // On the way up, continue from the matching point on the way down.
    if (p < CHOP_PEAK) a.t = (CHOP_PEAK + (1 - CHOP_PEAK) * (1 - p / CHOP_PEAK)) * a.duration;
    a.rate = 3;
  }

  faceTowards(x: number, z: number, dt: number, rate = 12): void {
    const target = Math.atan2(x - this.position.x, z - this.position.z);
    this.facing = lerpAngle(this.facing, target, damp(rate, dt));
  }

  /**
   * Moves the player. `move` is a world-space direction whose length (0..1) is the
   * desired fraction of top speed.
   */
  update(dt: number, move: { x: number; z: number }, run: boolean, colliders: readonly Collider[], bounds: number | ((p: Point2) => Point2), heightAt: (x: number, z: number) => number): void {
    const busy = this.action !== null;
    const magnitude = busy ? 0 : clamp(Math.hypot(move.x, move.z), 0, 1);
    const topSpeed = run ? PLAYER.runSpeed : PLAYER.walkSpeed;
    const tx = magnitude > 0 ? (move.x / Math.hypot(move.x, move.z)) * magnitude * topSpeed : 0;
    const tz = magnitude > 0 ? (move.z / Math.hypot(move.x, move.z)) * magnitude * topSpeed : 0;
    const k = damp(magnitude > 0 ? 12 : 16, dt);
    this.velocity.x += (tx - this.velocity.x) * k;
    this.velocity.y += (tz - this.velocity.y) * k;

    const next = resolveCollisions({ x: this.position.x + this.velocity.x * dt, z: this.position.z + this.velocity.y * dt }, PLAYER.radius, colliders, bounds);
    // Use the distance actually travelled so walking into a wall doesn't animate a sprint.
    const travelled = Math.hypot(next.x - this.position.x, next.z - this.position.z);
    if (dt > 0) this.velocity.multiplyScalar(Math.min(1, travelled / Math.max(1e-6, this.velocity.length() * dt)));
    this.position.x = next.x;
    this.position.z = next.z;
    this.position.y = heightAt(this.position.x, this.position.z);

    if (magnitude > 0.05) this.facing = lerpAngle(this.facing, Math.atan2(move.x, move.z), damp(14, dt));
    this.animate(dt);
    this.syncTransform();
  }

  private syncTransform(): void {
    this.rig.root.position.copy(this.position);
    this.rig.root.rotation.y = this.facing;
  }

  private animate(dt: number): void {
    const r = this.rig;
    const speed = this.velocity.length();
    const moving = clamp(speed / PLAYER.walkSpeed, 0, 1.6);
    this.walkPhase += dt * (4 + speed * 2.1) * (moving > 0.05 ? 1 : 0);
    const swing = Math.sin(this.walkPhase) * 0.65 * Math.min(1, moving);
    const t = performance.now() / 1000;

    let legL = swing;
    let legR = -swing;
    let armL = -swing * 0.8;
    let armR = swing * 0.8;
    let bodyY = Math.abs(Math.cos(this.walkPhase)) * 0.05 * Math.min(1, moving) + Math.sin(t * 2) * 0.008;
    let lean = moving * 0.06;
    let headTilt = 0;

    if (this.action) {
      this.action.t += dt * this.action.rate;
      const p = clamp(this.action.t / this.action.duration, 0, 1);
      const arc = Math.sin(p * Math.PI);
      legL = legR = 0;
      armL = 0;
      switch (this.action.kind) {
        case 'chop':
        case 'till': {
          const raise = p < CHOP_PEAK ? p / CHOP_PEAK : 1 - (p - CHOP_PEAK) / (1 - CHOP_PEAK);
          armR = -2.6 * raise + 0.4 * (1 - raise);
          armL = armR * 0.85;
          lean = 0.25 * (1 - raise);
          break;
        }
        case 'water':
          armR = -1.2 * arc;
          armL = -0.3 * arc;
          lean = 0.12 * arc;
          headTilt = 0.25 * arc;
          r.toolSocket.rotation.x = 0.8 * arc;
          break;
        case 'clear':
          // A low sweep with the sickle.
          bodyY = -0.18 * arc;
          armR = -1.3 * arc;
          armL = -0.4 * arc;
          lean = 0.3 * arc;
          legL = legR = -0.35 * arc;
          r.toolSocket.rotation.x = -0.6 + 1.4 * p;
          break;
        default:
          bodyY = -0.22 * arc;
          armR = -1.1 * arc;
          armL = -0.9 * arc;
          lean = 0.35 * arc;
          headTilt = 0.2 * arc;
          legL = legR = -0.5 * arc;
          break;
      }
      if (p >= 1) {
        this.action = null;
        r.toolSocket.rotation.x = 0;
      }
    }

    r.legL.rotation.x = legL;
    r.legR.rotation.x = legR;
    r.armL.rotation.x = armL;
    r.armR.rotation.x = armR;
    r.body.position.y = bodyY;
    r.body.rotation.x = lean;
    r.head.rotation.x = headTilt;
  }

  /** Advances animation while standing still (used when no movement update runs). */
  idle(dt: number): void {
    this.velocity.set(0, 0);
    this.animate(dt);
    this.syncTransform();
  }
}
