import { describe, expect, it } from 'vitest';
import { PLAYER } from '../../src/config/gameConfig';
import { overlaps, resolveCollisions, type Collider, type Point2 } from '../../src/world/colliders';
import { BED_LOCAL, FLOOR_Y, bedCentre, bedFootprint, bedLyingPose, bedSideSpot, farmhouseColliders, farmhouseFloorAt, isInFarmhouseRoom, isOnFarmhouse } from '../../src/world/farmhouse';
import { HOUSE } from '../../src/world/layout';

const colliders: readonly Collider[] = farmhouseColliders();
const noBounds = (p: Point2): Point2 => p;

/** Walks in a straight line toward `to` in small steps, colliding like the farmer does. */
function walk(from: Point2, to: Point2, steps = 400): Point2 {
  let p = { ...from };
  for (let i = 0; i < steps; i++) {
    const dx = to.x - p.x;
    const dz = to.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d < 0.02) break;
    const s = Math.min(0.05, d);
    p = resolveCollisions({ x: p.x + (dx / d) * s, z: p.z + (dz / d) * s }, PLAYER.radius, colliders, noBounds);
  }
  return p;
}

/** A path of waypoints walked one after another. */
function walkPath(from: Point2, points: Point2[]): Point2 {
  return points.reduce((p, q) => walk(p, q), from);
}

const FRONT = { x: HOUSE.x, z: HOUSE.z + 6.5 };
const STEPS_FOOT = { x: HOUSE.x, z: HOUSE.z + 5.2 };
const VERANDA = { x: HOUSE.x, z: HOUSE.z + 2.6 };
const IN_ROOM = { x: HOUSE.x, z: HOUSE.z + 0.6 };

describe('farmhouse floor and steps', () => {
  it('the platform is at floor height; the ground around is not part of the house', () => {
    expect(farmhouseFloorAt(VERANDA.x, VERANDA.z)).toBe(FLOOR_Y);
    expect(farmhouseFloorAt(IN_ROOM.x, IN_ROOM.z)).toBe(FLOOR_Y);
    expect(farmhouseFloorAt(FRONT.x, FRONT.z)).toBeNull();
    expect(farmhouseFloorAt(HOUSE.x + 6, HOUSE.z)).toBeNull();
  });

  it('the steps ramp smoothly from the ground up to the floor', () => {
    let last = -1;
    const samples: number[] = [];
    for (let z = HOUSE.z + 4.9; z >= HOUSE.z + 3.4; z -= 0.05) {
      const h = farmhouseFloorAt(HOUSE.x, z);
      expect(h).not.toBeNull();
      samples.push(h!);
      expect(h!).toBeGreaterThanOrEqual(last - 1e-9);
      last = h!;
    }
    expect(samples[0]).toBeLessThan(0.1);
    expect(samples[samples.length - 1]).toBeCloseTo(FLOOR_Y, 1);
    // Beside the steps is plain ground.
    expect(farmhouseFloorAt(HOUSE.x + 1.2, HOUSE.z + 4.2)).toBeNull();
  });

  it('knows when the farmer is up on the house and inside the room', () => {
    expect(isOnFarmhouse(VERANDA.x, VERANDA.z)).toBe(true);
    expect(isInFarmhouseRoom(VERANDA.x, VERANDA.z)).toBe(false);
    expect(isOnFarmhouse(IN_ROOM.x, IN_ROOM.z)).toBe(true);
    expect(isInFarmhouseRoom(IN_ROOM.x, IN_ROOM.z)).toBe(true);
    expect(isOnFarmhouse(STEPS_FOOT.x, STEPS_FOOT.z)).toBe(false);
    expect(isOnFarmhouse(FRONT.x, FRONT.z)).toBe(false);
  });
});

