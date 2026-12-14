import { describe, expect, it } from 'vitest';
import { FERTILIZER_ITEM_ID } from '../../src/config/items';
import { FARM_ERROR_MESSAGES, performAction, recommendAction, resolveAction, type Plot } from '../../src/farming/farming';
import { CAN_CAPACITY, CAN_EMPTY_MESSAGE, CAN_FULL_MESSAGE, fillCan, fullCan, isValidCan, pourWater } from '../../src/farming/wateringCan';
import { createNewGameState } from '../../src/game/state';
import { applyDeltas, createContainer, type Container } from '../../src/inventory/inventory';
import { SCHEMA_VERSION, migrate, validateGameState } from '../../src/persistence/schema';
import { DRAW_SECONDS, WellBucket } from '../../src/world/well';
import * as THREE from 'three';

const T0 = Date.UTC(2026, 3, 18, 6, 0, 0);
const planted: Plot = { id: 'plot-0-0', state: { kind: 'planted', cropId: 'corn', plantedAt: T0, wateredAt: null, fertilized: false } };

function bag(items: Record<string, number>): Container {
  const r = applyDeltas(createContainer(12), Object.entries(items).map(([itemId, delta]) => ({ itemId, delta })));
  if (!r.ok) throw new Error(r.error);
  return r.container;
}

describe('the watering can', () => {
  it('starts full in a new game', () => {
    expect(createNewGameState(T0).wateringCan).toEqual({ water: CAN_CAPACITY });
    expect(fullCan()).toEqual({ water: CAN_CAPACITY });
  });

  it('each watering uses one, and an empty can pours nothing', () => {
    let can = fullCan();
    for (let i = 0; i < CAN_CAPACITY; i++) {
      const r = pourWater(can);
      if (!r.ok) throw new Error('ran dry too early');
      can = r.can;
    }
    expect(can.water).toBe(0);
    expect(pourWater(can)).toEqual({ ok: false, message: CAN_EMPTY_MESSAGE });
  });

  it('the well fills it to the brim, and says so when it is already full', () => {
    const r = fillCan({ water: 3 });
    expect(r).toMatchObject({ ok: true, can: { water: CAN_CAPACITY }, added: CAN_CAPACITY - 3 });
    expect(fillCan({ water: 0 })).toMatchObject({ ok: true, added: CAN_CAPACITY });
    expect(fillCan(fullCan())).toEqual({ ok: false, message: CAN_FULL_MESSAGE });
  });

  it('the messages point to the well', () => {
    expect(CAN_EMPTY_MESSAGE).toMatch(/well/);
    expect(FARM_ERROR_MESSAGES['can-empty']).toBe(CAN_EMPTY_MESSAGE);
  });
});

describe('watering with an empty can', () => {
  const ctx = (canWater: number, backpack = bag({})) => ({ now: T0 + 1000, backpack, selectedSeedCropId: 'corn', canWater });

  it('offers watering, but disabled, with the way to the well', () => {
    expect(recommendAction(planted, ctx(5))).toMatchObject({ action: 'water', enabled: true });
    expect(recommendAction(planted, ctx(0))).toMatchObject({ action: 'water', enabled: false, reason: CAN_EMPTY_MESSAGE });
    expect(resolveAction(planted, 'can', ctx(0))).toMatchObject({ action: 'water', enabled: false, reason: CAN_EMPTY_MESSAGE });
  });

  it('refuses the watering itself, leaving the plot unwatered', () => {
    expect(performAction('water', planted, ctx(0))).toEqual({ ok: false, error: 'can-empty' });
    const r = performAction('water', planted, ctx(1));
    expect(r.ok && r.plot.state.kind === 'planted' && r.plot.state.wateredAt).toBe(T0 + 1000);
  });

  it('the Auto tool adds compost first while the can is empty, then asks for water again', () => {
    const withCompost = bag({ [FERTILIZER_ITEM_ID]: 1 });
    expect(recommendAction(planted, ctx(0, withCompost))).toMatchObject({ action: 'fertilize', enabled: true });
    const composted: Plot = { ...planted, state: { ...planted.state, fertilized: true } as Plot['state'] };
    expect(recommendAction(composted, ctx(0, withCompost))).toMatchObject({ action: 'water', enabled: false });
    // With water in the can the order is as before: water, then compost.
    expect(recommendAction(planted, ctx(2, withCompost))).toMatchObject({ action: 'water', enabled: true });
  });
});

describe('saving the watering can', () => {
  it('a v1.1 save (schema 6) gets a full can; nothing else changes', () => {
    const { wateringCan, ...v6 } = createNewGameState(T0);
    expect(wateringCan).toBeDefined();
    // Only the schema 6 → 7 step (later steps add v1.3's and v1.4's changes).
    const migrated = migrate(v6, 6, undefined, 7);
    expect(migrated.ok).toBe(true);
    if (!migrated.ok) return;
    expect(migrated.data).toEqual({ ...v6, wateringCan: { water: CAN_CAPACITY } });
    expect(validateGameState(migrated.data).ok).toBe(true);
    expect(SCHEMA_VERSION).toBeGreaterThanOrEqual(7);
  });

  it('keeps the water level through a save, and rejects a damaged one', () => {
    const s = { ...createNewGameState(T0), wateringCan: { water: 4 } };
    const ok = validateGameState(JSON.parse(JSON.stringify(s)));
    expect(ok.ok && ok.value.wateringCan).toEqual({ water: 4 });
    for (const bad of [undefined, null, {}, { water: -1 }, { water: CAN_CAPACITY + 1 }, { water: 2.5 }, { water: '3' }]) {
      expect(isValidCan(bad)).toBe(false);
      expect(validateGameState({ ...s, wateringCan: bad }).ok, JSON.stringify(bad)).toBe(false);
    }
  });
});

describe('the well bucket', () => {
  it('goes down into the well, fills, and comes back up', () => {
    const bucket = new WellBucket(new THREE.MeshBasicMaterial());
    expect(bucket.busy).toBe(false);
    bucket.draw();
    expect(bucket.busy).toBe(true);
    let deepest = 0;
    let sawFull = false;
    const dt = 1 / 60;
    for (let t = 0; t < DRAW_SECONDS + 0.1; t += dt) {
      bucket.update(dt);
      deepest = Math.max(deepest, bucket.depth);
      if (bucket.full) sawFull = true;
      if (!bucket.busy) break;
      // Drawing again while it is on its way changes nothing.
      const before = bucket.depth;
      bucket.draw();
      expect(bucket.depth).toBe(before);
    }
    expect(deepest).toBeCloseTo(1, 5);
    expect(sawFull).toBe(true);
    // Back at rest, and empty again (the water went into the can).
    for (let i = 0; i < 10; i++) bucket.update(dt);
    expect(bucket.busy).toBe(false);
    expect(bucket.depth).toBeCloseTo(0, 6);
    expect(bucket.full).toBe(false);
  });
});
