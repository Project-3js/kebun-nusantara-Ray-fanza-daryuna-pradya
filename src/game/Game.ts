import * as THREE from 'three';
import { AssetCache } from '../assets/AssetCache';
import type { UiStore, UiSnapshot, ToastMessage, PromptView, PlotCardView, TutorialView, PanelView, GuideTab, FishingLive } from '../app/uiStore';
import { CameraRig } from '../camera/CameraRig';
import { CROPS, STAGE_LABELS, getCrop } from '../config/crops';
import { AUTOSAVE_INTERVAL_MS, INTERACTION, PLAYER, SAWAH_CENTRE, plotLayout, slotFor } from '../config/gameConfig';
import { FERTILIZER_ITEM_ID, getItem } from '../config/items';
import { GameClock } from '../core/clock';
import {
  FARM_ERROR_MESSAGES,
  TOOLS,
  availableSeeds,
  isReady,
  paddiesFlooded,
  ploughedPaddyFlooded,
  paddyNeedsWater,
  performAction,
  pumpWater,
  resolveAction,
  ripenPlot,
  tutorialRipenCandidate,
  type ActionContext,
  type FarmAction,
  type Plot,
  type ToolId,
} from '../farming/farming';
import { claimSeedCrate, compostCandidate, makeCompost, seedCrateAvailable } from '../farming/farmProps';
import { createBirdState, peckPlot, stepBirds, type BirdEvent } from '../farming/birds';
import { workerPhaseAt } from '../npc/schedule';
import { formatDuration } from '../farming/growth';
import { PlotRenderer } from '../farming/PlotRenderer';
import { InputManager, type InputFrame } from '../input/InputManager';
import { InteractionSystem, type InteractionTarget } from '../interaction/InteractionSystem';
import { applyDeltas, countItem, usedSlots } from '../inventory/inventory';
import { SaveManager, SaveValidationError } from '../persistence/SaveManager';
import { sanitizeSettings } from '../persistence/schema';
import type { ToolVisual } from '../player/characterModel';
import { Player, type ActionAnimation } from '../player/Player';
import { GameRenderer, resolveQuality } from '../rendering/GameRenderer';
import {
  TUTORIAL_STEPS,
  acknowledgeTutorialStep,
  currentTutorialStep,
  recordTutorialEvent,
  TUTORIAL_ACTION_STEPS,
  restartTutorial,
  skipTutorial,
  type TutorialEvent,
  type TutorialStep,
} from '../tutorial/tutorial';
import { World } from '../world/World';
import { FACILITY_SITES, facilityFront, type FacilityId } from '../world/layout';
import { buyItem, sellToBuyer, sellToMiddleman, sellableItems, shopCrops } from '../economy/market';
import { askMore, BUYER_KIND_TEXT, BUYER_LINES, BUYER_VARIETY_AFTER, buyerMood, buyerWants, canHandOver, newBuyer, patienceLeftMs, pickItem, rulesOf, saleOf, unpickItem, type Buyer, type BuyerKind } from '../economy/buyers';
import { SOW, nextStreak, sowHeadStart, sowHit, type CraftQuality } from '../crafting/minigames';
import { createRng } from '../core/rng';
import { hotItemOn, marketDay, marketPrice } from '../economy/prices';
import { deliverOrder, discardOrder } from '../economy/orders';
import { advanceAll, buildFacility, collectProducts, makeByHand, queueRecipe, upgradeFacility } from '../economy/production';
import type { EconomyResult } from '../economy/ledgerState';
import { moveItems, storeHarvest, upgradeWarehouse } from '../economy/warehouse';
import { getBuilding, getRecipe } from '../config/production';
import { buildPanelView, facilityActivity, facilityCard, facilityPrompt, itemsView, itemView } from './economyView';
import { claimableCount, gateView, journalView, mainQuestView, npcView, regionPreview, type RegionPreview } from './worldView';
import type { RegionId } from '../config/crops';
import { DISCOVERIES, FORAGE_SPOTS } from '../config/exploration';
import { getNpc, NPCS } from '../config/npcs';
import { REGIONS, getRegion } from '../config/regions';
import { REGION_AREAS, regionAt } from '../config/worldMap';
import type { WorkerKind } from '../config/workers';
import { applyEvents, type GameEvent } from '../progression/events';
import { addXp, levelProgress, unlocksAtLevel } from '../progression/progression';
import { acceptSide, abandonSide, claimDaily, claimMain, claimSide, type ClaimResult } from '../quests/quests';
import { unlockRegion } from '../regions/regions';
import { discover, forage, forageReadyIn } from '../exploration/exploration';
import { assignWorker, hireWorker, runWorkers, setWorkerOptions, upgradeWorker } from '../workers/workers';
import { totalItems } from '../inventory/inventory';
import { exportSaveText, parseSaveText, type ImportResult } from '../persistence/transfer';
import { AmbienceEngine } from '../audio/AmbienceEngine';
import { DAY_MS } from '../config/environment';
import { ambienceMix, clockLabel, dayPhase, daylight, nextWeatherChange, plantedInSeason, seasonAt, timeOfDay, weatherAt } from '../environment/environment';
import { SEASON_DAYS, SEASON_NAMES } from '../config/seasons';
import { buyAnimal, collectAnimalProducts, duckCount, feedAnimals, keepsDucks, upgradeHouse } from '../livestock/animals';
import { RainEffect } from '../rendering/RainEffect';
import { AdaptiveResolution } from '../rendering/adaptiveResolution';
import { getStructure } from '../config/structures';
import { centreOf, footprint, moveStructure, placeStructure, storeStructure, validatePlacement, type Rotation } from '../structures/placement';
import { cellForCentre, grabsPreview, groundOnRay, PLACE_REACH, withinReach } from '../structures/placementPointer';
import { StructureRenderer } from '../world/StructureRenderer';
import { LIGHT_BUDGET } from '../world/torchLights';
import { mark, rememberedLanguage, setLanguage, t } from '../i18n/i18n';
import { buildMenuView, structureView } from './buildView';
import { upgradeBackpack } from '../economy/warehouse';
import { COMPOST_SPEEDUP, WATER_SPEEDUP, growthSeconds, isWatered, paddyIrrigated, plotProgress, plotRemainingMs, plotStage, wateredByRain } from '../farming/farming';
import { NATURE_TREES, TREE_SPECIES, WEED_PATCHES, WEED_SPECIES, getNatureTree, getWeedPatch } from '../config/nature';
import { clearWeed, weedObstacles, weedStatus } from '../nature/weeds';
import { advanceSimulation } from './simulation';
import { WAKE_CARD_MS, canSleep, sleepPlan } from '../sleep/sleep';
import { bedCentre, bedLyingPose, bedSideSpot, farmhouseFloorAt, isOnFarmhouse } from '../world/farmhouse';
import { barnStock, kitchenShelf, millStock } from '../world/buildings/stock';
import { overlaps } from '../world/colliders';
import { outOfKali } from '../world/kali';
import { naturalHeight } from '../world/terrain';
import { isReady as plotIsReady } from '../farming/farming';
import { CAN_CAPACITY, fillCan, pourWater } from '../farming/wateringCan';
import { chopTree, treeBlocked, treeObstacles, treeStatus } from '../nature/trees';
import { IMPACT_SECONDS, startHold, stepHold, type ChopHold } from '../nature/chopHold';
import { NatureRenderer } from '../world/NatureRenderer';
import { VillageView } from '../world/villageView';
import { MarketCrowd, BUYER_LINE, BUYER_LINE_FACES, wayIn, wayOut } from '../world/marketCrowd';
import { MARKET } from '../npc/places';
import { FIRST_ARRIVAL_MS, MARKET_HOURS, MARKET_NEAR, WAIT_IN_LINE_MS, arrivalGap, marketOpen, marketPause } from '../economy/marketDay';
import { createNewGameState, DEFAULT_SETTINGS, type GameSettings, type GameState } from './state';
import { dueFirstVisit, guidePlaces, visibleLabels, type GuidePlace } from '../guide/places';
import { guideActivities, placeHint, suggestion, thingHint, waitingOnCrops, type Advice } from '../guide/advice';
import { PlaceLabels, type ScreenBox } from '../rendering/PlaceLabels';
import { FISHING_SPOTS, getFish, getFishingSpot } from '../config/fishing';
import { FishingController } from '../fishing/FishingController';
import { canKeepFish, fishLeft, keepFish, recordCatch, spotHasWater } from '../fishing/fishing';
import { isWarning, thrashLevel } from '../fishing/tug';

/** Seconds without doing anything before the game suggests what to do next (v1.8). */
export const IDLE_SUGGEST_S = 35;
/**
 * v1.13: sooner when the farmer is only waiting for crops to grow (everything planted is
 * watered and growing), with how long the wait is and something to do meanwhile.
 */
export const WAIT_SUGGEST_S = 10;
/** What sits over the game, where no place's name should hide half under (v1.9). */
/** Nothing skipped: the next step is always the most useful one (v1.10). */
const NO_SKIP: ReadonlySet<string> = new Set();
/**
 * How the camera frames fishing (v1.11): lower than usual and closer, turned off the line so it
 * looks over the farmer's shoulder at the water; closer still with a fish held up.
 */
const FISHING_CAMERA = { pitch: 0.42, distance: 6.5, turn: 0.6, landedPitch: 0.3, landedDistance: 4.6 };
/**
 * The camera while serving at the stall (v1.14): high over the square's east side, looking west
 * along the road: the buyers walking in through the gapura, the line in front of the counter, the
 * warung beyond. The stall's panel is on the left, so the picture moves right.
 */
const STALL_VIEW = {
  // v1.14.1: nearer and lower than v1.14's (which was set while the picture was drawn squashed;
  // see CameraRig): the buyer at the counter in the lower middle of the view, the line and the
  // road behind them, the gapura at the top.
  from: { x: FACILITY_SITES.market.x + 2.6, y: 5.6, z: FACILITY_SITES.market.z - 3.6 },
  to: { x: FACILITY_SITES.market.x - 3.4, y: 0, z: FACILITY_SITES.market.z - 2.4 },
  /** The panel's width (as in styles.css: min(520 px, 52%) and the margin), to centre the view beside it. */
  panel: { max: 520, share: 0.52, margin: 14 },
  /** Seconds to ease into it and back out. */
  ease: 0.6,
} as const;
/** Where a fish is landed: this share of the way from the landing out to the float (v1.11). */
const FISH_SHORE = 0.45;
/** Messages waiting their turn at most, and how long one is shown while others wait (v1.12). */
const TOAST_QUEUE = 4;
const TOAST_MS_WAITING = 1800;
const HUD_COVERS = '.hud__left > *, .hud__right > *, .topbar > *, .hud__bottom > *, .joystick, .action-touch, .coach__card, .env-tip, .fishing-cue, .fishing-bar, .catch-card';
/** Marks the touch controls as shown once (v1.9), with the tips seen. */
export const CONTROLS_SEEN = 'controls:touch';
/** At least this long between two suggestions, and before one is repeated. */
export const SUGGEST_GAP_S = 90;
export const SUGGEST_REPEAT_S = 240;
/** How long a tip stays up: what something is, and a suggestion. */
const FIRST_HINT_S = 12;
const SUGGEST_HINT_S = 15;
/** How long Show keeps a place's label lit. */
const HIGHLIGHT_S = 12;

/** Commands the React UI may send. The UI never mutates game state directly. */
export interface GameCommands {
  newGame(): Promise<void>;
  continueGame(): Promise<void>;
  pause(): void;
  resume(): void;
  quitToMenu(): Promise<void>;
  setTool(tool: ToolId): void;
  selectSeed(cropId: string): void;
  interact(at?: number): void;
  setStick(x: number, y: number): void;
  toggleBackpack(open?: boolean): void;
  /** Skips the tutorial; `keepHints` false also turns tips off (v1.8). */
  skipTutorial(keepHints?: boolean): void;
  replayTutorial(): void;
  /** Tips (v1.8): close the one showing; turn the camera to a place and light its label. */
  dismissHint(): void;
  showPlace(placeId: string): void;
  openGuide(tab?: GuideTab, welcome?: boolean): void;
  /** Every tip will be given once more. */
  resetHints(): Promise<void>;
  nextTutorialStep(): void;
  skipTutorialWait(): void;
  showTutorialPlace(): void;
  tutorialAnchor(): { x: number; y: number; onScreen: boolean } | null;
  updateSettings(patch: Partial<GameSettings>): Promise<void>;
  dismissToast(id: number): void;
  closePanel(): void;
  moveItem(itemId: string, quantity: number, from: 'backpack' | 'warehouse', to: 'backpack' | 'warehouse'): void;
  storeHarvest(): void;
  upgradeBarn(): void;
  /** v1.12: the stall. Everything of a kind to the tengkulak, cheaply; or serve the buyer. */
  sellToMiddleman(itemId: string, quantity: number): void;
  buyerPick(itemId: string): void;
  buyerUnpick(): void;
  buyerAskMore(): void;
  buyerHandOver(): void;
  buyerSendAway(): void;
  buy(itemId: string, quantity: number): void;
  deliverOrder(orderId: string): void;
  discardOrder(orderId: string): void;
  queueRecipe(buildingId: string, recipeId: string): void;
  /** v1.12: a recipe made by hand, its task done this well. */
  makeByHand(buildingId: string, recipeId: string, quality: CraftQuality): void;
  collect(buildingId: string, destination: 'backpack' | 'warehouse'): void;
  buildFacility(buildingId: string): void;
  upgradeFacility(buildingId: string): void;
  toggleJournal(open?: boolean): void;
  openPanel(panel: string): void;
  claimMainQuest(questId: string): void;
  acceptSideQuest(questId: string): void;
  abandonSideQuest(questId: string): void;
  claimSideQuest(questId: string): void;
  claimDailyQuest(questId: string): void;
  unlockRegion(regionId: string): void;
  hireWorker(kind: WorkerKind): void;
  assignWorker(workerId: string, assignment: string | null): void;
  setWorkerOptions(workerId: string, patch: { replant?: boolean; recipeId?: string | null; keep?: number }): void;
  upgradeWorker(workerId: string): void;
  openBuildMenu(): void;
  startPlacement(kind: string): void;
  startMove(structureId: string): void;
  rotatePlacement(): void;
  confirmPlacement(): void;
  cancelPlacement(): void;
  buyAnimal(structureId: string): void;
  feedAnimals(structureId: string): void;
  collectAnimals(structureId: string, destination: 'backpack' | 'warehouse'): void;
  upgradeHouse(structureId: string): void;
  storeStructure(structureId: string): void;
  upgradeBackpack(): void;
  saveNow(): Promise<void>;
  sleep(): Promise<void>;
  dismissWake(): void;
  /** An on-screen control (action button, prompt) is pressed or released, for hold actions. */
  holdInteract(control: string, held: boolean): void;
  /** Fishing (v1.11): the tug as it is this moment, for the bar drawn every frame. */
  fishingLive(): FishingLive | null;
  /** The landed fish goes in the backpack, or back in the water. */
  keepCatch(): void;
  releaseCatch(): void;
  /** The current save as a file’s text, or null if there is none. */
  exportSave(): Promise<string | null>;
  /** Checks a save file; nothing is written. */
  previewImport(text: string): ImportResult;
  /** Replaces the saved farm with an imported one (from the title screen only). */
  importSave(text: string): Promise<boolean>;
}

const TOOL_VISUAL: Record<ToolId, ToolVisual> = { auto: 'none', hoe: 'hoe', seeds: 'seeds', can: 'can', fertilizer: 'fertilizer', axe: 'axe', sickle: 'sickle' };
const ACTION_ANIMATION: Record<FarmAction, ActionAnimation> = { till: 'till', plant: 'plant', water: 'water', fertilize: 'fertilize', harvest: 'harvest' };
const TUTORIAL_EVENT: Record<FarmAction, TutorialEvent | null> = { till: 'tilled', plant: 'planted', water: 'watered', fertilize: null, harvest: 'harvested' };
const STAT_KEY: Record<FarmAction, keyof GameState['stats']> = { till: 'tilled', plant: 'planted', water: 'watered', fertilize: 'fertilized', harvest: 'harvested' };

type Mode = 'boot' | 'menu' | 'playing' | 'paused';

export class Game implements GameCommands {
  private readonly cache = new AssetCache();
  private readonly saves: SaveManager;
  private readonly clock = new GameClock();
  private renderer!: GameRenderer;
  private floodedPaddies: Array<{ x: number; z: number; y: number }> = [];
  private lastSeason: 'rainy' | 'dry' | null = null;
  private lastMarketDay: number | null = null;
  private paddyDucks = 0;
  /** Birds at the sawah (v1.7): flocks come and go with play, only `pecked` is saved. */
  private birds = createBirdState();
  /** The farmer pulled the tali kaleng this frame. */
  private ropePulled = false;
  private ropeCooldown = 0;
  /** Seconds the pump still runs (v1.7), and when each paddy was last watered (to see workers pump). */
  private pumpLeft = 0;
  /** When the pump last ran (farm clock), for the ploughed paddies it flooded; not saved. */
  private pumpedAt: number | null = null;
  private paddyWatered = new Map<string, number | null>();
  /** The place in the farm the tutorial's glowing ring points at, if any ('farmer': follow him). */
  private tutorialPoint: THREE.Vector3 | 'farmer' | null = null;
  /** Names over the farm's places, and the places as they are now (v1.8). */
  private labels: PlaceLabels | null = null;
  private places: GuidePlace[] = [];
  private placesTimer = 0;
  private viewW = 1;
  private viewH = 1;
  /** The place Show lit up, until when (elapsed seconds). */
  private highlight: { id: string; until: number } | null = null;
  private guideTab: GuideTab = 'places';
  private guideWelcome = false;
  /** The tip showing, until when; and when the player last did something, for suggestions. */
  private hint: (Advice & { kind: 'first' | 'suggest'; until: number }) | null = null;
  private hintTimer = 0;
  private hintClosedAt = -Infinity;
  private lastActivityAt = 0;
  private lastSuggestAt = -Infinity;
  private readonly suggested = new Map<string, number>();
  private world!: World;
  private player!: Player;
  private camera!: CameraRig;
  private plots!: PlotRenderer;
  private input!: InputManager;
  private interaction!: InteractionSystem;

  private state: GameState | null = null;
  private loadedState: { state: GameState; recovered: boolean } | null = null;
  private loadedSavedAt: number | null = null;
  private settings: GameSettings = { ...DEFAULT_SETTINGS, language: rememberedLanguage() };
  private savesAvailable = true;
  private mode: Mode = 'boot';

  private rafId = 0;
  private lastFrame = 0;
  private elapsed = 0;
  private hudTimer = 0;
  private plotSyncTimer = 0;
  private economyTimer = 0;
  private npcTargets: InteractionTarget[] = [];
  private structures!: StructureRenderer;
  private nature!: NatureRenderer;
  /** The village's roads, gapura, street lamps and boundary stones (v1.13). */
  private village!: VillageView;
  private rain!: RainEffect;
  private audio: AmbienceEngine | null = null;
  private envTimer = 0;
  private adaptive: AdaptiveResolution | null = null;
  private statsTimer = 0;
  private statsFrames = 0;
  private night = 0;
  /** Last synced structure layout; null forces the first sync (trees need it even with no structures). */
  private structureKey: string | null = null;
  /** Placement mode: what is being placed (or moved) and where the preview is. */
  /**
   * The building being placed or moved. Without an anchor the preview stays in front of the
   * farmer; a tap, click or drag on the ground anchors it there (`anchor` is its centre).
   * `checked` is the rule check for the current cell (the farmer's own spot is checked every frame).
   */
  private placing: {
    kind: string;
    moveId: string | null;
    gx: number;
    gz: number;
    rot: Rotation;
    valid: boolean;
    reason: string;
    anchor: { x: number; z: number } | null;
    checked: { ok: boolean; reason: string } | null;
  } | null = null;
  /** While the preview is dragged: where the finger started, and where the preview's centre was on screen then (both normalized device coordinates). */
  private grabStart: { finger: { x: number; y: number }; preview: { x: number; y: number } } | null = null;
  private readonly pointerRay = new THREE.Raycaster();
  /**
   * The open panel, gameplay input pauses while one is: a facility id, 'journal',
   * 'gate:<region>' or 'npc:<id>'.
   */
  private panel: string | null = null;
  private dirty = false;
  private lastSaveAttempt = 0;
  private saveInFlight: Promise<void> | null = null;
  private saveAgain = false;
  private toasts: ToastMessage[] = [];
  /**
   * v1.14: the line at Bu Sari's stall: buyers on the way (to their place in it), waiting, or
   * walking off. The first, once at the counter, is the one served.
   */
  private stallLine: Array<{ buyer: Buyer; slot: number; state: 'coming' | 'waiting' | 'leaving'; waitingSince: number }> = [];
  private nextArrivalAt = 0;
  private marketDay = { day: -1, count: 0 };
  private wasNearMarket = false;
  /** The market's people: sellers, shoppers and the buyers walking up (v1.14). */
  private crowd!: MarketCrowd;
  /** Perfect hand-made batches in a row (v1.13; not saved: a streak lasts a session). */
  private craftStreak = 0;
  /** The next buyer's kind, set by the debug tools (v1.13). */
  private nextBuyerKind: BuyerKind | null = null;
  private buyerSeq = 0;
  private farewell: { text: string; until: number } | null = null;
  /**
   * v1.12: a plot being sown, a hole at a time (times on the page's clock). v1.13: a seed that
   * misses its hole is lost and the hole tried again.
   */
  private sowing: { plotId: string; seedItemId: string; startedAt: number; filled: number; misses: number; missedAt: number | null } | null = null;
  private toastSeq = 0;
  /** The message on screen (the first in `toasts`) goes away by this timer (v1.12: one at a time). */
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private toastShownAt = 0;
  private backpackOpen = false;
  private movedDistance = 0;
  private lookAmount = 0;
  private faceTargetId: string | null = null;
  private faceTimer = 0;
  private lastHintAt = 0;
  /** An interaction pressed during an animation runs as soon as the animation ends. */
  private queuedInteract = false;
  /** Going to bed, sleeping and getting up again, or null. */
  private sleepSeq: { stage: 'walk' | 'turn' | 'lie' | 'asleep' | 'wake' | 'getup'; t: number; before: { ready: number; products: number }; started: boolean } | null = null;
  /** Diagnostics only: a fixed camera for visual checks, or null for the normal camera. */
  private debugView: { from: [number, number, number]; to: [number, number, number] } | null = null;
  /** Chopping in progress while the interact control is held, or null. */
  private chop: ChopHold | null = null;
  private chopSwingSeq = 0;
  private lastChopHintAt = -Infinity;
  private disposed = false;
  private readonly cleanup: Array<() => void> = [];
  private readonly menuCenter = new THREE.Vector3(0, 0, 1);

  private readonly container: HTMLElement;
  readonly store: UiStore;

  constructor(container: HTMLElement, store: UiStore, saveManager?: SaveManager) {
    this.container = container;
    this.store = store;
    this.saves = saveManager ?? new SaveManager();
  }

  // ---------------------------------------------------------------- lifecycle

