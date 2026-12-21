import { useSyncExternalStore } from 'react';
import { rememberedLanguage } from '../i18n/i18n';
import type { ItemKind } from '../config/items';
import type { ToolId } from '../farming/farming';
import type { InputDevice } from '../input/InputManager';
import type { GameSettings } from '../game/state';
import { DEFAULT_SETTINGS } from '../game/state';
import type { NpcOpens } from '../config/npcs';
import type { CraftKind } from '../crafting/minigames';

/**
 * Low-frequency bridge from the game to React. The game publishes snapshots a few times
 * per second (and on events); React never sits in the render loop.
 */

export type Screen = 'loading' | 'menu' | 'playing' | 'paused' | 'error';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'warning';
  /** Messages waiting after this one (v1.12: they are shown one at a time). */
  more?: number;
}

export interface PromptView {
  label: string;
  tool: ToolId | null;
  enabled: boolean;
  reason?: string;
  /** A press-and-hold action (chopping), with its saved progress so far. */
  hold?: { done: number; total: number };
  /** Needs doing now (a fish biting, v1.10): the button pulses. */
  urgent?: boolean;
  /** Held rather than pressed, without a progress ring (reeling a fish in, v1.11). */
  holdable?: boolean;
}

/** A landed fish (v1.11), shown before it is kept or let go. */
export interface CatchView {
  fishId: string;
  name: string;
  rarity: 'common' | 'uncommon' | 'rare';
  /** The market's usual price. */
  price: number;
  /** The first of its kind: new in the Journal. */
  first: boolean;
  /** It fits in the backpack. */
  canKeep: boolean;
  /** Fish still to be had at this spot today. */
  left: number;
  spot: string;
}

/** Fishing in progress (v1.10; the tug and the catch, v1.11). */
export interface FishingView {
  phase: 'wait' | 'bite' | 'fight' | 'landed';
  /** The fish in hand, once landed. */
  catch: CatchView | null;
  /** In the tug, the fish is thrashing (or about to). */
  thrashing: boolean;
}

/** The tug this moment (v1.11), read every frame by its bar rather than published. */
export interface FishingLive {
  /** 1 out at the float, 0 at the landing. */
  distance: number;
  /** 0 slack, 1 the line snaps. */
  tension: number;
  /** How hard the fish pulls now (0–1). */
  thrash: number;
  /** A thrash is coming: the rod twitches. */
  warning: boolean;
  holding: boolean;
}

/** The axe swing in progress while chopping is held: progress grows to `to` over `ms`. */
export interface ChopSwingView {
  id: number;
  to: number;
  ms: number;
}

export interface PlotCardView {
  title: string;
  detail: string;
  progress: number | null;
  watered: boolean | null;
  /** Watered by rain rather than by hand. */
  rain?: boolean;
  fertilized: boolean | null;
  ready: boolean;
  /**
   * Extra facts (region previews, building purposes); `tone` marks a met or missing
   * requirement; `extra` lines are left out on short phone screens.
   */
  lines?: Array<{ text: string; tone?: 'ok' | 'missing'; extra?: boolean }>;
  /** What the card describes, for assistive technology (defaults to plot details). */
  label?: string;
  /** The description can be left out on short phone screens (region previews). */
  detailExtra?: boolean;
}

export interface ItemView {
  itemId: string;
  name: string;
  localName?: string;
  quantity: number;
  kind: ItemKind;
  color: string;
}

export interface SellRow {
  item: ItemView;
  /** Today's price (v1.4), and the usual one it moves around. */
  price: number;
  usual: number;
  /** The day's most wanted item. */
  hot: boolean;
  /** A harvest in its season is plentiful (cheaper); out of season it is scarce (dearer). */
  supply: 'plentiful' | 'scarce' | null;
  inBackpack: number;
  inWarehouse: number;
  /** v1.12: what the tengkulak pays for one. */
  middleman: number;
}

export interface ShopRow {
  item: ItemView;
  price: number;
  owned: number;
  /** The crop does best if planted now (v1.4); null for things that are not seeds. */
  season: { inSeason: boolean; best: 'rainy' | 'dry' | null } | null;
}

