import { describe, expect, it } from 'vitest';
import { getCrop } from '../../src/config/crops';
import { SAWAH_CENTRE, plotLayout, slotFor } from '../../src/config/gameConfig';
import { getItem } from '../../src/config/items';
import { getRecipe } from '../../src/config/production';
import { createNewGameState, type GameState, type PlacedStructure } from '../../src/game/state';
import { DUCK_RICE_BONUS, harvestPlot, isWatered, plantPlot, recommendAction, tillPlot, type Plot } from '../../src/farming/farming';
import { countItem, createContainer } from '../../src/inventory/inventory';
import { duckCount, keepsDucks } from '../../src/livestock/animals';
import { validatePlacement } from '../../src/structures/placement';
import { POND, POND_BEFORE_V14, SAWAH, insideSawah, isReserved, isReservedForScenery } from '../../src/world/layout';

const T0 = 1_700_000_000_000;
const MIN = 60_000;
const rice = getCrop('rice')!;
const paddy = (state: Plot['state'] = { kind: 'wild' }): Plot => ({ id: 'paddy-0', state });
const field = (state: Plot['state'] = { kind: 'tilled' }): Plot => ({ id: 'plot-0-0', state });
const ctx = (backpack = createContainer(12, [{ itemId: 'seed-rice', quantity: 4 }])) => ({ now: T0, backpack, selectedSeedCropId: 'rice', canWater: 10 });

