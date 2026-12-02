import { describe, expect, it } from 'vitest';
import { CROPS } from '../../src/config/crops';
import { DISCOVERIES, FORAGE_SPOTS } from '../../src/config/exploration';
import { plotLayout, slotFor } from '../../src/config/gameConfig';
import { xpForLevel } from '../../src/config/progression';
import { REGION_AREAS, regionAt } from '../../src/config/worldMap';
import { discover, forage, forageReadyIn } from '../../src/exploration/exploration';
import { cropFitsPlot, plantPlot, recommendAction } from '../../src/farming/farming';
import { createNewGameState, type GameState } from '../../src/game/state';
import { applyDeltas, countItem, createContainer } from '../../src/inventory/inventory';
import { shopItems } from '../../src/economy/market';
import { orderableItems } from '../../src/economy/orders';
import { unlockRegion, unlockStatus } from '../../src/regions/regions';
import { validateGameState } from '../../src/persistence/schema';
import { constrainToWorld } from '../../src/world/walkable';

const T0 = 1_700_000_000_000;

function ok(r: { ok: true; state: GameState } | { ok: false; message: string }): GameState {
  if (!r.ok) throw new Error(r.message);
  const v = validateGameState(r.state);
  if (!v.ok) throw new Error(v.errors.join('; '));
  return r.state;
}

describe('regions', () => {
  it('unlock only with the required level and coins, once', () => {
    const s = { ...createNewGameState(T0), coins: 10_000 };
    expect(unlockStatus(s, 'highland-plantation')).toMatchObject({ unlocked: false, levelMet: false });
    expect(unlockRegion(s, 'highland-plantation').ok).toBe(false);
    const leveled = { ...s, xp: xpForLevel(5), levelRewardsClaimed: 5 };
    const opened = ok(unlockRegion(leveled, 'highland-plantation'));
    expect(opened.regions).toContain('highland-plantation');
    expect(opened.coins).toBe(10_000 - 500);
    expect(unlockRegion(opened, 'highland-plantation').ok).toBe(false);
    expect(unlockRegion({ ...leveled, coins: 499 }, 'highland-plantation').ok).toBe(false);
  });

  it('opening a region adds its seeds to the shop and its crops to orders', () => {
    const s = { ...createNewGameState(T0), coins: 10_000, xp: xpForLevel(6), levelRewardsClaimed: 6 };
    expect(shopItems(s).map((x) => x.itemId)).not.toContain('seed-tea');
    const opened = ok(unlockRegion(s, 'highland-plantation'));
    expect(shopItems(opened).map((x) => x.itemId)).toEqual(expect.arrayContaining(['seed-tea', 'seed-strawberry', 'seed-coffee']));
    expect(orderableItems(opened)).toContain('tea');
    expect(orderableItems(opened)).not.toContain('gayo-coffee');
  });

  it('never sells or orders rare varieties', () => {
    const s = { ...createNewGameState(T0), xp: xpForLevel(20), levelRewardsClaimed: 20, regions: REGION_AREAS.map((r) => r.id) };
    const rare = CROPS.filter((c) => c.rare).map((c) => c.seed.itemId);
    for (const id of shopItems(s).map((x) => x.itemId)) expect(rare).not.toContain(id);
    for (const id of orderableItems(s)) expect(CROPS.find((c) => c.id === id)?.rare ?? false).toBe(false);
  });

  it('every region has plots for each of its crop types', () => {
    for (const c of CROPS) {
      for (const r of c.regions) expect(plotLayout().some((s) => s.region === r && s.type === c.plotType), `${c.id} in ${r}`).toBe(true);
    }
  });

  it('places every plot, discovery and forage spot on walkable ground in its region', () => {
    for (const s of plotLayout()) {
      expect(regionAt(s.x, s.z), s.id).toBe(s.region);
      expect(constrainToWorld({ x: s.x, z: s.z })).toEqual({ x: s.x, z: s.z });
    }
    for (const d of [...DISCOVERIES, ...FORAGE_SPOTS]) {
      expect(regionAt(d.x, d.z), d.id).toBe(d.region);
      const p = constrainToWorld({ x: d.x, z: d.z });
      expect(Math.hypot(p.x - d.x, p.z - d.z), d.id).toBeLessThan(2.5);
    }
  });

  it('keeps the player on walkable ground', () => {
    expect(constrainToWorld({ x: 0, z: 0 })).toEqual({ x: 0, z: 0 });
    // A step just past the lowland edge is pulled back to the edge.
    const p = constrainToWorld({ x: 38, z: 37 });
    expect(Math.hypot(p.x, p.z)).toBeCloseTo(52, 3);
    // Far outside, the nearest walkable ground wins (here the Fruit Orchard).
    const far = constrainToWorld({ x: 80, z: 80 });
    expect(regionAt(far.x, far.z)).toBe('fruit-orchard');
    expect(constrainToWorld({ x: 0, z: -70 })).toEqual({ x: 0, z: -70 });
  });
});

