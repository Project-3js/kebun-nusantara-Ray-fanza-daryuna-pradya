import { createContext, useContext } from 'react';
import type { GameCommands } from '../game/Game';
import type { UiStore } from './uiStore';

export interface GameContextValue {
  store: UiStore;
  commands: GameCommands;
}

export const GameContext = createContext<GameContextValue | null>(null);

export function useGame(): GameContextValue {
  const value = useContext(GameContext);
  if (!value) throw new Error('useGame must be used inside GameContext');
  return value;
}
