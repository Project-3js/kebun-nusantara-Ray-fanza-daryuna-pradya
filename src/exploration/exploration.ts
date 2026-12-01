import { DISCOVERIES, FORAGE_SPOTS } from '../config/exploration';
import type { GameState } from '../game/state';
import { grantReward, rewardText, type ClaimResult } from '../quests/quests';
import { applyToState } from '../economy/ledgerState';

/** Hidden places pay once; forage patches regrow on a timer. */

export function discover(state: GameState, spotId: string): ClaimResult {
  const spot = DISCOVERIES.find((s) => s.id === spotId);
  if (!spot) return { ok: false, message: 'Nothing here.' };
  if (!state.regions.includes(spot.region)) return { ok: false, message: 'That region isn’t open yet.' };
  if (state.exploration.discovered.includes(spotId)) return { ok: false, message: `You’ve already explored the ${spot.name.toLowerCase()}.` };
  const paid = grantReward(state, spot.reward);
  if (!paid.ok) return paid;
  const next: GameState = {
    ...paid.state,
    exploration: { ...paid.state.exploration, discovered: [...paid.state.exploration.discovered, spotId] },
    stats: { ...paid.state.stats, discovered: paid.state.stats.discovered + 1 },
  };
  return { ok: true, state: next, message: `Discovered: ${spot.name}! You found ${rewardText(spot.reward)}.`, levelUps: paid.levelUps };
}

export function forageReadyIn(state: GameState, spotId: string, now: number): number {
  const spot = FORAGE_SPOTS.find((s) => s.id === spotId);
  const last = state.exploration.forage[spotId];
  if (!spot || last === undefined) return 0;
  return Math.max(0, last + spot.regrowMs - now);
}

export function forage(state: GameState, spotId: string, now: number): ClaimResult {
  const spot = FORAGE_SPOTS.find((s) => s.id === spotId);
  if (!spot) return { ok: false, message: 'Nothing to forage here.' };
  if (!state.regions.includes(spot.region)) return { ok: false, message: 'That region isn’t open yet.' };
  if (forageReadyIn(state, spotId, now) > 0) return { ok: false, message: 'Nothing ripe yet. Come back later.' };
  for (const storage of ['backpack', 'warehouse'] as const) {
    const r = applyToState(state, [{ storage, itemId: spot.itemId, delta: spot.quantity }]);
    if (r.ok) {
      const next: GameState = {
        ...r.state,
        exploration: { ...r.state.exploration, forage: { ...r.state.exploration.forage, [spotId]: now } },
        stats: { ...r.state.stats, foraged: r.state.stats.foraged + 1 },
      };
      return { ok: true, state: next, message: `Foraged ${spot.quantity} from the ${spot.name.toLowerCase()}.`, levelUps: [] };
    }
  }
  return { ok: false, message: 'Make room in your backpack or the barn first.' };
}