describe('rice and the paddies (v1.4)', () => {
  it('six paddies in two terraces, after every other plot so saves keep their order', () => {
    const layout = plotLayout();
    const paddies = layout.filter((s) => s.type === 'paddy');
    expect(paddies.map((s) => s.id)).toEqual(['paddy-0', 'paddy-1', 'paddy-2', 'paddy-3', 'paddy-4', 'paddy-5']);
    expect(layout.slice(-6)).toEqual(paddies);
    for (const s of paddies) {
      expect(s.region).toBe('tropical-lowland');
      expect(insideSawah(s.x, s.z)).toBe(true);
    }
    expect(Math.hypot(paddies[0]!.x - SAWAH_CENTRE.x, paddies[0]!.z - SAWAH_CENTRE.z)).toBeLessThan(4);
  });

  it('rice is planted out as seedlings, harvested as gabah, and milled to beras like a real mill', () => {
    expect(rice.plotType).toBe('paddy');
    expect(getItem('seed-rice')!.name).toBe('Rice seedlings');
    expect(getItem('rice')!.name).toBe('Unhulled rice');
    expect(getItem('rice-grain')!.name).toBe('Milled rice');
    const milling = getRecipe('rice-grain')!;
    expect(milling.buildingId).toBe('corn-mill');
    expect(milling.inputs).toEqual([{ itemId: 'rice', quantity: 5 }]);
    expect(milling.output).toEqual({ itemId: 'rice-grain', quantity: 3 });
    // About 60% of gabah comes out as beras, and beras sells for about twice gabah's price,
    // so milling adds value, as it does at a real market.
    expect(milling.output.quantity / milling.inputs[0]!.quantity).toBeCloseTo(0.6, 5);
    const ratio = getItem('rice-grain')!.sellPrice / getItem('rice')!.sellPrice;
    expect(ratio).toBeGreaterThan(1.8);
    expect(ratio).toBeLessThan(2.4);
    expect(milling.output.quantity * getItem('rice-grain')!.sellPrice).toBeGreaterThan(milling.inputs[0]!.quantity * getItem('rice')!.sellPrice);
  });

  it('rice grows only in a paddy, and nothing else does', () => {
    expect(plantPlot(paddy({ kind: 'tilled' }), ctx().backpack, 'rice', T0).ok).toBe(true);
    const fieldRice = plantPlot(field(), ctx().backpack, 'rice', T0);
    expect(fieldRice.ok === false && fieldRice.error).toBe('wrong-plot');
    const paddyCorn = plantPlot(paddy({ kind: 'tilled' }), createContainer(12, [{ itemId: 'seed-corn', quantity: 4 }]), 'corn', T0);
    expect(paddyCorn.ok === false && paddyCorn.error).toBe('wrong-plot');
  });

  it('a paddy is ploughed, and says so; without seedlings it says where to get them', () => {
    expect(recommendAction(paddy(), ctx()).label).toBe('Plough the paddy');
    expect(recommendAction(field({ kind: 'wild' }), ctx()).label).toBe('Till soil');
    const none = recommendAction(paddy({ kind: 'tilled' }), ctx(createContainer(12)));
    expect(none.enabled).toBe(false);
    expect(none.reason).toMatch(/rice paddy/);
    expect(recommendAction(paddy({ kind: 'tilled' }), ctx()).label).toBe('Plant rice');
  });

  it('irrigation keeps a planted paddy watered, so rice gets the watering bonus', () => {
    const tilled = tillPlot(paddy(), ctx().backpack);
    expect(tilled.ok).toBe(true);
    if (!tilled.ok) return;
    const planted = plantPlot(tilled.plot, ctx().backpack, 'rice', T0);
    if (!planted.ok) throw new Error('not planted');
    expect(isWatered(planted.plot, T0 + MIN)).toBe(true);
    const ready = T0 + rice.growthDurationSec * 1000;
    const crop = harvestPlot(planted.plot, createContainer(12), ready);
    expect(crop.ok && crop.harvest?.produceQuantity).toBe(rice.baseYield + rice.care.wateredYieldBonus);
  });

  it('ducks in the paddies add one gabah to every rice harvest (and nothing to other crops)', () => {
    const planted = paddy({ kind: 'planted', cropId: 'rice', plantedAt: T0, wateredAt: null, fertilized: false });
    const ready = T0 + rice.growthDurationSec * 1000;
    const without = harvestPlot(planted, createContainer(12), ready);
    const withDucks = harvestPlot(planted, createContainer(12), ready, { ducks: true });
    expect(without.ok && withDucks.ok).toBe(true);
    if (!without.ok || !withDucks.ok) return;
    expect(countItem(withDucks.backpack, 'rice') - countItem(without.backpack, 'rice')).toBe(DUCK_RICE_BONUS);
    const corn = field({ kind: 'planted', cropId: 'corn', plantedAt: T0, wateredAt: null, fertilized: false });
    const cornReady = T0 + getCrop('corn')!.growthDurationSec * 1000;
    const a = harvestPlot(corn, createContainer(12), cornReady);
    const b = harvestPlot(corn, createContainer(12), cornReady, { ducks: true });
    expect(a.ok && b.ok && countItem(a.backpack, 'corn') === countItem(b.backpack, 'corn')).toBe(true);
  });

  it('counts the ducks in every duck pen', () => {
    const base = createNewGameState(T0);
    expect(keepsDucks(base)).toBe(false);
    const pen = (id: string, kind: string, n: number): PlacedStructure =>
      ({ id, kind, gx: 0, gz: 0, rot: 0, house: { level: 1, animals: Array.from({ length: n }, () => ({ fedAt: null })), storage: createContainer(6) } }) as PlacedStructure;
    const s: GameState = { ...base, structures: [pen('a', 'duck-pen', 2), pen('b', 'chicken-coop', 3), pen('c', 'duck-pen', 1)] };
    expect(duckCount(s)).toBe(3);
    expect(keepsDucks(s)).toBe(true);
  });

  it('nothing can be built on the paddies, and the new no-build ground lies inside the old pond’s', () => {
    const s = createNewGameState(T0);
    const check = validatePlacement(s, 'flower-bed', Math.round(SAWAH_CENTRE.x), Math.round(SAWAH_CENTRE.z), 0);
    expect(check.ok).toBe(false);
    // Corners of the terraces, the embung's blocked circle: all within 8 m of the old pond.
    const old = { x: POND_BEFORE_V14.x, z: POND_BEFORE_V14.z, r: POND_BEFORE_V14.radius + 1.5 };
    for (const [x, z] of [[SAWAH.minX, SAWAH.minZ], [SAWAH.maxX, SAWAH.minZ], [SAWAH.minX, SAWAH.maxZ], [SAWAH.maxX, SAWAH.maxZ]] as const) {
      expect(Math.hypot(x - old.x, z - old.z), `${x}, ${z}`).toBeLessThan(old.r);
    }
    expect(Math.hypot(POND.x - old.x, POND.z - old.z) + POND.radius + 0.5).toBeLessThan(old.r);
    for (const p of plotLayout().filter((p) => p.type === 'paddy')) expect(Math.hypot(p.x - old.x, p.z - old.z) + 2).toBeLessThan(old.r);
  });

  it('scenery sees the ground as it did before the paddies, so it grows where it always did', () => {
    // Ground right beside a paddy but outside the old pond's reach: reserved now for building
    // checks (plots keep 2.6 m), but not for scenery, which never knew the paddies.
    const p = slotFor('paddy-5')!;
    expect(isReserved(p.x + 2.4, p.z - 0.7)).toBe(true);
    expect(isReservedForScenery(p.x + 2.4, p.z - 0.7)).toBe(false);
  });
});
