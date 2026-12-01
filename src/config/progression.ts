/** Levels and XP. All values are data so balancing never needs code changes. */

export const MAX_LEVEL = 20;

/** Total XP needed to reach a level: 30 for level 2, then each step needs 20 more than the last. */
export function xpForLevel(level: number): number {
  const l = Math.max(1, Math.min(MAX_LEVEL, Math.floor(level)));
  return 30 * (l - 1) + 10 * (l - 1) * (l - 2);
}

/** XP for player activities. Many sources, so no single activity has to be ground. */
export const XP = {
  till: 1,
  plant: 1,
  water: 1,
  fertilize: 1,
  compost: 2,
  store: 0,
  /** Per product collected from a building. */
  collectPerItem: 3,
  /** One XP per this many coins earned by selling. */
  sellCoinsPerXp: 20,
  /** One XP per this many coins of order reward. */
  deliverCoinsPerXp: 6,
  discovery: 25,
  forage: 3,
  regionUnlock: 40,
  build: 30,
  hire: 10,
} as const;

/** Coins granted once for reaching each level. */
export function levelRewardCoins(level: number): number {
  return 15 * level;
}

/** How many workers can be hired at a level. */
export function workerSlots(level: number): number {
  if (level >= 12) return 4;
  if (level >= 9) return 3;
  if (level >= 6) return 2;
  if (level >= 3) return 1;
  return 0;
}

export const WORKERS_UNLOCK_LEVEL = 3;
