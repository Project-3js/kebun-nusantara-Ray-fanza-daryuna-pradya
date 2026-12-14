import { CROPS, harvestXp, getCrop } from '../config/crops';
import { REGIONS } from '../config/regions';
import { MAX_LEVEL, XP, levelRewardCoins, workerSlots, xpForLevel } from '../config/progression';
import type { GameState } from '../game/state';
import { t } from '../i18n/i18n';

/** Levels are derived from total XP, so they can never disagree with it. */
export function levelForXp(xp: number): number {
  let level = 1;
  while (level < MAX_LEVEL && xp >= xpForLevel(level + 1)) level++;
  return level;
}

export function playerLevel(state: GameState): number {
  return levelForXp(state.xp);
}

export function levelProgress(xp: number): { level: number; into: number; needed: number; ratio: number; max: boolean } {
  const level = levelForXp(xp);
  if (level >= MAX_LEVEL) return { level, into: 0, needed: 0, ratio: 1, max: true };
  const base = xpForLevel(level);
  const needed = xpForLevel(level + 1) - base;
  return { level, into: xp - base, needed, ratio: (xp - base) / needed, max: false };
}

/**
 * Adds XP and pays each newly reached level’s reward exactly once. `levelRewardsClaimed`
 * records the last level paid, so replaying this can never pay twice.
 */
export function addXp(state: GameState, amount: number): { state: GameState; levelUps: number[] } {
  const gained = Math.max(0, Math.floor(amount));
  const xp = state.xp + gained;
  const level = levelForXp(xp);
  let claimed = state.levelRewardsClaimed;
  let coins = state.coins;
  const levelUps: number[] = [];
  while (claimed < level) {
    claimed += 1;
    coins += levelRewardCoins(claimed);
    levelUps.push(claimed);
  }
  if (gained === 0 && levelUps.length === 0) return { state, levelUps };
  return { state: { ...state, xp, coins, levelRewardsClaimed: claimed }, levelUps };
}

/** What a level unlocks, shown in the level-up message and the journal. */
export function unlocksAtLevel(level: number): string[] {
  const out: string[] = [];
  const crops = CROPS.filter((c) => !c.rare && c.unlockLevel === level).map((c) => (c.plotType === 'orchard' ? t('{crop} saplings', { crop: t(c.displayName) }) : t('{crop} seeds', { crop: t(c.displayName) })));
  if (crops.length) out.push(...crops);
  for (const r of REGIONS) if (!r.startUnlocked && r.unlock.level === level) out.push(t('the {region} gate', { region: t(r.name) }));
  if (workerSlots(level) > workerSlots(level - 1)) out.push(workerSlots(level - 1) === 0 ? t('hiring workers') : t('another worker'));
  return out;
}

export function nextUnlock(level: number): { level: number; items: string[] } | null {
  for (let l = level + 1; l <= MAX_LEVEL; l++) {
    const items = unlocksAtLevel(l);
    if (items.length) return { level: l, items };
  }
  return null;
}

export { XP, harvestXp, getCrop };