describe('plots by region and type', () => {
  it('trees need tree slots and crops need their region', () => {
    const banana = CROPS.find((c) => c.id === 'banana')!;
    const tea = CROPS.find((c) => c.id === 'tea')!;
    expect(cropFitsPlot(banana, 'lowland-tree-0')).toBe(true);
    expect(cropFitsPlot(banana, 'plot-0-0')).toBe(false);
    expect(cropFitsPlot(tea, 'highland-0')).toBe(true);
    expect(cropFitsPlot(tea, 'plot-0-0')).toBe(false);
    expect(slotFor('orchard-tree-0')?.type).toBe('orchard');
  });

  it('plants saplings in tree slots and explains when the seed doesn’t fit', () => {
    const r = applyDeltas(createContainer(12), [{ itemId: 'seed-banana', delta: 1 }, { itemId: 'seed-corn', delta: 1 }]);
    if (!r.ok) throw new Error(r.error);
    const treeSlot = { id: 'lowland-tree-0', state: { kind: 'tilled' as const } };
    expect(plantPlot(treeSlot, r.container, 'corn', T0)).toEqual({ ok: false, error: 'wrong-plot' });
    expect(plantPlot(treeSlot, r.container, 'banana', T0).ok).toBe(true);
    const plan = recommendAction(treeSlot, { now: T0, backpack: r.container, selectedSeedCropId: 'corn', canWater: 10 });
    expect(plan).toMatchObject({ action: 'plant', label: 'Plant banana', enabled: true });
    const none = applyDeltas(createContainer(12), [{ itemId: 'seed-corn', delta: 3 }]);
    if (!none.ok) throw new Error(none.error);
    expect(recommendAction(treeSlot, { now: T0, backpack: none.container, selectedSeedCropId: 'corn', canWater: 10 })).toMatchObject({ enabled: false });
  });
});

describe('exploration', () => {
  it('pays each discovery once, including rare seeds', () => {
    const s = createNewGameState(T0);
    const found = ok(discover(s, 'old-shrine'));
    expect(countItem(found.backpack, 'seed-honey-pineapple')).toBe(4);
    expect(found.exploration.discovered).toEqual(['old-shrine']);
    expect(discover(found, 'old-shrine').ok).toBe(false);
    expect(discover(s, 'tea-waterfall').ok).toBe(false);
  });

  it('lets forage patches regrow on a timer', () => {
    const s = createNewGameState(T0);
    const picked = ok(forage(s, 'wild-chili', T0));
    expect(countItem(picked.backpack, 'chili')).toBe(3);
    expect(forage(picked, 'wild-chili', T0 + 1000).ok).toBe(false);
    const spot = FORAGE_SPOTS.find((f) => f.id === 'wild-chili')!;
    expect(forageReadyIn(picked, 'wild-chili', T0 + 1000)).toBe(spot.regrowMs - 1000);
    expect(forage(picked, 'wild-chili', T0 + spot.regrowMs).ok).toBe(true);
  });
});
