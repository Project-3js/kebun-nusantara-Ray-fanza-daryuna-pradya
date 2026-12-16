import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import { PLAYER } from '../config/gameConfig';
import { SWING_SECONDS } from '../nature/chopHold';
import { clamp, damp, lerpAngle } from '../core/math';
import { resolveCollisions, type Collider, type Point2 } from '../world/colliders';
import type { NpcLook } from '../config/npcs';
import { buildCharacter, type CarryVisual, type CharacterRig, type ToolVisual } from './characterModel';

/** Farm work, plus what villagers do (v1.6): sweep, talk, eat, stir a pot, hand something over. */
export type ActionAnimation = 'till' | 'plant' | 'water' | 'fertilize' | 'harvest' | 'use' | 'chop' | 'clear' | 'fill' | 'sweep' | 'talk' | 'eat' | 'stir' | 'give';

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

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
  // As long as the well's bucket takes to come up (DRAW_SECONDS).
  fill: 1.4,
  sweep: 0.9,
  talk: 1.6,
  eat: 1.2,
  stir: 1.3,
  give: 0.8,
};

/** A seat: where the hips go (feet on the ground), the way to face, and how the legs bend. */
export interface SeatPose {
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** Forward leg angle: about −1.1 on a bench, −1.45 sitting on the ground. */
  legs: number;
}

/**
 * How the farmer works the rod (v1.11), each 0 to 1: `pull` leaning back on the reel, `shake`
 * the fish thrashing on the line, `lift` holding a landed fish up out of the water.
 */
export interface FishPose {
  pull: number;
  shake: number;
  lift: number;
}

/** Third-person farmer: movement, collision and procedural animation. */
export class Player {
  readonly rig: CharacterRig;
  readonly position = new THREE.Vector3();
  facing = 0;
  private velocity = new THREE.Vector2();
  private walkPhase = 0;
  private action: { kind: ActionAnimation; t: number; duration: number; rate: number } | null = null;
  private tool: ToolVisual = 'none';
  /**
   * Lying in bed: a visual pose on top of the logical position, which stays where the farmer
   * stands beside the bed (so the camera, saves and collisions never see a farmer in a bed).
   * `t` runs 0→1 lying down and 1→0 getting up.
   */
  private bed: { pose: { x: number; y: number; z: number; yaw: number }; t: number; dir: 1 | -1; seconds: number } | null = null;
  /**
   * Sitting (v1.6): like the bed, a pose over the logical position, which stays on free ground
   * in front of the seat. `t` runs 0→1 sitting down and 1→0 standing up.
   */
  private seat: { pose: SeatPose; t: number; dir: 1 | -1; seconds: number } | null = null;
  private carry: CarryVisual = 'none';
  /** Set while fishing (v1.11): the pose eases towards it. */
  fishPose: FishPose | null = null;
  private fishEase = { on: 0, pull: 0, lift: 0 };
  private fishWrist = false;

  constructor(cache: AssetCache, look?: NpcLook, key?: string) {
    this.rig = buildCharacter(cache, look, key);
  }

  get object(): THREE.Object3D {
    return this.rig.root;
  }

  get isBusy(): boolean {
    return this.action !== null;
  }

  /** In bed or on the way in or out of it. */
  get inBed(): boolean {
    return this.bed !== null;
  }

  /** Fully lying down (the lie-down transition has finished). */
  get isLying(): boolean {
    return this.bed !== null && this.bed.dir === 1 && this.bed.t >= 1;
  }

  /** True while lying down or getting up is still under way. */
  get bedTransition(): boolean {
    return this.bed !== null && (this.bed.dir === 1 ? this.bed.t < 1 : this.bed.t > 0);
  }

  /** Lies down onto `pose` (feet position on the mattress and facing) over `seconds`. */
  lieDown(pose: { x: number; y: number; z: number; yaw: number }, seconds = 1.1): void {
    this.action = null;
    this.velocity.set(0, 0);
    this.bed = { pose, t: 0, dir: 1, seconds };
  }

  /** Gets up from bed back onto the logical position, facing `yaw`. */
  getUp(yaw: number, seconds = 0.9): void {
    if (!this.bed) return;
    this.facing = yaw;
    this.bed.dir = -1;
    this.bed.seconds = seconds;
  }

  /** Sits down onto a seat (v1.6) over `seconds`. */
  sitDown(pose: SeatPose, seconds = 0.8): void {
    this.velocity.set(0, 0);
    this.seat = { pose, t: 0, dir: 1, seconds };
    // A wide caping comes off to sit and eat.
    if (this.rig.hat === 'caping') this.rig.setHatVisible(false);
  }

  /** Stands up from a seat back onto the logical position, facing `yaw`. */
  standUp(yaw: number, seconds = 0.7): void {
    if (!this.seat) return;
    this.facing = yaw;
    this.seat.dir = -1;
    this.seat.seconds = seconds;
  }

  /** On a seat, or sitting down or standing up. */
  get seated(): boolean {
    return this.seat !== null;
  }

