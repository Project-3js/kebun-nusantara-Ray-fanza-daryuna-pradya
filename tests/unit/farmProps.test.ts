import { describe, expect, it } from 'vitest';
import { COMPOST_RECIPE, SEED_CRATE } from '../../src/config/gameConfig';
import { FERTILIZER_ITEM_ID } from '../../src/config/items';
import { claimSeedCrate, compostCandidate, makeCompost, seedCrateAvailable, totalSeeds } from '../../src/farming/farmProps';
import { applyDeltas, countItem, createContainer, type Container } from '../../src/inventory/inventory';

function bag(items: Record<string, number>, capacity = 12): Container {
  const r = applyDeltas(createContainer(capacity), Object.entries(items).map(([itemId, delta]) => ({ itemId, delta })));
  if (!r.ok) throw new Error(r.error);
  return r.container;
}

describe('seed crate (softlock prevention)', () => {
  it('gives free seeds when the player is nearly out', () => {
    const empty = bag({});
    expect(seedCrateAvailable(empty)).toBe(true);
    const r = claimSeedCrate(empty);
    if (!r.ok) throw new Error(r.message);
    expect(countItem(r.backpack, 'seed-corn')).toBe(SEED_CRATE.grantQuantity);
  });

  it('cannot be farmed for unlimited seeds', () => {
    const plenty = bag({ 'seed-chili': SEED_CRATE.availableBelow });
    expect(totalSeeds(plenty)).toBe(SEED_CRATE.availableBelow);
    expect(seedCrateAvailable(plenty)).toBe(false);
    expect(claimSeedCrate(plenty).ok).toBe(false);
  });

  it('fails safely when the backpack has no room', () => {
    const full = bag({ corn: 50 }, 1);
    expect(claimSeedCrate(full).ok).toBe(false);
    expect(full.stacks).toEqual([{ itemId: 'corn', quantity: 50 }]);
  });
});

describe('compost bin', () => {
  it('turns produce of the most plentiful crop into compost', () => {
    const b = bag({ corn: 5, chili: 9 });
    expect(compostCandidate(b)?.itemId).toBe('chili');
    const r = makeCompost(b);
    if (!r.ok) throw new Error(r.message);
    expect(countItem(r.backpack, 'chili')).toBe(9 - COMPOST_RECIPE.produceRequired);
    expect(countItem(r.backpack, FERTILIZER_ITEM_ID)).toBe(COMPOST_RECIPE.fertilizerOutput);
  });

  it('needs enough of a single crop and ignores seeds', () => {
    const b = bag({ corn: 3, chili: 3, 'seed-corn': 20 });
    expect(compostCandidate(b)).toBeNull();
    expect(makeCompost(b).ok).toBe(false);
  });
});
