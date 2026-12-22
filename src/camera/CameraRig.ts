import * as THREE from 'three';
import { clamp, damp } from '../core/math';

export interface CameraInput {
  lookX: number;
  lookY: number;
  zoom: number;
}

/**
 * Pitch is how far the drag has tilted the view. From 0 up to MAX_PITCH it is the camera's
 * height angle above the farmer (looking down). Below 0, down to MIN_PITCH, the camera stays
 * level with the farmer's shoulders, comes a little closer and tilts its aim up into the sky,
 * by at most LOOK_UP so the farmer stays in view at the bottom of the screen.
 */
const MIN_PITCH = -0.45;
const MAX_PITCH = 1.25;
const LOOK_UP = 0.38;
/** How much closer the camera comes when looking fully up. */
const LOOK_UP_CLOSER = 0.35;
const MIN_DISTANCE = 4.5;
const MAX_DISTANCE = 17;
/** The camera aims slightly ahead of the farmer so the plot being worked stays visible. */
const LOOK_AHEAD = 1.7;
const FOCUS_HEIGHT = 0.9;

/**
 * Hybrid third-person camera: follows the player, orbits freely on drag/swipe, zooms on
 * wheel/pinch, and pulls in when a building would block the view.
 */
/**
 * The camera's vertical field of view for a screen's width over height (v1.12): 50° on a wide
 * screen, opening up to 66° on a tall one (about 0.46: a narrow window, say), so that from side
 * to side it still shows nearly as much (wider would bend the edges).
 */