  /** Fully sat down. */
  get isSitting(): boolean {
    return this.seat !== null && this.seat.dir === 1 && this.seat.t >= 1;
  }

  /** Leaves a seat at once. */
  clearSeat(): void {
    if (this.seat && this.rig.hat === 'caping') this.rig.setHatVisible(true);
    this.seat = null;
    this.syncTransform();
  }

  /** What the figure carries besides a tool (v1.6). */
  setCarry(carry: CarryVisual): void {
    if (carry === this.carry) return;
    this.carry = carry;
    for (const [key, mesh] of Object.entries(this.rig.carries)) mesh.visible = key === carry;
  }

  get carrying(): CarryVisual {
    return this.carry;
  }

  /** Leaves bed at once (used when the game is left or reloaded mid-sleep). */
  clearBed(): void {
    this.bed = null;
    this.rig.root.rotation.x = 0;
    this.syncTransform();
  }

  /** Where the root actually is (differs from `position` while in bed). Diagnostics only. */
  visualPose(): { x: number; y: number; z: number; pitch: number; lying: boolean } {
    const r = this.rig.root;
    return { x: r.position.x, y: r.position.y, z: r.position.z, pitch: r.rotation.x, lying: this.isLying };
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
    const busy = this.action !== null || this.bed !== null || this.seat !== null;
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
    const root = this.rig.root;
    if (this.seat && !this.bed) {
      const k = smooth(this.seat.t);
      const p = this.seat.pose;
      root.position.set(this.position.x + (p.x - this.position.x) * k, this.position.y + (p.y - this.position.y) * k, this.position.z + (p.z - this.position.z) * k);
      root.rotation.set(0, lerpAngle(this.facing, p.yaw, k), 0);
      return;
    }
    if (!this.bed) {
      root.position.copy(this.position);
      root.rotation.set(0, this.facing, 0);
      return;
    }
    // Smoothly from standing at the logical spot to lying on the mattress, lifting a little
    // on the way so the body passes over the bed's edge instead of through it.
    const k = smooth(this.bed.t);
    const p = this.bed.pose;
    root.position.set(
      this.position.x + (p.x - this.position.x) * k,
      this.position.y + (p.y - this.position.y) * k + Math.sin(Math.PI * k) * 0.35,
      this.position.z + (p.z - this.position.z) * k,
    );
    root.rotation.order = 'YXZ';
    root.rotation.set(-Math.PI / 2 * k, lerpAngle(this.facing, p.yaw, k), 0);
  }

  /** Advances getting into or out of bed; drops the pose once fully up again. */
  private stepBed(dt: number): void {
    const b = this.bed;
    if (!b) return;
    b.t = clamp(b.t + (dt / b.seconds) * b.dir, 0, 1);
    if (b.dir === -1 && b.t <= 0) {
      this.bed = null;
      this.rig.root.rotation.x = 0;
    }
  }

