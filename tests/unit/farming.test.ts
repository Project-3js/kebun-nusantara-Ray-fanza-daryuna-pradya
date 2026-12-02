import { describe, expect, it } from 'vitest';
import { getCrop } from '../../src/config/crops';
import { FERTILIZER_ITEM_ID } from '../../src/config/items';
import {
  fertilizePlot,
  harvestPlot,
  isReady,
  performAction,
  plantPlot,
  recommendAction,
  resolveAction,
  tillPlot,
  waterPlot,
  type Plot,
} from '../../src/farming/farming';
import { applyDeltas, countItem, createContainer, type Container } from '../../src/inventory/inventory';

const T0 = 1_700_000_000_000;
const corn = getCrop('corn')!;
const READY = T0 + corn.growthDurationSec * 1000;

function bag(items: Record<string, number>, capacity = 12): Container {
  const r = applyDeltas(createContainer(capacity), Object.entries(items).map(([itemId, delta]) => ({ itemId, delta })));
  if (!r.ok) throw new Error(r.error);
  return r.container;
}

const wild: Plot = { id: 'p', state: { kind: 'wild' } };
const tilled: Plot = { id: 'p', state: { kind: 'tilled' } };
const planted = (over: Partial<{ wateredAt: number | null; fertilized: boolean }> = {}): Plot => ({
  id: 'p',
  state: { kind: 'planted', cropId: 'corn', plantedAt: T0, wateredAt: over.wateredAt ?? null, fertilized: over.fertilized ?? false },
});

describe('plot actions', () => {
  it('tills only wild ground', () => {
    const r = tillPlot(wild, bag({}));
    expect(r.ok && r.plot.state.kind).toBe('tilled');
    expect(tillPlot(tilled, bag({}))).toEqual({ ok: false, error: 'invalid-state' });
  });

  it('plants by spending exactly one seed', () => {
    const b = bag({ 'seed-corn': 2 });
    const r = plantPlot(tilled, b, 'corn', T0);
    if (!r.ok) throw new Error(r.error);
    expect(r.plot.state).toEqual({ kind: 'planted', cropId: 'corn', plantedAt: T0, wateredAt: null, fertilized: false });
    expect(countItem(r.backpack, 'seed-corn')).toBe(1);
    expect(countItem(b, 'seed-corn')).toBe(2);
  });

  it('refuses to plant without seeds, on wild ground, or orchard crops in a field', () => {
    expect(plantPlot(tilled, bag({}), 'corn', T0)).toEqual({ ok: false, error: 'no-seeds' });
    expect(plantPlot(wild, bag({ 'seed-corn': 1 }), 'corn', T0)).toEqual({ ok: false, error: 'invalid-state' });
    expect(plantPlot(tilled, bag({ 'seed-durian': 1 }), 'durian', T0)).toEqual({ ok: false, error: 'wrong-plot' });
    expect(plantPlot(tilled, bag({ 'seed-banana': 1 }), 'nonexistent', T0)).toEqual({ ok: false, error: 'unknown-crop' });
  });

  it('waters once per crop; repeated watering never stacks', () => {
    const r = waterPlot(planted(), bag({}), T0 + 1000);
    if (!r.ok) throw new Error(r.error);
    expect(r.plot.state.kind === 'planted' && r.plot.state.wateredAt).toBe(T0 + 1000);
    expect(waterPlot(r.plot, bag({}), T0 + 2000)).toEqual({ ok: false, error: 'already-watered' });
  });

  it('does not water or fertilize a crop that is already ready', () => {
    expect(waterPlot(planted(), bag({}), READY)).toEqual({ ok: false, error: 'crop-ready' });
    expect(fertilizePlot(planted(), bag({ [FERTILIZER_ITEM_ID]: 1 }), READY)).toEqual({ ok: false, error: 'crop-ready' });
  });

  it('fertilizes by spending one compost, once', () => {
    const r = fertilizePlot(planted(), bag({ [FERTILIZER_ITEM_ID]: 2 }), T0);
    if (!r.ok) throw new Error(r.error);
    expect(countItem(r.backpack, FERTILIZER_ITEM_ID)).toBe(1);
    expect(fertilizePlot(r.plot, r.backpack, T0)).toEqual({ ok: false, error: 'already-fertilized' });
    expect(fertilizePlot(planted(), bag({}), T0)).toEqual({ ok: false, error: 'no-fertilizer' });
  });

  it('harvests only when ready and returns produce plus seeds', () => {
    expect(harvestPlot(planted(), bag({}), READY - 1)).toEqual({ ok: false, error: 'not-ready' });
    const r = harvestPlot(planted({ wateredAt: T0, fertilized: true }), bag({}), READY);
    if (!r.ok) throw new Error(r.error);
    expect(r.plot.state).toEqual({ kind: 'tilled' });
    expect(countItem(r.backpack, 'corn')).toBe(corn.baseYield + 2);
    expect(countItem(r.backpack, 'seed-corn')).toBe(corn.seedReturn);
    expect(r.harvest?.quality).toBe('premium');
  });

  it('keeps the crop in the ground when the backpack is full (nothing is lost)', () => {
    const full = bag({ chili: 50, tomato: 50 }, 2);
    const plot = planted();
    const r = harvestPlot(plot, full, READY);
    expect(r).toEqual({ ok: false, error: 'backpack-full' });
    expect(isReady(plot, READY)).toBe(true);
    expect(full.stacks).toEqual([{ itemId: 'chili', quantity: 50 }, { itemId: 'tomato', quantity: 50 }]);
  });

  it('never mutates its inputs', () => {
    const plot = planted();
    const b = bag({ [FERTILIZER_ITEM_ID]: 1 });
    const before = structuredClone({ plot, b });
    fertilizePlot(plot, b, T0);
    waterPlot(plot, b, T0);
    harvestPlot(plot, b, READY);
    expect({ plot, b }).toEqual(before);
  });
});

