import { describe, expect, it } from 'vitest';
import { AssetCache } from '../../src/assets/AssetCache';
import { DAY_MS } from '../../src/config/environment';
import { PLAYER } from '../../src/config/gameConfig';
import { getStructure, STRUCTURES } from '../../src/config/structures';
import { createRng } from '../../src/core/rng';
import { createNewGameState, type GameState, type WorkerState } from '../../src/game/state';
import { colliderDistance } from '../../src/npc/navGrid';
import { MARKET, WARUNG } from '../../src/npc/places';
import { SCHEDULES } from '../../src/npc/schedule';
import { footprint, validatePlacement, type Rotation } from '../../src/structures/placement';
import type { Collider, Point2 } from '../../src/world/colliders';
import { FACILITY_SITES, type FacilityId } from '../../src/world/layout';
import { World } from '../../src/world/World';

const LOWLAND = Object.keys(SCHEDULES).map((id) => `npc:${id}`);
const hourAt = (day: number, hour: number): number => day * DAY_MS + (hour / 24) * DAY_MS;

interface Run {
  world: World;
  /** Longest single walk (seconds) per figure, and any figure found inside a wall. */
  longestWalk: Map<string, number>;
  insideWall: string[];
  seatClashes: string[];
  goatTrouble: string[];
  /** Figures that count as inside a building while out on the farm (v1.6.1). */
  notInside: string[];
  /** Workers seen out on the farm between the hut and their work. */
  outdoors: Set<string>;
  samples: Map<number, ReturnType<World['npcs']['snapshot']>>;
}

function worker(id: string, kind: WorkerState['kind'], assignment: string | null): WorkerState {
  return { id, kind, name: id, level: 1, assignment, replant: false, recipeId: null, keep: 10, lastRoundAt: 0, rounds: 0 } as unknown as WorkerState;
}

