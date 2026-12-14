import { describe, expect, it } from 'vitest';
import { AssetCache } from '../../src/assets/AssetCache';
import { DAY_MS } from '../../src/config/environment';
import { plotLayout } from '../../src/config/gameConfig';
import { getNpc } from '../../src/config/npcs';
import { regionAt } from '../../src/config/worldMap';
import { buildFacility } from '../../src/economy/production';
import { createNewGameState } from '../../src/game/state';
import { npcView } from '../../src/game/worldView';
import { greetingLines } from '../../src/npc/greetings';
import { REGION_DAYS, regionActivityAt, regionWays } from '../../src/npc/regionDay';
import { noBuildAt } from '../../src/structures/placement';
import { overlaps } from '../../src/world/colliders';
import { sceneryCleared } from '../../src/world/clearings';
import { FACILITY_SITES, WORKSHOP_IDS } from '../../src/world/layout';
import { World } from '../../src/world/World';

const T0 = 1_700_000_000_000;
const IDS = Object.keys(REGION_DAYS);
const BODY = 0.35;

function builtWorld(): World {
  const world = new World(new AssetCache(), 1);
  for (const id of WORKSHOP_IDS) world.facilities.setBuilt(id, true);
  world.update(0, 1 / 30);
  return world;
}

describe('region villagers’ days (v1.9)', () => {
  it('tend the field morning and afternoon, work at the workshop around lunch, rest at home', () => {
    const at = (h: number) => regionActivityAt(h);
    expect([3, 6.5, 8.9, 9, 11.9, 12.5, 13, 15.9, 16, 17.9, 18, 23].map(at)).toEqual(['rest', 'tend', 'tend', 'craft', 'craft', 'rest', 'tend', 'tend', 'craft', 'craft', 'rest', 'rest']);
  });

  it('belong to Pak Made, Pak Wayan and Ci Mei, each at their own region’s workshop, which they can open', () => {
    expect(IDS.sort()).toEqual(['ci-mei', 'pak-made', 'pak-wayan']);
    for (const id of IDS) {
      const d = REGION_DAYS[id]!;
      const npc = getNpc(id)!;
      expect(FACILITY_SITES[d.workshop].region, id).toBe(npc.region);
      expect(npc.opens, id).toBe(d.workshop);
      expect(d.spots.rest).toMatchObject({ x: npc.home.x, z: npc.home.z });
      for (const s of Object.values(d.spots)) expect(regionAt(s.x, s.z), id).toBe(npc.region);
    }
  });

  it('walk only along ways clear of everything solid, of the plots, and of anything built or grown there', () => {
    const world = builtWorld();
    const solid = world.npcColliders;
    const plots = plotLayout();
    for (const id of IDS) {
      for (const w of regionWays(id)) {
        const len = Math.hypot(w.bx - w.ax, w.bz - w.az);
        for (let i = 0; i <= Math.ceil(len / 0.1); i++) {
          const f = Math.min(1, (i * 0.1) / len);
          const p = { x: w.ax + (w.bx - w.ax) * f, z: w.az + (w.bz - w.az) * f };
          const tag = `${id} at ${p.x.toFixed(1)},${p.z.toFixed(1)}`;
          for (const c of solid) expect(overlaps(p, BODY + 0.05, c), `${tag} hits ${JSON.stringify(c)}`).toBe(false);
          // Not across anyone's plots (a plot is 2 × 2 m; tree plots get room for the tree).
          for (const s of plots) {
            const half = s.type === 'orchard' ? 1.6 : 1.0;
            expect(Math.abs(p.x - s.x) < half + BODY && Math.abs(p.z - s.z) < half + BODY, `${tag} on ${s.id}`).toBe(false);
          }
          expect(noBuildAt(p.x, p.z), `${tag} buildable`).toBe(true);
          expect(sceneryCleared(p.x, p.z, true), `${tag} trees`).toBe(true);
        }
      }
    }
  });

  it('get where their day has them, walking, with the farmer watching nearby', () => {
    const world = builtWorld();
    type A = { body: { position: { x: number; z: number } } };
    const actors = (world.npcs as unknown as { actors: Map<string, A> }).actors;
    for (const id of IDS) {
      const d = REGION_DAYS[id]!;
      // The farmer stands a little way off, where he sees them but they don't stop for him.
      const player = { x: d.spots.tend.x + 6, z: d.spots.tend.z + 6 };
      let now = 3 * DAY_MS + (5.9 / 24) * DAY_MS;
      const a = actors.get(`npc:${id}`)!;
      let maxStep = 0;
      let last = { ...a.body.position };
      const checks: Array<[number, 'rest' | 'tend' | 'craft']> = [[8.5, 'tend'], [11.5, 'craft'], [12.8, 'rest'], [15.5, 'tend'], [17.5, 'craft'], [20, 'rest']];
      for (const [hour, act] of checks) {
        const end = 3 * DAY_MS + (hour / 24) * DAY_MS;
        while (now < end) {
          world.npcs.update(1 / 30, { now, player, colliders: world.npcColliders, bounds: world.bounds, raining: false, visible: () => true });
          now += 1000 / 30;
          const p = a.body.position;
          maxStep = Math.max(maxStep, Math.hypot(p.x - last.x, p.z - last.z));
          last = { x: p.x, z: p.z };
        }
        const s = d.spots[act];
        expect(Math.hypot(a.body.position.x - s.x, a.body.position.z - s.z), `${id} at ${hour}h (${act})`).toBeLessThan(0.3);
        expect(world.npcs.activityKind(`npc:${id}`)).toBe(act);
      }
      // Seen, they walk: never a jump.
      expect(maxStep, id).toBeLessThan(0.1);
    }
  }, 180_000);

  it('talk about their work, and ask for their workshop until it is built', () => {
    const base = { hour: 10, raining: false, season: 'dry' as const, readyCrops: 0, readyRice: 0, barnFill: 0, millWorking: false, kitchenBuilt: false, workers: 0, sayings: [], now: 0 };
    const unbuilt = greetingLines({ ...base, npcId: 'pak-made', activity: 'craft', workshopBuilt: false });
    expect(unbuilt.slice(0, 2).some((l) => l.includes('tea house'))).toBe(true);
    const built = greetingLines({ ...base, npcId: 'pak-made', activity: 'craft', workshopBuilt: true });
    expect(built[1]).toContain('The tea house works well');
    const s = { ...createNewGameState(T0), regions: ['tropical-lowland', 'highland-plantation'] as never, coins: 1000 };
    const before = npcView(s, 'pak-made', T0);
    expect(before.kind === 'npc' && before.opens === 'tea-house' && before.opensLabel).toBe('See where the tea house can be built');
    const after = buildFacility(s, 'tea-house');
    const view = after.ok ? npcView(after.state, 'pak-made', T0) : null;
    expect(view?.kind === 'npc' && view.opensLabel).toBe('Use the tea house');
  });
});
