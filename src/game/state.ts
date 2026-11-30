import { BACKPACK_CAPACITY, PLAYER, STARTER_KIT, plotLayout } from '../config/gameConfig';
import type { Plot, ToolId } from '../farming/farming';
import { applyDeltas, createContainer, type Container } from '../inventory/inventory';
import { createTutorialState, type TutorialState } from '../tutorial/tutorial';

/** Everything that defines a farm. This is exactly what gets saved. */
export interface GameState {
  createdAt: number;
  /** Latest wall-clock time the game has seen; protects against device clock rollback. */
  lastSeenAt: number;
  playTimeSec: number;
  player: { x: number; z: number; facing: number };
  backpack: Container;
  plots: Plot[];
  selectedTool: ToolId;
  selectedSeedCropId: string | null;
  tutorial: TutorialState;
  stats: { tilled: number; planted: number; watered: number; fertilized: number; harvested: number };
}

export function createNewGameState(now: number): GameState {
  const starter = applyDeltas(
    createContainer(BACKPACK_CAPACITY),
    STARTER_KIT.map((k) => ({ itemId: k.itemId, delta: k.quantity })),
  );
  if (!starter.ok) throw new Error(`Starter kit does not fit in the backpack: ${starter.error}`);
  return {
    createdAt: now,
    lastSeenAt: now,
    playTimeSec: 0,
    player: { x: PLAYER.spawn.x, z: PLAYER.spawn.z, facing: PLAYER.spawn.facing },
    backpack: starter.container,
    plots: plotLayout().map((slot) => ({ id: slot.id, state: { kind: 'wild' } })),
    selectedTool: 'auto',
    selectedSeedCropId: 'corn',
    tutorial: createTutorialState(),
    stats: { tilled: 0, planted: 0, watered: 0, fertilized: 0, harvested: 0 },
  };
}

export type GraphicsQuality = 'auto' | 'high' | 'balanced' | 'low';

export interface GameSettings {
  graphicsQuality: GraphicsQuality;
  /** Multiplier for camera rotation speed. */
  cameraSensitivity: number;
  invertCameraY: boolean;
}

export const DEFAULT_SETTINGS: GameSettings = {
  graphicsQuality: 'auto',
  cameraSensitivity: 1,
  invertCameraY: false,
};
