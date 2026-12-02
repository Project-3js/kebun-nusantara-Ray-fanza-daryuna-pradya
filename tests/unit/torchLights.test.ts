import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { AssetCache } from '../../src/assets/AssetCache';
import type { PlacedStructure } from '../../src/game/state';
import { StructureRenderer } from '../../src/world/StructureRenderer';
import { terrainHeight } from '../../src/world/terrain';
import { LIGHT_BUDGET, LIGHT_REACH, TorchLights, nearestSources, type LightSource } from '../../src/world/torchLights';

const DT = 1 / 60;
const torch = (id: string, x: number, z: number, flicker = 1): LightSource => ({ id, x, y: 2.16, z, flicker });
/** Six torches in a row along x, 4 m apart. */
const ROW = [0, 4, 8, 12, 16, 20].map((x, i) => torch(`t${i}`, x, 0));

function run(lights: TorchLights, sources: LightSource[], from: { x: number; z: number }, night: number, seconds: number): void {
  for (let t = 0; t < seconds; t += DT) lights.update(DT, sources, from, night, t);
}

const lit = (lights: TorchLights): string[] =>
  lights
    .state()
    .filter((s) => s.id !== null && s.intensity > 0)
    .map((s) => s.id!)
    .sort();

describe('choosing which flames get a real light', () => {
  it('nearest first, only within reach, at most the budget', () => {
    expect(nearestSources(ROW, { x: 9, z: 0 }, 2).map((s) => s.id)).toEqual(['t2', 't3']);
    expect(nearestSources(ROW, { x: 9, z: 0 }, 0)).toEqual([]);
    expect(nearestSources(ROW, { x: 20 + LIGHT_REACH + 1, z: 0 }, 4)).toEqual([]);
  });

  it('a flame that already has a light keeps it until another is clearly nearer', () => {
    // Standing at 9.5: t2 (8) is 1.5 m away and t3 (12) is 2.5 m away.
    expect(nearestSources(ROW, { x: 10.5, z: 0 }, 1).map((s) => s.id)).toEqual(['t3']);
    expect(nearestSources(ROW, { x: 10.5, z: 0 }, 1, new Set(['t2'])).map((s) => s.id)).toEqual(['t2']);
    expect(nearestSources(ROW, { x: 11.5, z: 0 }, 1, new Set(['t2'])).map((s) => s.id)).toEqual(['t3']);
  });

  it('fewer real lights on lower graphics quality, always at least one', () => {
    expect(LIGHT_BUDGET.high).toBeGreaterThan(LIGHT_BUDGET.balanced);
    expect(LIGHT_BUDGET.balanced).toBeGreaterThan(LIGHT_BUDGET.low);
    expect(LIGHT_BUDGET.low).toBeGreaterThanOrEqual(1);
  });
});

describe('torch lights', () => {
  it('stay dark by day, even right next to a torch', () => {
    const lights = new TorchLights(4);
    run(lights, ROW, { x: 0, z: 0 }, 0, 2);
    expect(lights.state().every((s) => s.intensity === 0)).toBe(true);
  });

  it('at night the nearest flames light up, each light sitting in its flame', () => {
    const lights = new TorchLights(2);
    run(lights, ROW, { x: 9, z: 0 }, 1, 1);
    expect(lit(lights)).toEqual(['t2', 't3']);
    for (const s of lights.state()) {
      const src = ROW.find((r) => r.id === s.id)!;
      expect([s.x, s.y, s.z]).toEqual([src.x, src.y, src.z]);
      expect(s.level).toBe(1);
    }
  });

  it('dim with the evening and brighten into the night', () => {
    const lights = new TorchLights(1);
    run(lights, ROW, { x: 0, z: 0 }, 0.3, 1);
    const dusk = lights.state()[0]!.intensity;
    run(lights, ROW, { x: 0, z: 0 }, 1, 0.2);
    expect(dusk).toBeGreaterThan(0);
    expect(lights.state()[0]!.intensity).toBeGreaterThan(dusk * 2);
  });

  it('hand over smoothly while the farmer walks past a row of torches (no light pops on or off)', () => {
    const lights = new TorchLights(2);
    run(lights, ROW, { x: -2, z: 0 }, 1, 1);
    const before = new Map(ROW.map((s) => [s.id, lights.level(s.id)]));
    let biggestJump = 0;
    let darkFrames = 0;
    for (let x = -2; x <= 22; x += 3 * DT) {
      lights.update(DT, ROW, { x, z: 0 }, 1, x);
      for (const s of ROW) {
        const level = lights.level(s.id);
        biggestJump = Math.max(biggestJump, Math.abs(level - before.get(s.id)!));
        before.set(s.id, level);
      }
      // The torch nearest the farmer is always lit (or fading in).
      if (lights.state().every((s) => s.intensity === 0)) darkFrames += 1;
    }
    // One frame's worth of a 0.6 s fade, never a jump.
    expect(biggestJump).toBeLessThanOrEqual(DT / 0.6 + 1e-9);
    expect(darkFrames).toBe(0);
    expect(lit(lights)).toEqual(['t4', 't5']);
  });

  it('let go of a torch that is stored at once and move on to the next nearest', () => {
    const lights = new TorchLights(1);
    run(lights, ROW, { x: 0, z: 0 }, 1, 1);
    expect(lit(lights)).toEqual(['t0']);
    const rest = ROW.slice(1);
    lights.update(DT, rest, { x: 0, z: 0 }, 1, 0);
    expect(lights.state()[0]!.id).toBe('t1');
    expect(lights.level('t0')).toBe(0);
    run(lights, rest, { x: 0, z: 0 }, 1, 1);
    expect(lit(lights)).toEqual(['t1']);
  });

  it('follow a torch that is moved', () => {
    const lights = new TorchLights(1);
    run(lights, [torch('a', 0, 0)], { x: 0, z: 0 }, 1, 1);
    lights.update(DT, [torch('a', 3, -2)], { x: 0, z: 0 }, 1, 0);
    const s = lights.state()[0]!;
    expect([s.id, s.x, s.z]).toEqual(['a', 3, -2]);
    expect(s.level).toBe(1);
  });

  it('keep the same number of lights however many torches there are (no shader rebuilds), none casting shadows', () => {
    const lights = new TorchLights(LIGHT_BUDGET.balanced);
    const count = (): number => lights.group.children.filter((o) => o instanceof THREE.PointLight).length;
    run(lights, [], { x: 0, z: 0 }, 1, 0.1);
    expect(count()).toBe(LIGHT_BUDGET.balanced);
    const many = Array.from({ length: 30 }, (_, i) => torch(`m${i}`, (i % 6) * 2, Math.floor(i / 6) * 2));
    run(lights, many, { x: 0, z: 0 }, 1, 0.1);
    expect(count()).toBe(LIGHT_BUDGET.balanced);
    lights.setBudget(LIGHT_BUDGET.high);
    expect(count()).toBe(LIGHT_BUDGET.high);
    lights.setBudget(LIGHT_BUDGET.low);
    expect(count()).toBe(LIGHT_BUDGET.low);
    expect(lights.group.children.some((o) => (o as THREE.PointLight).castShadow)).toBe(false);
  });
});