export interface OrderView {
  id: string;
  requester: string;
  reward: number;
  lines: Array<{ item: ItemView; need: number; have: number }>;
  ready: boolean;
}

export interface RecipeView {
  id: string;
  output: ItemView;
  inputs: Array<{ item: ItemView; need: number; have: number }>;
  durationSec: number;
  /** Can be queued (left to the building, slower). */
  canMake: boolean;
  reason?: string;
  /** v1.12: made by hand, with this task; whether it can be now, and why not. */
  craft: CraftKind;
  canHandMake: boolean;
  handReason?: string;
}

/** v1.12: the buyer at the stall. */
export interface BuyerView {
  id: number;
  /** v1.13: what sort of buyer, with the stall's label and note for it (none for an ordinary one). */
  kind: 'regular' | 'hurried' | 'haggler' | 'bulk';
  kindLabel: string | null;
  kindNote: string | null;
  /** A bulk buyer's bonus for the whole lot (0 for others). */
  bonus: number;
  name: string;
  look: number;
  mood: 'happy' | 'unsure' | 'cross';
  /** What the buyer says now. */
  line: string;
  item: ItemView;
  quantity: number;
  onScale: number;
  /** The offer per piece, the day's price, and the whole sale at the offer. */
  offer: number;
  price: number;
  total: number;
  patienceMs: number;
  leftMs: number;
  /** Time left to earn a tip (0: too late for one). */
  tipLeftMs: number;
}

/** v1.12: sowing a plot, a seed at a time. `startedAt` is on the page's clock (performance.now). */
export interface SowingView {
  startedAt: number;
  /** Holes filled so far (the next one is `seed`), of `seeds`. */
  seed: number;
  seeds: number;
  /** Seeds lost beside their holes (v1.13), and when the last one was (page clock). */
  misses: number;
  missedAt: number | null;
}

export interface QueueView {
  jobId: string;
  output: ItemView;
  progress: number;
  remainingMs: number;
  state: 'working' | 'paused' | 'waiting';
}

export interface QuestView {
  id: string;
  title: string;
  description: string;
  objective: string;
  current: number;
  target: number;
  done: boolean;
  reward: string;
  claimable: boolean;
  giver?: string;
  claimed?: boolean;
}

export interface WorkerView {
  id: string;
  name: string;
  kind: 'field' | 'production' | 'warehouse';
  kindTitle: string;
  level: number;
  maxLevel: number;
  upgradeCost: number | null;
  roundSec: number;
  capacity: number;
  assignment: string | null;
  assignmentOptions: Array<{ value: string; label: string }>;
  status: string;
  replant: boolean;
  recipeId: string | null;
  recipeOptions: Array<{ value: string; label: string }>;
  keep: number;
  keepOptions: number[];
}

export interface BuildOption {
  kind: string;
  name: string;
  localName?: string;
  category: 'animal' | 'decoration' | 'path';
  cost: number;
  size: string;
  stored: number;
  unlockLevel: number;
  locked: boolean;
  affordable: boolean;
  /** Materials needed, e.g. "4 wood" (v1.1). */
  materials?: string;
}

export interface AnimalView {
  status: 'hungry' | 'producing' | 'waiting';
  progress: number;
  remainingMs: number;
}

