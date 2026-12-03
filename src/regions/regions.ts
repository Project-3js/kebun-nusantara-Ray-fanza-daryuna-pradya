import type { RegionId } from '../config/crops';
import { getRegion } from '../config/regions';
import type { EconomyResult } from '../economy/ledgerState';
import { applyToState } from '../economy/ledgerState';
import type { GameState } from '../game/state';
import { playerLevel } from '../progression/progression';
import { t } from '../i18n/i18n';

export function isRegionUnlocked(state: GameState, id: RegionId): boolean {
  return state.regions.includes(id);
}

export interface UnlockStatus {
  unlocked: boolean;
  level: number;
  coins: number;
  levelMet: boolean;
  coinsMet: boolean;
}

/** Requirements are always shown, so the player knows exactly what is needed. */
export function unlockStatus(state: GameState, id: RegionId): UnlockStatus {
  const def = getRegion(id)!;
  return {
    unlocked: isRegionUnlocked(state, id),
    level: def.unlock.level,
    coins: def.unlock.coins,
    levelMet: playerLevel(state) >= def.unlock.level,
    coinsMet: state.coins >= def.unlock.coins,
  };
}

export function unlockRegion(state: GameState, id: RegionId): EconomyResult {
  const def = getRegion(id);
  if (!def) return { ok: false, message: t('Unknown region.') };
  const status = unlockStatus(state, id);
  if (status.unlocked) return { ok: false, message: t("{name} is already open.", { name: t(def.name) }) };
  if (!status.levelMet) return { ok: false, message: t("Reach level {level} first.", { level: def.unlock.level }) };
  const paid = applyToState(state, [], -def.unlock.coins);
  if (!paid.ok) return { ok: false, message: t("Opening the gate costs {coins} coins.", { coins: def.unlock.coins }) };
  return { ok: true, state: { ...paid.state, regions: [...paid.state.regions, id] }, message: t("The gate to the {name} is open!", { name: t(def.name) }) };
}