  async boot(): Promise<void> {
    let saveProblem: string | null = null;
    try {
      await this.saves.init();
      this.settings = await this.saves.loadSettings();
      const loaded = await this.saves.load();
      if (loaded.status === 'ok') {
        this.loadedState = { state: loaded.state, recovered: loaded.recoveredFromBackup };
        this.loadedSavedAt = loaded.savedAt;
      }
      if (loaded.status === 'corrupted') saveProblem = mark('Your saved farm could not be read, so it can’t be continued. Starting a new game will replace it.');
    } catch (error) {
      console.error('Save system unavailable', error);
      this.savesAvailable = false;
      saveProblem = mark('This browser is blocking local storage, so progress can’t be saved.');
    }
    if (this.disposed) return;
    setLanguage(this.settings.language);
    this.store.patch({ settings: this.settings });

    const isTouch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    const quality = resolveQuality(this.settings.graphicsQuality, isTouch, window.devicePixelRatio || 1);
    try {
      this.renderer = new GameRenderer(this.container, quality);
    } catch (error) {
      console.error('WebGL initialisation failed', error);
      this.store.patch({ screen: 'error', errorMessage: mark('This browser or device couldn’t start 3D graphics. Try another browser, or turn on hardware acceleration.') });
      return;
    }

    this.world = new World(this.cache, quality.foliageDensity);
    this.renderer.scene.add(this.world.root);
    this.labels = new PlaceLabels(this.container);

    this.player = new Player(this.cache);
    this.renderer.scene.add(this.player.object);

    const slots = plotLayout();
    this.plots = new PlotRenderer(this.cache, slots, (x, z) => this.world.heightAt(x, z));
    this.renderer.scene.add(this.plots.group);

    const targets: InteractionTarget[] = [
      ...slots.map((s) => ({ id: s.id, kind: 'plot' as const, x: s.x, z: s.z, reach: INTERACTION.plotReach })),
      ...this.world.props.map((p) => ({ id: p.id, kind: p.id, x: p.x, z: p.z, reach: INTERACTION.propReach, ...(p.stand ? { stand: p.stand } : {}) })),
      ...Object.values(FACILITY_SITES).map((site) => {
        // v1.14: the stall is used from behind its counter (where the farmer serves), but can be
        // reached from either side: it's the stall's middle that counts.
        if (site.id === 'market') return { id: site.id, kind: 'facility' as const, x: site.x, z: site.z, reach: 2.6, stand: { x: MARKET.seller.x, z: MARKET.seller.z } };
        const front = facilityFront(site, 0);
        return { id: site.id, kind: 'facility' as const, x: front.x, z: front.z, reach: INTERACTION.facilityReach, stand: facilityFront(site, 1.0) };
      }),
      ...REGION_AREAS.filter((r) => r.gateFront).map((r) => ({ id: `gate:${r.id}`, kind: 'gate' as const, x: r.gateFront!.x, z: r.gateFront!.z, reach: 2.6 })),
      ...DISCOVERIES.map((d) => ({ id: `discovery:${d.id}`, kind: 'discovery' as const, x: d.x, z: d.z, reach: 2.8 })),
      ...FORAGE_SPOTS.map((f) => ({ id: `forage:${f.id}`, kind: 'forage' as const, x: f.x, z: f.z, reach: 2.1 })),
      ...NPCS.map((n) => ({ id: `npc:${n.id}`, kind: 'npc' as const, x: n.home.x, z: n.home.z, reach: 2.6 })),
      // v1.10: the fishing landings; the farmer stands on one to fish.
      ...FISHING_SPOTS.map((f) => ({ id: `fishing:${f.id}`, kind: 'fishing' as const, x: f.stand.x, z: f.stand.z, reach: 1.7, stand: f.stand, bias: 0.6 })),
      // The bed inside the farmhouse, reachable only from up in the house (v1.1).
      { id: 'bed', kind: 'bed' as const, ...bedCentre(), reach: 1.9, level: 'house' as const },
      // Inside each walk-in building, its panel opens from the shelves, machine or table (v1.5).
      ...this.world.buildings.map((b) => ({ id: `interior:${b.id}`, kind: 'facility' as const, ...b.interiorTargetWorld(), level: b.id, opens: b.id, wide: true })),
    ];
    for (const prop of this.world.props) prop.mesh.userData.targetId = prop.id;
    for (const [id, m] of this.world.fishing.markers) m.userData.targetId = `fishing:${id}`;
    this.world.farmhouse.bed.userData.targetId = 'bed';
    const facilityPickables = Object.values(this.world.facilities.visuals).map((v) => v.root);
    const interiorPickables = this.world.buildings.map((b) => b.interior);
    this.interaction = new InteractionSystem(targets, [...this.plots.pickables, ...this.world.props.map((p) => p.mesh), ...facilityPickables, ...this.world.regionProps.pickables, ...this.world.npcs.pickables, this.world.farmhouse.bed, ...interiorPickables, ...this.world.fishing.markers.values()]);
    this.npcTargets = targets.filter((t) => t.kind === 'npc');

    this.camera = new CameraRig(1);
    this.applySettings();
    this.input = new InputManager(this.renderer.canvas);
    this.input.grab = (ndc, pointerType) => this.grabPlacement(ndc, pointerType);
    this.input.onDeviceChange = (device) => this.store.patch({ inputDevice: device });

    this.adaptive = new AdaptiveResolution(Math.min(0.75, quality.pixelRatio), quality.pixelRatio);
    this.structures = new StructureRenderer(this.cache, LIGHT_BUDGET[quality.name]);
    this.renderer.scene.add(this.structures.group);
    this.crowd = new MarketCrowd(this.cache, (x, z) => this.world.heightAt(x, z));
    this.renderer.scene.add(this.crowd.group);
    this.village = new VillageView(this.cache, this.structures.glowMaterial);
    this.renderer.scene.add(this.village.group);
    this.structures.setFixedLights(this.village.lights);
    this.world.setExtraColliders(this.village.colliders, 'village');
    this.nature = new NatureRenderer(this.cache);
    this.renderer.scene.add(this.nature.group);
    this.rain = new RainEffect(quality.name === 'low' ? 220 : quality.name === 'balanced' ? 400 : 650);
    this.renderer.scene.add(this.rain.mesh);
    if (typeof window !== 'undefined' && 'AudioContext' in window) {
      this.audio = new AmbienceEngine();
      this.audio.setVolumes(this.settings.masterVolume, this.settings.ambienceVolume, this.settings.muted);
    }
    this.updateEnvironment(this.clock.now(), 0);
    this.exposeDiagnostics();
    this.observeResize();
    this.listenLifecycle();

    const preview = this.loadedState?.state;
    if (preview) this.player.place(preview.player.x, preview.player.z, preview.player.facing, this.world.heightAt(preview.player.x, preview.player.z));
    else {
      const fresh = createNewGameState(0);
      this.player.place(fresh.player.x, fresh.player.z, fresh.player.facing, 0);
    }
    this.plots.sync(preview?.plots ?? createNewGameState(0).plots, this.clock.now());
    this.syncFacilities(preview ?? createNewGameState(0), this.clock.now());

    this.mode = 'menu';
    this.store.patch({
      screen: 'menu',
      hasSave: this.loadedState !== null,
      lastSavedAt: this.loadedSavedAt,
      saveProblem,
      settings: this.settings,
      inputDevice: this.input.device,
    });
    this.lastFrame = performance.now();
    this.rafId = requestAnimationFrame(this.frame);
  }