describe('hybrid tool system', () => {
  const ctx = (backpack: Container, now = T0, canWater = 10) => ({ now, backpack, selectedSeedCropId: 'corn', canWater });

  it('recommends the next sensible step for each plot state', () => {
    const b = bag({ 'seed-corn': 1, [FERTILIZER_ITEM_ID]: 1 });
    expect(recommendAction(wild, ctx(b))).toMatchObject({ action: 'till', tool: 'hoe', enabled: true });
    expect(recommendAction(tilled, ctx(b))).toMatchObject({ action: 'plant', tool: 'seeds', label: 'Plant corn' });
    expect(recommendAction(planted(), ctx(b))).toMatchObject({ action: 'water', tool: 'can' });
    expect(recommendAction(planted({ wateredAt: T0 }), ctx(b))).toMatchObject({ action: 'fertilize', tool: 'fertilizer' });
    expect(recommendAction(planted({ wateredAt: T0, fertilized: true }), ctx(b))).toMatchObject({ action: null, label: 'Growing' });
    expect(recommendAction(planted(), ctx(b, READY))).toMatchObject({ action: 'harvest', label: 'Harvest corn' });
  });

  it('explains why planting is unavailable when out of seeds', () => {
    const plan = recommendAction(tilled, ctx(bag({})));
    expect(plan.enabled).toBe(false);
    expect(plan.reason).toMatch(/seed crate/);
  });

  it('uses a manually chosen tool when it fits the plot', () => {
    const b = bag({ [FERTILIZER_ITEM_ID]: 1 });
    expect(resolveAction(planted(), 'fertilizer', ctx(b))).toMatchObject({ action: 'fertilize' });
  });

  it('falls back to the recommended action when the chosen tool does not fit', () => {
    expect(resolveAction(wild, 'can', ctx(bag({})))).toMatchObject({ action: 'till', tool: 'hoe' });
    expect(resolveAction(planted(), 'hoe', ctx(bag({}), READY))).toMatchObject({ action: 'harvest' });
  });

  it('plants the selected seed, or the first seed held if the selection ran out', () => {
    const b = bag({ 'seed-chili': 1 });
    const r = performAction('plant', tilled, { now: T0, backpack: b, selectedSeedCropId: 'corn', canWater: 10 });
    expect(r.ok && r.plot.state.kind === 'planted' && r.plot.state.cropId).toBe('chili');
  });
});