describe('placed torches and lanterns', () => {
  const place = (id: string, kind: string, gx: number, gz: number, rot: 0 | 1 | 2 | 3 = 0): PlacedStructure => ({ id, kind, gx, gz, rot });
  const glowCentre = (r: StructureRenderer, id: string): THREE.Vector3 => {
    let centre = new THREE.Vector3();
    r.group.traverse((o) => {
      if (o.userData.targetId !== `structure:${id}`) return;
      o.updateMatrixWorld(true);
      // The body comes first, then the glowing part.
      const glow = o.children[1] as THREE.Mesh;
      glow.geometry.computeBoundingBox();
      centre = glow.geometry.boundingBox!.getCenter(new THREE.Vector3()).applyMatrix4(glow.matrixWorld);
    });
    return centre;
  };

  it('each light sits in the flame of its torch or lantern, whichever way it is turned', () => {
    const r = new StructureRenderer(new AssetCache(), 2);
    const placed = [place('a', 'torch', 2, -6), ...([0, 1, 2, 3] as const).map((rot) => place(`l${rot}`, 'lantern', 4 + rot * 2, -6, rot))];
    r.sync(placed);
    expect(r.lightSources.map((s) => s.id)).toEqual(placed.map((p) => p.id));
    for (const s of r.lightSources) {
      const flame = glowCentre(r, s.id);
      expect(Math.hypot(flame.x - s.x, flame.z - s.z), s.id).toBeLessThan(0.05);
      expect(Math.abs(flame.y - s.y), s.id).toBeLessThan(0.1);
    }
  });

  it('glow only at night; the pool of light on the ground follows the ground', () => {
    const r = new StructureRenderer(new AssetCache(), 1);
    r.sync([place('near', 'torch', 0, -6), place('far', 'torch', 14, -6)]);
    const glow = r.group.getObjectByName('night-glow')!;
    r.update(DT, 0, 0, { x: 0, z: -6 });
    expect(glow.visible).toBe(false);
    for (let i = 0; i < 90; i++) r.update(DT, i * DT, 1, { x: 0.5, z: -5.5 });
    expect(glow.visible).toBe(true);
    const pools = glow.children.filter((o): o is THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> => o instanceof THREE.Mesh);
    const sprites = glow.children.filter((o) => o instanceof THREE.Sprite);
    expect(pools).toHaveLength(2);
    expect(sprites).toHaveLength(2);
    // The near torch has the real light, so its painted pool is fainter than the far one's.
    const [near, far] = pools;
    expect(near!.material.opacity).toBeLessThan(far!.material.opacity);
    expect(r.lights.state()[0]!.id).toBe('near');
    for (const pool of pools) {
      const pos = pool.geometry.getAttribute('position');
      for (let i = 0; i < pos.count; i++) {
        const x = pool.position.x + pos.getX(i);
        const z = pool.position.z + pos.getZ(i);
        expect(Math.abs(pos.getY(i) - terrainHeight(x, z) - 0.06)).toBeLessThan(1e-6);
      }
    }
  });

  it('a stored torch takes its glow and its light with it', () => {
    const r = new StructureRenderer(new AssetCache(), 2);
    r.sync([place('a', 'torch', 0, -6), place('b', 'lantern', 3, -6), place('c', 'bench', 6, -6)]);
    expect(r.lightSources.map((s) => s.id)).toEqual(['a', 'b']);
    for (let i = 0; i < 60; i++) r.update(DT, i * DT, 1, { x: 1, z: -6 });
    expect(lit2(r)).toEqual(['a', 'b']);
    r.sync([place('b', 'lantern', 3, -6)]);
    r.update(DT, 1, 1, { x: 1, z: -6 });
    expect(r.lightSources.map((s) => s.id)).toEqual(['b']);
    expect(lit2(r)).toEqual(['b']);
    expect(r.group.getObjectByName('night-glow')!.children).toHaveLength(2);
  });
});

function lit2(r: StructureRenderer): string[] {
  return r.lights
    .state()
    .filter((s) => s.id !== null)
    .map((s) => s.id!)
    .sort();
}