  private observeResize(): void {
    const resize = (): void => {
      const w = Math.max(1, this.container.clientWidth);
      const h = Math.max(1, this.container.clientHeight);
      this.renderer.resize(w, h);
      this.camera.setAspect(w / h);
      this.viewW = w;
      this.viewH = h;
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(this.container);
    this.cleanup.push(() => observer.disconnect());
  }

  private listenLifecycle(): void {
    const onHide = (): void => {
      if (document.visibilityState === 'hidden') void this.saveNow();
    };
    const onPageHide = (): void => void this.saveNow();
    const onLost = (e: Event): void => {
      e.preventDefault();
      this.toast(t('Graphics were interrupted. They’ll come back in a moment.'), 'warning');
    };
    const onRestored = (): void => this.toast(t('Graphics restored.'), 'info');
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onPageHide);
    this.renderer.canvas.addEventListener('webglcontextlost', onLost);
    this.renderer.canvas.addEventListener('webglcontextrestored', onRestored);
    this.cleanup.push(() => {
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onPageHide);
      this.renderer.canvas.removeEventListener('webglcontextlost', onLost);
      this.renderer.canvas.removeEventListener('webglcontextrestored', onRestored);
    });
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    for (const fn of this.cleanup) fn();
    this.input?.dispose();
    this.labels?.dispose();
    this.audio?.dispose();
    this.renderer?.dispose();
    this.cache.dispose();
    this.saves.close();
  }

  // ---------------------------------------------------------------- frame loop

  private readonly frame = (t: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.frame);
    const rawDt = Math.max(0, (t - this.lastFrame) / 1000);
    const dt = Math.min(0.1, rawDt);
    if (this.settings.graphicsQuality === 'auto' && this.adaptive) {
      const ratio = this.adaptive.sample(rawDt);
      if (ratio !== null) this.renderer.setPixelRatio(ratio);
    }
    this.sampleStats(rawDt);
    this.lastFrame = t;
    this.elapsed += dt;
    const now = this.clock.now();
    const input = this.input.consume();

    if (input.togglePause) {
      if (this.placing) this.cancelPlacement();
      else if (this.mode === 'playing') this.pause();
      else if (this.mode === 'paused') this.resume();
    }

    this.envTimer -= dt;
    if (this.envTimer <= 0) {
      this.envTimer = 0.5;
      this.updateEnvironment(now, dt);
      if (this.state) this.syncNature(this.state, now);
    }
    this.rain.update(dt, this.camera.camera.position, this.envRaining);
    this.world.updateDetail(this.player.position.x, this.player.position.z);
    this.structures.update(dt, this.elapsed, this.night, this.player.position);
    this.nature.update(dt, this.elapsed);
    this.updateVillagers(dt, now);
    if (this.mode === 'playing' && this.state) this.updatePlaying(dt, now, input);
    else if (this.mode === 'menu') {
      this.camera.updateMenu(dt, this.menuCenter);
      this.player.idle(dt);
    } else this.player.idle(dt);

    this.plotSyncTimer -= dt;
    if (this.plotSyncTimer <= 0) {
      this.plotSyncTimer = 0.25;
      const plots = this.state?.plots ?? this.loadedState?.state.plots;
      if (plots) {
        this.plots.sync(plots, now);
        this.refreshSawah(plots, now);
      }
    }
    this.updateSawah(dt, now);
    if (this.state) {
      this.watchSeason(now);
      this.watchMarket(now, this.state);
    }
    if ((this.mode === 'playing' || this.mode === 'paused') && this.state) {
      this.economyTimer -= dt;
      if (this.economyTimer <= 0) {
        this.economyTimer = 0.5;
        this.tickEconomy(now, true);
      }
    }
    this.plots.animate(this.elapsed);
    this.world.update(this.elapsed, dt);
    this.renderer.followSun(this.player.position);
    this.applyStallView(dt);
    if (this.debugView) {
      // Diagnostics only: a free camera for visual checks (see exposeDiagnostics).
      const cam = this.camera.camera;
      cam.position.set(...this.debugView.from);
      cam.lookAt(...this.debugView.to);
      cam.updateMatrixWorld();
    }
    this.renderer.render(this.camera.camera);
    this.updateLabels(dt);

    if (this.mode === 'playing' || this.mode === 'paused') {
      this.hudTimer -= dt;
      if (this.hudTimer <= 0) {
        this.hudTimer = 0.125;
        this.publishHud(now);
      }
      if (this.dirty && now - this.lastSaveAttempt > AUTOSAVE_INTERVAL_MS) void this.saveNow();
    }
  };

  private updatePlaying(dt: number, now: number, input: InputFrame): void {
    const s = this.state!;
    s.playTimeSec += dt;
    if (this.sleepSeq) {
      // Going to bed runs on its own; the player only watches (and can still pause).
      this.updateSleep(dt);
      this.camera.update(dt, this.player.position, { lookX: 0, lookY: 0, zoom: 0 }, this.world.cameraOccluders, (x, z) => this.world.heightAt(x, z));
      s.player = { x: this.player.position.x, z: this.player.position.z, facing: this.player.facing };
      this.updateHouseView();
      return;
    }
    // Birds only come while the farm is being played (not asleep, not paused, not away).
    this.updateBirds(dt, now);

    if (input.toolSlot !== null) {
      const tool = TOOLS[input.toolSlot - 1];
      if (tool === 'seeds' && s.selectedTool === 'seeds') this.cycleSeed();
      else if (tool) this.setTool(tool);
    }
    if (input.toggleBackpack) this.toggleBackpack();
    if (input.toggleJournal && !this.placing) this.toggleJournal(true);
    if (input.rotate && this.placing) this.rotatePlacement();

    this.lookAmount += Math.hypot(input.look.x, input.look.y) + Math.abs(input.zoom) * 0.2;
    this.camera.update(dt, this.player.position, { lookX: input.look.x, lookY: input.look.y, zoom: input.zoom }, this.world.cameraOccluders, (x, z) => this.world.heightAt(x, z));

    const f = this.camera.forward();
    const r = this.camera.right();
    let move = { x: r.x * input.move.x + f.x * input.move.y, z: r.z * input.move.x + f.z * input.move.y };
    const manual = Math.hypot(input.move.x, input.move.y) > 0.12;
    if (manual) {
      if (this.interaction.goal || this.interaction.selectedId) this.interaction.cancelAutoMove(true);
      this.faceTargetId = null;
      this.queuedInteract = false;
    } else if (this.interaction.goal) {
      const steer = this.interaction.steer(this.player.position.x, this.player.position.z, dt);
      if (steer === 'arrived') {
        this.faceTargetId = this.interaction.selectedId;
        this.faceTimer = 0.45;
        move = { x: 0, z: 0 };
      } else if (steer === 'stuck') {
        this.toast(t('Can’t find a way there. Try walking closer.'), 'warning');
        move = { x: 0, z: 0 };
      } else if (steer) move = steer;
    } else move = { x: 0, z: 0 };

    const px = this.player.position.x;
    const pz = this.player.position.z;
    this.player.update(dt, move, input.run, this.world.colliders, this.world.bounds, (x, z) => this.world.heightAt(x, z));
    const stepped = Math.hypot(this.player.position.x - px, this.player.position.z - pz);
    if (manual) {
      this.movedDistance += stepped;
      if (this.movedDistance > 3) this.tutorialEvent('moved');
    }
    if (stepped > 0.001) this.dirty = true;

    if (this.faceTargetId && this.faceTimer > 0) {
      this.faceTimer -= dt;
      const target = this.interaction.get(this.faceTargetId);
      if (target) this.player.faceTowards(target.x, target.z, dt);
    }

    s.player = { x: this.player.position.x, z: this.player.position.z, facing: this.player.facing };
    this.updateHouseView();

    // While placing, taps and drags on the ground move the preview instead (below).
    if (input.tap && !this.placing) {
      const outcome = this.interaction.handleTap(input.tap, this.camera.camera, this.player.position.x, this.player.position.z);
      if (outcome.type === 'confirm') this.interact();
    }

    const focusId = this.interaction.updateFocus(this.player.position.x, this.player.position.z, this.player.facing);
    const focus = this.interaction.get(focusId);
    this.plots.setFocus(focus?.kind === 'plot' ? focus.id : null);

    if (this.placing) {
      if (input.drag) this.dragPlacement(input.drag);
      else if (input.tap) this.tapPlacement(input.tap);
      this.updatePlacement();
      if (input.interact) this.confirmPlacement();
    } else if (input.interact) this.interact(input.interactAt ?? undefined);
    else if (this.queuedInteract && !this.player.isBusy) {
      this.queuedInteract = false;
      this.interact();
    }
    this.updateChop(dt, input.interactHeld, manual);
    this.updateFishing(now, dt, manual, input.interactHeld);
    this.updateSowing(manual);
    this.updateMarket(now, dt);
    this.updateTutorialGuide(now);
    this.updateHints(dt, now, focus?.kind ?? null);
  }

  // ---------------------------------------------------------------- gameplay

  /** The action: `at` is when it was pressed (an event's time stamp), for the timed sowing. */
  interact(at?: number): void {
    if (this.mode !== 'playing' || !this.state) return;
    this.lastActivityAt = this.elapsed;
    // v1.10: while fishing, the action button is the rod.
    if (this.fishingCtl.run) {
      this.pressFishing();
      return;
    }
    // v1.12: while sowing, it drops the next seed.
    if (this.sowing) {
      this.sowSeed(at);
      return;
    }
    if (this.player.isBusy) {
      this.queuedInteract = true;
      return;
    }
    const target = this.interaction.get(this.interaction.focusedId);
    if (!target) {
      const at = performance.now();
      if (at - this.lastHintAt > 2500 && !this.interaction.goal) {
        this.lastHintAt = at;
        this.toast(t('Walk up to a plot, or tap one, to farm it.'), 'info');
      }
      return;
    }
    this.player.facing = Math.atan2(target.x - this.player.position.x, target.z - this.player.position.z);
    if (target.kind === 'plot') this.interactPlot(target.id);
    else if (target.kind === 'facility' || target.kind === 'gate' || target.kind === 'npc' || target.kind === 'structure') this.openPanel(target.opens ?? target.id);
    else if (target.kind === 'tree') {
      const id = target.id.slice('tree:'.length);
      // A standing tree is chopped by holding the control; stumps and protected trees answer a press.
      if (treeStatus(this.state, id, this.clock.now()).kind === 'standing') this.beginChop(id);
      else this.interactTree(id);
    }
    else if (target.kind === 'weed') this.interactWeed(target.id.slice('weed:'.length));
    else if (target.kind === 'bed') {
      const check = canSleep(this.clock.now());
      if (check.ok) this.openPanel('sleep');
      else this.toast(check.reason, 'info');
    }
    else if (target.kind === 'discovery') this.claimWith(discover(this.state, target.id.slice('discovery:'.length)), [{ type: 'discover', spotId: target.id }]);
    else if (target.kind === 'forage') {
      const id = target.id.slice('forage:'.length);
      const r = forage(this.state, id, this.clock.now());
      if (r.ok) this.player.playAction('harvest');
      this.claimWith(r, [{ type: 'forage', spotId: id }]);
    } else if (target.kind === 'seed-crate' || target.kind === 'compost-bin') this.interactProp(target.kind);
    else if (target.kind === 'well') this.interactWell();
    else if (target.kind === 'pump') this.interactPump();
    else if (target.kind === 'rope') this.pullRope();
    else if (target.kind === 'fishing') this.startFishing(target.id.slice('fishing:'.length));
    this.publishHud(this.clock.now());
  }

  /** Which paddies stand under water (for the ducks) and how many ducks the farmer keeps. */
  private refreshSawah(plots: readonly Plot[], now: number): void {
    const flooded: Array<{ x: number; z: number; y: number }> = [];
    for (const p of plots) {
      const slot = slotFor(p.id);
      if (slot?.type !== 'paddy') continue;
      // Ploughed paddies stand under water while the rains keep them full (v1.7); planted ones
      // while watered (by the rains, a shower or the pump) until the rice ripens and they are drained.
      const wet = (p.state.kind === 'tilled' && ploughedPaddyFlooded(now, this.pumpedAt)) || (p.state.kind === 'planted' && !isReady(p, now) && isWatered(p, now));
      if (wet) flooded.push({ x: slot.x, z: slot.z, y: this.world.heightAt(slot.x, slot.z) + 0.06 });
      // A worker watering a paddy runs the pump too: show it running.
      const watered = p.state.kind === 'planted' ? p.state.wateredAt : null;
      const before = this.paddyWatered.get(p.id);
      if (before !== undefined && watered !== null && watered !== before && now - watered < 5000 && !paddiesFlooded(now)) {
        this.pumpLeft = Math.max(this.pumpLeft, 12);
        if (this.pumpedAt !== now) this.pumped(now);
      }
      this.paddyWatered.set(p.id, watered);
    }
    this.floodedPaddies = flooded;
    const state = this.state ?? this.loadedState?.state;
    this.paddyDucks = state ? duckCount(state) : 0;
  }

  private actionContext(now: number): ActionContext {
    const s = this.state!;
    return { now, backpack: s.backpack, selectedSeedCropId: s.selectedSeedCropId, canWater: s.wateringCan.water, ducks: keepsDucks(s) };
  }

  private interactPlot(plotId: string, sown?: { misses: number }): void {
    this.syncTime();
    const s = this.state!;
    const now = this.clock.now();
    const index = s.plots.findIndex((p) => p.id === plotId);
    const plot = s.plots[index];
    if (!plot) return;
    const ctx = this.actionContext(now);
    const plan = resolveAction(plot, s.selectedTool, ctx);
    if (!plan.action) {
      if (plot.state.kind === 'planted') {
        const crop = getCrop(plot.state.cropId);
        if (crop) this.toast(t('{crop} is growing. Ready in {time}.', { crop: t(crop.displayName), time: formatDuration(plotRemainingMs(plot, now)) }), 'info');
      }
      return;
    }
    if (!plan.enabled) {
      if (plan.reason) this.toast(plan.reason, 'warning');
      return;
    }
    // Finishing a sowing plants only if planting is still what this plot and tool would do.
    if (sown && plan.action !== 'plant') return;
    const result = performAction(plan.action, plot, ctx);
    if (!result.ok) {
      this.toast(FARM_ERROR_MESSAGES[result.error], 'warning');
      return;
    }
    // v1.12: planting is done by sowing the seeds one at a time, then it happens below.
    if (plan.action === 'plant' && !sown) {
      const sowCrop = result.plot.state.kind === 'planted' ? getCrop(result.plot.state.cropId) : undefined;
      if (sowCrop) this.beginSowing(plotId, sowCrop.seed.itemId);
      return;
    }
    // Rice planted into a paddy the pump has just flooded starts out watered (v1.7).
    const planted = result.plot;
    const intoWater = plan.action === 'plant' && planted.state.kind === 'planted' && slotFor(plotId)?.type === 'paddy' && !paddiesFlooded(now) && ploughedPaddyFlooded(now, this.pumpedAt);
    const wet = intoWater && planted.state.kind === 'planted' ? { id: planted.id, state: { ...planted.state, wateredAt: now } } : planted;
    // Seeds dropped in their holes give the crop a head start (v1.12).
    const headStart = sown ? sowHeadStart(sown.misses) : 0;
    const sownCrop = wet.state.kind === 'planted' ? getCrop(wet.state.cropId) : undefined;
    const placed = headStart > 0 && sownCrop && wet.state.kind === 'planted' ? { id: wet.id, state: { ...wet.state, plantedAt: wet.state.plantedAt - Math.round(headStart * sownCrop.growthDurationSec * 1000) } } : wet;
    s.plots = s.plots.map((p, i) => (i === index ? placed : p));
    s.backpack = result.backpack;
    if (plan.action === 'water') {
      // performAction refused an empty can above, so there is water to pour.
      const poured = pourWater(s.wateringCan);
      if (poured.ok) s.wateringCan = poured.can;
      if (s.wateringCan.water === 0) this.toast(t('That was the last of the water. Fill the can at the well near the farmhouse.'), 'info');
    }
    s.stats[STAT_KEY[plan.action]] += 1;
    this.player.setTool(TOOL_VISUAL[plan.tool ?? 'auto']);
    this.player.playAction(ACTION_ANIMATION[plan.action]);
    // The tutorial teaches the field (v1.12: rice is the player's to find): ploughing or
    // planting a paddy doesn't count as hoeing or planting the field.
    const paddy = slotFor(plotId)?.type === 'paddy';
    const event = paddy && (plan.action === 'plant' || plan.action === 'till') ? null : TUTORIAL_EVENT[plan.action];
    if (event) this.tutorialEvent(event);
    const cropId = plot.state.kind === 'planted' ? plot.state.cropId : result.plot.state.kind === 'planted' ? result.plot.state.cropId : '';
    const gameEvent: GameEvent =
      plan.action === 'harvest' ? { type: 'harvest', cropId, quantity: result.harvest?.produceQuantity ?? 0 } : plan.action === 'plant' ? { type: 'plant', cropId } : { type: plan.action === 'fertilize' ? 'fertilize' : plan.action === 'water' ? 'water' : 'till' };
    this.progress([gameEvent]);

    if (plan.action === 'harvest') this.audio?.playEffect('harvest');
    if (sown) {
      this.toast(
        sown.misses === 0 ? t('Every seed in its hole! It gets a head start.') : sown.misses === 1 ? t('Sown, one seed lost: a small head start.') : t('Sown, {n} seeds lost.', { n: sown.misses }),
        sown.misses <= 1 ? 'success' : 'info',
      );
    }
    if (result.harvest) {
      const h = result.harvest;
      const name = t(getItem(h.produceItemId)?.name ?? h.produceItemId).toLowerCase();
      const gains = h.seedQuantity === 1 ? t('+{n} {name}, +1 seed', { n: h.produceQuantity, name }) : t('+{n} {name}, +{seeds} seeds', { n: h.produceQuantity, name, seeds: h.seedQuantity });
      const prefix = h.quality === 'premium' ? `${t('Premium harvest!')} ` : h.quality === 'good' ? `${t('Good harvest!')} ` : '';
      this.toast(`${prefix}${gains}`, 'success');
    }
    this.plots.sync(s.plots, now);
    this.markDirty(true);
  }

  // ---------------------------------------------------------------- sowing (v1.12)

  /** The seeds are to be sown a hole at a time: the action button drops the next one. */
  private beginSowing(plotId: string, seedItemId: string): void {
    this.sowing = { plotId, seedItemId, startedAt: performance.now(), filled: 0, misses: 0, missedAt: null };
    this.player.setTool(TOOL_VISUAL.seeds);
    this.publishHud(this.clock.now());
  }

  /**
   * A press while sowing. Over its hole, the seed goes in; beside it, the seed is lost (one fewer
   * in the backpack, v1.13) and the same hole waits for another. All three filled: planted.
   */
  private sowSeed(at?: number): void {
    const sow = this.sowing;
    const s = this.state;
    if (!sow || !s) return;
    this.player.playAction(ACTION_ANIMATION.plant);
    if (sowHit(sow.filled, (at ?? performance.now()) - sow.startedAt)) {
      sow.filled += 1;
      if (sow.filled < SOW.seeds) {
        this.publishHud(this.clock.now());
        return;
      }
      this.sowing = null;
      this.interactPlot(sow.plotId, { misses: sow.misses });
      return;
    }
    const lost = applyDeltas(s.backpack, [{ itemId: sow.seedItemId, delta: -1 }]);
    if (lost.ok) s.backpack = lost.container;
    sow.misses += 1;
    sow.missedAt = performance.now();
    this.markDirty(true);
    // The plot still needs its seed: with none left, the sowing ends.
    const need = CROPS.find((c) => c.seed.itemId === sow.seedItemId)?.seed.quantity ?? 1;
    if (countItem(s.backpack, sow.seedItemId) < need) {
      this.sowing = null;
      this.toast(t('Out of seeds: the ones that missed their holes are lost.'), 'warning');
    }
    this.publishHud(this.clock.now());
  }

  /** Walking off, or the plot no longer waiting for seeds, ends the sowing (nothing is used). */
  private updateSowing(manual: boolean): void {
    const sow = this.sowing;
    if (!sow || !this.state) return;
    const plot = this.state.plots.find((p) => p.id === sow.plotId);
    const away = manual || this.interaction.goal !== null || this.panel !== null || this.placing !== null;
    if (plot?.state.kind === 'tilled' && !away) return;
    this.sowing = null;
    if (manual) this.toast(sow.misses > 0 ? t('You stopped sowing. Only the missed seeds were lost.') : t('You stopped sowing. Nothing was used.'), 'info');
    this.publishHud(this.clock.now());
  }

  // ---------------------------------------------------------------- the stall's buyers (v1.12; walking up since v1.14)

  /** The buyer at the counter, being served (v1.14: the first in the line, once there). */
  private get buyer(): Buyer | null {
    const front = this.stallLine[0];
    return front && front.slot === 0 && front.state === 'waiting' ? front.buyer : null;
  }

  private set buyer(b: Buyer | null) {
    const front = this.stallLine[0];
    if (front && b && front.buyer.id === b.id) front.buyer = b;
  }

  /**
   * The market's day (v1.14): buyers set off for Bu Sari's stall now and then while the market
   * is open and the farmer is there with something to sell, walk in from the gapura, wait in
   * line and are served at the counter; whoever waits too long walks off. Runs whether or not the
   * stall's panel is open (the farmer may step away and come back).
   */
  private updateMarket(now: number, dt: number): void {
    const s = this.state;
    if (!s) return;
    if (this.farewell && now > this.farewell.until) this.farewell = null;
    const day = Math.floor(now / DAY_MS);
    if (day !== this.marketDay.day) this.marketDay = { day, count: 0 };
    const hour = dayPhase(now) * 24;
    const open = marketOpen(hour);
    const site = FACILITY_SITES.market;
    const near = Math.hypot(this.player.position.x - site.x, this.player.position.z - site.z) < MARKET_NEAR;
    // Coming to the market: the first buyer sets off soon.
    if (near && !this.wasNearMarket) this.nextArrivalAt = Math.max(this.nextArrivalAt, now + FIRST_ARRIVAL_MS);
    this.wasNearMarket = near;
    this.crowd.update(dt, this.player.position, open);

    // The tutorial's buyer is waiting at the counter already, whatever the hour.
    if (this.stallLine.length === 0 && currentTutorialStep(s.tutorial)?.event === 'sold') this.summonBuyer(now, null);

    // Walking in: at the end of the way, they take their place in the line.
    let changed = false;
    for (const q of this.stallLine) {
      if (q.state === 'coming' && this.crowd.arrived(q.buyer.id)) {
        q.state = 'waiting';
        q.waitingSince = now;
        if (q.slot === 0) q.buyer = { ...q.buyer, arrivedAt: now };
        changed = true;
      }
    }
    // Patience: the buyer at the counter by their own rules, those behind for a while longer.
    const front = this.buyer;
    if (front && patienceLeftMs(front, now) <= 0) {
      this.buyerLeaves(t('{buyer} got tired of waiting and left.', { buyer: front.name }), now);
      return;
    }
    for (const q of [...this.stallLine]) {
      if (q.slot > 0 && q.state === 'waiting' && now - q.waitingSince > WAIT_IN_LINE_MS) this.leaveLine(q, now);
    }
    // Gone off along the road: out of the world.
    for (const q of [...this.stallLine]) {
      if (q.state === 'leaving' && this.crowd.arrived(q.buyer.id)) {
        this.crowd.removeBuyer(q.buyer.id);
        this.stallLine.splice(this.stallLine.indexOf(q), 1);
      }
    }
    // Someone new sets off, now and then.
    const stock = this.stallStock(now);
    const inLine = this.stallLine.filter((q) => q.state !== 'leaving').length;
    const pause = marketPause({ hour, today: this.marketDay.count, inLine, hasStock: stock.length > 0, near });
    if (pause === null && now >= this.nextArrivalAt) {
      this.buyerSetsOff(now, stock);
      changed = true;
    }
    if (changed && this.panel === 'market') this.publishHud(now);
  }

  /** What the farmer has that buyers want, at today's prices. */
  private stallStock(now: number): Array<{ itemId: string; have: number; price: number; hot: boolean }> {
    if (!this.state) return [];
    return sellableItems(this.state, now)
      .map((v) => ({ itemId: v.itemId, have: v.inBackpack + v.inWarehouse, price: v.price, hot: v.hot }))
      .filter((v) => v.have > 0 && buyerWants(v.itemId));
  }

  /** A new buyer, of whatever kind comes (once the stall is known, v1.13), wanting what the farmer has. */
  private makeBuyer(now: number, stock: ReturnType<Game['stallStock']>, kind: BuyerKind | null): Buyer | null {
    const s = this.state!;
    this.buyerSeq += 1;
    const rng = createRng((Math.floor(now) ^ Math.imul(this.buyerSeq, 2654435761)) >>> 0);
    // In the tutorial the first buyer wants the corn just harvested.
    const prefer = currentTutorialStep(s.tutorial)?.event === 'sold' ? 'corn' : undefined;
    const variety = s.tutorial.status !== 'active' && s.stats.sold >= BUYER_VARIETY_AFTER;
    const forced = kind ?? this.nextBuyerKind ?? undefined;
    this.nextBuyerKind = null;
    return newBuyer(rng, this.buyerSeq, stock, now, prefer, { variety, ...(forced ? { kind: forced } : {}) });
  }

  /** A buyer sets off from the gapura for the last free place in the line. */
  private buyerSetsOff(now: number, stock: ReturnType<Game['stallStock']>): void {
    const buyer = this.makeBuyer(now, stock, null);
    if (!buyer) return;
    const slot = this.stallLine.filter((q) => q.state !== 'leaving').length;
    // Patience starts at the counter; until then the buyer is on the way.
    this.stallLine.push({ buyer: { ...buyer, arrivedAt: Number.POSITIVE_INFINITY }, slot, state: 'coming', waitingSince: now });
    this.crowd.addBuyer(buyer.id, buyer.look, wayIn(slot), BUYER_LINE_FACES[slot]!);
    this.marketDay.count += 1;
    this.nextArrivalAt = now + arrivalGap(createRng((Math.floor(now) ^ 0x5bd1e995) >>> 0));
  }

  /**
   * A buyer straight at the counter, waiting (the tutorial's first buyer, and the debug tools'
   * for tests): whoever is there now steps back.
   */
  private summonBuyer(now: number, kind: BuyerKind | null): void {
    const stock = this.stallStock(now);
    const buyer = this.makeBuyer(now, stock, kind);
    if (!buyer) return;
    for (const q of [...this.stallLine]) if (q.state !== 'leaving') this.leaveLine(q, now);
    const at = BUYER_LINE[0]!;
    this.stallLine.unshift({ buyer: { ...buyer, arrivedAt: now }, slot: 0, state: 'waiting', waitingSince: now });
    this.crowd.placeBuyer(buyer.id, buyer.look, at, BUYER_LINE_FACES[0]!);
    this.publishHud(now);
  }

  /** A buyer leaves the line and walks off; those behind them step up. */
  private leaveLine(q: { buyer: Buyer; slot: number; state: 'coming' | 'waiting' | 'leaving'; waitingSince: number }, now: number): void {
    if (q.state === 'leaving') return;
    const from = q.state === 'waiting' ? q.slot : null;
    q.state = 'leaving';
    const here = this.crowd.buyerPositions().find((p) => p.id === q.buyer.id);
    const out = from !== null ? wayOut(from) : [{ x: here?.x ?? -30, z: here?.z ?? 6 }, ...wayOut(0).slice(2)];
    this.crowd.walkBuyer(q.buyer.id, out, null);
    // Everyone behind moves up a place.
    for (const other of this.stallLine) {
      if (other === q || other.state === 'leaving' || other.slot <= q.slot) continue;
      other.slot -= 1;
      const pos = this.crowd.buyerPositions().find((p) => p.id === other.buyer.id);
      const target = BUYER_LINE[other.slot]!;
      this.crowd.walkBuyer(other.buyer.id, [{ x: pos?.x ?? target.x, z: pos?.z ?? target.z }, target], BUYER_LINE_FACES[other.slot]!);
      if (other.state === 'waiting') other.state = 'coming';
    }
    // The one leaving goes to the back of the list (its place is free).
    this.stallLine.splice(this.stallLine.indexOf(q), 1);
    this.stallLine.push(q);
    this.stallLine.sort((a, b) => (a.state === 'leaving' ? 1 : 0) - (b.state === 'leaving' ? 1 : 0) || a.slot - b.slot);
    void now;
  }

  private buyerLeaves(farewell: string, now: number): void {
    const front = this.stallLine[0];
    if (front && front.state === 'waiting' && front.slot === 0) this.leaveLine(front, now);
    this.farewell = { text: farewell, until: now + 2600 };
    this.publishHud(now);
  }

  buyerPick(itemId: string): void {
    if (!this.buyer) return;
    this.buyer = pickItem(this.buyer, itemId);
    this.publishHud(this.clock.now());
  }

  buyerUnpick(): void {
    if (!this.buyer) return;
    this.buyer = unpickItem(this.buyer);
    this.publishHud(this.clock.now());
  }

  buyerAskMore(): void {
    if (!this.buyer) return;
    const r = askMore(this.buyer);
    if (r.outcome === 'left') this.buyerLeaves(t('“Too dear for me.” {buyer} walked off.', { buyer: this.buyer.name }), this.clock.now());
    else {
      this.buyer = r.buyer;
      this.publishHud(this.clock.now());
    }
  }

  buyerHandOver(): void {
    const b = this.buyer;
    if (!b || !this.state || !canHandOver(b)) return;
    this.syncTime();
    const now = this.clock.now();
    const sale = saleOf(b, now);
    const before = this.state.coins;
    const r = sellToBuyer(this.state, b.itemId, b.quantity, sale.unit, sale.tip, b.name, undefined, sale.bonus);
    if (!r.ok) {
      this.toast(r.message, 'warning');
      this.buyerLeaves(t('{buyer} left without buying.', { buyer: b.name }), now);
      return;
    }
    // The buyer walks off with the goods.
    this.crowd.setBuyerCarry(b.id, true);
    this.leaveLine(this.stallLine[0]!, now);
    this.farewell = { text: sale.bonus > 0 ? t('“All of it, thank you! A bonus for the whole lot.”') : sale.tip > 0 ? t('“So quick! Here’s a little extra.”') : t('“Thank you!”'), until: now + 2600 };
    this.commit(r, 'sold', [{ type: 'sell', itemId: b.itemId, quantity: b.quantity, coins: r.state.coins - before }]);
  }

  buyerSendAway(): void {
    if (this.buyer) this.buyerLeaves(t('{buyer} will come back another time.', { buyer: this.buyer.name }), this.clock.now());
  }

  /** What the stall says while nobody is at the counter (v1.14). */
  private stallStatus(now: number): string {
    const s = this.state;
    if (!s) return '';
    const coming = this.stallLine.find((q) => q.state !== 'leaving');
    if (coming) return t('{buyer} is on the way to your stall…', { buyer: coming.buyer.name });
    const hour = dayPhase(now) * 24;
    const pause = marketPause({ hour, today: this.marketDay.count, inLine: 0, hasStock: this.stallStock(now).length > 0, near: true });
    if (pause === 'closed') return t('The market is closed for the night. Buyers come from {open}:00 to {close}:00; the tengkulak buys at any hour.', { open: String(MARKET_HOURS.open).padStart(2, '0'), close: MARKET_HOURS.close });
    if (pause === 'sold-out') return t('That was the last buyer today. More come tomorrow; the tengkulak buys at any hour.');
    if (pause === 'nothing-to-sell') return t('Nothing a buyer would want yet. Harvest crops, catch fish or make products, then come back.');
    const wait = Math.max(0, this.nextArrivalAt - now);
    return wait > 4000 ? t('No buyer at the stall. The next one comes by in about {s} s.', { s: Math.round(wait / 1000) }) : t('A buyer is coming…');
  }

  /** The buyer as the stall shows it. */
  private buyerView(now: number): import('../app/uiStore').BuyerView | null {
    const b = this.buyer;
    if (!b) return null;
    const item = itemView(b.itemId, b.quantity);
    const lineText = t(BUYER_LINES[b.line], { n: b.quantity, item: item.name.toLowerCase(), price: b.offer });
    const left = patienceLeftMs(b, now);
    const rules = rulesOf(b);
    const used = rules.patienceMs - left;
    const kindText = b.kind === 'regular' ? null : BUYER_KIND_TEXT[b.kind];
    return {
      id: b.id,
      kind: b.kind,
      kindLabel: kindText ? t(kindText.label) : null,
      kindNote: kindText ? t(kindText.note) : null,
      bonus: saleOf(b, now).bonus,
      name: b.name,
      look: b.look,
      mood: buyerMood(b),
      line: lineText,
      item,
      quantity: b.quantity,
      onScale: b.onScale,
      offer: b.offer,
      price: b.price,
      total: b.offer * b.quantity,
      patienceMs: rules.patienceMs,
      leftMs: left,
      tipLeftMs: rules.tipShare > 0 ? Math.max(0, rules.tipWithinMs - used) : 0,
    };
  }

  private interactProp(kind: 'seed-crate' | 'compost-bin'): void {
    const s = this.state!;
    const result = kind === 'seed-crate' ? claimSeedCrate(s.backpack) : makeCompost(s.backpack);
    if (!result.ok) {
      this.toast(result.message, 'info');
      return;
    }
    s.backpack = result.backpack;
    this.player.setTool('none');
    this.player.playAction('use');
    this.toast(result.message, 'success');
    if (kind === 'compost-bin') this.progress([{ type: 'compost' }]);
    this.markDirty(true);
  }

  /**
   * The pump by the embung (v1.7): floods every paddy that needs water, and runs for a while
   * (the water comes out of the hose at the upper terrace and makes its way down).
   */
  private interactPump(): void {
    const s = this.state!;
    const now = this.clock.now();
    const out = pumpWater(s.plots, now);
    if (out.watered.length === 0) {
      this.toast(this.pumpIdleReason(now), 'info');
      return;
    }
    s.plots = out.plots;
    this.pumped(now);
    this.plots.sync(s.plots, now);
    this.pumpLeft = 14;
    this.player.playAction('use');
    this.audio?.playEffect('pump');
    s.stats.watered += out.watered.length;
    this.progress(out.watered.map(() => ({ type: 'water' as const })));
    this.toast(out.watered.length === 1 ? t('The pump floods 1 paddy.') : t('The pump floods {n} paddies.', { n: out.watered.length }), 'success');
    this.markDirty(true);
  }

  /** The pump ran: it shows running, and ploughed paddies stand under water for a while. */
  private pumped(now: number): void {
    this.pumpedAt = now;
    this.plots.setPumpedAt(now);
  }

  /** Why there is nothing for the pump to do. */
  private pumpIdleReason(now: number): string {
    return paddiesFlooded(now) ? t('The rains keep the paddies flooded now; the pump is for the dry season.') : t('No rice in the paddies needs water now.');
  }

  /** The tali kaleng (v1.7): the cans rattle across the paddies and any birds there fly off. */
  // ---------------------------------------------------------------- fishing (v1.10, the tug v1.11)

  private fishingViewCache: UiSnapshot['fishing'] = null;
  /** Why the last session ended (for tests). */
  private fishingEnded = '';
  /** The landed fish waiting to be kept or let go, with what the card shows. */
  private catchCard: NonNullable<UiSnapshot['fishing']>['catch'] = null;
  /** When the reel last clicked, and whether the button is held (for the tug's bar). */
  private reelClickAt = 0;
  private fishHeld = false;
  private wasWarning = false;

  /** The fishing view for the HUD, kept while it says the same. */
  private fishingView(): UiSnapshot['fishing'] {
    const run = this.fishingCtl.run;
    const prev = this.fishingViewCache;
    const thrashing = run?.phase === 'fight' && run.tug !== null && run.tug.thrashing;
    if (!run) this.fishingViewCache = null;
    else if (!prev || prev.phase !== run.phase || prev.catch !== this.catchCard || prev.thrashing !== thrashing) {
      this.fishingViewCache = { phase: run.phase, catch: run.phase === 'landed' ? this.catchCard : null, thrashing };
    }
    return this.fishingViewCache;
  }

  fishingLive(): FishingLive | null {
    const run = this.fishingCtl.run;
    if (!run || run.phase !== 'fight' || !run.tug) return null;
    return { distance: run.tug.distance, tension: run.tug.tension, thrash: thrashLevel(run.tug), warning: isWarning(run.tug), holding: this.fishHeld };
  }

  /** Casts from a fishing spot's landing. */
  private startFishing(spotId: string): void {
    const s = this.state;
    const spot = getFishingSpot(spotId);
    if (!s || !spot) return;
    const now = this.clock.now();
    if (!spotHasWater(spot.water, now)) {
      this.toast(t('The southern kali only runs in the rainy season.'), 'info');
      return;
    }
    if (fishLeft(s, spot.id, now) <= 0) {
      this.toast(t('No more fish bite here today. Try another spot, or come back tomorrow.'), 'info');
      return;
    }
    this.interaction.cancelAutoMove(true);
    // Onto the landing, facing the water.
    const facing = Math.atan2(spot.bob.x - spot.stand.x, spot.bob.z - spot.stand.z);
    this.player.place(spot.stand.x, spot.stand.z, facing, this.world.heightAt(spot.stand.x, spot.stand.z));
    // v1.11: the camera comes round behind the farmer, lower and closer, so the float and the
    // fish are in view; it goes back to the player's own view after.
    // Over the shoulder (turned a little off the line), so the farmer doesn't hide the water.
    const dx = spot.bob.x - spot.stand.x;
    const dz = spot.bob.z - spot.stand.z;
    const turn = FISHING_CAMERA.turn;
    this.camera.turnToward(spot.stand, spot.stand.x + dx * Math.cos(turn) + dz * Math.sin(turn), spot.stand.z - dx * Math.sin(turn) + dz * Math.cos(turn));
    this.camera.frameShot(FISHING_CAMERA.pitch, FISHING_CAMERA.distance);
    this.player.setTool('rod');
    this.player.fishPose = { pull: 0, shake: 0, lift: 0 };
    this.fishingCtl.start(spot, this.elapsed);
    this.audio?.playEffect('swish');
    this.publishHud(now);
  }

  /** The action button while fishing: reel in an empty line, or strike a bite. */
  private pressFishing(): void {
    const run = this.fishingCtl.run;
    if (!run) return;
    const r = this.fishingCtl.press();
    if (!r) return;
    this.fishingEnded = r;
    if (r === 'reeled-in') {
      this.endFishing();
      this.toast(t('You reel in your line.'), 'info');
    } else this.audio?.playEffect('splash');
    this.publishHud(this.clock.now());
  }

  /**
   * The fish is at the landing: it counts as caught now (the Journal, XP, quests), and is held
   * up for the player to see before choosing to keep it or let it go. Nothing else can be done
   * meanwhile.
   */
  private landCatch(spotId: string, fishId: string): void {
    if (!this.state) return;
    const now = this.clock.now();
    const res = recordCatch(this.state, spotId, fishId, now);
    if (!res.ok) {
      this.endFishing();
      this.toast(res.message, 'warning');
      return;
    }
    this.state = res.state;
    this.progress(res.events);
    this.markDirty(true);
    this.audio?.playEffect('harvest');
    const fish = getFish(fishId)!;
    const spot = getFishingSpot(spotId)!;
    this.catchCard = {
      fishId,
      name: t(fish.name),
      rarity: fish.rarity,
      price: fish.sellPrice,
      first: res.first,
      canKeep: canKeepFish(this.state, fishId),
      left: fishLeft(this.state, spotId, now),
      spot: t(spot.name),
    };
    this.queuedInteract = false;
    this.input.reset();
    this.input.enabled = false;
    // Closer, to see the fish held up.
    this.camera.frameShot(FISHING_CAMERA.landedPitch, FISHING_CAMERA.landedDistance);
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate([40, 60, 40]);
  }

  keepCatch(): void {
    this.resolveCatch('keep');
  }

  releaseCatch(): void {
    this.resolveCatch('release');
  }

  /**
   * The landed fish goes in the bag or back in the water; then the line goes out again while the
   * spot has fish today. `quiet` (the session was interrupted): kept if there is room, no toasts.
   */
  private resolveCatch(choice: 'keep' | 'release', quiet = false): void {
    const run = this.fishingCtl.run;
    if (!run || run.phase !== 'landed' || !run.fish || !this.state) return;
    const fish = run.fish;
    const name = t(fish.name);
    let kept = false;
    if (choice === 'keep') {
      const r = keepFish(this.state, fish.id);
      if (r.ok) {
        this.state = r.state;
        kept = true;
        this.markDirty(true);
        this.audio?.playEffect('coin');
        if (!quiet) this.toast(t('{fish} is in your backpack.', { fish: name }), 'success');
      } else if (!quiet) {
        this.toast(r.message, 'warning');
        return;
      }
    }
    if (!kept) {
      this.audio?.playEffect('splash');
      if (!quiet) this.toast(t('You let the {fish} go.', { fish: name.toLowerCase() }), 'info');
    }
    this.world.fishing.letGo(kept ? 'keep' : 'release', this.world.fishingWaterY(run.spot));
    this.catchCard = null;
    if (this.mode === 'playing' && this.panel === null && !this.sleepSeq) {
      this.input.reset();
      this.input.enabled = true;
    }
    const now = this.clock.now();
    if (!quiet && fishLeft(this.state, run.spot.id, now) > 0) {
      this.fishingCtl.start(run.spot, this.elapsed);
      this.player.fishPose = { pull: 0, shake: 0, lift: 0 };
      this.camera.frameShot(FISHING_CAMERA.pitch, FISHING_CAMERA.distance);
      this.audio?.playEffect('swish');
    } else {
      this.fishingCtl.stop();
      this.endFishing();
      if (!quiet) this.toast(t('That was the last fish here today.'), 'info');
    }
    this.publishHud(now);
  }

  private endFishing(): void {
    if (this.fishingCtl.run?.phase === 'landed') {
      // Interrupted with a fish in hand: kept if it fits.
      const fish = this.fishingCtl.run.fish;
      this.resolveCatch(fish && this.state && canKeepFish(this.state, fish.id) ? 'keep' : 'release', true);
      return;
    }
    this.fishingCtl.stop();
    this.catchCard = null;
    this.world.fishing.showCast(null);
    this.camera.endShot();
    this.player.fishPose = null;
    this.player.rig.rodBend.rotation.x = 0;
    if (this.state) this.player.setTool(TOOL_VISUAL[this.state.selectedTool]);
  }

  /**
   * The bite and the late strike; the tug, held or not, and how it ends; the line, float and
   * fish, and how the farmer stands.
   */
  private updateFishing(now: number, dt: number, manual: boolean, held: boolean): void {
    this.world.fishing.tick(dt);
    const run = this.fishingCtl.run;
    if (!run) return;
    const away = Math.hypot(this.player.position.x - run.spot.stand.x, this.player.position.z - run.spot.stand.z) > 0.9;
    if (manual || away || this.panel !== null || this.placing || this.sleepSeq || this.mode !== 'playing') {
      this.fishingEnded = manual ? 'moved' : away ? 'away' : 'busy';
      this.endFishing();
      return;
    }
    const fishName = run.fish ? t(run.fish.name).toLowerCase() : '';
    this.fishHeld = held;
    const tick = this.fishingCtl.tick(this.elapsed, dt, held, now);
    if (tick === 'bite') {
      this.audio?.playEffect('swish');
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(80);
    } else if (tick === 'late') this.toast(t('Too slow: the fish took the bait. The line is out again.'), 'info');
    else if (tick === 'snapped' || tick === 'escaped') {
      this.fishingEnded = tick;
      if (tick === 'snapped') this.audio?.playEffect('snap');
      this.endFishing();
      this.toast(tick === 'snapped' ? t('Snap! The line broke and the {fish} got away. Let go when it thrashes.', { fish: fishName }) : t('The {fish} got away!', { fish: fishName }), 'warning');
      this.publishHud(now);
      return;
    } else if (tick === 'landed') {
      this.fishingEnded = 'landed';
      this.landCatch(run.spot.id, run.fish!.id);
      this.publishHud(now);
    }
    const live = this.fishingCtl.run;
    if (!live) return;

    // The fight's feel: a twitch to warn, a buzz when it pulls, the reel's clicks while held.
    const tug = live.phase === 'fight' ? live.tug : null;
    const warning = tug !== null && isWarning(tug);
    if (warning && !this.wasWarning && typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(60);
    this.wasWarning = warning;
    const thrash = tug ? thrashLevel(tug) : 0;
    if (tug && held && this.elapsed - this.reelClickAt > (thrash > 0 ? 0.09 : 0.16)) {
      this.reelClickAt = this.elapsed;
      this.audio?.playEffect('reel');
    }
    if (tug && thrash > 0.4 && Math.floor(this.elapsed * 3.5) !== Math.floor((this.elapsed - dt) * 3.5)) this.audio?.playEffect('splash');

    // The farmer leans back on the reel, jerked about by a thrashing fish; holds the catch up.
    const twitch = warning ? 0.35 : 0;
    this.player.fishPose = { pull: tug && held ? 1 : 0, shake: Math.max(thrash, twitch), lift: live.phase === 'landed' ? 1 : 0 };
    const bend = tug ? 0.12 + 0.5 * tug.tension + (held ? 0.1 : 0) + Math.sin(this.elapsed * 30) * 0.05 * Math.max(thrash, twitch) : live.phase === 'landed' ? 0.22 : live.phase === 'bite' ? 0.1 + 0.06 * Math.abs(Math.sin(this.elapsed * 11)) : 0.03;
    this.player.rig.rodBend.rotation.x += (bend - this.player.rig.rodBend.rotation.x) * Math.min(1, dt * 14);

    this.player.rig.rodTip.getWorldPosition(this.rodTipAt);
    const waterY = this.world.fishingWaterY(live.spot);
    this.bobAt.set(live.spot.bob.x, waterY, live.spot.bob.z);
    this.shoreAt.set(live.spot.stand.x + (live.spot.bob.x - live.spot.stand.x) * FISH_SHORE, waterY, live.spot.stand.z + (live.spot.bob.z - live.spot.stand.z) * FISH_SHORE);
    this.world.fishing.showCast({ tip: this.rodTipAt, bob: this.bobAt, shore: this.shoreAt, phase: live.phase, time: this.elapsed, distance: tug?.distance ?? 1, thrash, fishId: live.fish?.id ?? null, eye: this.camera.camera.position });
  }

  private pullRope(): void {
    if (this.ropeCooldown > 0) return;
    this.ropeCooldown = 1.2;
    this.ropePulled = true;
    this.world.sawah.pullRope();
    this.player.playAction('use');
    this.audio?.playEffect('rattle');
  }

  /** Moves the birds on and shows what they do (v1.7). */
  private updateBirds(dt: number, now: number): void {
    const s = this.state!;
    this.ropeCooldown = Math.max(0, this.ropeCooldown - dt);
    const hour = dayPhase(now) * 24;
    const workerInField = s.workers.list.some((w) => w.kind === 'field' && w.assignment === 'tropical-lowland' && workerPhaseAt(hour, true) === 'work');
    const events = stepBirds(this.birds, dt, {
      now,
      hour,
      raining: this.lowlandRain,
      plots: s.plots,
      farmer: { x: this.player.position.x, z: this.player.position.z },
      workerInField,
      pulled: this.ropePulled,
      random: Math.random,
    });
    this.ropePulled = false;
    for (const e of events) this.birdEvent(e, s, now);
  }

  private birdEvent(e: BirdEvent, s: GameState, now: number): void {
    const near = Math.hypot(this.player.position.x - SAWAH_CENTRE.x, this.player.position.z - SAWAH_CENTRE.z) < 30;
    if (e.type === 'arrive') {
      if (near) this.audio?.playEffect('chirp');
      this.toast(t('A flock of bondol has come down on the rice! Walk up to them, or pull the tali kaleng north of the paddies.'), 'warning');
    } else if (e.type === 'chased') {
      if (near) this.audio?.playEffect('flutter');
      if (e.by !== 'worker') this.toast(t('The birds fly off.'), 'info');
    } else {
      const i = s.plots.findIndex((p) => p.id === e.plotId);
      if (i < 0) return;
      s.plots = s.plots.map((p, k) => (k === i ? peckPlot(p) : p));
      this.plots.sync(s.plots, now);
      this.markDirty(true);
      const p = s.plots[i]!;
      const n = p.state.kind === 'planted' ? (p.state.pecked ?? 0) : 0;
      this.toast(t('The bondol ate some of the rice in a paddy ({n} of {max} times). Chase them off next time!', { n, max: 2 }), 'warning');
    }
  }

  /** The sawah's scenery: water running, the pump, the ropes, egrets and the flock (v1.7). */
  private updateSawah(dt: number, now: number): void {
    this.pumpLeft = Math.max(0, this.pumpLeft - dt);
    const f = this.birds.flock;
    const slot = f ? slotFor(f.plotId) : undefined;
    const hour = dayPhase(now) * 24;
    this.world.sawah.update({
      time: this.elapsed,
      dt,
      ducks: this.paddyDucks,
      flooded: this.floodedPaddies,
      flowing: (this.state || this.loadedState ? paddiesFlooded(now) : true) || this.pumpLeft > 0,
      pumping: this.pumpLeft > 0,
      waterLevel: this.world.waterLevel,
      flock: f && slot ? { x: slot.x, z: slot.z, phase: f.phase, t: f.t } : null,
      farmer: { x: this.player.position.x, z: this.player.position.z },
      egretsOut: hour > 6.2 && hour < 18 && !this.lowlandRain,
    });
  }

  /** Fills the watering can at the well: the bucket goes down, the farmer holds out the can. */
  private interactWell(): void {
    const s = this.state!;
    // One bucket at a time.
    if (this.world.wellBucket.busy) return;
    const result = fillCan(s.wateringCan);
    if (!result.ok) {
      this.toast(result.message, 'info');
      return;
    }
    s.wateringCan = result.can;
    this.player.setTool('can');
    this.player.playAction('fill');
    this.world.wellBucket.draw();
    this.audio?.playEffect('fill');
    this.toast(result.message, 'success');
    this.markDirty(true);
  }

  private tutorialEvent(event: TutorialEvent): void {
    const s = this.state;
    if (!s || s.tutorial.status !== 'active') return;
    const before = s.tutorial;
    s.tutorial = recordTutorialEvent(before, event);
    if (s.tutorial !== before) {
      this.markDirty(true);
      if (s.tutorial.status === 'completed') this.toast(t('You’ve got the basics. Happy farming!'), 'success');
    }
  }

  /**
   * What the tutorial's glowing ring points at now. A place in the farm becomes the action
   * button (or prompt) once the farmer stands at it, since that is what to press next.
   */
  private tutorialTarget(step: TutorialStep, now: number): TutorialView['target'] {
    this.tutorialPoint = null;
    // v1.12: a step done with a tool points at that tool's button until it is in hand, so the
    // tools are learnt (with Auto the step still counts when it gets done).
    const s = this.state!;
    if (step.tool && s.selectedTool !== step.tool) return { kind: 'hud', key: `tool-${step.tool}` };
    const spot = step.target[this.input.device === 'touch' ? 'touch' : 'desktop'];
    if (!spot) return null;
    const world = (x: number, y: number, z: number): TutorialView['target'] => {
      this.tutorialPoint = new THREE.Vector3(x, y, z);
      return { kind: 'world' };
    };
    switch (spot) {
      case 'farmer':
        // Followed live in tutorialAnchor: the HUD only refreshes a few times a second.
        this.tutorialPoint = 'farmer';
        return { kind: 'world' };
      case 'plot': {
        const id = this.tutorialGuidePlot(now);
        const target = id ? this.interaction.get(id) : undefined;
        if (target) return world(target.x, this.world.heightAt(target.x, target.z) + 0.3, target.z);
        return this.interaction.get(this.interaction.focusedId)?.kind === 'plot' ? { kind: 'hud', key: 'action' } : null;
      }
      case 'market': {
        if (this.interaction.focusedId === spot) return { kind: 'hud', key: 'action' };
        const site = FACILITY_SITES[spot];
        return world(site.x, this.world.heightAt(site.x, site.z) + 2.2, site.z);
      }
      default:
        return { kind: 'hud', key: spot };
    }
  }

  /**
   * Where the tutorial's place in the farm is on the screen (CSS pixels), for the glowing
   * ring; off the screen, the nearest point on its edge and the direction to turn.
   */
  tutorialAnchor(): { x: number; y: number; onScreen: boolean } | null {
    if (!this.tutorialPoint || !this.renderer) return null;
    const v = this.tutorialPoint === 'farmer' ? this.player.position.clone().setY(this.player.position.y + 1) : this.tutorialPoint.clone();
    v.project(this.camera.camera);
    const r = this.renderer.canvas.getBoundingClientRect();
    // Behind the camera the projection flips; mirror it so the edge arrow points the right way.
    const behind = v.z > 1;
    const nx = behind ? -v.x : v.x;
    const ny = behind ? -v.y : v.y;
    const onScreen = !behind && Math.abs(nx) <= 0.92 && Math.abs(ny) <= 0.9;
    return { x: r.left + ((nx + 1) / 2) * r.width, y: r.top + ((1 - ny) / 2) * r.height, onScreen };
  }

  /** The tutorial's edge arrow: turns the camera towards the place it is about. */
  showTutorialPlace(): void {
    const p = this.tutorialPoint;
    if (!p || p === 'farmer') return;
    this.camera.turnToward(this.player.position, p.x, p.z);
  }

  // ---------------------------------------------------------------- the farm's places and tips (v1.8)

  /** The places as they are now (a building built, a gate opened, the language changed). */
  private refreshPlaces(): void {
    if (!this.state) return;
    this.places = guidePlaces(this.state);
    this.labels?.setPlaces(this.places.map((p) => ({ id: p.id, name: p.name, x: p.x, y: this.world.heightAt(p.x, p.z) + p.lift, z: p.z, muted: p.status !== 'open' })));
  }

  /** Names over the places near the farmer, on the ground and with nothing else going on. */
  private updateLabels(dt: number): void {
    if (!this.labels) return;
    if (this.state) {
      this.placesTimer -= dt;
      if (this.placesTimer <= 0) {
        this.placesTimer = 1;
        this.refreshPlaces();
      }
    }
    if (this.highlight && this.elapsed > this.highlight.until) this.highlight = null;
    const lit = this.highlight?.id ?? null;
    const on = this.mode === 'playing' && this.state !== null && !this.sleepSeq && !this.placing && this.panel === null && this.interaction.level === 'ground' && this.debugView === null && (this.settings.placeLabels || lit !== null);
    if (!on) {
      this.labels.hide();
      return;
    }
    // v1.10: the landing being fished from needs no name over the farmer's head.
    const fishingAt = this.fishingCtl.run ? `fishing:${this.fishingCtl.run.spot.id}` : null;
    const show = visibleLabels(this.places, this.player.position, lit).filter((s) => s.id !== fishingAt);
    this.labels.update(this.camera.camera, this.viewW, this.viewH, this.settings.placeLabels ? show : show.filter((s) => s.id === lit), lit, this.farmerBox(), this.hudBoxes());
  }

  /**
   * The cards and buttons over the game (quest card, tip, tutorial card, stick, action button),
   * read from the page about three times a second of real time (v1.9).
   */
  private hudBoxes(): ScreenBox[] {
    const now = performance.now();
    if (now - this.hudBoxAt < 300) return this.hudBoxCache;
    this.hudBoxAt = now;
    const root = this.container.ownerDocument;
    const at = this.container.getBoundingClientRect();
    const out: ScreenBox[] = [];
    for (const el of root.querySelectorAll(HUD_COVERS)) {
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      out.push({ x0: r.left - at.left - 4, x1: r.right - at.left + 4, y0: r.top - at.top - 4, y1: r.bottom - at.top + 4 });
    }
    this.hudBoxCache = out;
    return out;
  }

  /** The farmer on the screen (feet to hat), which no place's name may cover (v1.9). */
  private farmerBox(): ScreenBox[] {
    const cam = this.camera.camera;
    const feet = this.labelPoint.copy(this.player.position).project(cam);
    if (feet.z > 1 || feet.z < -1) return [];
    const fx = ((feet.x + 1) / 2) * this.viewW;
    const fy = ((1 - feet.y) / 2) * this.viewH;
    const head = this.labelPoint.copy(this.player.position).setY(this.player.position.y + 2.0).project(cam);
    const hy = ((1 - head.y) / 2) * this.viewH;
    const tall = Math.max(24, fy - hy);
    const half = Math.max(16, tall * 0.32);
    return [{ x0: fx - half, x1: fx + half, y0: fy - tall - 4, y1: fy + 4 }];
  }

  /**
   * Tips (v1.8), one at a time and never during the tutorial: what a thing or place is the first
   * time the farmer meets it, and, after a while with nothing done, what to do next.
   */
  private updateHints(dt: number, now: number, focusKind: string | null): void {
    this.hintTimer -= dt;
    if (this.hintTimer > 0) return;
    this.hintTimer = 0.4;
    const s = this.state!;
    if (this.hint && this.elapsed > this.hint.until) this.dismissHint();
    if (!this.settings.hints || s.tutorial.status === 'active') {
      this.dismissHint();
      return;
    }
    if (this.hint || this.panel !== null || this.backpackOpen || this.placing || this.elapsed - this.hintClosedAt < 3) return;
    const seen = this.settings.hintsSeen;
    const touch = this.input.device === 'touch';
    const thing = focusKind ? thingHint(focusKind, touch) : null;
    if (thing && !seen.includes(thing.id)) {
      this.showHint(thing, 'first');
      return;
    }
    if (this.interaction.level === 'ground') {
      const place = dueFirstVisit(this.places, this.player.position, seen);
      if (place) {
        this.showHint(placeHint(place, touch), 'first');
        return;
      }
    }
    const idle = this.elapsed - this.lastActivityAt;
    if (idle < WAIT_SUGGEST_S || this.elapsed - this.lastSuggestAt < SUGGEST_GAP_S) return;
    if (idle < IDLE_SUGGEST_S && !waitingOnCrops(s, now)) return;
    const recent = new Set([...this.suggested].filter(([, at]) => this.elapsed - at < SUGGEST_REPEAT_S).map(([id]) => id));
    const next = suggestion(s, now, recent);
    if (next) this.showHint(next, 'suggest');
  }

  private showHint(advice: Advice, kind: 'first' | 'suggest'): void {
    this.hint = { ...advice, kind, until: this.elapsed + (kind === 'first' ? FIRST_HINT_S : SUGGEST_HINT_S) };
    if (kind === 'first') void this.updateSettings({ hintsSeen: [...this.settings.hintsSeen, advice.id] });
    else {
      this.suggested.set(advice.id, this.elapsed);
      this.lastSuggestAt = this.elapsed;
    }
    this.store.patch({ hint: { id: advice.id, text: advice.text, placeId: advice.placeId, kind } });
  }

  dismissHint(): void {
    if (!this.hint) return;
    this.hint = null;
    this.hintClosedAt = this.elapsed;
    this.store.patch({ hint: null });
  }

  /** Turns the camera to a place and lights its label for a while (from a tip or the Guide). */
  showPlace(placeId: string): void {
    if (!this.state) return;
    this.refreshPlaces();
    const p = this.places.find((x) => x.id === placeId);
    if (!p) return;
    if (this.panel !== null) this.closePanel();
    this.camera.turnToward(this.player.position, p.x, p.z);
    this.highlight = { id: p.id, until: this.elapsed + HIGHLIGHT_S };
    this.dismissHint();
  }

  openGuide(tab: GuideTab = 'places', welcome = false): void {
    if (!this.state) return;
    this.syncTime();
    this.refreshPlaces();
    this.guideTab = tab;
    this.guideWelcome = welcome;
    this.openPanel('guide');
  }

  async resetHints(): Promise<void> {
    this.suggested.clear();
    await this.updateSettings({ hintsSeen: [], hints: true });
    this.toast(t('Tips will be shown again.'), 'info');
  }

  private guideView(s: GameState): Extract<PanelView, { kind: 'guide' }> {
    const at = this.player.position;
    const places = this.places
      .filter((p) => p.status !== 'locked' || p.id.startsWith('gate:'))
      .map((p) => ({ id: p.id, name: p.name, what: p.what, status: p.status, distance: Math.round(Math.hypot(p.x - at.x, p.z - at.z)) }));
    const touch = this.input.device === 'touch';
    return { kind: 'guide', places, activities: guideActivities(s, touch), tab: this.guideTab, touch, welcome: this.guideWelcome, regionsOpen: s.regions.length, regionsTotal: REGIONS.length };
  }

  /** The Next button of an info step in the tutorial. */
  nextTutorialStep(): void {
    const s = this.state;
    if (!s) return;
    const before = s.tutorial;
    s.tutorial = acknowledgeTutorialStep(before);
    if (s.tutorial === before) return;
    this.markDirty(true);
    if (s.tutorial.status === 'completed') this.toast(t('You’ve got the basics. Happy farming!'), 'success');
    this.publishHud(this.clock.now());
  }

  /**
   * The harvest step's "skip the wait" (v1.7): the quick crop closest to ready ripens at once, so
   * the harvest itself is still learnt; with nothing quick growing, the step is passed.
   */
  skipTutorialWait(): void {
    const s = this.state;
    if (!s || this.mode !== 'playing') return;
    if (currentTutorialStep(s.tutorial)?.event !== 'harvested') return;
    const now = this.clock.now();
    if (s.plots.some((p) => isReady(p, now))) return;
    const pick = tutorialRipenCandidate(s.plots, now);
    if (pick) {
      s.plots = s.plots.map((p) => (p.id === pick.plotId ? ripenPlot(p, now) : p));
      this.plots.sync(s.plots, now);
      this.markDirty(true);
    } else {
      this.tutorialEvent('harvested');
    }
    this.publishHud(now);
  }

  /** What the harvest step offers to skip, if nothing is ready yet (v1.7). */
  private tutorialSkip(step: TutorialStep, now: number): TutorialView['skip'] {
    const s = this.state!;
    if (step.event !== 'harvested' || s.plots.some((p) => isReady(p, now))) return null;
    const pick = tutorialRipenCandidate(s.plots, now);
    return pick ? { kind: 'ripen', seconds: Math.ceil(pick.remainingMs / 1000) } : { kind: 'step', seconds: null };
  }

  /** Points the tutorial arrow at whatever the current step is about. */
  private updateTutorialGuide(now: number): void {
    const step = currentTutorialStep(this.state!.tutorial);
    if (step?.event === 'sold') {
      const site = FACILITY_SITES.market;
      this.plots.setGuidePoint(this.interaction.focusedId === 'market' ? null : { x: site.x, y: 3.6, z: site.z });
      return;
    }
    this.plots.setGuide(this.tutorialGuidePlot(now));
  }

  /** The plot the current tutorial step is about. */
  private tutorialGuidePlot(now: number): string | null {
    const s = this.state!;
    const step = currentTutorialStep(s.tutorial);
    if (!step) return null;
    const want: Partial<Record<TutorialEvent, (p: Plot) => boolean>> = {
      tilled: (p) => p.state.kind === 'wild',
      planted: (p) => p.state.kind === 'tilled',
      watered: (p) => p.state.kind === 'planted' && p.state.wateredAt === null && !isReady(p, now),
      harvested: (p) => isReady(p, now),
    };
    const match = want[step.event];
    if (!match) return null;
    // The field steps point at field plots; the harvest at anything ripe.
    const type = step.event === 'harvested' ? null : 'field';
    let best: string | null = null;
    let bestD = Infinity;
    for (const p of s.plots) {
      if (!match(p)) continue;
      if (type && slotFor(p.id)?.type !== type) continue;
      const t = this.interaction.get(p.id);
      if (!t) continue;
      const d = Math.hypot(t.x - this.player.position.x, t.z - this.player.position.z);
      if (d < bestD) {
        bestD = d;
        best = p.id;
      }
    }
    // Hide the arrow over the plot already under the player's nose.
    return best && best !== this.interaction.focusedId ? best : null;
  }

  private cycleSeed(): void {
    const s = this.state!;
    const seeds = availableSeeds(s.backpack);
    if (seeds.length === 0) return;
    const i = seeds.findIndex((c) => c.id === s.selectedSeedCropId);
    s.selectedSeedCropId = seeds[(i + 1) % seeds.length]!.id;
    this.markDirty();
  }

  // ---------------------------------------------------------------- economy

  /** Advances production and the order board from timestamps; also used after loading. */
  private tickEconomy(now: number, announce: boolean): void {
    const s = this.state;
    if (!s) return;
    const sim = advanceSimulation(s, now);
    const worked = { report: sim.workers };
    const advanced = { completed: sim.completed };
    const next = sim.state;
    if (next !== s) {
      this.state = next;
      this.markDirty(true);
    }
    if (announce && worked.report.harvested + worked.report.collected + worked.report.sold > 0 && worked.report.rounds > 3) {
      const r = worked.report;
      this.toast(t('Your workers harvested {harvested}, collected {collected} and sold {sold} items.', { harvested: r.harvested, collected: r.collected, sold: r.sold }), 'info');
    }
    if (announce) {
      for (const c of advanced.completed) {
        const output = t(getItem(getRecipe(c.recipeId)?.output.itemId ?? '')?.name ?? 'Something');
        this.toast(t('{item} is ready at the {building}.', { item: output, building: t(getBuilding(c.buildingId)?.name ?? 'building').toLowerCase() }), 'success');
      }
    }
    this.syncFacilities(this.state!, now);
  }

  private syncFacilities(state: GameState, now: number): void {
    for (const a of facilityActivity(state, now)) {
      this.world.facilities.setBuilt(a.id, a.built);
      this.world.facilities.setActivity(a.id, a.working, a.ready);
    }
    this.world.facilities.showBarn(barnStock(state.warehouse.storage));
    const mill = state.buildings.find((b) => b.id === 'corn-mill');
    if (mill) this.world.facilities.showMill(millStock(mill));
    const kitchen = state.buildings.find((b) => b.id === 'sambal-kitchen');
    if (kitchen) this.world.facilities.showKitchen(kitchenShelf(kitchen.storage));
    this.world.setUnlockedRegions(state.regions);
    this.world.regionProps.setDiscovered(state.exploration.discovered);
    for (const f of FORAGE_SPOTS) this.world.regionProps.setForageReady(f.id, forageReadyIn(state, f.id, now) === 0);
    this.world.npcs.syncWorkers(state.workers.list);
    this.syncStructures(state);
  }

  /** Applies XP and quest progress for things the player did, and announces level-ups. */
  private progress(events: GameEvent[]): void {
    if (!this.state || events.length === 0) return;
    const r = applyEvents(this.state, events);
    this.state = r.state;
    this.announceLevels(r.levelUps);
    this.markDirty(true);
  }

  private announceLevels(levels: number[]): void {
    for (const level of levels) {
      const unlocks = unlocksAtLevel(level);
      const unlocked = unlocks.length ? ` ${t('Unlocked: {list}.', { list: unlocks.join(', ') })}` : '';
      this.toast(`${t('Level {level}! +{coins} coins.', { level, coins: 15 * level })}${unlocked}`, 'success');
    }
  }

  /** Commits a reward-paying action (quest, discovery, forage) and its events. */
  private claimWith(result: ClaimResult, events: GameEvent[] = []): void {
    if (!this.state) return;
    if (!result.ok) {
      this.toast(result.message, 'warning');
      return;
    }
    this.state = result.state;
    this.toast(result.message, 'success');
    this.announceLevels(result.levelUps);
    this.progress(events);
    this.markDirty(true);
    const now = this.clock.now();
    this.syncFacilities(this.state, now);
    this.publishHud(now);
  }

  openPanel(id: string): void {
    if (!this.state || this.mode !== 'playing') return;
    this.lastActivityAt = this.elapsed;
    this.tickEconomy(this.clock.now(), false);
    if (this.panel === 'market' && id !== 'market') this.leaveStallShot();
    this.panel = id;
    this.backpackOpen = false;
    this.interaction.cancelAutoMove(true);
    this.input.reset();
    this.input.enabled = false;
    this.player.setTool('none');
    if (id === 'market') this.standAtStall();
    this.publishHud(this.clock.now());
  }

  /** The stall's framing ends with its panel (closed, or another opened in its place). */
  private leaveStallShot(): void {
    this.camera.screenShift = { x: 0, y: 0 };
  }

  /** 0 the player's own camera, 1 the stall's view (eased in and out). */
  private stallBlend = 0;
  private readonly stallPose = (() => {
    // A camera, not a plain Object3D: only cameras look down their -z at the target.
    const o = new THREE.PerspectiveCamera();
    o.position.set(STALL_VIEW.from.x, STALL_VIEW.from.y, STALL_VIEW.from.z);
    o.lookAt(STALL_VIEW.to.x, STALL_VIEW.to.y, STALL_VIEW.to.z);
    return { position: o.position.clone(), quaternion: o.quaternion.clone() };
  })();

  /** Blends the camera from where the player has it to the stall's view, while serving. */
  private applyStallView(dt: number): void {
    const want = this.panel === 'market' && this.state !== null;
    this.stallBlend = Math.min(1, Math.max(0, this.stallBlend + (want ? dt : -dt) / STALL_VIEW.ease));
    if (this.stallBlend <= 0) return;
    const k = this.stallBlend * this.stallBlend * (3 - 2 * this.stallBlend);
    const cam = this.camera.camera;
    const ground = this.world.heightAt(STALL_VIEW.from.x, STALL_VIEW.from.z);
    this.stallAt.copy(this.stallPose.position).setY(this.stallPose.position.y + ground);
    cam.position.lerp(this.stallAt, k);
    cam.quaternion.slerp(this.stallPose.quaternion, k);
    cam.updateMatrixWorld();
  }

  private readonly stallAt = new THREE.Vector3();

  /**
   * v1.14: serving at the stall, the farmer stands behind its counter, facing the square; the
   * camera looks over the square from its east side, beside the stall's panel on the left: the
   * road the buyers come in on, the line and the buyer at the counter.
   */
  private standAtStall(): void {
    const at = MARKET.seller;
    this.player.place(at.x, at.z, at.face, this.world.heightAt(at.x, at.z));
    // The camera eases into STALL_VIEW (see applyStallView); the panel is on the left, so the
    // picture moves right by half the panel's share of the width (a quarter on a phone).
    const width = Math.max(1, this.renderer.canvas.clientWidth);
    const panel = (Math.min(STALL_VIEW.panel.max, STALL_VIEW.panel.share * width) + STALL_VIEW.panel.margin) / width;
    this.camera.screenShift = { x: -Math.min(0.28, panel / 2), y: 0 };
  }

  closePanel(): void {
    if (this.panel === null) return;
    if (this.panel === 'market') this.leaveStallShot();
    this.panel = null;
    this.input.reset();
    this.input.enabled = this.mode === 'playing';
    this.publishHud(this.clock.now());
  }

  /** Brings workers, production and orders up to now before the player acts. */
  private syncTime(): void {
    if (this.state) this.tickEconomy(this.clock.now(), false);
  }

  /** Commits an economy action, or explains why it couldn’t happen. */
  private commit(result: EconomyResult, event?: TutorialEvent, events: GameEvent[] = []): void {
    if (!this.state) return;
    if (!result.ok) {
      this.toast(result.message, 'warning');
      return;
    }
    if (result.state.coins > this.state.coins) this.audio?.playEffect('coin');
    this.state = result.state;
    this.toast(result.message, 'success');
    if (event) this.tutorialEvent(event);
    this.progress(events);
    this.markDirty(true);
    const now = this.clock.now();
    this.syncFacilities(this.state, now);
    this.publishHud(now);
  }

  moveItem(itemId: string, quantity: number, from: 'backpack' | 'warehouse', to: 'backpack' | 'warehouse'): void {
    if (!this.state) return;
    this.syncTime();
    this.commit(moveItems(this.state, itemId, quantity, from, to), undefined, to === 'warehouse' ? [{ type: 'store', quantity }] : []);
  }

  storeHarvest(): void {
    if (!this.state) return;
    this.syncTime();
    const before = totalItems(this.state.warehouse.storage);
    const r = storeHarvest(this.state);
    const moved = r.ok ? totalItems(r.state.warehouse.storage) - before : 0;
    this.commit(r, undefined, moved > 0 ? [{ type: 'store', quantity: moved }] : []);
  }

  upgradeBarn(): void {
    if (this.state) this.commit(upgradeWarehouse(this.state));
  }

  sellToMiddleman(itemId: string, quantity: number): void {
    if (!this.state) return;
    this.syncTime();
    const before = this.state.coins;
    const r = sellToMiddleman(this.state, itemId, quantity, this.clock.now());
    this.commit(r, 'sold', r.ok ? [{ type: 'sell', itemId, quantity, coins: r.state.coins - before }] : []);
  }

  buy(itemId: string, quantity: number): void {
    if (this.state) this.commit(buyItem(this.state, itemId, quantity));
  }

  deliverOrder(orderId: string): void {
    if (!this.state) return;
    this.syncTime();
    const reward = this.state.orders.active.find((o) => o.id === orderId)?.reward ?? 0;
    this.commit(deliverOrder(this.state, orderId, this.clock.now()), undefined, [{ type: 'deliver', reward }]);
  }

  discardOrder(orderId: string): void {
    if (this.state) this.commit(discardOrder(this.state, orderId, this.clock.now()));
  }

  queueRecipe(buildingId: string, recipeId: string): void {
    if (!this.state) return;
    this.syncTime();
    this.commit(queueRecipe(this.state, buildingId, recipeId, this.clock.now()));
  }

  makeByHand(buildingId: string, recipeId: string, quality: CraftQuality): void {
    if (!this.state) return;
    this.syncTime();
    // v1.13: perfect batches in a row; every third gives one more.
    const streak = nextStreak(this.craftStreak, quality);
    const r = makeByHand(this.state, buildingId, recipeId, quality, undefined, streak.bonus);
    if (r.ok) {
      this.craftStreak = streak.count;
      this.store.patch({ craftStreak: streak });
    }
    const itemId = getRecipe(recipeId)?.output.itemId ?? '';
    // What is made by hand counts as collected from the building, for quests and XP.
    this.commit(r, undefined, r.ok && r.made ? [{ type: 'collect', itemId, quantity: r.made }] : []);
  }

  // ---------------------------------------------------------------- quests, regions, workers

  toggleJournal(open?: boolean): void {
    if (!this.state) return;
    const show = open ?? this.panel !== 'journal';
    if (show) {
      this.syncTime();
      this.openPanel('journal');
    } else this.closePanel();
  }

  claimMainQuest(questId: string): void {
    if (!this.state) return;
    this.syncTime();
    this.claimWith(claimMain(this.state, questId));
  }

  acceptSideQuest(questId: string): void {
    if (this.state) this.claimWith(acceptSide(this.state, questId));
  }

  abandonSideQuest(questId: string): void {
    if (this.state) this.claimWith(abandonSide(this.state, questId));
  }

  claimSideQuest(questId: string): void {
    if (!this.state) return;
    this.syncTime();
    this.claimWith(claimSide(this.state, questId));
  }

  claimDailyQuest(questId: string): void {
    if (!this.state) return;
    this.syncTime();
    this.claimWith(claimDaily(this.state, questId));
  }

  unlockRegion(regionId: string): void {
    if (!this.state || !getRegion(regionId as RegionId)) return;
    this.commit(unlockRegion(this.state, regionId as RegionId), undefined, [{ type: 'unlock-region', regionId }]);
  }

  hireWorker(kind: WorkerKind): void {
    if (!this.state) return;
    this.syncTime();
    this.commit(hireWorker(this.state, kind, this.clock.now()), undefined, [{ type: 'hire' }]);
  }

  assignWorker(workerId: string, assignment: string | null): void {
    if (!this.state) return;
    this.syncTime();
    this.commit(assignWorker(this.state, workerId, assignment, this.clock.now()));
  }

  setWorkerOptions(workerId: string, patch: { replant?: boolean; recipeId?: string | null; keep?: number }): void {
    if (!this.state) return;
    this.syncTime();
    this.commit(setWorkerOptions(this.state, workerId, patch));
  }

  upgradeWorker(workerId: string): void {
    if (this.state) this.commit(upgradeWorker(this.state, workerId));
  }

  collect(buildingId: string, destination: 'backpack' | 'warehouse'): void {
    if (!this.state) return;
    this.syncTime();
    const before = this.state.buildings.find((b) => b.id === buildingId)?.storage;
    const r = collectProducts(this.state, buildingId, destination, this.clock.now());
    const events: GameEvent[] = [];
    if (r.ok && before) {
      const after = r.state.buildings.find((b) => b.id === buildingId)!.storage;
      for (const st of before.stacks) {
        const left = after.stacks.filter((x) => x.itemId === st.itemId).reduce((n, x) => n + x.quantity, 0);
        const had = before.stacks.filter((x) => x.itemId === st.itemId).reduce((n, x) => n + x.quantity, 0);
        if (had - left > 0 && !events.some((e) => e.type === 'collect' && e.itemId === st.itemId)) events.push({ type: 'collect', itemId: st.itemId, quantity: had - left });
      }
    }
    this.commit(r, undefined, events);
  }

  buildFacility(buildingId: string): void {
    if (!this.state) return;
    this.commit(buildFacility(this.state, buildingId), undefined, [{ type: 'build', buildingId }]);
  }

  upgradeFacility(buildingId: string): void {
    if (this.state) this.commit(upgradeFacility(this.state, buildingId));
  }


  /**
   * Moves this farm’s time forward and processes everything due, through the same catch-up
   * as returning to the game: workers, production, animals, orders, daily tasks. Crops,
   * weather and daylight follow because they are derived from the clock. Used by sleeping.
   */
  private advanceGameTime(ms: number): number {
    if (!this.state || !(ms > 0)) return this.clock.now();
    const now = this.clock.advance(ms);
    this.tickEconomy(now, false);
    this.plots.sync(this.state.plots, now);
    this.syncFacilities(this.state, now);
    this.updateEnvironment(now, 0);
    this.markDirty(true);
    this.publishHud(now);
    return now;
  }

  /**
   * Camera and farmer state for automated tests, plus a time skip that uses the game’s own
   * time advancement. Enabled only with ?debug in the address or localStorage
   * `kebun-debug` = "1".
   */
  private exposeDiagnostics(): void {
    let enabled = false;
    try {
      enabled = new URLSearchParams(window.location.search).has('debug') || window.localStorage.getItem('kebun-debug') === '1';
    } catch {
      enabled = false;
    }
    if (!enabled) return;
    (window as unknown as { __kebunDebug?: unknown }).__kebunDebug = {
      /**
       * v1.13: the farm seen from straight above, `size` metres across, centred on (x, z): a map
       * for checking the village's layout (a JPEG data URL of the canvas).
       */
      mapShot: (size = 90, x = 0, z = 0) => {
        if (!this.renderer) return '';
        const canvas = this.renderer.canvas;
        const aspect = canvas.width / Math.max(1, canvas.height);
        const cam = new THREE.OrthographicCamera((-size / 2) * aspect, (size / 2) * aspect, size / 2, -size / 2, 1, 600);
        cam.position.set(x, 220, z);
        cam.up.set(0, 0, -1);
        cam.lookAt(x, 0, z);
        // Without the haze, which would whiten everything seen from that high.
        const fog = this.renderer.scene.fog;
        this.renderer.scene.fog = null;
        this.renderer.renderer.render(this.renderer.scene, cam);
        const url = canvas.toDataURL('image/jpeg', 0.88);
        this.renderer.scene.fog = fog;
        return url;
      },
      /**
       * v1.14: a buyer straight at the stall's counter, waiting (of this kind if given), for tests
       * that serve one without waiting for one to walk up.
       */
      summonBuyer: (kind?: BuyerKind) => this.summonBuyer(this.clock.now(), kind ?? null),
      /** v1.14: the line at the stall, today's count, and when the next buyer sets off. */
      market: () => ({
        line: this.stallLine.map((q) => ({ id: q.buyer.id, name: q.buyer.name, slot: q.slot, state: q.state })),
        today: this.marketDay.count,
        nextInMs: Math.round(this.nextArrivalAt - this.clock.now()),
        walkers: this.crowd.buyerPositions(),
      }),
      /** The next buyer at the stall is of this kind (v1.13), then they come as they will. */
      nextBuyerKind: (kind: BuyerKind) => {
        this.nextBuyerKind = kind;
      },
      /** The buyer at the stall now (v1.13): kind, what they want and their prices. */
      buyer: () => (this.buyer ? { kind: this.buyer.kind, itemId: this.buyer.itemId, quantity: this.buyer.quantity, offer: this.buyer.offer, max: this.buyer.max, price: this.buyer.price } : null),
      /** Opens a panel (a facility, building, journal...) without walking there (v1.12). */
      open: (id: string) => this.openPanel(id),
      /** Sowing (v1.12): drops the next seed as if pressed `ms` after the sowing began. */
      sowAt: (ms: number) => {
        if (this.sowing) this.interact(this.sowing.startedAt + ms);
        return this.sowing ? { filled: this.sowing.filled, misses: this.sowing.misses } : null;
      },
      camera: () => {
        const dir = this.camera.camera.getWorldDirection(new THREE.Vector3());
        // v1.14.1: the picture's shape as drawn (a perspective matrix's [5] over [0]), to check it
        // matches the canvas's.
        const m = this.camera.camera.projectionMatrix.elements;
        const canvas = this.renderer.canvas;
        return { yaw: this.camera.yaw, pitch: this.camera.pitch, zoom: this.camera.zoom, lookY: dir.y, y: this.camera.camera.position.y, drawnAspect: m[5]! / m[0]!, canvasAspect: canvas.clientWidth / Math.max(1, canvas.clientHeight) };
      },
      player: () => ({ x: this.player.position.x, y: this.player.position.y, z: this.player.position.z, facing: this.player.facing, pose: this.player.visualPose() }),
      house: () => ({ open: this.world.farmhouse.isOpen, level: this.interaction.level }),
      /** v1.8: the place labels on screen, the tip showing, and a way to skip the wait for a suggestion. */
      labels: () => this.labels?.shownIds() ?? [],
      hint: () => this.hint && { id: this.hint.id, kind: this.hint.kind, text: this.hint.text, placeId: this.hint.placeId },
      // v1.10: fishing, for end-to-end tests (the tug v1.11).
      fishing: () => {
        const run = this.fishingCtl.run;
        if (!run) return { ended: this.fishingEnded };
        return { spot: run.spot.id, phase: run.phase, fish: run.fish?.id ?? null, distance: run.tug?.distance ?? null, tension: run.tug?.tension ?? null, thrashing: run.tug?.thrashing ?? null, ended: this.fishingEnded };
      },
      fishCaught: () => (this.state ? { ...this.state.fishing.caught } : {}),
      /** Where the rod's tip is now (for framing a picture). */
      rodTip: () => {
        const p = this.player.rig.rodTip.getWorldPosition(new THREE.Vector3());
        return { x: p.x, y: p.y, z: p.z };
      },
      /** The fish bites now (no waiting in tests). */
      fishBite: () => {
        const run = this.fishingCtl.run;
        if (run && run.phase === 'wait') run.until = this.elapsed;
      },
      /**
       * The fish on the line stays calm for `seconds` (or starts thrashing now with `thrash`),
       * and is `distance` out: a slow test machine can't time a hand to a thrash.
       */
      fishTug: (o: { calm?: number; thrash?: boolean; distance?: number; tension?: number }): boolean => {
        const tug = this.fishingCtl.run?.tug;
        if (!tug) return false;
        if (o.thrash) Object.assign(tug, { thrashing: true, phaseT: 1, phaseLeft: 2, power: 1 });
        else if (o.calm !== undefined) Object.assign(tug, { thrashing: false, phaseT: 0, phaseLeft: o.calm });
        if (o.distance !== undefined) tug.distance = o.distance;
        if (o.tension !== undefined) tug.tension = o.tension;
        return true;
      },
      idle: () => {
        this.lastActivityAt = -Infinity;
        this.lastSuggestAt = -Infinity;
        this.hintClosedAt = -Infinity;
      },
      /** The weather play started with, and the time it was worked out for (the farm's, not the device's). */
      startWeather: () => this.startEnv,
      /** The morning card alone, for looking at it (no night passes). */
      wakeCard: (lines: string[] = []) => this.store.patch({ wake: { time: '06:00', lines } }),
      /** The walk-in buildings (v1.5): whether each is open (roof faded) and its furniture drawn. */
      buildings: () => this.world.buildings.map((b) => ({ id: b.id, open: b.isOpen, detail: b.detail.visible, enabled: b.enabled })),
      /** Whether anything solid stands between the camera and the farmer's head. */
      cameraClear: () => {
        const head = this.player.position.clone().add(new THREE.Vector3(0, 1.5, 0));
        const from = this.camera.camera.position.clone();
        const dir = head.clone().sub(from);
        const ray = new THREE.Raycaster(from, dir.clone().normalize(), 0.05, dir.length() - 0.25);
        const solid: THREE.Object3D[] = [this.world.farmhouse.group, ...this.world.buildings.map((b) => b.root), this.world.facilities.group];
        const hit = ray.intersectObjects(solid, true).find((h) => h.object.visible && isShown(h.object) && !isFaded(h.object));
        return hit ? { clear: false, hit: hit.object.name || hit.object.parent?.name || 'mesh', distance: hit.distance } : { clear: true };
      },
      /** Villagers and workers (v1.6): where each is, what they're doing, whether they're out on the farm. */
      npcs: () => this.world.npcs.snapshot(),
      /** Milliseconds per frame spent moving villagers and workers (smoothed). */
      npcMs: () => this.npcMs,
      /** Makes it rain on the farm (true), stop (false) or follow the weather again (null). */
      forceRain: (on: boolean | null) => {
        this.debugRain = on;
        this.updateEnvironment(this.clock.now(), 0);
      },
      /** How many hired workers are lying down to rest in the worker hut. */
      restingWorkers: () => this.state?.workers.list.filter((w) => this.world.npcs.isResting(`worker:${w.id}`)).length ?? 0,
      view: (from: [number, number, number] | null, to?: [number, number, number]) => {
        this.debugView = from && to ? { from, to } : null;
      },
      /** Positions of the first few instances of a scattered kind (e.g. 'veg:fern'). */
      instances: (name: string, count = 5) => {
        const out: Array<[number, number, number]> = [];
        this.world.root.traverse((o) => {
          if (!(o instanceof THREE.InstancedMesh) || o.name !== name) return;
          const m = new THREE.Matrix4();
          for (let i = 0; i < Math.min(count, o.count); i++) {
            o.getMatrixAt(i, m);
            out.push([m.elements[12]!, m.elements[13]!, m.elements[14]!]);
          }
        });
        return out;
      },
      advanceTime: (ms: number) => this.advanceGameTime(Math.round(ms)),
      /** The farm clock (wall clock plus the save's offset): what weather, seasons and prices follow. */
      now: () => this.clock.now(),
      /** The building preview while placing: its cell, whether it may go there, and whether it was put somewhere. */
      placing: () => (this.placing ? { gx: this.placing.gx, gz: this.placing.gz, rot: this.placing.rot, valid: this.placing.valid, reason: this.placing.reason, anchored: this.placing.anchor !== null } : null),
      /** Where a point of the world is on the page (CSS pixels), and the ground height there. */
      toScreen: (x: number, z: number, lift = 0) => {
        const v = new THREE.Vector3(x, this.world.heightAt(x, z) + lift, z).project(this.camera.camera);
        const r = this.renderer.canvas.getBoundingClientRect();
        return { x: r.left + ((v.x + 1) / 2) * r.width, y: r.top + ((1 - v.y) / 2) * r.height };
      },
      /** Turns the camera (not the farmer) to look from the farmer towards a point, so it is on screen. */
      lookToward: (x: number, z: number) => {
        this.camera.yaw = Math.atan2(-(x - this.player.position.x), -(z - this.player.position.z));
      },
      /** The tutorial's state; with a step id, jumps there (for screenshots and tests). */
      tutorial: (id?: string) => {
        const s = this.state;
        if (!s) return null;
        const index = id ? TUTORIAL_STEPS.findIndex((step) => step.id === id) : -1;
        if (index >= 0) {
          s.tutorial = { ...s.tutorial, status: 'active', stepIndex: index };
          this.publishHud(this.clock.now());
        }
        return { ...s.tutorial, id: currentTutorialStep(s.tutorial)?.id ?? null };
      },
      /**
       * v1.7: the birds at the sawah; with a paddy, a flock comes down on it now (for tests), and
       * with `t`, as if it had been there that many seconds of play already (tests can't count on
       * play time keeping up with the clock on a slow machine: a frame counts for 0.1 s at most).
       */
      birds: (plotId?: string, t = 0) => {
        if (plotId) this.birds.flock = { plotId, phase: t >= 1.6 ? 'feeding' : 'landing', t, leftBecause: null };
        return { flock: this.birds.flock ? { ...this.birds.flock } : null, nextRoll: this.birds.nextRoll, cooldown: this.birds.cooldown };
      },
      /** v1.7: how long the pump still runs, and the embung's water level. */
      pump: () => ({ left: this.pumpLeft, water: this.world.waterLevel }),
      /** v1.7: moves the clock on to the start of the next rainy or dry season (for tests). */
      toSeason: (id: 'rainy' | 'dry') => {
        const now = this.clock.now();
        const s = seasonAt(now);
        const ms = s.id === id ? 0 : s.endsAt - now + 60_000;
        if (ms > 0) this.advanceGameTime(ms);
        return seasonAt(this.clock.now()).id;
      },
      /** The watering can and the well's bucket. */
      well: () => ({ water: this.state?.wateringCan.water ?? null, busy: this.world.wellBucket.busy, depth: this.world.wellBucket.depth, full: this.world.wellBucket.full, pose: this.player.visualPose() }),
      /** The real torch lights: which flame each one is on and how bright it is now. */
      lights: () => ({ budget: this.structures.lights.budget, sources: this.structures.lightSources.map((s) => s.id), lights: this.structures.lights.state() }),
    };
  }

  /** Optional on-screen performance numbers, for checking real devices. */
  private sampleStats(dt: number): void {
    if (!this.settings.showStats) {
      if (this.store.get().stats) this.store.patch({ stats: null });
      return;
    }
    this.statsFrames += 1;
    this.statsTimer += dt;
    if (this.statsTimer < 0.5) return;
    const info = this.renderer.renderer.info.render;
    this.store.patch({ stats: { fps: Math.round(this.statsFrames / this.statsTimer), calls: info.calls, triangles: info.triangles, scale: Math.round(this.renderer.pixelRatio * 100) / 100 } });
    this.statsFrames = 0;
    this.statsTimer = 0;
  }

  // ---------------------------------------------------------------- save files

  async exportSave(): Promise<string | null> {
    if (!this.savesAvailable) return null;
    if (this.state) await this.saveNow();
    const record = await this.saves.exportRecord();
    return record ? exportSaveText(record, Date.now()) : null;
  }

  previewImport(text: string): ImportResult {
    return parseSaveText(text);
  }

  async importSave(text: string): Promise<boolean> {
    if (this.mode !== 'menu' || !this.savesAvailable) return false;
    const parsed = parseSaveText(text);
    if (!parsed.ok) {
      this.toast(parsed.message, 'warning');
      return false;
    }
    try {
      // Saved like any other save: validated, and the previous save kept as the backup.
      await this.saves.save(parsed.state, parsed.summary.savedAt);
    } catch (error) {
      console.error('Import failed', error);
      this.toast(t('The save couldn’t be stored.'), 'warning');
      return false;
    }
    this.loadedState = { state: parsed.state, recovered: false };
    this.loadedSavedAt = parsed.summary.savedAt;
    this.plots.sync(parsed.state.plots, this.clock.now());
    this.syncFacilities(parsed.state, this.clock.now());
    this.store.patch({ hasSave: true, lastSavedAt: parsed.summary.savedAt, saveProblem: null });
    this.toast(t('Save imported. Press Continue to play it.'), 'success');
    return true;
  }

  // ---------------------------------------------------------------- sleeping

  private wakeTimer: ReturnType<typeof setTimeout> | null = null;

  /**
   * Goes to bed (from the confirmation panel): the farmer walks to the side of the bed, lies
   * down, and sleeps; the farm clock moves to the wake time and everything due is processed
   * once through the shared simulation step; the farm is saved; at dawn the farmer gets up
   * beside the bed. The rule is checked here, not only in the interface.
   */
  async sleep(): Promise<void> {
    if (!this.state || this.mode !== 'playing' || this.panel !== 'sleep' || this.sleepSeq) return;
    const start = this.clock.now();
    const check = canSleep(start);
    if (!check.ok) {
      this.closePanel();
      this.toast(check.reason, 'info');
      return;
    }
    this.closePanel();
    this.chop = null;
    this.queuedInteract = false;
    this.interaction.cancelAutoMove(true);
    this.input.enabled = false;
    this.input.reset();
    this.sleepSeq = { stage: 'walk', t: 0, before: this.overnightCounts(start), started: false };
    this.store.patch({ sleeping: 'settling', chopSwing: null });
  }

  private overnightCounts(now: number): { ready: number; products: number } {
    const s = this.state!;
    return {
      ready: s.plots.filter((p) => plotIsReady(p, now)).length,
      products: s.buildings.reduce((n, b) => n + totalItems(b.storage), 0) + s.structures.reduce((n, x) => n + (x.house ? totalItems(x.house.storage) : 0), 0),
    };
  }

  private updateSleep(dt: number): void {
    const seq = this.sleepSeq!;
    seq.t += dt;
    const p = this.player.position;
    const heightAt = (x: number, z: number): number => this.world.heightAt(x, z);
    switch (seq.stage) {
      case 'walk': {
        // Straight to the side of the bed; the room is small and the prompt only shows nearby.
        const spot = bedSideSpot();
        const dx = spot.x - p.x;
        const dz = spot.z - p.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.08 || seq.t > 5) {
          // Onto the spot itself, so the farmer gets up (and is saved) exactly there, not a few
          // centimetres short of it (v1.6.1); if something kept them from it, only when it's clear.
          if (d > 0 && !this.world.colliders.some((c) => overlaps(spot, PLAYER.radius, c))) this.player.place(spot.x, spot.z, this.player.facing, heightAt(spot.x, spot.z));
          seq.stage = 'turn';
          seq.t = 0;
          this.player.idle(dt);
          break;
        }
        const speed = Math.min(1, d / 0.6 + 0.3);
        this.player.update(dt, { x: (dx / d) * speed, z: (dz / d) * speed }, false, this.world.colliders, this.world.bounds, heightAt);
        break;
      }
      case 'turn': {
        const bed = bedCentre();
        this.player.faceTowards(bed.x, bed.z, dt, 14);
        this.player.idle(dt);
        if (seq.t > 0.35) {
          // Tools down, hat off onto the chest, and into bed.
          this.player.setTool('none');
          this.player.rig.setHatVisible(false);
          this.world.farmhouse.setHatOnChest(true);
          this.player.lieDown(bedLyingPose());
          seq.stage = 'lie';
          seq.t = 0;
        }
        break;
      }
      case 'lie':
        this.player.idle(dt);
        if (this.player.isLying) {
          this.world.farmhouse.setSleeping(true);
          this.store.patch({ sleeping: 'asleep' });
          seq.stage = 'asleep';
          seq.t = 0;
        }
        break;
      case 'asleep':
        this.player.idle(dt);
        // Once the night has fallen over the screen, the time passes, once.
        if (seq.t > 1.0 && !seq.started) {
          seq.started = true;
          void this.passTheNight(seq.before);
        }
        break;
      case 'wake':
        this.player.idle(dt);
        break;
      case 'getup':
        this.player.idle(dt);
        if (!this.player.inBed) {
          this.player.rig.setHatVisible(true);
          this.world.farmhouse.setHatOnChest(false);
          this.player.setTool(TOOL_VISUAL[this.state!.selectedTool]);
          this.sleepSeq = null;
          this.store.patch({ sleeping: 'none' });
          if (this.mode === 'playing' && this.panel === null) this.input.enabled = true;
        }
        break;
    }
  }

  /** Moves the farm to the wake time through the shared step, saves, and greets the morning. */
  private async passTheNight(before: { ready: number; products: number }): Promise<void> {
    const start = this.clock.now();
    // Checked again: the walk to bed took a little time.
    const check = canSleep(start);
    const plan = sleepPlan(start);
    const now = check.ok ? this.advanceGameTime(plan.durationMs) : start;
    await this.saveNow();
    if (!this.sleepSeq || !this.state) return;
    const after = this.overnightCounts(now);
    const lines: string[] = [];
    const crops = after.ready - before.ready;
    const products = after.products - before.products;
    if (crops > 0) lines.push(crops === 1 ? t('1 crop is ready to harvest.') : t('{n} crops are ready to harvest.', { n: crops }));
    if (products > 0) lines.push(products === 1 ? t('1 product is waiting to be collected.') : t('{n} products are waiting to be collected.', { n: products }));
    if (lines.length === 0) lines.push(check.ok ? t('The farm rested with you.') : t('You dozed off for a moment.'));
    this.sleepSeq.stage = 'wake';
    this.sleepSeq.t = 0;
    this.store.patch({ wake: { time: check.ok ? plan.wakeLabel : plan.nowLabel, lines }, sleeping: 'settling' });
    if (this.wakeTimer) clearTimeout(this.wakeTimer);
    this.wakeTimer = setTimeout(() => this.dismissWake(), WAKE_CARD_MS);
  }

  dismissWake(): void {
    if (this.wakeTimer) clearTimeout(this.wakeTimer);
    this.wakeTimer = null;
    if (!this.store.get().wake) return;
    this.store.patch({ wake: null });
    if (this.sleepSeq?.stage === 'wake') {
      // Up again, beside the bed; control returns once standing.
      this.sleepSeq.stage = 'getup';
      this.sleepSeq.t = 0;
      this.world.farmhouse.setSleeping(false);
      this.player.getUp(bedSideSpot().yaw);
    } else if (this.mode === 'playing' && this.panel === null) this.input.enabled = true;
  }

  /** Leaves any bed or sleep state at once (new game, continue, quitting to the menu). */
  private resetSleep(): void {
    this.sleepSeq = null;
    if (this.wakeTimer) clearTimeout(this.wakeTimer);
    this.wakeTimer = null;
    this.player.clearBed();
    this.player.rig.setHatVisible(true);
    this.world.farmhouse.setSleeping(false);
    this.world.farmhouse.setHatOnChest(false);
    this.store.patch({ sleeping: 'none', wake: null });
  }

  /**
   * Which level the farmer is on (interaction targets follow): the ground, up in the farmhouse,
   * or inside a walk-in building (v1.5). A building the farmer is in, or about to step into,
   * is open: roof and upper walls faded and out of the camera's way.
   */
  private updateHouseView(): void {
    const { x, z } = this.player.position;
    const up = isOnFarmhouse(x, z);
    const building = up ? null : this.world.buildingAt(x, z);
    this.interaction.level = up ? 'house' : (building?.id ?? 'ground');
    const open = up || (farmhouseFloorAt(x, z) ?? 0) > 0.6;
    if (open !== this.world.farmhouse.isOpen) this.world.farmhouse.setOpen(open);
    for (const b of this.world.buildings) {
      const wants = b.wantsOpen(x, z);
      if (wants !== b.isOpen) b.setOpen(wants);
    }
  }

  // ---------------------------------------------------------------- environment

  private envRaining = false;
  /** Whether it rains on the lowland farm, where the villagers are (v1.6). */
  private lowlandRain = false;
  /** The time the light and weather were last worked out for, and what play started with (diagnostics). */
  private envAt = 0;
  private startEnv: { rain: boolean; at: number } | null = null;
  /** Rain forced on or off from the debug hooks (tests and screenshots); null follows the weather. */
  private debugRain: boolean | null = null;
  /** Time spent on villagers per frame, smoothed (diagnostics). */
  private npcMs = 0;
  private readonly npcFrustum = new THREE.Frustum();
  private readonly npcMatrix = new THREE.Matrix4();
  private readonly npcPoint = new THREE.Vector3();
  private readonly labelPoint = new THREE.Vector3();
  private hudBoxAt = -Infinity;
  /** Fishing (v1.10): the session at a spot, and where the line runs. */
  private readonly fishingCtl = new FishingController();
  private readonly rodTipAt = new THREE.Vector3();
  private readonly bobAt = new THREE.Vector3();
  private readonly shoreAt = new THREE.Vector3();
  private nextStepAt = -1;
  private nextStepView: UiSnapshot['nextStep'] = null;
  private hudBoxCache: ScreenBox[] = [];

  /** Whether the camera can see a point of the farm (villagers only skip ahead where it can't). */
  private readonly npcVisible = (p: { x: number; z: number }): boolean => {
    const cam = this.camera.camera.position;
    if (Math.hypot(p.x - cam.x, p.z - cam.z) > 75) return false;
    this.npcPoint.set(p.x, this.world.heightAt(p.x, p.z) + 1, p.z);
    return this.npcFrustum.containsPoint(this.npcPoint) || this.npcPoint.distanceTo(cam) < 4;
  };

  /**
   * Villagers and workers go about their day (v1.6). Their interaction targets follow them,
   * are hidden while they're gone home, and count for a little less while they walk past.
   */
  private updateVillagers(dt: number, now: number): void {
    const cam = this.camera.camera;
    cam.updateMatrixWorld();
    this.npcMatrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this.npcFrustum.setFromProjectionMatrix(this.npcMatrix);
    const player = { x: this.player.position.x, z: this.player.position.z };
    const t0 = performance.now();
    const talkingTo = this.panel?.startsWith('npc:') ? this.panel : null;
    this.world.npcs.update(dt, { now, player, colliders: this.world.npcColliders, bounds: this.world.bounds, raining: this.lowlandRain, visible: this.npcVisible, talkingTo });
    this.npcMs += (performance.now() - t0 - this.npcMs) * 0.05;
    for (const t of this.npcTargets) {
      const p = this.world.npcs.positionOf(t.id);
      if (p) {
        t.x = p.x;
        t.z = p.z;
      }
      t.hidden = !this.world.npcs.isPresent(t.id);
      // A building or a plot beside a villager keeps the prompt; tap the villager to talk.
      t.bias = this.world.npcs.isWalking(t.id) ? 0.8 : 0.3;
    }
    // Walking up to a villager who is on the move: aim for where they are now.
    const goal = this.interaction?.goal;
    if (goal?.targetId.startsWith('npc:')) {
      const t = this.interaction.get(goal.targetId);
      if (!t || t.hidden) this.interaction.cancelAutoMove(true);
      else {
        const dx = player.x - t.x;
        const dz = player.z - t.z;
        const d = Math.hypot(dx, dz) || 1;
        goal.x = t.x + (dx / d) * t.reach * 0.6;
        goal.z = t.z + (dz / d) * t.reach * 0.6;
      }
    }
  }

  /** Time of day and weather where the farmer stands; drives light, rain, villagers and sound. */
  private updateEnvironment(now: number, dt: number): void {
    void dt;
    const phase = dayPhase(now);
    const region = regionAt(this.player?.position.x ?? 0, this.player?.position.z ?? 0);
    const forced = this.debugRain;
    const weather = forced === null ? weatherAt(region, now) : forced ? 'rain' : 'sunny';
    const light = daylight(phase);
    this.night = Math.max(0, 1 - light * 2.5);
    this.envRaining = weather === 'rain';
    this.lowlandRain = forced ?? weatherAt('tropical-lowland', now) === 'rain';
    this.envAt = now;
    this.renderer.setEnvironment({ phase, daylight: light, cloud: weather === 'sunny' ? 0 : weather === 'cloudy' ? 0.55 : 0.85, rain: weather === 'rain' });
    this.audio?.update(ambienceMix(phase, weather));
    // In the farmhouse: the lamp after dark, the stove at mealtimes, the calendar (v1.5).
    this.world.farmhouse.setTimeOfDay(phase, this.night);
    const season = seasonAt(now);
    this.world.farmhouse.setCalendar(season.id, season.day, SEASON_DAYS);
    this.audio?.setMachine(this.world.facilities.millWorking ? machineLevel(this.player?.position, FACILITY_SITES['corn-mill']) : 0);
  }

  private envView(now: number): UiSnapshot['env'] {
    const phase = dayPhase(now);
    const region = regionAt(this.player.position.x, this.player.position.z);
    const weather = weatherAt(region, now);
    const next = nextWeatherChange(region, now);
    const label = (w: string): string => (w === 'rain' ? t('Rain') : w === 'cloudy' ? t('Clouds') : t('Sun'));
    const season = seasonAt(now);
    const following = season.id === 'rainy' ? 'dry' : 'rainy';
    return {
      time: clockLabel(phase),
      period: timeOfDay(phase),
      weather,
      next: next ? t('{weather} in {time}', { weather: label(next.weather), time: formatDuration(next.at - now) }) : null,
      season: { id: season.id, day: season.day, days: SEASON_DAYS, next: t('{season} in {time}', { season: t(SEASON_NAMES[following]), time: formatDuration(season.endsAt - now) }) },
    };
  }

  /**
   * When the season turns while the farmer plays: a message saying what it means, and the
   * ground takes its colour (a little straw-yellow in the dry season).
   */
  private watchSeason(now: number): void {
    const season = seasonAt(now).id;
    if (season === this.lastSeason) return;
    const first = this.lastSeason === null;
    this.lastSeason = season;
    this.world.setSeason(season);
    if (first) return;
    this.toast(
      season === 'rainy'
        ? t('The rainy season has begun. Rain waters the crops more often and the paddies run full: time for rice, tubers and pineapple.')
        : t('The dry season has begun. It rarely rains, so water your crops; the pump by the embung waters the paddies. Time for corn, chili, tomatoes and coffee.'),
      'info',
    );
  }

  /**
   * A new market day (v1.4): says which item buyers want today, if the player has some or
   * could grow it. Not on loading, only when a day turns while the farm is open.
   */
  private watchMarket(now: number, s: GameState): void {
    const day = marketDay(now);
    if (day === this.lastMarketDay) return;
    const first = this.lastMarketDay === null;
    this.lastMarketDay = day;
    const hot = first ? null : hotItemOn(now);
    if (!hot) return;
    const owned = countItem(s.backpack, hot) + countItem(s.warehouse.storage, hot);
    if (owned === 0 && !shopCrops(s).some((c) => c.id === hot)) return;
    this.toast(t('Market today: buyers want {name}, {price} coins each.', { name: t(getItem(hot)?.name ?? hot).toLowerCase(), price: marketPrice(hot, now) }), 'info');
  }

  // ---------------------------------------------------------------- structures

  /** Lamps, gapura and stones make way for a building a farm saved before v1.13 has there. */
  private syncVillage(state: GameState): void {
    const before = this.village.lights;
    this.village.sync(state.structures.flatMap((s) => {
      const def = getStructure(s.kind);
      return def ? [footprint(def, s.gx, s.gz, s.rot)] : [];
    }));
    if (this.village.lights === before) return;
    this.structures.setFixedLights(this.village.lights);
    this.world.setExtraColliders(this.village.colliders, 'village');
  }

  private syncStructures(state: GameState): void {
    this.structures.sync(state.structures);
    this.world.setExtraColliders(this.structures.colliders);
    this.syncVillage(state);
    this.syncNature(state, this.clock.now());
    const key = state.structures.map((s) => `${s.id}:${s.gx}:${s.gz}:${s.rot}`).join('|');
    if (key === this.structureKey) return;
    this.structureKey = key;
    this.rebuildTargets(state);
  }

  /** Placed structures, present trees and standing weed patches are interaction targets. */
  private rebuildTargets(state: GameState): void {
    const now = this.clock.now();
    const targets: InteractionTarget[] = state.structures.map((s) => {
      const def = getStructure(s.kind)!;
      const c = centreOf(footprint(def, s.gx, s.gz, s.rot));
      // Reach covers where the farmer stood to place it (1.6 m beyond the edge) with room to spare.
      return { id: `structure:${s.id}`, kind: 'structure' as const, x: c.x, z: c.z, reach: Math.max(def.w, def.d) / 2 + 2.3 };
    });
    // Trees are targets too, except any that an older building now stands on.
    const trees = NATURE_TREES.filter((t) => !treeBlocked(state, t));
    for (const t of trees) targets.push({ id: `tree:${t.id}`, kind: 'tree' as const, x: t.x, z: t.z, reach: t.species === 'beringin' ? 2.8 : 2.2 });
    for (const w of WEED_PATCHES) if (weedStatus(state, w.id, now).kind === 'grown') targets.push({ id: `weed:${w.id}`, kind: 'weed' as const, x: w.x, z: w.z, reach: 1.9 });
    this.interaction.setDynamic(targets, [...this.structures.pickables, ...this.nature.pickables]);
  }

  private syncNature(state: GameState, now: number): void {
    if (!this.nature.sync(state, now)) return;
    this.world.setExtraColliders(this.nature.colliders, 'nature');
    // Patches that were cleared or grew back join or leave the interaction targets.
    if (this.structureKey !== null) this.rebuildTargets(state);
  }

  /** Clears a weed patch with the sickle. The weed logic checks everything. */
  private interactWeed(id: string): void {
    if (!this.state) return;
    this.syncTime();
    const now = this.clock.now();
    if (weedStatus(this.state, id, now).kind !== 'grown') return;
    this.equip('sickle');
    this.player.playAction('clear');
    const result = clearWeed(this.state, id, now);
    if (!result.ok) {
      this.toast(result.message, 'warning');
      return;
    }
    this.state = result.state;
    this.toast(result.message, 'success');
    this.audio?.playEffect('swish');
    this.progress([{ type: 'clear', patchId: id }]);
    this.markDirty(true);
    this.syncNature(this.state, now);
    this.publishHud(now);
  }

  /**
   * A press on a tree that isn't being chopped: picks up wood left at a stump, or explains
   * why it can't be cut (protected). Standing trees are chopped by holding (`beginChop`).
   * The tree logic checks everything.
   */
  private interactTree(id: string): void {
    if (!this.state) return;
    this.syncTime();
    const now = this.clock.now();
    if (treeStatus(this.state, id, now).kind === 'absent') return;
    const result = chopTree(this.state, id, now);
    if (!result.ok) {
      this.toast(result.message, 'warning');
      return;
    }
    this.state = result.state;
    this.toast(result.message, result.wood > 0 ? 'success' : 'info');
    this.audio?.playEffect('place');
    this.markDirty(true);
    this.syncNature(this.state, now);
    this.publishHud(now);
  }

  /** Starts chopping a standing tree; it goes on for as long as the control is held. */
  private beginChop(id: string): void {
    if (this.chop?.treeId === id) return;
    this.chop = startHold(id);
    this.queuedInteract = false;
    this.equip('axe');
  }

  /**
   * Runs the hold: a swing starts, lands one hit at its impact moment, and the next follows
   * while the control stays held. Releasing, walking, opening a panel, moving out of reach
   * or the tree falling stops it at once; a swing that hasn't landed does nothing.
   */
  private updateChop(dt: number, held: boolean, manual: boolean): void {
    if (!this.chop || !this.state) return;
    const id = this.chop.treeId;
    const now = this.clock.now();
    const target = this.interaction.get(`tree:${id}`);
    const px = this.player.position.x;
    const pz = this.player.position.z;
    const eligible =
      !manual &&
      !this.placing &&
      this.panel === null &&
      !this.backpackOpen &&
      this.input.enabled &&
      this.interaction.goal === null &&
      target !== undefined &&
      Math.hypot(target.x - px, target.z - pz) <= target.reach + 0.3 &&
      treeStatus(this.state, id, now).kind === 'standing';
    const hitsBefore = this.chop.hits;
    const step = stepHold(this.chop, dt, held, eligible);
    this.chop = step.hold;
    if (step.swingStarted && target) {
      this.setTool('axe');
      this.player.facing = Math.atan2(target.x - px, target.z - pz);
      this.player.playAction('chop');
      const status = treeStatus(this.state, id, now);
      if (status.kind === 'standing') this.store.patch({ chopSwing: { id: ++this.chopSwingSeq, to: (status.hits + 1) / status.total, ms: Math.round(IMPACT_SECONDS * 1000) } });
    }
    if (step.impact) this.landChop(id);
    if (step.stopped) {
      if (step.interrupted) this.player.cancelAction();
      this.store.patch({ chopSwing: null });
      // A press too short to land a hit does nothing by design; say how chopping works.
      if (step.stopped === 'released' && hitsBefore === 0 && performance.now() - this.lastChopHintAt > 4000) {
        this.lastChopHintAt = performance.now();
        this.toast(this.input.device === 'touch' ? t('Press and hold the button to chop.') : t('Hold E (or hold the prompt) to chop.'), 'info');
      }
    }
  }

  /** One axe hit lands: the tree logic applies it (and fells the tree on the last one). */
  private landChop(id: string): void {
    if (!this.state) return;
    this.syncTime();
    const now = this.clock.now();
    this.nature.hit(id);
    const result = chopTree(this.state, id, now);
    this.store.patch({ chopSwing: null });
    if (!result.ok) {
      this.chop = null;
      this.toast(result.message, 'warning');
      return;
    }
    this.state = result.state;
    this.audio?.playEffect('chop');
    const events: GameEvent[] = [{ type: 'chop' }];
    if (result.felled) {
      // Harvested exactly once: the hold ends with the tree.
      this.chop = null;
      events.push({ type: 'fell', treeId: id });
      this.toast(result.message, 'success');
      this.audio?.playEffect('harvest');
    }
    this.progress(events);
    this.markDirty(true);
    this.syncNature(this.state, now);
    this.publishHud(now);
  }

  holdInteract(control: string, held: boolean): void {
    this.input.setInteractHeld(control, held);
  }

  /**
   * Snaps the preview to the grid: centred on its anchor when the player has put it somewhere,
   * otherwise a few metres in front of the farmer. The rules are checked when the cell or the
   * turn changes; whether the farmer stands in the way is checked every frame (they may walk
   * into an anchored preview).
   */
  private updatePlacement(): void {
    const p = this.placing;
    if (!p || !this.state) return;
    const def = getStructure(p.kind)!;
    const { w, d } = this.placingSize(p.kind, p.rot);
    const ahead = 1.6 + Math.max(w, d) / 2;
    const cx = p.anchor ? p.anchor.x : this.player.position.x + Math.sin(this.player.facing) * ahead;
    const cz = p.anchor ? p.anchor.z : this.player.position.z + Math.cos(this.player.facing) * ahead;
    const { gx, gz } = cellForCentre(cx, cz, w, d);
    let checked = p.checked;
    if (gx !== p.gx || gz !== p.gz || !checked) {
      const check = validatePlacement(this.state, p.kind, gx, gz, p.rot, { ...(p.moveId ? { ignoreId: p.moveId } : {}), extraCircles: [...this.world.treesNear(cx, cz, 8), ...this.village.obstacles, ...treeObstacles(this.state), ...weedObstacles(this.state, this.clock.now())] });
      checked = check.ok ? { ok: true, reason: t('Ready to place') } : { ok: false, reason: check.reason };
    }
    // The farmer must not end up inside what they place.
    const rect = footprint(def, gx, gz, p.rot);
    const onPlayer = !def.walkable && this.player.position.x > rect.minX - 0.4 && this.player.position.x < rect.maxX + 0.4 && this.player.position.z > rect.minZ - 0.4 && this.player.position.z < rect.maxZ + 0.4;
    const valid = checked.ok && !onPlayer;
    const reason = checked.ok && onPlayer ? t('Step back a little.') : checked.reason;
    if (gx !== p.gx || gz !== p.gz || valid !== p.valid || reason !== p.reason || checked !== p.checked) {
      this.placing = { ...p, gx, gz, valid, reason, checked };
      if (valid !== p.valid || reason !== p.reason) this.publishHud(this.clock.now());
    }
    this.structures.setGhost({ kind: p.kind, gx, gz, rot: p.rot, valid });
  }

  /** The footprint's width and depth as turned. */
  private placingSize(kind: string, rot: Rotation): { w: number; d: number } {
    const def = getStructure(kind)!;
    return rot % 2 === 1 ? { w: def.d, d: def.w } : { w: def.w, d: def.d };
  }

  /**
   * Where a point on the screen (normalized device coordinates) meets the ground; past the
   * far edge of the terrain, a level plane at the farmer's height stands in for it.
   */
  private groundAtScreen(ndc: { x: number; y: number }): { x: number; z: number } | null {
    this.pointerRay.setFromCamera(new THREE.Vector2(ndc.x, ndc.y), this.camera.camera);
    const { origin, direction } = this.pointerRay.ray;
    const hit = groundOnRay(origin, direction, (x, z) => this.world.heightAt(x, z));
    if (hit || direction.y >= -1e-3) return hit;
    const t = (this.player.position.y - origin.y) / direction.y;
    return t > 0 ? { x: origin.x + direction.x * t, z: origin.z + direction.z * t } : null;
  }

  /**
   * Starts dragging the preview. On a touch screen one finger anywhere on the view does it
   * (the joystick is a control of its own and keeps walking the farmer; two fingers turn the
   * camera instead); with a mouse only a press on or right around the preview does, and a
   * drag elsewhere turns the camera as usual.
   */
  private grabPlacement(ndc: { x: number; y: number }, pointerType: string): boolean {
    this.grabStart = null;
    const p = this.placing;
    if (!p || !Number.isFinite(p.gx)) return false;
    const rect = footprint(getStructure(p.kind)!, p.gx, p.gz, p.rot);
    if (pointerType === 'mouse') {
      const ground = this.groundAtScreen(ndc);
      if (!ground || !grabsPreview(ground.x, ground.z, rect)) return false;
    }
    const centre = centreOf(rect);
    const onScreen = new THREE.Vector3(centre.x, this.world.heightAt(centre.x, centre.z), centre.z).project(this.camera.camera);
    this.grabStart = { finger: ndc, preview: { x: onScreen.x, y: onScreen.y } };
    return true;
  }

  /**
   * Dragging: the preview moves as if the finger were on it, wherever the finger is. Its
   * centre goes to the spot on the ground that the finger's movement points at, up to the
   * farmer's reach.
   */
  private dragPlacement(ndc: { x: number; y: number }): void {
    const p = this.placing;
    const g = this.grabStart;
    if (!p || !g) return;
    const ground = this.groundAtScreen({ x: g.preview.x + ndc.x - g.finger.x, y: g.preview.y + ndc.y - g.finger.y });
    if (!ground) return;
    this.placing = { ...p, anchor: withinReach(ground.x, ground.z, this.player.position) };
  }

  /** A tap or click on the ground puts the preview there. */
  private tapPlacement(ndc: { x: number; y: number }): void {
    const p = this.placing;
    const ground = this.groundAtScreen(ndc);
    if (!p || !ground) return;
    if (Math.hypot(ground.x - this.player.position.x, ground.z - this.player.position.z) > PLACE_REACH) {
      this.toast(t('Too far from the farmer. Tap closer, or walk there first.'), 'warning');
      return;
    }
    this.placing = { ...p, anchor: { x: ground.x, z: ground.z } };
  }

  openBuildMenu(): void {
    if (this.placing) return;
    this.openPanel('build');
  }

  startPlacement(kind: string): void {
    if (!this.state || !getStructure(kind)) return;
    this.closePanel();
    this.placing = { kind, moveId: null, gx: Number.NaN, gz: Number.NaN, rot: 0, valid: false, reason: '', anchor: null, checked: null };
    this.updatePlacement();
    this.publishHud(this.clock.now());
  }

  startMove(structureId: string): void {
    const s = this.state?.structures.find((x) => x.id === structureId);
    if (!s) return;
    this.closePanel();
    this.placing = { kind: s.kind, moveId: s.id, gx: Number.NaN, gz: Number.NaN, rot: s.rot, valid: false, reason: '', anchor: null, checked: null };
    this.updatePlacement();
    this.publishHud(this.clock.now());
  }

  rotatePlacement(): void {
    if (!this.placing) return;
    this.placing = { ...this.placing, rot: ((this.placing.rot + 1) % 4) as Rotation, checked: null };
    this.updatePlacement();
    this.publishHud(this.clock.now());
  }

  confirmPlacement(): void {
    const p = this.placing;
    if (!p || !this.state) return;
    if (!p.valid) {
      this.toast(p.reason, 'warning');
      return;
    }
    const options = { extraCircles: [...this.world.treesNear(p.gx, p.gz, 10), ...this.village.obstacles, ...treeObstacles(this.state), ...weedObstacles(this.state, this.clock.now())] };
    const result = p.moveId ? moveStructure(this.state, p.moveId, p.gx, p.gz, p.rot, options) : placeStructure(this.state, p.kind, p.gx, p.gz, p.rot, options);
    if (!result.ok) {
      this.toast(result.message, 'warning');
      return;
    }
    this.placing = null;
    this.structures.setGhost(null);
    this.audio?.playEffect('place');
    this.commit(result, undefined, p.moveId ? [] : [{ type: 'place', kind: p.kind }]);
  }

  cancelPlacement(): void {
    this.placing = null;
    this.structures.setGhost(null);
    this.publishHud(this.clock.now());
  }

  buyAnimal(structureId: string): void {
    if (!this.state) return;
    this.syncTime();
    this.commit(buyAnimal(this.state, structureId), undefined, [{ type: 'buy-animal' }]);
  }

  feedAnimals(structureId: string): void {
    if (!this.state) return;
    this.syncTime();
    const before = this.state.structures.find((x) => x.id === structureId)?.house?.animals.filter((a) => a.fedAt === null).length ?? 0;
    const r = feedAnimals(this.state, structureId, this.clock.now());
    const after = r.ok ? (r.state.structures.find((x) => x.id === structureId)?.house?.animals.filter((a) => a.fedAt === null).length ?? 0) : before;
    this.commit(r, undefined, r.ok ? [{ type: 'feed', animals: before - after }] : []);
  }

  collectAnimals(structureId: string, destination: 'backpack' | 'warehouse'): void {
    if (!this.state) return;
    this.syncTime();
    const before = this.state.structures.find((x) => x.id === structureId)?.house?.storage;
    const r = collectAnimalProducts(this.state, structureId, destination, this.clock.now());
    const events: GameEvent[] = [];
    if (r.ok && before) {
      const after = r.state.structures.find((x) => x.id === structureId)!.house!.storage;
      const ids = new Set(before.stacks.map((x) => x.itemId));
      for (const itemId of ids) {
        const had = before.stacks.filter((x) => x.itemId === itemId).reduce((n, x) => n + x.quantity, 0);
        const left = after.stacks.filter((x) => x.itemId === itemId).reduce((n, x) => n + x.quantity, 0);
        if (had > left) events.push({ type: 'collect', itemId, quantity: had - left });
      }
    }
    this.commit(r, undefined, events);
  }

  upgradeHouse(structureId: string): void {
    if (this.state) this.commit(upgradeHouse(this.state, structureId));
  }

  storeStructure(structureId: string): void {
    if (!this.state) return;
    const r = storeStructure(this.state, structureId);
    if (r.ok) this.closePanel();
    this.commit(r);
  }

  upgradeBackpack(): void {
    if (this.state) this.commit(upgradeBackpack(this.state));
  }

  // ---------------------------------------------------------------- HUD

  /** The next step (v1.10), worked out once a second and kept while it says the same. */
  private nextStepFor(s: GameState, now: number): UiSnapshot['nextStep'] {
    if (this.elapsed - this.nextStepAt < 1 && this.nextStepAt >= 0) return this.nextStepView;
    this.nextStepAt = this.elapsed;
    const next = this.settings.hints && s.tutorial.status !== 'active' ? suggestion(s, now, NO_SKIP) : null;
    const view = this.nextStepView;
    if (!next) this.nextStepView = null;
    else if (!view || view.id !== next.id || view.text !== next.text || view.placeId !== next.placeId) this.nextStepView = { id: next.id, text: next.text, placeId: next.placeId };
    return this.nextStepView;
  }

  private publishHud(now: number): void {
    const s = this.state;
    if (!s) return;
    const focus = this.interaction.get(this.interaction.focusedId);
    let prompt: PromptView | null = null;
    let plotCard: PlotCardView | null = null;

    if (focus?.kind === 'plot') {
      const plot = s.plots.find((p) => p.id === focus.id)!;
      const plan = resolveAction(plot, s.selectedTool, this.actionContext(now));
      plotCard = this.plotCard(plot, now);
      // (A plan with no action but a reason, like a dry paddy waiting for the pump, says so.)
      prompt = plan.action || plan.reason
        ? { label: plan.label, tool: plan.tool, enabled: plan.enabled, ...(plan.reason ? { reason: plan.reason } : {}) }
        : { label: t('Growing'), tool: null, enabled: false, reason: plotCard.detail };
    } else if (focus?.kind === 'seed-crate') {
      prompt = seedCrateAvailable(s.backpack)
        ? { label: t('Take free seeds'), tool: null, enabled: true }
        : { label: t('Seed crate'), tool: null, enabled: false, reason: t('Refills when you’re nearly out of seeds.') };
    } else if (focus?.kind === 'facility') {
      const facility = (focus.opens ?? focus.id) as FacilityId;
      prompt = facilityPrompt(s, facility);
      plotCard = facilityCard(s, facility, now);
    } else if (focus?.kind === 'gate') {
      const region = getRegion(focus.id.slice(5) as RegionId);
      const open = s.regions.includes(focus.id.slice(5) as RegionId);
      const regionName = t(region?.name ?? '');
      prompt = { label: open ? t('Road to the {region}', { region: regionName }) : t('Gate to the {region}', { region: regionName }), tool: null, enabled: true };
      plotCard = gateCard(regionPreview(s, focus.id.slice(5) as RegionId));
    } else if (focus?.kind === 'tree') {
      const tree = getNatureTree(focus.id.slice('tree:'.length));
      const status = tree ? treeStatus(s, tree.id, now) : { kind: 'absent' as const };
      const speciesName = t(tree ? TREE_SPECIES[tree.species].name : 'Tree');
      const name = speciesName.toLowerCase();
      if (status.kind === 'standing') prompt = { label: t('Hold to chop {name} ({hits}/{total})', { name, hits: status.hits, total: status.total }), tool: 'axe', enabled: true, hold: { done: status.hits, total: status.total } };
      else if (status.kind === 'stump' && status.logs > 0) prompt = { label: t('Pick up {n} wood', { n: status.logs }), tool: null, enabled: true };
      else if (status.kind === 'stump') prompt = { label: t('{name} stump', { name: speciesName }), tool: null, enabled: false, reason: t('Grows back in {time}.', { time: formatDuration(status.regrowInMs) }) };
      else if (status.kind === 'protected') prompt = { label: t('{name} (protected)', { name: speciesName }), tool: null, enabled: false, reason: t(status.note) };
    } else if (focus?.kind === 'bed') {
      const check = canSleep(now);
      prompt = check.ok ? { label: t('Sleep in bed'), tool: null, enabled: true } : { label: t('Bed'), tool: null, enabled: false, reason: t('{reason} (in {time})', { reason: check.reason, time: formatDuration(check.availableInMs) }) };
    } else if (focus?.kind === 'weed') {
      const patch = getWeedPatch(focus.id.slice('weed:'.length));
      if (patch) prompt = { label: t('Clear {name}', { name: t(WEED_SPECIES[patch.species].localName).toLowerCase() }), tool: 'sickle', enabled: true };
    } else if (focus?.kind === 'structure') {
      const placed = s.structures.find((x) => `structure:${x.id}` === focus.id);
      const def = placed ? getStructure(placed.kind) : undefined;
      const ready = placed?.house ? placed.house.storage.stacks.length > 0 : false;
      const hungry = placed?.house ? placed.house.animals.filter((a) => a.fedAt === null).length : 0;
      prompt = { label: def ? t('Open the {name}', { name: t(def.name).toLowerCase() }) : t('Open'), tool: null, enabled: true };
      if (placed?.house) {
        const detail = ready ? t('Eggs or milk ready to collect') : hungry > 0 ? t('{n} hungry', { n: hungry }) : placed.house.animals.length === 0 ? t('No animals yet') : t('Everyone is fed');
        plotCard = { title: t(def?.name ?? ''), detail, progress: null, watered: null, fertilized: null, ready };
      }
    } else if (focus?.kind === 'npc') {
      const npc = getNpc(focus.id.slice(4));
      prompt = { label: npc ? t('Talk to {name}', { name: npc.name }) : t('Talk'), tool: null, enabled: true };
    } else if (focus?.kind === 'discovery') {
      const d = DISCOVERIES.find((x) => `discovery:${x.id}` === focus.id);
      prompt = s.exploration.discovered.includes(d?.id ?? '') ? { label: t(d?.name ?? 'Explored'), tool: null, enabled: false, reason: t('You’ve already explored here.') } : { label: t('Look around'), tool: null, enabled: true };
    } else if (focus?.kind === 'forage') {
      const f = FORAGE_SPOTS.find((x) => `forage:${x.id}` === focus.id);
      const wait = f ? forageReadyIn(s, f.id, now) : 0;
      prompt = wait > 0 ? { label: t(f?.name ?? 'Forage'), tool: null, enabled: false, reason: t('Ripe again in {time}.', { time: formatDuration(wait) }) } : { label: t('Forage {name}', { name: t(f?.name ?? '').toLowerCase() }), tool: null, enabled: true };
    } else if (focus?.kind === 'well') {
      const water = s.wateringCan.water;
      prompt =
        water < CAN_CAPACITY
          ? { label: t('Fill the watering can ({n}/{max})', { n: water, max: CAN_CAPACITY }), tool: 'can', enabled: true }
          : { label: t('Well'), tool: null, enabled: false, reason: t('Your watering can is full ({n}/{max}).', { n: water, max: CAN_CAPACITY }) };
    } else if (focus?.kind === 'pump') {
      const n = s.plots.filter((p) => paddyNeedsWater(p, now)).length;
      prompt = n > 0 ? { label: n === 1 ? t('Start the water pump (1 paddy)') : t('Start the water pump ({n} paddies)', { n }), tool: null, enabled: true } : { label: t('Water pump'), tool: null, enabled: false, reason: this.pumpIdleReason(now) };
    } else if (focus?.kind === 'rope') {
      prompt = { label: this.birds.flock && this.birds.flock.phase !== 'leaving' ? t('Pull the tali kaleng: birds on the rice!') : t('Pull the tali kaleng'), tool: null, enabled: true };
    } else if (focus?.kind === 'compost-bin') {
      const c = compostCandidate(s.backpack);
      prompt = c
        ? { label: t("Make compost from 4 {name}", { name: t(c.name).toLowerCase() }), tool: null, enabled: true }
        : { label: t('Compost bin'), tool: null, enabled: false, reason: t('Bring 4 of any one crop to make compost.') };
    }
    // v1.10: fishing. While a line is out, the button is the rod whatever is in front. From
    // the strike on it is held (v1.11): the finger that strikes can stay down to reel.
    const run = this.fishingCtl.run;
    if (run) {
      prompt =
        run.phase === 'wait'
          ? { label: t('Reel in'), tool: null, enabled: true }
          : run.phase === 'bite'
            ? { label: t('Strike!'), tool: null, enabled: true, urgent: true, holdable: true }
            : run.phase === 'fight'
              ? run.tug?.thrashing
                ? { label: t('Let go: it’s thrashing!'), tool: null, enabled: true, holdable: true, urgent: true }
                : { label: t('Hold to reel in'), tool: null, enabled: true, holdable: true }
              : null;
    } else if (focus?.kind === 'fishing') {
      const spot = getFishingSpot(focus.id.slice('fishing:'.length));
      if (spot && !spotHasWater(spot.water, now)) prompt = { label: t('Fish here'), tool: null, enabled: false, reason: t('The southern kali only runs in the rainy season.') };
      else if (spot && fishLeft(s, spot.id, now) <= 0) prompt = { label: t('Fish here'), tool: null, enabled: false, reason: t('No more fish bite here today. Try another spot, or come back tomorrow.') };
      else prompt = { label: t('Fish here'), tool: null, enabled: true };
    }

    if (this.sowing) prompt = { label: t('Sow seed {n} of {total}', { n: this.sowing.filled + 1, total: SOW.seeds }), tool: 'seeds', enabled: true };

    const backpack = itemsView(s.backpack);
    const seedOptions = availableSeeds(s.backpack).map((c) => ({ cropId: c.id, name: t(c.displayName), quantity: countItem(s.backpack, c.seed.itemId), color: c.visual.produce }));

    const step = currentTutorialStep(s.tutorial);
    const tutorial: TutorialView | null = step
      ? {
          id: step.id,
          title: t(step.title),
          body: t(this.input.device === 'touch' ? step.touch : step.desktop),
          // v1.12: counted over the steps to do ("Step 2 of 7"); the welcome and the end aren't.
          step: step.kind === 'action' ? TUTORIAL_STEPS.slice(0, s.tutorial.stepIndex + 1).filter((x) => x.kind === 'action').length : 0,
          total: TUTORIAL_ACTION_STEPS,
          kind: step.kind,
          target: this.tutorialTarget(step, now),
          skip: this.tutorialSkip(step, now),
        }
      : null;
    if (!tutorial) this.tutorialPoint = null;

    this.store.patch({
      tool: s.selectedTool,
      selectedSeedCropId: s.selectedSeedCropId,
      seedOptions,
      fertilizerCount: countItem(s.backpack, FERTILIZER_ITEM_ID),
      canWater: s.wateringCan.water,
      canCapacity: CAN_CAPACITY,
      prompt,
      plotCard,
      backpack,
      backpackUsed: usedSlots(s.backpack),
      backpackCapacity: s.backpack.capacity,
      backpackOpen: this.backpackOpen,
      coins: s.coins,
      ...this.progressView(s),
      regionName: t(getRegion(regionAt(this.player.position.x, this.player.position.z))?.name ?? 'Tropical Lowland'),
      tracker: mainQuestView(s),
      nextStep: this.nextStepFor(s, now),
      fishing: this.fishingView(),
      sowing: this.sowing ? { startedAt: this.sowing.startedAt, seed: this.sowing.filled, seeds: SOW.seeds, misses: this.sowing.misses, missedAt: this.sowing.missedAt } : null,
      journalBadge: claimableCount(s),
      env: this.envView(now),
      placing: this.placing ? { name: t(getStructure(this.placing.kind)?.name ?? ''), valid: this.placing.valid, reason: this.placing.reason, moving: this.placing.moveId !== null, anchored: this.placing.anchor !== null } : null,
      panel: this.panel ? this.panelView(s, this.panel, now) : null,
      // Nothing else competes for attention while a facility panel is open.
      ...(this.panel ? { prompt: null, plotCard: null } : {}),
      tutorial,
      toasts: this.toasts[0] ? [{ ...this.toasts[0], more: this.toasts.length - 1 }] : [],
      autoWalking: this.interaction.goal !== null,
    });
  }

  private progressView(s: GameState): { level: number; xpInto: number; xpNeeded: number; xpRatio: number } {
    const lp = levelProgress(s.xp);
    return { level: lp.level, xpInto: lp.into, xpNeeded: lp.needed, xpRatio: lp.ratio };
  }

  private panelView(s: GameState, panel: string, now: number) {
    if (panel === 'sleep') {
      const plan = sleepPlan(now);
      return { kind: 'sleep' as const, nowLabel: plan.nowLabel, wakeLabel: plan.wakeLabel, hours: plan.gameHours, minutes: plan.gameMinutes };
    }
    if (panel === 'build') return buildMenuView(s);
    if (panel.startsWith('structure:')) return structureView(s, panel.slice('structure:'.length), now);
    if (panel === 'journal') return journalView(s, now);
    if (panel === 'guide') return this.guideView(s);
    if (panel.startsWith('gate:')) return gateView(s, panel.slice(5) as RegionId);
    if (panel.startsWith('npc:')) {
      const id = panel.slice(4);
      const kind = this.world.npcs.activityKind(panel);
      return npcView(s, id, now, { kind, label: kind ? this.world.npcs.activityOf(panel) : null, raining: this.lowlandRain });
    }
    const view = buildPanelView(s, panel as FacilityId, now);
    if (view.kind === 'market') return { ...view, buyer: this.buyerView(now), farewell: this.farewell?.text ?? null, status: this.buyer ? null : this.stallStatus(now) };
    return view;
  }

  private plotCard(plot: Plot, now: number): PlotCardView {
    const st = plot.state;
    const paddy = slotFor(plot.id)?.type === 'paddy';
    const dry = seasonAt(now).id === 'dry';
    if (st.kind === 'wild') {
      if (paddy) return { title: t('Fallow paddy'), detail: t('Plough it to plant rice.'), progress: null, watered: null, fertilized: null, ready: false };
      return { title: t('Wild grass'), detail: t('Till the soil to start farming.'), progress: null, watered: null, fertilized: null, ready: false };
    }
    if (st.kind === 'tilled') {
      if (paddy) return { title: t('Ploughed paddy'), detail: dry ? t('Ready for rice seedlings. Dry now: once the rice is in, flood it with the pump by the embung.') : t('Ready for rice seedlings. The rains keep it flooded.'), progress: null, watered: null, fertilized: null, ready: false };
      return { title: t('Tilled soil'), detail: t('Ready for seeds.'), progress: null, watered: null, fertilized: null, ready: false };
    }
    const crop = getCrop(st.cropId);
    if (!crop) return { title: t('Unknown crop'), detail: '', progress: null, watered: null, fertilized: null, ready: false };
    const stage = plotStage(plot, now) ?? 'seed';
    const ready = stage === 'ready';
    const irrigated = paddy && paddyIrrigated(st.plantedAt);
    const lines: NonNullable<PlotCardView['lines']> = [];
    if (plantedInSeason(crop.id, st.plantedAt)) lines.push({ text: t('Planted in its season: one more at harvest'), tone: 'ok' });
    if (irrigated) lines.push({ text: t('Rain-fed: the rains keep it flooded'), tone: 'ok', extra: true });
    // v1.7: a dry paddy waits for the pump; what birds ate shows before the harvest.
    if (paddy && paddyNeedsWater(plot, now)) lines.push({ text: t('Needs water: start the pump by the embung'), tone: 'missing' });
    if ((st.pecked ?? 0) > 0) lines.push({ text: t('Birds ate from it: {n} less at harvest', { n: st.pecked ?? 0 }), tone: 'missing' });
    // v1.8: care makes it grow faster; say so, or what it would take.
    const speed = Math.round((1 - growthSeconds(plot, now) / crop.growthDurationSec) * 100);
    if (!ready && speed > 0) lines.push({ text: t('Grows {n}% faster with its care', { n: speed }), tone: 'ok', extra: true });
    else if (!ready && !paddy) lines.push({ text: t('Water it to grow {w}% faster, compost adds {c}%', { w: Math.round(WATER_SPEEDUP * 100), c: Math.round(COMPOST_SPEEDUP * 100) }), tone: 'missing', extra: true });
    return {
      title: t(crop.displayName),
      detail: ready ? t('Ready to harvest') : t('{stage}, ready in {time}', { stage: t(STAGE_LABELS[stage]), time: formatDuration(plotRemainingMs(plot, now)) }),
      progress: plotProgress(plot, now),
      watered: st.wateredAt !== null || irrigated || wateredByRain(plot, now),
      rain: !irrigated && wateredByRain(plot, now),
      fertilized: st.fertilized,
      ready,
      ...(lines.length ? { lines } : {}),
    };
  }

  /**
   * v1.12: messages are shown one at a time, in one place, rather than stacked down the screen.
   * The rest wait their turn (at most four; the oldest tips give way first, warnings are kept),
   * and while others wait, the one shown leaves sooner.
   */
  private toast(message: string, tone: ToastMessage['tone']): void {
    // Messages are mostly translated where they are written; a fixed English one that reaches
    // here as it is (a rule's message, say) is looked up once more.
    const text = t(message);
    if (this.toasts.some((x) => x.text === text)) {
      // The same words again: no second copy. If they are the ones shown, they stay a while.
      if (this.toasts[0]?.text === text) this.showToast();
      return;
    }
    const queue = [...this.toasts, { id: ++this.toastSeq, text, tone }];
    while (queue.length > TOAST_QUEUE) {
      const drop = queue.findIndex((x, i) => i > 0 && x.tone !== 'warning');
      queue.splice(drop > 0 ? drop : 1, 1);
    }
    this.toasts = queue;
    if (queue.length === 1) this.showToast();
    else this.hurryToast();
    this.publishToasts();
  }

  /** Starts the clock on the message now shown. */
  private showToast(): void {
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = null;
    const shown = this.toasts[0];
    if (!shown) return;
    this.toastShownAt = performance.now();
    const ms = this.toasts.length > 1 ? TOAST_MS_WAITING : shown.tone === 'warning' ? 4200 : 3200;
    this.toastTimer = setTimeout(() => this.dismissToast(shown.id), ms);
  }

  /** Others are waiting: the message shown stays its minimum, then makes way. */
  private hurryToast(): void {
    const shown = this.toasts[0];
    if (!shown) return;
    const left = TOAST_MS_WAITING - (performance.now() - this.toastShownAt);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.dismissToast(shown.id), Math.max(0, left));
  }

  private publishToasts(): void {
    const shown = this.toasts[0];
    this.store.patch({ toasts: shown ? [{ ...shown, more: this.toasts.length - 1 }] : [] });
  }

  dismissToast(id: number): void {
    const wasShown = this.toasts[0]?.id === id;
    this.toasts = this.toasts.filter((x) => x.id !== id);
    if (wasShown) this.showToast();
    this.publishToasts();
  }

  // ---------------------------------------------------------------- saving

  /**
   * Marks state as changed. Changes to items or plots (`important`) are saved right away so
   * closing the tab just after a harvest can't lose it; movement is saved periodically.
   */
  private markDirty(important = false): void {
    this.dirty = true;
    if (important) void this.saveNow();
  }

  /** Writes the current state. Requests made while a write is running coalesce into one more write. */
  saveNow(): Promise<void> {
    if (this.saveInFlight) {
      this.saveAgain = true;
      return this.saveInFlight;
    }
    this.saveInFlight = this.writeSave().finally(() => {
      this.saveInFlight = null;
      if (this.saveAgain) {
        this.saveAgain = false;
        void this.saveNow();
      }
    });
    return this.saveInFlight;
  }

  private async writeSave(): Promise<void> {
    if (!this.state || !this.savesAvailable) return;
    const now = this.clock.now();
    this.lastSaveAttempt = now;
    this.state.lastSeenAt = this.clock.lastSeenAt;
    this.state.clockOffsetMs = this.clock.offsetMs;
    const snapshot = structuredClone(this.state);
    this.dirty = false;
    this.store.patch({ saving: 'saving' });
    try {
      await this.saves.save(snapshot, now);
      this.loadedState = { state: snapshot, recovered: false };
      this.store.patch({ saving: 'saved', lastSavedAt: now, hasSave: true, saveProblem: null });
    } catch (error) {
      this.dirty = true;
      this.store.patch({ saving: 'error' });
      console.error('Save failed', error);
      if (error instanceof SaveValidationError) this.toast(t('Your farm wasn’t saved because the data failed a safety check. Your last good save is safe.'), 'warning');
      else this.toast(t('Couldn’t save just now. The game will try again shortly.'), 'warning');
    }
  }

  // ---------------------------------------------------------------- commands

  private enterPlaying(state: GameState): void {
    this.clock.useFarm(state.clockOffsetMs, state.lastSeenAt);
    this.state = state;
    this.panel = null;
    // v1.14: nobody waits at the stall in a farm just opened.
    for (const q of this.stallLine) this.crowd.removeBuyer(q.buyer.id);
    this.stallLine = [];
    this.wasNearMarket = false;
    this.farewell = null;
    this.camera.screenShift = { x: 0, y: 0 };
    const settled = addXp(this.state, 0);
    this.state = settled.state;
    this.tickEconomy(this.clock.now(), false);
    // A farm saved before the kali (v1.9) may have the farmer standing where a stream now runs.
    const dry = outOfKali(state.player.x, state.player.z, naturalHeight, PLAYER.radius + 0.25) ?? state.player;
    this.player.place(dry.x, dry.z, state.player.facing, this.world.heightAt(dry.x, dry.z));
    this.camera.snapBehind(this.player.position, state.player.facing);
    this.interaction.cancelAutoMove(true);
    // Daylight and weather at this farm's own time from the first frame. The title screen shows
    // the device's time; until the next half-second update the farm kept that weather, so in a
    // farm that had slept into a dry morning, rain on the device clock scared birds off and
    // flashed rain and dusk on the screen for a moment (found by the bird test on a CI runner).
    this.updateEnvironment(this.clock.now(), 0);
    this.envTimer = 0.5;
    // The sawah's passing state (v1.7) belongs to the farm that was open: start afresh.
    this.birds = createBirdState();
    this.pumpLeft = 0;
    this.pumpedAt = null;
    this.plots.setPumpedAt(null);
    this.paddyWatered.clear();
    this.plots.sync(state.plots, this.clock.now());
    this.chop = null;
    this.store.patch({ chopSwing: null });
    this.resetSleep();
    // A line left out in another farm (v1.11: and a fish in hand) goes with it.
    this.fishingCtl.stop();
    this.camera.resetShot();
    this.catchCard = null;
    this.world.fishing.showCast(null);
    this.player.fishPose = null;
    this.player.rig.rodBend.rotation.x = 0;
    this.backpackOpen = false;
    this.movedDistance = 0;
    this.lookAmount = 0;
    // Tips start afresh with each farm opened (what was seen stays seen).
    this.hint = null;
    this.highlight = null;
    this.hintClosedAt = -Infinity;
    this.lastActivityAt = this.elapsed;
    this.lastSuggestAt = -Infinity;
    this.suggested.clear();
    this.store.patch({ hint: null });
    this.refreshPlaces();
    this.input.reset();
    this.input.enabled = true;
    this.mode = 'playing';
    this.lastSaveAttempt = this.clock.now();
    this.store.patch({ screen: 'playing', backpackOpen: false });
    this.publishHud(this.clock.now());
    this.startEnv = { rain: this.lowlandRain, at: this.envAt };
  }

  async newGame(): Promise<void> {
    if (this.mode !== 'menu') return;
    // A new farm starts on the device clock, whatever the previous farm’s time was.
    this.clock.useFarm(0, 0);
    const state = createNewGameState(this.clock.now());
    this.enterPlaying(state);
    await this.saveNow();
  }

  async continueGame(): Promise<void> {
    if (this.mode !== 'menu' || !this.loadedState) return;
    const { state, recovered } = this.loadedState;
    const resumed = structuredClone(state);
    // This farm’s own time (device clock plus any time slept) decides what happened while away.
    this.clock.useFarm(resumed.clockOffsetMs, resumed.lastSeenAt);
    const now = this.clock.now();
    const before = resumed.plots.filter((p) => isReady(p, resumed.lastSeenAt)).length;
    const after = resumed.plots.filter((p) => isReady(p, Math.max(now, resumed.lastSeenAt))).length;
    const away = now - resumed.lastSeenAt;
    const worked = runWorkers(resumed, Math.max(now, resumed.lastSeenAt));
    const offline = advanceAll(worked.state, Math.max(now, resumed.lastSeenAt));
    this.enterPlaying(offline.state);
    // Persist what happened while the game was closed straight away.
    this.markDirty(true);
    const w = worked.report;
    if (w.rounds > 0 && w.harvested + w.planted + w.watered + w.collected + w.queued + w.sold > 0) {
      const parts = [
        w.harvested && t('harvested {n}', { n: w.harvested }),
        w.watered && t('watered {n}', { n: w.watered }),
        w.collected && t('collected {n} products', { n: w.collected }),
        w.sold && t('sold {n} items for {coins} coins', { n: w.sold, coins: w.coins }),
      ].filter(Boolean);
      this.toast(t('Your workers {list} while you were away.', { list: parts.join(', ') }), 'success');
    }
    if (offline.completed.length > 0) {
      const byBuilding = new Map<string, number>();
      for (const c of offline.completed) byBuilding.set(c.buildingId, (byBuilding.get(c.buildingId) ?? 0) + 1);
      const parts = [...byBuilding].map(([id, n]) => {
        const building = t(getBuilding(id)?.name ?? id).toLowerCase();
        return n === 1 ? t('the {building} finished 1 batch', { building }) : t('the {building} finished {n} batches', { building, n });
      });
      this.toast(t('While you were away, {list}.', { list: parts.join(` ${t('and')} `) }), 'success');
    }
    if (recovered) this.toast(t('Your latest save was damaged, so the save before it was loaded.'), 'warning');
    if (this.clock.isDeviceClockBehind()) this.toast(t('Your device clock is behind your last visit. Crops will grow again once it catches up.'), 'warning');
    else if (away > 30_000 && after > before) {
      const n = after - before;
      this.toast(n === 1 ? t('Welcome back! 1 plot is ready to harvest.') : t('Welcome back! {n} plots are ready to harvest.', { n }), 'success');
    }
  }

  pause(): void {
    if (this.mode !== 'playing') return;
    this.mode = 'paused';
    this.input.enabled = false;
    this.input.reset();
    this.store.patch({ screen: 'paused' });
    void this.saveNow();
  }

  resume(): void {
    if (this.mode !== 'paused') return;
    this.mode = 'playing';
    this.input.reset();
    // A fish shown on its card (v1.11) still waits for the player's choice.
    this.input.enabled = this.panel === null && this.fishingCtl.run?.phase !== 'landed';
    this.store.patch({ screen: 'playing' });
  }

  async quitToMenu(): Promise<void> {
    if (this.mode !== 'paused' && this.mode !== 'playing') return;
    // A fish in hand is kept if it fits before the farm is saved (v1.11).
    if (this.fishingCtl.run) this.endFishing();
    await this.saveNow();
    this.input.enabled = false;
    this.input.reset();
    this.state = null;
    if (this.panel === 'market') this.leaveStallShot();
    this.panel = null;
    this.placing = null;
    this.structures.setGhost(null);
    this.structureKey = null;
    this.chop = null;
    this.resetSleep();
    this.world.farmhouse.setOpen(false);
    for (const b of this.world.buildings) b.setOpen(false);
    this.interaction.level = 'ground';
    this.mode = 'menu';
    this.plots.setFocus(null);
    this.plots.setGuide(null);
    this.hint = null;
    this.highlight = null;
    this.labels?.hide();
    this.store.patch({ screen: 'menu', hasSave: this.loadedState !== null, backpackOpen: false, prompt: null, plotCard: null, tutorial: null, panel: null, hint: null });
  }

  /** The player picks a tool (toolbar or number keys). */
  setTool(tool: ToolId): void {
    if (!this.state) return;
    this.equip(tool);
  }

  /** Switches the tool in hand, also when the game does it (axe for a tree, sickle for grass). */
  private equip(tool: ToolId): void {
    if (!this.state) return;
    this.state.selectedTool = tool;
    this.player.setTool(TOOL_VISUAL[tool]);
    this.markDirty();
    this.publishHud(this.clock.now());
  }

  selectSeed(cropId: string): void {
    if (!this.state || !getCrop(cropId)) return;
    this.state.selectedSeedCropId = cropId;
    this.state.selectedTool = 'seeds';
    this.player.setTool('seeds');
    // v1.12: choosing seeds from the list is a step of the tutorial.
    this.tutorialEvent('seedChosen');
    this.markDirty();
    this.publishHud(this.clock.now());
  }

  setStick(x: number, y: number): void {
    this.input.setStick(x, y);
  }

  toggleBackpack(open?: boolean): void {
    if (!this.state) return;
    this.backpackOpen = open ?? !this.backpackOpen;
    this.publishHud(this.clock.now());
  }

  skipTutorial(keepHints = true): void {
    if (!this.state) return;
    this.state.tutorial = skipTutorial(this.state.tutorial);
    this.plots.setGuide(null);
    // v1.9: on a touch screen the controls were what the tutorial taught first; they are shown
    // once instead of the note (the card says where the Guide is).
    const showControls = this.input.device === 'touch' && !this.settings.hintsSeen.includes(CONTROLS_SEEN);
    const seen = showControls ? [...this.settings.hintsSeen, CONTROLS_SEEN] : this.settings.hintsSeen;
    if (keepHints) {
      void this.updateSettings({ hints: true, hintsSeen: seen });
      // The first suggestion comes soon after, not after the usual wait.
      this.lastActivityAt = this.elapsed - IDLE_SUGGEST_S + 8;
      this.lastSuggestAt = -Infinity;
      if (!showControls) this.toast(t('Tutorial hidden. Tips will show the way; the Guide (?) at the top lists every place.'), 'info');
    } else {
      void this.updateSettings({ hints: false, hintsSeen: seen });
      if (!showControls) this.toast(t('Tutorial and tips off. The Guide (?) at the top lists every place; tips can be turned on in Settings.'), 'info');
    }
    this.markDirty(true);
    if (showControls) {
      this.openGuide('controls', true);
      return;
    }
    this.publishHud(this.clock.now());
  }

  replayTutorial(): void {
    if (!this.state) return;
    this.state.tutorial = restartTutorial();
    this.movedDistance = 0;
    this.lookAmount = 0;
    this.markDirty(true);
    this.resume();
    this.publishHud(this.clock.now());
  }

  async updateSettings(patch: Partial<GameSettings>): Promise<void> {
    const before = this.settings.language;
    this.settings = sanitizeSettings({ ...this.settings, ...patch });
    this.applySettings();
    if (this.settings.language !== before) {
      setLanguage(this.settings.language);
      this.refreshPlaces();
      // Everything the game shows is rebuilt in the new language at once.
      if (this.state) this.publishHud(this.clock.now());
    }
    this.store.patch({ settings: this.settings });
    if (!this.savesAvailable) return;
    try {
      await this.saves.saveSettings(this.settings);
    } catch (error) {
      console.error('Settings save failed', error);
    }
  }

  private applySettings(): void {
    this.audio?.setVolumes(this.settings.masterVolume, this.settings.ambienceVolume, this.settings.muted);
    this.camera.sensitivity = this.settings.cameraSensitivity;
    this.camera.invertY = this.settings.invertCameraY;
    if (this.renderer) this.renderer.brightNights = this.settings.brightNights;
    if (this.renderer) {
      const isTouch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
      const q = resolveQuality(this.settings.graphicsQuality, isTouch, window.devicePixelRatio || 1);
      if (q.name !== this.renderer.profile.name) {
        // Fewer real torch lights on lower quality (the material rebuild below covers the change).
        if (this.structures) this.structures.lights.setBudget(LIGHT_BUDGET[q.name]);
        this.renderer.applyQuality(q);
        const w = Math.max(1, this.container.clientWidth);
        const h = Math.max(1, this.container.clientHeight);
        this.renderer.resize(w, h);
      }
    }
  }
}

