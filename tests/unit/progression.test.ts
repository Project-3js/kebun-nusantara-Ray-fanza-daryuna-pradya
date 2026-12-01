import { describe, expect, it } from 'vitest';
import { CROPS } from '../../src/config/crops';
import { MAX_LEVEL, levelRewardCoins, workerSlots, xpForLevel } from '../../src/config/progression';
import { REGIONS } from '../../src/config/regions';
import { createNewGameState } from '../../src/game/state';
import { applyEvents, xpForEvent } from '../../src/progression/events';
import { addXp, levelForXp, levelProgress, nextUnlock, unlocksAtLevel } from '../../src/progression/progression';
import { validateGameState } from '../../src/persistence/schema';

const T0 = 1_700_000_000_000;

describe('levels and XP', () => {
  it('has a strictly increasing XP curve', () => {
    for (let l = 2; l <= MAX_LEVEL; l++) expect(xpForLevel(l) - xpForLevel(l - 1)).toBeGreaterThan(xpForLevel(l - 1) - xpForLevel(Math.max(1, l - 2)) - 1);
    expect(xpForLevel(1)).toBe(0);
    expect(xpForLevel(2)).toBe(50);
    expect(xpForLevel(5)).toBe(500);
  });

  it('derives level from XP and caps at the maximum', () => {
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(49)).toBe(1);
    expect(levelForXp(50)).toBe(2);
    expect(levelForXp(1e9)).toBe(MAX_LEVEL);
    expect(levelProgress(60)).toMatchObject({ level: 2, into: 10, needed: xpForLevel(3) - 50 });
  });

  it('pays each level’s coins exactly once, even across several levels at once', () => {
    const s = createNewGameState(T0);
    const up = addXp(s, xpForLevel(4));
    expect(up.levelUps).toEqual([2, 3, 4]);
    expect(up.state.coins).toBe(s.coins + levelRewardCoins(2) + levelRewardCoins(3) + levelRewardCoins(4));
    const again = addXp(up.state, 0);
    expect(again.levelUps).toEqual([]);
    expect(again.state).toBe(up.state);
    expect(validateGameState(up.state).ok).toBe(true);
  });

  it('settles unpaid rewards when called with zero XP (after a migration)', () => {
    const s = { ...createNewGameState(T0), xp: xpForLevel(3), levelRewardsClaimed: 1 };
    const settled = addXp(s, 0);
    expect(settled.levelUps).toEqual([2, 3]);
  });

  it('gives XP from many different activities, not just one', () => {
    const kinds = [
      xpForEvent({ type: 'till' }),
      xpForEvent({ type: 'harvest', cropId: 'corn', quantity: 2 }),
      xpForEvent({ type: 'sell', itemId: 'corn', quantity: 10, coins: 60 }),
      xpForEvent({ type: 'collect', itemId: 'corn-flour', quantity: 1 }),
      xpForEvent({ type: 'deliver', reward: 60 }),
      xpForEvent({ type: 'forage', spotId: 'wild-chili' }),
      xpForEvent({ type: 'unlock-region', regionId: 'highland-plantation' }),
    ];
    for (const xp of kinds) expect(xp).toBeGreaterThan(0);
    expect(xpForEvent({ type: 'harvest', cropId: 'durian', quantity: 3 })).toBeGreaterThan(xpForEvent({ type: 'harvest', cropId: 'corn', quantity: 2 }));
  });

  it('applies XP and quest progress from events in one step', () => {
    const s = createNewGameState(T0);
    const r = applyEvents(s, [{ type: 'harvest', cropId: 'corn', quantity: 2 }, { type: 'harvest', cropId: 'corn', quantity: 2 }]);
    expect(r.state.xp).toBe(4);
    expect(r.state.quests.mainProgress).toBe(2);
  });

  it('announces what each level unlocks, and every region and crop unlocks at some level', () => {
    expect(unlocksAtLevel(3)).toEqual(expect.arrayContaining(['Cassava seeds', 'Pineapple seeds', 'hiring workers']));
    expect(unlocksAtLevel(5).join(' ')).toContain('Highland Plantation');
    expect(nextUnlock(1)?.level).toBe(2);
    for (const r of REGIONS.filter((x) => !x.startUnlocked)) expect(r.unlock.level).toBeLessThanOrEqual(MAX_LEVEL);
    for (const c of CROPS) expect(c.unlockLevel).toBeLessThanOrEqual(MAX_LEVEL);
    expect(workerSlots(1)).toBe(0);
    expect(workerSlots(3)).toBe(1);
  });

  it('never unlocks a region’s crops before the region itself', () => {
    for (const c of CROPS.filter((x) => !x.rare)) {
      for (const regionId of c.regions) {
        const region = REGIONS.find((r) => r.id === regionId)!;
        expect(c.unlockLevel, c.id).toBeGreaterThanOrEqual(region.unlock.level);
      }
    }
  });
});