export function verticalFov(aspect: number): number {
  if (aspect >= 1) return 50;
  const t = Math.min(1, (1 - aspect) / 0.54);
  return 50 + 16 * t;
}

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  yaw = Math.PI;
  pitch = 0.74;
  private targetDistance = 9.5;

  /** Current zoom distance (read-only, for diagnostics). */
  get zoom(): number {
    return this.targetDistance;
  }
  /** How far along the head-to-camera line the camera sits (1 = unobstructed). */
  private fraction = 1;
  private readonly focus = new THREE.Vector3();
  private readonly raycaster = new THREE.Raycaster();
  private readonly tmp = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private readonly head = new THREE.Vector3();
  private readonly toCamera = new THREE.Vector3();
  private menuAngle = 0;
  /** A heading the camera is easing round to (the tutorial's "show me"); null when free. */
  private turnGoal: number | null = null;
  /**
   * A framing the camera eases into (fishing, v1.11): lower and closer. When it ends the camera
   * eases back to how the player had it, unless the player tilted or zoomed meanwhile.
   */
  private shot: { pitch: number; distance: number } | null = null;
  private shotReturn: { pitch: number; distance: number } | null = null;
  sensitivity = 1;
  invertY = false;
  /**
   * v1.14: how far to move the picture, as shares of its width and height (positive: left and
   * up), so what the camera looks at stays in view beside a panel (the market stall's, down the
   * left: −0.25, the picture moved right).
   */
  screenShift = { x: 0, y: 0 };
  private shift = { x: 0, y: 0 };
  /** The screen's width over its height (the camera's own is overwritten by a view offset). */
  private aspect: number;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(50, aspect, 0.1, 600);
    this.aspect = aspect;
  }

  setAspect(aspect: number): void {
    this.aspect = aspect;
    this.camera.aspect = aspect;
    // v1.12: on a tall, narrow screen a wider vertical view keeps enough of the farm in sight
    // from side to side; a wide screen (the game is played sideways) keeps the usual 50°.
    this.camera.fov = verticalFov(aspect);
    this.camera.updateProjectionMatrix();
  }

  /** Places the camera behind a facing direction immediately (on spawn or load). */
  snapBehind(target: THREE.Vector3, facing: number): void {
    this.yaw = facing + Math.PI;
    this.focusPoint(target, this.focus);
    this.fraction = 1;
    this.apply(target, 1);
  }

  /** Unit vectors on the ground plane for camera-relative movement. */
  forward(): { x: number; z: number } {
    return { x: -Math.sin(this.yaw), z: -Math.cos(this.yaw) };
  }

  right(): { x: number; z: number } {
    return { x: Math.cos(this.yaw), z: -Math.sin(this.yaw) };
  }

  /** The camera's height angle above the farmer (never below level). */
  private get elevation(): number {
    return Math.max(0, this.pitch);
  }

  /** 0 looking level or down, up to 1 looking fully up. */
  private get lookUp(): number {
    return clamp(-this.pitch / -MIN_PITCH, 0, 1);
  }

  /** Distance along the orbit, a little shorter while looking up. */
  private get distance(): number {
    return this.targetDistance * (1 - LOOK_UP_CLOSER * this.lookUp);
  }

  /** Where the camera looks: the focus, raised while looking up so the view tilts skyward. */
  private aim(out: THREE.Vector3): THREE.Vector3 {
    const rise = Math.tan(LOOK_UP * this.lookUp) * this.distance;
    return out.copy(this.focus).setY(this.focus.y + rise);
  }

  /** Eases the camera round until it looks from the target towards (x, z). Dragging stops it. */
  turnToward(from: { x: number; z: number }, x: number, z: number): void {
    this.turnGoal = Math.atan2(-(x - from.x), -(z - from.z));
  }

  /** Eases into a framing (v1.11), remembering the player's own to go back to. */
  frameShot(pitch: number, distance: number): void {
    if (!this.shotReturn) this.shotReturn = { pitch: this.pitch, distance: this.targetDistance };
    this.shot = { pitch: clamp(pitch, MIN_PITCH, MAX_PITCH), distance: clamp(distance, MIN_DISTANCE, MAX_DISTANCE) };
  }

  /** The framing is over: ease back to the player's own. */
  endShot(): void {
    this.shot = null;
  }

  /** At once back to the player's own framing (a farm opened, say). */
  resetShot(): void {
    if (this.shotReturn) {
      this.pitch = this.shotReturn.pitch;
      this.targetDistance = this.shotReturn.distance;
    }
    this.shot = null;
    this.shotReturn = null;
  }

  update(dt: number, target: THREE.Vector3, input: CameraInput, occluders: readonly THREE.Object3D[], heightAt: (x: number, z: number) => number): void {
    if (input.lookX !== 0 || input.lookY !== 0) this.turnGoal = null;
    // Tilting or zooming takes the framing over: nothing eases in or back any more.
    if (input.lookY !== 0 || input.zoom !== 0) {
      this.shot = null;
      this.shotReturn = null;
    }
    const goal = this.shot ?? this.shotReturn;
    if (goal) {
      const k = damp(3, dt);
      this.pitch += (goal.pitch - this.pitch) * k;
      this.targetDistance += (goal.distance - this.targetDistance) * k;
      if (!this.shot && Math.abs(goal.pitch - this.pitch) < 0.005 && Math.abs(goal.distance - this.targetDistance) < 0.02) this.shotReturn = null;
    }
    if (this.turnGoal !== null) {
      // The short way round.
      const delta = Math.atan2(Math.sin(this.turnGoal - this.yaw), Math.cos(this.turnGoal - this.yaw));
      this.yaw += delta * damp(5, dt);
      if (Math.abs(delta) < 0.01) this.turnGoal = null;
    }
    this.yaw -= input.lookX * 0.0055 * this.sensitivity;
    this.pitch = clamp(this.pitch + input.lookY * 0.0045 * this.sensitivity * (this.invertY ? -1 : 1), MIN_PITCH, MAX_PITCH);
    this.targetDistance = clamp(this.targetDistance * Math.exp(input.zoom * 0.0012), MIN_DISTANCE, MAX_DISTANCE);

    this.focusPoint(target, this.tmp);
    this.focus.lerp(this.tmp, damp(10, dt));

    // Look for buildings between the farmer’s head and the camera. The ray starts at the
    // head (never inside a wall) so walls are always seen from outside.
    const wanted = this.measure(target, occluders);
    // Snap in quickly, ease back out slowly.
    this.fraction += (wanted - this.fraction) * damp(wanted < this.fraction ? 18 : 3, dt);
    this.apply(target, this.fraction);

    const ground = heightAt(this.camera.position.x, this.camera.position.z) + 0.5;
    if (this.camera.position.y < ground) {
      this.camera.position.y = ground;
      this.camera.lookAt(this.aim(this.tmp));
    }

    // The picture eases aside for a panel beside or below it, and back.
    const k = damp(6, dt);
    this.shift.x += (this.screenShift.x - this.shift.x) * k;
    this.shift.y += (this.screenShift.y - this.shift.y) * k;
    // three.js takes the camera's aspect from the full view's width over its height, so the full
    // view must have the screen's shape: a square one (v1.14 as first released) squashed the
    // picture on a wide screen, and kept it squashed after the offset was cleared.
    const height = 1000;
    const width = height * this.aspect;
    if (Math.abs(this.shift.x) > 0.002 || Math.abs(this.shift.y) > 0.002) this.camera.setViewOffset(width, height, this.shift.x * width, this.shift.y * height, width, height);
    else if (this.camera.view?.enabled) {
      this.camera.clearViewOffset();
      this.camera.aspect = this.aspect;
      this.camera.updateProjectionMatrix();
    }
  }

  private measure(target: THREE.Vector3, occluders: readonly THREE.Object3D[]): number {
    if (occluders.length === 0) return 1;
    this.headOf(target);
    this.direction(this.dir);
    this.toCamera.copy(this.focus).addScaledVector(this.dir, this.distance).sub(this.head);
    const length = this.toCamera.length();
    if (length < 1e-3) return 1;
    this.raycaster.set(this.head, this.toCamera.clone().divideScalar(length));
    this.raycaster.far = length;
    const hit = this.raycaster.intersectObjects(occluders as THREE.Object3D[], true)[0];
    return hit ? clamp((hit.distance - 0.4) / length, 0.12, 1) : 1;
  }

  private headOf(target: THREE.Vector3): THREE.Vector3 {
    return this.head.set(target.x, target.y + 1.35, target.z);
  }

  /** Slow cinematic orbit used behind the main menu. */
  updateMenu(dt: number, center: THREE.Vector3): void {
    this.menuAngle += dt * 0.05;
    const r = 26;
    this.camera.position.set(center.x + Math.sin(this.menuAngle) * r, center.y + 11, center.z + Math.cos(this.menuAngle) * r);
    this.camera.lookAt(center.x, center.y + 1, center.z);
  }

  private focusPoint(target: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    const f = this.forward();
    return out.set(target.x + f.x * LOOK_AHEAD, target.y + FOCUS_HEIGHT, target.z + f.z * LOOK_AHEAD);
  }

  private direction(out: THREE.Vector3): THREE.Vector3 {
    const e = this.elevation;
    return out.set(Math.sin(this.yaw) * Math.cos(e), Math.sin(e), Math.cos(this.yaw) * Math.cos(e)).normalize();
  }

  /** Places the camera `fraction` of the way from the farmer’s head to its unobstructed spot. */
  private apply(target: THREE.Vector3, fraction: number): void {
    this.headOf(target);
    this.direction(this.dir);
    this.toCamera.copy(this.focus).addScaledVector(this.dir, this.distance).sub(this.head);
    this.camera.position.copy(this.head).addScaledVector(this.toCamera, fraction);
    this.camera.lookAt(this.aim(this.tmp));
  }
}