/** Runs the villagers from one hour to another at a steady frame rate. */
function simulate(opts: { from: number; to: number; raining?: (hour: number) => boolean; visible?: boolean; structures?: Collider[]; workers?: WorkerState[]; sampleHours?: number[]; player?: Point2 }): Run {
  const world = new World(new AssetCache(), 1);
  if (opts.structures) world.setExtraColliders(opts.structures);
  if (opts.workers) world.npcs.syncWorkers(opts.workers);
  const dt = 0.1;
  const day = 3;
  let now = hourAt(day, opts.from);
  const end = hourAt(day, opts.to);
  const walking = new Map<string, number>();
  const longestWalk = new Map<string, number>();
  const insideWall: string[] = [];
  const seatClashes: string[] = [];
  const goatTrouble: string[] = [];
  const notInside: string[] = [];
  const outdoors = new Set<string>();
  const samples = new Map<number, ReturnType<World['npcs']['snapshot']>>();
  const pending = [...(opts.sampleHours ?? [])].sort((a, b) => a - b);
  let frame = 0;
  while (now < end) {
    const hour = ((now % DAY_MS) / DAY_MS) * 24;
    world.npcs.update(dt, { now, player: opts.player ?? { x: -30, z: -30 }, colliders: world.npcColliders, bounds: world.bounds, raining: opts.raining?.(hour) ?? false, visible: () => opts.visible ?? true });
    now += dt * 1000;
    frame++;
    if (pending.length && hour >= pending[0]!) samples.set(pending.shift()!, world.npcs.snapshot());
    if (frame % 5 !== 0) continue;
    const snap = world.npcs.snapshot();
    for (const s of snap) {
      if (s.step === 'go' && s.present) walking.set(s.id, (walking.get(s.id) ?? 0) + dt * 5);
      else {
        if (walking.has(s.id)) longestWalk.set(s.id, Math.max(longestWalk.get(s.id) ?? 0, walking.get(s.id)!));
        walking.delete(s.id);
      }
      if (s.present && s.inside) {
        const site = FACILITY_SITES[s.inside as FacilityId];
        // Within the building, or at most in its doorway.
        if (Math.hypot(s.x - site.x, s.z - site.z) > Math.hypot(site.width, site.depth) / 2 + 1.3) notInside.push(`${s.id} "in" ${s.inside} at ${s.x.toFixed(2)},${s.z.toFixed(2)} h${hour.toFixed(2)} (${s.activity}/${s.step})`);
      }
      if (s.present && s.inside === null && s.id.startsWith('worker:') && s.step === 'go') outdoors.add(s.id);
      if (!s.present || s.seated || s.lying) continue;
      for (const c of world.npcColliders) {
        const d = colliderDistance(s.x, s.z, c);
        if (d < PLAYER.radius - 0.08) {
          insideWall.push(`${s.id} at ${s.x.toFixed(2)},${s.z.toFixed(2)} h${hour.toFixed(2)} (${s.activity}/${s.step}) ${JSON.stringify(c)} d=${d.toFixed(2)}`);
          break;
        }
      }
    }
    // Nobody sits on top of anyone else.
    const seated = snap.filter((s) => s.seated && s.present);
    for (let i = 0; i < seated.length; i++) for (let j = i + 1; j < seated.length; j++) {
      if (Math.hypot(seated[i]!.x - seated[j]!.x, seated[i]!.z - seated[j]!.z) < 0.4) seatClashes.push(`${seated[i]!.id} & ${seated[j]!.id} h${hour.toFixed(2)}`);
    }
    const asep = snap.find((s) => s.id === 'npc:kang-asep')!;
    for (const g of world.npcs.goatPositions()) {
      if (Math.hypot(g.x - asep.x, g.z - asep.z) > 6.5) goatTrouble.push(`goat far from Asep h${hour.toFixed(2)}`);
      for (const c of world.npcColliders) if (colliderDistance(g.x, g.z, c) < 0.3 - 0.1) goatTrouble.push(`goat in ${JSON.stringify(c)} h${hour.toFixed(2)}`);
    }
  }
  for (const [id, t] of walking) longestWalk.set(id, Math.max(longestWalk.get(id) ?? 0, t));
  return { world, longestWalk, insideWall, seatClashes, goatTrouble, notInside, outdoors, samples };
}

function randomStructures(seed: number, count: number): { colliders: Collider[]; state: GameState } {
  let state = createNewGameState(0);
  state = { ...state, regions: ['tropical-lowland', 'highland-plantation', 'spice-garden', 'fruit-orchard'], xp: 999_999 };
  const rng = createRng(seed);
  const kinds = STRUCTURES.filter((s) => !s.walkable);
  let placed = 0;
  for (let tries = 0; tries < 4000 && placed < count; tries++) {
    const def = kinds[Math.floor(rng() * kinds.length)]!;
    const gx = Math.floor(-30 + rng() * 60);
    const gz = Math.floor(-30 + rng() * 60);
    const rot = Math.floor(rng() * 4) as Rotation;
    if (!validatePlacement(state, def.id, gx, gz, rot).ok) continue;
    state = { ...state, structures: [...state.structures, { id: `s${placed}`, kind: def.id, gx, gz, rot }] };
    placed++;
  }
  const colliders = state.structures.map((s) => {
    const r = footprint(getStructure(s.kind)!, s.gx, s.gz, s.rot);
    return { kind: 'box' as const, minX: r.minX + 0.1, maxX: r.maxX - 0.1, minZ: r.minZ + 0.1, maxZ: r.maxZ - 0.1 };
  });
  return { colliders, state };
}