export type PanelView =
  | {
      kind: 'barn';
      backpackLevel: number;
      backpackUpgradeCost: number | null;
      level: number;
      maxLevel: number;
      upgradeCost: number | null;
      backpack: ItemView[];
      warehouse: ItemView[];
      backpackUsed: number;
      backpackCapacity: number;
      warehouseUsed: number;
      warehouseCapacity: number;
    }
  /** v1.14: the seed kiosk in the market square (buying; the stall is for selling). */
  | { kind: 'seed-shop'; shop: ShopRow[] }
  | {
      kind: 'market';
      sell: SellRow[];
      hot: { item: ItemView; price: number } | null;
      /** v1.12: the buyer being served (null while the next one comes), and the crates to pick from. */
      buyer: BuyerView | null;
      crates: ItemView[];
      /** What a farewell said, for a moment after a buyer leaves. */
      farewell: string | null;
      /** v1.14: with nobody at the counter, why (on the way, closed, none left today…). */
      status: string | null;
    }
  | { kind: 'orders'; orders: OrderView[]; nextOrderInMs: number | null }
  | {
      kind: 'building';
      id: string;
      name: string;
      localName: string;
      description: string;
      owned: boolean;
      buildCost: number;
      level: number;
      maxLevel: number;
      upgradeCost: number | null;
      queueSlots: number;
      storageItems: number;
      storageUsed: number;
      recipes: RecipeView[];
      queue: QueueView[];
      storage: ItemView[];
      paused: boolean;
    }
  | {
      kind: 'journal';
      main: QuestView | null;
      mainFinished: boolean;
      side: QuestView[];
      daily: QuestView[];
      dailyResetInMs: number;
      discoveries: Array<{ id: string; name: string; region: string; found: boolean }>;
      level: number;
      nextUnlock: { level: number; items: string[] } | null;
      /** v1.10: every fish, with how many were caught (0: not yet, shown as a silhouette). */
      fish: Array<{ id: string; name: string; caught: number; hint: string; rarity: 'common' | 'uncommon' | 'rare'; price: number }>;
    }
  | {
      kind: 'gate';
      regionId: string;
      name: string;
      description: string;
      unlocked: boolean;
      level: number;
      coins: number;
      levelMet: boolean;
      coinsMet: boolean;
      crops: string[];
      /** What can be gathered there (wood, fiber, foraging). */
      resources: string[];
    }
  | {
      kind: 'npc';
      npcId: string;
      name: string;
      role: string;
      greeting: string;
      /** What they are doing now, e.g. "Sweeping the yard" (v1.6). */
      doing: string | null;
      opens?: NpcOpens;
      /** The button's text for it (v1.9: a workshop's, or its building site's). */
      opensLabel?: string;
      main: QuestView | null;
      offers: QuestView[];
      active: QuestView[];
    }
  | { kind: 'build'; options: BuildOption[] }
  | { kind: 'sleep'; nowLabel: string; wakeLabel: string; hours: number; minutes: number }
  | {
      kind: 'structure';
      id: string;
      name: string;
      localName?: string;
      isHouse: boolean;
      animalName?: string;
      animalPrice?: number;
      feedName?: string;
      feedHave?: number;
      animals: AnimalView[];
      capacity: number;
      level: number;
      maxLevel: number;
      upgradeCost: number | null;
      storage: ItemView[];
      storageUsed: number;
      storageItems: number;
      canStore: boolean;
    }
  | {
      /** The Guide (v1.8): the farm's places, and everything there is to do. */
      kind: 'guide';
      places: Array<{ id: string; name: string; what: string; status: 'open' | 'locked' | 'unbuilt'; distance: number }>;
      activities: Array<{ id: string; title: string; how: string; done: boolean | null }>;
      /** v1.9: the tab it opens on; the controls are shown for the device in use. */
      tab: GuideTab;
      touch: boolean;
      /** Opened by itself after the tutorial was skipped on a touch screen. */
      welcome: boolean;
      regionsOpen: number;
      regionsTotal: number;
    }
  | {
      kind: 'workers';
      used: number;
      max: number;
      nextSlotLevel: number | null;
      hireOptions: Array<{ kind: 'field' | 'production' | 'warehouse'; title: string; description: string; cost: number; canHire: boolean }>;
      workers: WorkerView[];
    };

export type GuideTab = 'places' | 'todo' | 'controls';

export interface SeedOption {
  cropId: string;
  name: string;
  quantity: number;
  color: string;
}

/**
 * The current tutorial step and what its glowing ring points at: a button on the screen (by
 * its data-tour name), a place in the farm (the game projects it onto the screen every frame,
 * see `tutorialAnchor`), or nothing.
 */
