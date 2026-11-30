import { useSyncExternalStore } from 'react';
import type { ToolId } from '../farming/farming';
import type { InputDevice } from '../input/InputManager';
import type { GameSettings } from '../game/state';
import { DEFAULT_SETTINGS } from '../game/state';

/**
 * Low-frequency bridge from the game to React. The game publishes snapshots a few times
 * per second (and on events); React never sits in the render loop.
 */

export type Screen = 'loading' | 'menu' | 'playing' | 'paused' | 'error';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'warning';
}

export interface PromptView {
  label: string;
  tool: ToolId | null;
  enabled: boolean;
  reason?: string;
}

export interface PlotCardView {
  title: string;
  detail: string;
  progress: number | null;
  watered: boolean | null;
  fertilized: boolean | null;
  ready: boolean;
}

export interface ItemView {
  itemId: string;
  name: string;
  quantity: number;
  kind: 'seed' | 'produce' | 'supply';
  color: string;
}

export interface SeedOption {
  cropId: string;
  name: string;
  quantity: number;
  color: string;
}

export interface TutorialView {
  title: string;
  body: string;
  step: number;
  total: number;
}

export interface UiSnapshot {
  screen: Screen;
  errorMessage: string | null;
  hasSave: boolean;
  lastSavedAt: number | null;
  saveProblem: string | null;
  inputDevice: InputDevice;
  tool: ToolId;
  seedOptions: SeedOption[];
  selectedSeedCropId: string | null;
  fertilizerCount: number;
  prompt: PromptView | null;
  plotCard: PlotCardView | null;
  backpack: ItemView[];
  backpackUsed: number;
  backpackCapacity: number;
  backpackOpen: boolean;
  tutorial: TutorialView | null;
  toasts: ToastMessage[];
  settings: GameSettings;
  saving: 'idle' | 'saving' | 'saved' | 'error';
  autoWalking: boolean;
}

export const INITIAL_SNAPSHOT: UiSnapshot = {
  screen: 'loading',
  errorMessage: null,
  hasSave: false,
  lastSavedAt: null,
  saveProblem: null,
  inputDevice: 'desktop',
  tool: 'auto',
  seedOptions: [],
  selectedSeedCropId: null,
  fertilizerCount: 0,
  prompt: null,
  plotCard: null,
  backpack: [],
  backpackUsed: 0,
  backpackCapacity: 0,
  backpackOpen: false,
  tutorial: null,
  toasts: [],
  settings: DEFAULT_SETTINGS,
  saving: 'idle',
  autoWalking: false,
};

function equal(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (typeof a !== 'object' || typeof b !== 'object' || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a);
  const kb = Object.keys(b);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => equal((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

export class UiStore {
  private snapshot: UiSnapshot = INITIAL_SNAPSHOT;
  private readonly listeners = new Set<() => void>();

  get = (): UiSnapshot => this.snapshot;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  /** Applies only fields that actually changed, so unchanged components never re-render. */
  patch(partial: Partial<UiSnapshot>): void {
    let next: UiSnapshot | null = null;
    for (const key of Object.keys(partial) as Array<keyof UiSnapshot>) {
      const value = partial[key];
      if (equal(this.snapshot[key], value)) continue;
      next ??= { ...this.snapshot };
      (next as unknown as Record<string, unknown>)[key] = value;
    }
    if (!next) return;
    this.snapshot = next;
    for (const l of this.listeners) l();
  }
}

export function useUi<T>(store: UiStore, selector: (s: UiSnapshot) => T): T {
  return useSyncExternalStore(store.subscribe, () => selector(store.get()));
}