describe('farmhouse walls and entrance', () => {
  it('the farmer walks up the steps, across the veranda and through the door into the room', () => {
    const end = walkPath(FRONT, [STEPS_FOOT, VERANDA, IN_ROOM]);
    expect(Math.hypot(end.x - IN_ROOM.x, end.z - IN_ROOM.z)).toBeLessThan(0.05);
    expect(isInFarmhouseRoom(end.x, end.z)).toBe(true);
  });

  it('from the ground, the sides and back of the house are solid (no way under or in)', () => {
    // Straight at the house from each side: stopped at the rim, never on the platform.
    for (const from of [
      { x: HOUSE.x - 6, z: HOUSE.z },
      { x: HOUSE.x + 6, z: HOUSE.z },
      { x: HOUSE.x, z: HOUSE.z - 6 },
      { x: HOUSE.x - 2.5, z: HOUSE.z + 6.5 },
    ]) {
      const end = walk(from, { x: HOUSE.x, z: HOUSE.z });
      expect(isOnFarmhouse(end.x, end.z)).toBe(false);
    }
  });

  it('the veranda only leads into the room through the door, and walls hold', () => {
    // Walking from the veranda corner straight to the back of the room hits the front wall.
    const corner = { x: HOUSE.x - 2.6, z: HOUSE.z + 2.6 };
    const atCorner = walk(VERANDA, corner);
    const end = walk(atCorner, { x: HOUSE.x - 2.0, z: HOUSE.z - 1.5 });
    expect(isInFarmhouseRoom(end.x, end.z)).toBe(false);
    // From inside, the side walls stop the farmer.
    const left = walk(IN_ROOM, { x: HOUSE.x - 5, z: HOUSE.z + 0.6 });
    expect(isInFarmhouseRoom(left.x, left.z)).toBe(true);
  });

  it('the farmer can’t step off the veranda except down the steps', () => {
    // From the left end of the veranda: straight off the front, and off the side.
    const leftEnd = walk(VERANDA, { x: HOUSE.x - 2.3, z: HOUSE.z + 2.6 });
    for (const to of [
      { x: HOUSE.x - 2.3, z: HOUSE.z + 8 },
      { x: HOUSE.x - 8, z: HOUSE.z + 2.6 },
    ]) {
      const off = walk(leftEnd, to);
      expect(isOnFarmhouse(off.x, off.z)).toBe(true);
    }
    // Through the gap in the railing, the steps lead down to the ground.
    const down = walk(VERANDA, FRONT);
    expect(isOnFarmhouse(down.x, down.z)).toBe(false);
    expect(Math.hypot(down.x - FRONT.x, down.z - FRONT.z)).toBeLessThan(0.05);
  });
});

describe('the bed', () => {
  const footprint = bedFootprint();
  const minX = Math.min(...footprint.map((p) => p.x));
  const maxX = Math.max(...footprint.map((p) => p.x));
  const minZ = Math.min(...footprint.map((p) => p.z));
  const maxZ = Math.max(...footprint.map((p) => p.z));

  it('stands inside the room', () => {
    for (const p of footprint) expect(isInFarmhouseRoom(p.x, p.z)).toBe(true);
    const c = bedCentre();
    expect(c.x).toBeCloseTo(HOUSE.x + BED_LOCAL.x, 6);
    expect(c.z).toBeCloseTo(HOUSE.z + BED_LOCAL.z, 6);
  });

  it('the side spot is in the room, clear of the bed, the walls and the furniture', () => {
    const spot = bedSideSpot();
    expect(isInFarmhouseRoom(spot.x, spot.z)).toBe(true);
    expect(spot.y).toBe(FLOOR_Y);
    for (const c of colliders) expect(overlaps(spot, PLAYER.radius, c)).toBe(false);
    // Right next to the bed (within half a metre of its open side).
    expect(spot.x - maxX).toBeGreaterThan(PLAYER.radius);
    expect(spot.x - maxX).toBeLessThan(PLAYER.radius + 0.5);
    // Once up, the farmer faces away from the bed, into the room.
    expect(Math.sin(spot.yaw)).toBeGreaterThan(0.9);
  });

  it('the side spot can be reached on foot from the door', () => {
    const door = { x: HOUSE.x, z: HOUSE.z + 1.2 };
    const spot = bedSideSpot();
    const end = walk(door, spot);
    expect(Math.hypot(end.x - spot.x, end.z - spot.z)).toBeLessThan(0.05);
  });

  it('the lying pose is on the mattress, along the bed, head at the pillow end', () => {
    const pose = bedLyingPose();
    expect(pose.x).toBeGreaterThan(minX);
    expect(pose.x).toBeLessThan(maxX);
    // Feet just inside the foot end; a 1.82 m body then reaches no further than the head end.
    expect(pose.z).toBeLessThan(maxZ);
    expect(pose.z - 1.82).toBeGreaterThan(minZ - 0.01);
    // Resting on the mattress: the back (0.22 below the origin when lying) touches its top.
    expect(pose.y - 0.22).toBeCloseTo(FLOOR_Y + BED_LOCAL.mattressTop, 6);
    // Facing the foot end (+z for this bed).
    expect(Math.cos(pose.yaw)).toBeCloseTo(1, 6);
  });
});