export interface TutorialView {
  id: string;
  title: string;
  body: string;
  step: number;
  total: number;
  kind: 'info' | 'action';
  target: { kind: 'hud'; key: string } | { kind: 'world' } | null;
  /**
   * The harvest step's way past the wait (v1.7): ripen the quick crop closest to ready (and how
   * many seconds it still has), or pass the step when nothing quick is growing.
   */
  skip: { kind: 'ripen'; seconds: number } | { kind: 'step'; seconds: null } | null;
}

export interface PwaState {
  /** The game is cached and can start without a connection. */
  offlineReady: boolean;
  /** A new version has been downloaded and is waiting. */
  updateReady: boolean;
  /** The browser offers to install the game as an app. */
  canInstall: boolean;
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
  /** Waterings left in the watering can, and how many it holds. */
  canWater: number;
  canCapacity: number;
  prompt: PromptView | null;
  plotCard: PlotCardView | null;
  backpack: ItemView[];
  backpackUsed: number;
  backpackCapacity: number;
  backpackOpen: boolean;
  coins: number;
  level: number;
  xpInto: number;
  xpNeeded: number;
  xpRatio: number;
  regionName: string;
  tracker: QuestView | null;
  journalBadge: number;
  env: {
    time: string;
    period: 'morning' | 'afternoon' | 'evening' | 'night';
    weather: 'sunny' | 'cloudy' | 'rain';
    next: string | null;
    /** The season (v1.4): which, the day of it out of ten, and when the next one begins. */
    season: { id: 'rainy' | 'dry'; day: number; days: number; next: string };
  };
  /** `anchored`: the player has put the preview somewhere (tap, click or drag) instead of it following the farmer. */
  placing: { name: string; valid: boolean; reason: string; moving: boolean; anchored: boolean } | null;
  pwa: PwaState;
  stats: { fps: number; calls: number; triangles: number; scale: number } | null;
  /** The wake-up screen after sleeping. */
  wake: { time: string; lines: string[] } | null;
  /**
   * A tip (v1.8): what a place or thing is, the first time the farmer meets it, or what to do
   * next. `placeId`: the Show button turns the camera there.
   */
  hint: { id: string; text: string; placeId: string | null; kind: 'first' | 'suggest' } | null;
  /** What to do next, always shown with the quest (v1.10); null when tips are off or in the tutorial. */
  nextStep: { id: string; text: string; placeId: string | null } | null;
  fishing: FishingView | null;
  sowing: SowingView | null;
  /**
   * v1.13: perfect hand-made batches in a row (any recipe), and the extra the last batch got
   * for its streak (every STREAK_EVERY-th in a row gives one more).
   */
  craftStreak: { count: number; bonus: number };
  /** Set only while a chop swing is under way; cleared when it lands or stops. */
  chopSwing: ChopSwingView | null;
  /** Going to bed or getting up ('settling': controls inert) or asleep (night falls). */
  sleeping: 'none' | 'settling' | 'asleep';
  panel: PanelView | null;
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
  canWater: 0,
  canCapacity: 0,
  prompt: null,
  plotCard: null,
  backpack: [],
  backpackUsed: 0,
  backpackCapacity: 0,
  backpackOpen: false,
  coins: 0,
  level: 1,
  xpInto: 0,
  xpNeeded: 30,
  xpRatio: 0,
  regionName: 'Tropical Lowland',
  tracker: null,
  journalBadge: 0,
  env: { time: '06:00', period: 'morning', weather: 'sunny', next: null, season: { id: 'rainy', day: 1, days: 10, next: '' } },
  placing: null,
  pwa: { offlineReady: false, updateReady: false, canInstall: false },
  stats: null,
  wake: null,
  hint: null,
  nextStep: null,
  fishing: null,
  sowing: null,
  craftStreak: { count: 0, bonus: 0 },
  chopSwing: null,
  sleeping: 'none',
  panel: null,
  tutorial: null,
  toasts: [],
  settings: { ...DEFAULT_SETTINGS, language: rememberedLanguage() },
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