  private animate(dt: number): void {
    const r = this.rig;
    if (this.bed) {
      // Still and straight in bed, breathing slowly.
      this.stepBed(dt);
      r.legL.rotation.x = r.legR.rotation.x = 0;
      r.armL.rotation.x = r.armR.rotation.x = 0;
      r.body.position.y = 0;
      r.body.rotation.x = 0;
      r.head.rotation.x = this.isLying ? Math.sin(performance.now() / 1400) * 0.03 : 0;
      r.toolSocket.rotation.x = 0;
      return;
    }
    let seatK = 0;
    if (this.seat) {
      const s = this.seat;
      s.t = clamp(s.t + (dt / s.seconds) * s.dir, 0, 1);
      seatK = smooth(s.t);
      if (s.dir === -1 && s.t <= 0) {
        this.seat = null;
        seatK = 0;
        if (this.rig.hat === 'caping') this.rig.setHatVisible(true);
      }
    }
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
    let twist = 0;
    let headNod = 0;
    // Carrying holds an arm still (v1.6).
    if (this.carry === 'sack') armR = -2.3;
    else if (this.carry === 'leaf') armL = -2.8;
    else if (this.carry === 'bowl') armL = -0.95;
    if (this.tool === 'broom') {
      armR = -0.55 + swing * 0.15;
      armL = this.carry === 'none' ? -0.45 : armL;
    } else if (this.tool === 'basket') armR = -0.18 + swing * 0.2;
    const holdR = this.carry === 'sack';
    const holdL = this.carry === 'leaf' || this.carry === 'bowl';

    if (this.action) {
      this.action.t += dt * this.action.rate;
      const p = clamp(this.action.t / this.action.duration, 0, 1);
      const arc = Math.sin(p * Math.PI);
      legL = legR = 0;
      if (!holdL) armL = 0;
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
        case 'fill': {
          // Holds the can out over the rim while the bucket comes up, then tips it level as it fills.
          const hold = Math.min(1, p / 0.2) * Math.min(1, (1 - p) / 0.15);
          armR = -1.15 * hold;
          armL = -0.95 * hold;
          lean = 0.2 * hold;
          bodyY = -0.05 * hold;
          headTilt = 0.3 * hold;
          r.toolSocket.rotation.x = -0.35 * hold + (p > 0.55 ? 0.35 * hold : 0);
          break;
        }
        case 'clear':
          // A low sweep with the sickle.
          bodyY = -0.18 * arc;
          armR = -1.3 * arc;
          armL = -0.4 * arc;
          lean = 0.3 * arc;
          legL = legR = -0.35 * arc;
          r.toolSocket.rotation.x = -0.6 + 1.4 * p;
          break;
        case 'sweep': {
          // Short strokes of the broom from side to side, bent over a little.
          const stroke = Math.sin(p * Math.PI * 2);
          armR = -0.75 + stroke * 0.25;
          armL = -0.6 - stroke * 0.15;
          lean = 0.32;
          bodyY = -0.06;
          twist = stroke * 0.35;
          headTilt = 0.25;
          r.toolSocket.rotation.x = stroke * 0.2;
          break;
        }
        case 'talk': {
          // A hand moves while talking; the head nods.
          const beat = Math.sin(p * Math.PI * 4);
          if (!holdR) armR = -0.55 - 0.35 * arc + beat * 0.12;
          if (!holdL) armL = -0.15 * arc;
          headNod = beat * 0.08;
          lean = 0.04;
          break;
        }
        case 'eat':
          // Hand to mouth and back.
          armR = -2.0 * arc;
          headTilt = -0.1 * arc;
          lean = 0.08 * arc;
          break;
        case 'stir': {
          // Stirring the wok: the arm circles a little over the stove.
          armR = -0.95 + Math.sin(p * Math.PI * 4) * 0.18;
          if (!holdL) armL = -0.35;
          lean = 0.16;
          headTilt = 0.3;
          r.toolSocket.rotation.x = Math.cos(p * Math.PI * 4) * 0.3;
          break;
        }
        case 'give':
          // Handing something over, standing up straight.
          if (!holdR) armR = -1.25 * arc;
          if (!holdL) armL = -1.1 * arc;
          lean = 0.1 * arc;
          break;
        default:
          bodyY = -0.22 * arc;
          if (!holdR) armR = -1.1 * arc;
          if (!holdL) armL = -0.9 * arc;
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

    // Fishing (v1.11): both hands on the rod; leaning back to reel, braced, the arms jerked
    // about while the fish thrashes, and the rod held high with a fish on it.
    const f = this.tool === 'rod' && !this.action ? this.fishPose : null;
    const e = this.fishEase;
    const k = damp(9, dt);
    e.on += ((f ? 1 : 0) - e.on) * k;
    e.pull += ((f?.pull ?? 0) - e.pull) * k;
    e.lift += ((f?.lift ?? 0) - e.lift) * damp(5, dt);
    if (e.on > 0.001) {
      const shake = f?.shake ?? 0;
      const jerk = (Math.sin(t * 29) * 0.06 + Math.sin(t * 17.3) * 0.04) * shake;
      const w = e.on;
      armR += (-0.5 - 0.45 * e.pull - 0.3 * e.lift + jerk - armR) * w;
      armL += (-0.5 - 0.35 * e.pull - 0.3 * e.lift + jerk * 0.8 - armL) * w;
      lean += (-0.15 * e.pull - 0.04 * e.lift - lean) * w;
      legL += (0.24 * e.pull - legL) * w;
      legR += (-0.2 * e.pull - legR) * w;
      bodyY += (-0.04 * e.pull - bodyY) * w;
      twist += Math.sin(t * 13) * 0.09 * shake * w;
      // The wrist turns the rod forward again, or raising the arms would tip it back over the
      // farmer's head: up and out over the water, higher when reeling, and held out in front
      // with a fish on it, where it can be seen.
      r.toolSocket.rotation.x = (0.2 + 0.15 * e.pull + 0.65 * e.lift + jerk * 0.5) * w;
      this.fishWrist = true;
    } else if (this.fishWrist) {
      this.fishWrist = false;
      r.toolSocket.rotation.x = 0;
    }

    if (this.seat) {
      // Sitting: legs forward, back straight; the arms still eat, talk and hold things.
      const legs = this.seat.pose.legs * seatK;
      legL = legL * (1 - seatK) + legs;
      legR = legR * (1 - seatK) + legs;
      bodyY *= 1 - seatK;
      lean *= 1 - seatK * 0.7;
    }
    r.legL.rotation.x = legL;
    r.legR.rotation.x = legR;
    r.armL.rotation.x = armL;
    r.armR.rotation.x = armR;
    r.body.position.y = bodyY;
    r.body.rotation.x = lean;
    r.body.rotation.y = twist;
    r.head.rotation.x = headTilt + headNod;
  }

  /** Advances animation while standing still (used when no movement update runs). */
  idle(dt: number): void {
    this.velocity.set(0, 0);
    this.animate(dt);
    this.syncTransform();
  }
}
