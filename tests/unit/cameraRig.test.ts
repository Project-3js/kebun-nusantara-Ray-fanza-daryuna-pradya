import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CameraRig } from '../../src/camera/CameraRig';

const FLAT = (_x: number, _z: number): number => 0;
const DT = 1 / 60;
const farmer = new THREE.Vector3(0, 0, 0);

/** Drags the view vertically by `lookY` (as the input does) and lets the camera settle. */
function settle(rig: CameraRig, lookY: number, occluders: THREE.Object3D[] = [], heightAt = FLAT): void {
  rig.update(DT, farmer, { lookX: 0, lookY, zoom: 0 }, occluders, heightAt);
  for (let i = 0; i < 240; i++) rig.update(DT, farmer, { lookX: 0, lookY: 0, zoom: 0 }, occluders, heightAt);
  rig.camera.updateMatrixWorld();
}

function viewDir(rig: CameraRig): THREE.Vector3 {
  return rig.camera.getWorldDirection(new THREE.Vector3());
}

/** Where the farmer's head lands on screen (−1…1 inside the view). */
function headOnScreen(rig: CameraRig): THREE.Vector3 {
  rig.camera.updateProjectionMatrix();
  return new THREE.Vector3(farmer.x, farmer.y + 1.5, farmer.z).project(rig.camera);
}

function freshRig(): CameraRig {
  const rig = new CameraRig(16 / 9);
  rig.snapBehind(farmer, 0);
  return rig;
}

describe('camera vertical rotation', () => {
  it('by default it looks down at the farmer from above', () => {
    const rig = freshRig();
    settle(rig, 0);
    expect(viewDir(rig).y).toBeLessThan(-0.3);
    expect(rig.camera.position.y).toBeGreaterThan(3);
  });

  it('dragging up past the horizon tilts the view up into the sky, the farmer still in frame', () => {
    const rig = freshRig();
    settle(rig, -2000);
    expect(rig.pitch).toBeLessThan(0);
    // Looking clearly upward.
    expect(viewDir(rig).y).toBeGreaterThan(0.3);
    // Not under the ground, and the farmer is on screen (in the lower part).
    expect(rig.camera.position.y).toBeGreaterThanOrEqual(0.5 - 1e-9);
    const head = headOnScreen(rig);
    expect(Math.abs(head.x)).toBeLessThan(1);
    expect(head.y).toBeGreaterThan(-1);
    expect(head.y).toBeLessThan(0);
  });

  it('has sensible limits both ways', () => {
    const up = freshRig();
    settle(up, -100_000);
    const pitchUp = up.pitch;
    settle(up, -100_000);
    expect(up.pitch).toBe(pitchUp);
    const down = freshRig();
    settle(down, 100_000);
    expect(viewDir(down).y).toBeLessThan(-0.9);
    expect(down.pitch).toBeLessThanOrEqual(1.25);
  });

  it('turns smoothly through the horizon (no jump between looking level and looking up)', () => {
    const a = freshRig();
    a.pitch = 0.002;
    settle(a, 0);
    const b = freshRig();
    b.pitch = -0.002;
    settle(b, 0);
    expect(viewDir(a).angleTo(viewDir(b))).toBeLessThan(0.01);
    expect(a.camera.position.distanceTo(b.camera.position)).toBeLessThan(0.05);
  });

  it('stays above sloping ground while looking up', () => {
    const rig = freshRig();
    const hill = (_x: number, z: number): number => Math.max(0, z) * 0.5;
    settle(rig, -2000, [], hill);
    const ground = hill(rig.camera.position.x, rig.camera.position.z);
    expect(rig.camera.position.y).toBeGreaterThanOrEqual(ground + 0.5 - 1e-9);
    expect(viewDir(rig).y).toBeGreaterThan(0);
  });

  it('still pulls in when a building would block the view, looking up or down', () => {
    for (const lookY of [0, -2000]) {
      const open = freshRig();
      settle(open, lookY);
      const free = open.camera.position.distanceTo(farmer);
      const wall = new THREE.Mesh(new THREE.BoxGeometry(8, 8, 0.4), new THREE.MeshBasicMaterial());
      // Behind the farmer, between the head and the camera (facing 0 puts the camera at −z).
      wall.position.set(0, 2, -2.2);
      wall.updateMatrixWorld();
      const blocked = freshRig();
      settle(blocked, lookY, [wall]);
      expect(blocked.camera.position.distanceTo(farmer)).toBeLessThan(free - 1);
    }
  });

  it('inverted vertical look flips the direction', () => {
    const rig = freshRig();
    rig.invertY = true;
    settle(rig, -2000);
    expect(viewDir(rig).y).toBeLessThan(-0.9);
  });
});
