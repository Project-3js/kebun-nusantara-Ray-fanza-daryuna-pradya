import * as THREE from 'three';
import { clamp, damp } from '../core/math';

export interface CameraInput {
  lookX: number;
  lookY: number;
  zoom: number;
}

const MIN_PITCH = 0.18;
const MAX_PITCH = 1.25;
const MIN_DISTANCE = 4.5;
const MAX_DISTANCE = 17;
/** The camera aims slightly ahead of the farmer so the plot being worked stays visible. */
const LOOK_AHEAD = 1.7;
const FOCUS_HEIGHT = 0.9;

/**
 * Hybrid third-person camera: follows the player, orbits freely on drag/swipe, zooms on
 * wheel/pinch, and pulls in when a building would block the view.
 */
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
  sensitivity = 1;
  invertY = false;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(50, aspect, 0.1, 600);
  }

  setAspect(aspect: number): void {
    this.camera.aspect = aspect;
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

  update(dt: number, target: THREE.Vector3, input: CameraInput, occluders: readonly THREE.Object3D[], heightAt: (x: number, z: number) => number): void {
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
      this.camera.lookAt(this.focus);
    }
  }

  private measure(target: THREE.Vector3, occluders: readonly THREE.Object3D[]): number {
    if (occluders.length === 0) return 1;
    this.headOf(target);
    this.direction(this.dir);
    this.toCamera.copy(this.focus).addScaledVector(this.dir, this.targetDistance).sub(this.head);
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
    return out.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch)).normalize();
  }

  /** Places the camera `fraction` of the way from the farmer’s head to its unobstructed spot. */
  private apply(target: THREE.Vector3, fraction: number): void {
    this.headOf(target);
    this.direction(this.dir);
    this.toCamera.copy(this.focus).addScaledVector(this.dir, this.targetDistance).sub(this.head);
    this.camera.position.copy(this.head).addScaledVector(this.toCamera, fraction);
    this.camera.lookAt(this.focus);
  }
}