describe('a villager’s day (v1.6)', () => {
  const day = simulate({
    from: 4.5,
    to: 23.5,
    workers: [worker('w1', 'field', 'tropical-lowland'), worker('w2', 'production', 'corn-mill'), worker('w3', 'warehouse', 'barn'), worker('w4', 'field', null)],
    sampleHours: [7.5, 12.8, 16, 22.5],
  });

  it('nobody gets stuck: every walk ends in good time, and nobody has to skip ahead unseen', () => {
    for (const [id, t] of day.longestWalk) expect(t, id).toBeLessThan(75);
    expect(day.world.npcs.warps).toBe(0);
  });

  it('nobody walks through a wall, a tree or a stall', () => {
    expect(day.insideWall.slice(0, 5)).toEqual([]);
  });

  it('out of the door is out: workers walking across the farm are not still "in" the hut or the mill', () => {
    expect(day.notInside.slice(0, 5)).toEqual([]);
    for (const w of ['worker:w1', 'worker:w2', 'worker:w3']) expect(day.outdoors.has(w), w).toBe(true);
  });

  it('nobody sits on someone else’s seat, and the goats stay with Kang Asep', () => {
    expect(day.seatClashes.slice(0, 5)).toEqual([]);
    expect(day.goatTrouble.slice(0, 5)).toEqual([]);
  });

  it('in the morning they are at work: Bu Sari at her stall, Mbok Ijah cooking, Bu Ratna sweeping', () => {
    const s = day.samples.get(7.5)!;
    const at = (id: string) => s.find((x) => x.id === id)!;
    expect(at('npc:bu-sari').activity).toBe('stall');
    expect(Math.hypot(at('npc:bu-sari').x - MARKET.vendor.x, at('npc:bu-sari').z - MARKET.vendor.z)).toBeLessThan(0.4);
    expect(at('npc:mbok-ijah').activity).toBe('cook');
    expect(Math.hypot(at('npc:mbok-ijah').x - WARUNG.cook.x, at('npc:mbok-ijah').z - WARUNG.cook.z)).toBeLessThan(0.4);
    expect(['sweep', 'chat']).toContain(at('npc:bu-ratna').activity);
    expect(at('npc:bu-ratna').carry === 'none').toBe(true);
    // The hired workers are at work; the one with no job rests in the hut.
    expect(at('worker:w2').inside).toBe('corn-mill');
    expect(at('worker:w3').inside).toBe('barn');
    expect(at('worker:w4').lying).toBe(true);
  });

  it('at lunchtime three villagers eat at the warung', () => {
    const s = day.samples.get(12.8)!;
    const seated = s.filter((x) => x.seated && x.present && x.id.startsWith('npc:'));
    expect(seated.map((x) => x.id).sort()).toEqual(['npc:bu-ratna', 'npc:kang-asep', 'npc:pak-darto']);
    for (const x of seated) expect(Math.min(...WARUNG.seats.map((seat) => Math.hypot(seat.stand.x - x.x, seat.stand.z - x.z)))).toBeLessThan(0.4);
  });

  it('at night the villagers have gone home and the workers lie in the hut', () => {
    const s = day.samples.get(22.5)!;
    for (const id of LOWLAND) expect(s.find((x) => x.id === id)!.present, id).toBe(false);
    for (const w of ['worker:w1', 'worker:w2', 'worker:w3', 'worker:w4']) {
      const x = s.find((y) => y.id === w)!;
      expect(x.lying, w).toBe(true);
      expect(x.inside, w).toBe('worker-hut');
    }
  });
});

describe('with the farmer about', () => {
  it('standing right by the warung at lunchtime, the villagers still sit down to eat (they turn to the farmer only while not sitting)', () => {
    const run = simulate({ from: 11.9, to: 12.9, player: { x: -15.0, z: 8.5 }, sampleHours: [12.85] });
    const s = run.samples.get(12.85)!;
    expect(s.filter((x) => x.seated && x.present && x.id.startsWith('npc:')).map((x) => x.id).sort()).toEqual(['npc:bu-ratna', 'npc:kang-asep', 'npc:pak-darto']);
  });

  it('standing in someone’s way, they stop to greet, then carry on', () => {
    // On Bu Ratna's sweeping line.
    const run = simulate({ from: 6.2, to: 7.4, player: { x: -8.0, z: 6.0 }, sampleHours: [7.3] });
    for (const [id, t] of run.longestWalk) expect(t, id).toBeLessThan(75);
    expect(run.samples.get(7.3)!.find((x) => x.id === 'npc:bu-ratna')!.activity).toBe('sweep');
  });
});