/** A list for a small card: the first few, then how many more. */
function shortList(items: readonly string[], max = 4): string {
  return items.length <= max ? items.join(', ') : `${items.slice(0, max).join(', ')} +${items.length - max} more`;
}

/** What lies behind a region gate, shown as soon as the gate is in focus. */
function gateCard(p: RegionPreview): PlotCardView {
  const lines: NonNullable<PlotCardView['lines']> = [{ text: t("Crops: {crops}", { crops: shortList(p.crops) }), extra: true }];
  if (p.resources.length > 0) lines.push({ text: t("Gather: {resources}", { resources: shortList(p.resources, 3) }), extra: true });
  if (p.unlocked) lines.push({ text: t('Open: walk on through'), tone: 'ok' });
  else {
    lines.push({ text: t("Level {level} needed (you: {playerLevel})", { level: p.level, playerLevel: p.playerLevel }), tone: p.levelMet ? 'ok' : 'missing' });
    lines.push({ text: t("{coins} coins to open", { coins: p.coins }), tone: p.coinsMet ? 'ok' : 'missing' });
  }
  return { title: t(p.name), detail: t(p.description), progress: null, watered: null, fertilized: null, ready: false, lines, label: 'Region details', detailExtra: true };
}

/** How loud the mill sounds from where the farmer is: full within 3 m, gone by 16 m (v1.5). */
export function machineLevel(at: { x: number; z: number } | undefined, mill: { x: number; z: number }): number {
  if (!at) return 0;
  const d = Math.hypot(at.x - mill.x, at.z - mill.z);
  const k = Math.max(0, Math.min(1, 1 - (d - 3) / 13));
  return k * k;
}

/** Whether an object and all its parents are visible. */
function isShown(o: THREE.Object3D): boolean {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (!p.visible) return false;
  return true;
}

/** A mesh drawn see-through (a roof or wall fading out, steam, a sparkle) doesn't hide anything. */
function isFaded(o: THREE.Object3D): boolean {
  const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
  if (!m || Array.isArray(m)) return false;
  return m.transparent && (m.opacity < 0.5 || !m.depthWrite);
}
