import { getCrop, harvestXp } from '../config/crops';
import { XP } from '../config/progression';
import type { GameState } from '../game/state';
import { recordQuestEvents } from '../quests/quests';
import { addXp } from './progression';
import { fishXp } from '../fishing/fishing';

/** Things the player did. They drive XP and quest progress from one place. */
export type GameEvent =
  | { type: 'till' }
  | { type: 'plant'; cropId: string }
  | { type: 'water' }
  | { type: 'fertilize' }
  | { type: 'harvest'; cropId: string; quantity: number }
  | { type: 'compost' }
  | { type: 'store'; quantity: number }
  | { type: 'sell'; itemId: string; quantity: number; coins: number }
  | { type: 'collect'; itemId: string; quantity: number }
  | { type: 'deliver'; reward: number }
  | { type: 'discover'; spotId: string }
  | { type: 'forage'; spotId: string }
  | { type: 'hire' }
  | { type: 'unlock-region'; regionId: string }
  | { type: 'build'; buildingId: string }
  | { type: 'feed'; animals: number }
  | { type: 'place'; kind: string }
  | { type: 'buy-animal' }
  | { type: 'chop' }
  | { type: 'fell'; treeId: string }
  | { type: 'clear'; patchId: string }
  /** v1.10: a fish landed. */
  | { type: 'fish'; fishId: string };

export function xpForEvent(e: GameEvent): number {
  switch (e.type) {
    case 'till':
      return XP.till;
    case 'plant':
      return XP.plant;
    case 'water':
      return XP.water;
    case 'fertilize':
      return XP.fertilize;
    case 'harvest': {
      const crop = getCrop(e.cropId);
      return crop ? harvestXp(crop) : 0;
    }
    case 'compost':
      return XP.compost;
    case 'store':
      return XP.store;
    case 'sell':
      return Math.max(1, Math.floor(e.coins / XP.sellCoinsPerXp));
    case 'collect':
      return XP.collectPerItem * e.quantity;
    case 'deliver':
      return Math.max(1, Math.round(e.reward / XP.deliverCoinsPerXp));
    case 'discover':
      return 0; // discoveries grant their own XP reward
    case 'forage':
      return XP.forage;
    case 'hire':
      return XP.hire;
    case 'unlock-region':
      return XP.regionUnlock;
    case 'build':
      return XP.build;
    case 'feed':
      return e.animals;
    case 'place':
      return 2;
    case 'buy-animal':
      return 5;
    case 'chop':
      return 1;
    case 'fell':
      return 6;
    case 'clear':
      return 2;
    case 'fish':
      return fishXp(e.fishId);
  }
}

/** Applies XP and quest progress for a batch of events. */
export function applyEvents(state: GameState, events: readonly GameEvent[]): { state: GameState; levelUps: number[] } {
  if (events.length === 0) return { state, levelUps: [] };
  const xp = events.reduce((n, e) => n + xpForEvent(e), 0);
  const withQuests: GameState = { ...state, quests: recordQuestEvents(state.quests, events) };
  return addXp(withQuests, xp);
}