describe('a rainy day', () => {
  const rain = simulate({ from: 6, to: 14, raining: (h) => h >= 8 && h < 11, sampleHours: [9.5, 11.6] });

  it('in the rain those outdoors shelter (under the awning or on the bench), and nobody shares a seat', () => {
    const s = rain.samples.get(9.5)!;
    const out = s.filter((x) => ['npc:pak-darto', 'npc:kang-asep', 'npc:bu-ratna', 'npc:pak-budi'].includes(x.id));
    for (const x of out) expect(['shelter', 'chat'], x.id).toContain(x.activity);
    expect(rain.seatClashes).toEqual([]);
    expect(rain.insideWall.slice(0, 5)).toEqual([]);
  });

  it('after the rain they go back to their day', () => {
    const s = rain.samples.get(11.6)!;
    expect(s.find((x) => x.id === 'npc:kang-asep')!.activity).toBe('herd');
    expect(s.find((x) => x.id === 'npc:bu-sari')!.activity).toBe('lunch');
    for (const [id, t] of rain.longestWalk) expect(t, id).toBeLessThan(75);
  });
});

describe('with buildings put down all over the farm', () => {
  it.each([11, 23, 37, 51, 77])('seed %i: everyone still finds the way round them, in plain sight (no wall walking)', (seed) => {
    const { colliders } = randomStructures(seed, 45);
    expect(colliders.length).toBe(45);
    const run = simulate({ from: 5, to: 19, structures: colliders, visible: true, workers: [worker('w1', 'field', 'tropical-lowland'), worker('w2', 'production', 'corn-mill')] });
    for (const [id, t] of run.longestWalk) expect(t, `${id} seed ${seed}`).toBeLessThan(75);
    expect(run.world.npcs.warps).toBe(0);
    expect(run.insideWall.slice(0, 5)).toEqual([]);
  });

  it('shut in on every side, a villager waits in plain sight and moves on only where nobody can see', () => {
    // A ring of boxes round Bu Sari's stall (v1.14: in the market square): no way in.
    const ring: Collider[] = [
      { kind: 'box', minX: -28.6, maxX: -20.4, minZ: 6.6, maxZ: 7.2 },
      { kind: 'box', minX: -28.6, maxX: -20.4, minZ: 12.4, maxZ: 13.0 },
      { kind: 'box', minX: -29.2, maxX: -28.6, minZ: 6.6, maxZ: 13.0 },
      { kind: 'box', minX: -20.4, maxX: -19.8, minZ: 6.6, maxZ: 13.0 },
    ];
    const seen = simulate({ from: 5.6, to: 7.5, structures: ring, visible: true, sampleHours: [7.4] });
    const sari = seen.samples.get(7.4)!.find((x) => x.id === 'npc:bu-sari')!;
    expect(Math.hypot(sari.x - MARKET.vendor.x, sari.z - MARKET.vendor.z)).toBeGreaterThan(2);
    expect(seen.insideWall.slice(0, 3)).toEqual([]);
    const unseen = simulate({ from: 5.6, to: 7.5, structures: ring, visible: false, sampleHours: [7.4] });
    const there = unseen.samples.get(7.4)!.find((x) => x.id === 'npc:bu-sari')!;
    expect(Math.hypot(there.x - MARKET.vendor.x, there.z - MARKET.vendor.z)).toBeLessThan(0.4);
    expect(unseen.world.npcs.warps).toBeGreaterThan(0);
  });
});
