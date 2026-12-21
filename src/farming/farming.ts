import { CROPS, getCrop, type CropDefinition, type GrowthStage } from '../config/crops';
import { slotFor } from '../config/gameConfig';
import { FERTILIZER_ITEM_ID } from '../config/items';
import { applyDeltas, countItem, type Container } from '../inventory/inventory';
import { growthProgress, harvestOutcome, remainingMs, stageForProgress, type HarvestOutcome } from './growth';
import { plantedInSeason, rainedOn, seasonAt } from '../environment/environment';
import { CAN_EMPTY_MESSAGE } from './wateringCan';
import { t } from '../i18n/i18n';

/**
 * Pure farming rules. Each action validates the plot and the backpack, then returns new
 * plot and backpack values together, or an error with nothing changed.
 */

export type PlotState =
  | { kind: 'wild' }
  | { kind: 'tilled' }
  | {
      kind: 'planted';
      cropId: string;
      plantedAt: number;
      wateredAt: number | null;
      fertilized: boolean;
      /** Times a flock of birds ate from it unchased (v1.7, schema 10): 0–2, absent is 0. */
      pecked?: number;
    };

export interface Plot {
  id: string;
  state: PlotState;
}

export type FarmAction = 'till' | 'plant' | 'water' | 'fertilize' | 'harvest';
export type ToolId = 'auto' | 'hoe' | 'seeds' | 'can' | 'fertilizer' | 'axe' | 'sickle';

export const TOOLS: readonly ToolId[] = ['auto', 'hoe', 'seeds', 'can', 'fertilizer', 'axe', 'sickle'];

export const ACTION_TOOL: Record<FarmAction, ToolId> = {
  till: 'hoe',
  plant: 'seeds',
  water: 'can',
  fertilize: 'fertilizer',
  harvest: 'auto',
};

const TOOL_ACTION: Partial<Record<ToolId, FarmAction>> = {
  hoe: 'till',
  seeds: 'plant',
  can: 'water',
  fertilizer: 'fertilize',
};

export type FarmError =
  | 'invalid-state'
  | 'unknown-crop'
  | 'no-seeds'
  | 'no-fertilizer'
  | 'already-watered'
  | 'already-fertilized'
  | 'not-ready'
  | 'crop-ready'
  | 'wrong-plot'
  | 'backpack-full'
  | 'can-empty'
  | 'use-pump';

export type FarmResult =
  | { ok: true; plot: Plot; backpack: Container; harvest?: HarvestOutcome }
  | { ok: false; error: FarmError };

/** A rice paddy (v1.4), as opposed to a field plot or a tree slot. */
export function isPaddy(plotId: string): boolean {
  return slotFor(plotId)?.type === 'paddy';
}

/**
 * Whether a paddy planted at this moment is irrigated: in the rainy season the paddies are
 * rain-fed (sawah tadah hujan), the dikes holding the rain, the overflow spilling down to the
 * lower terrace and on into the embung. In the dry season no water comes by itself (v1.7: the
 * bamboo pipe from a spring is gone; it ran uphill): the pump by the embung lifts the water
 * kept there up to the upper terrace (pumpWater), or a shower does it.
 */
export function paddyIrrigated(plantedAt: number): boolean {
  return seasonAt(plantedAt).id === 'rainy';
}

/** Whether ploughed paddies stand under water now (v1.7): only while the rains keep them full. */
export function paddiesFlooded(now: number): boolean {
  return seasonAt(now).id === 'rainy';
}

/**
 * How long ploughed paddies stay under water after the pump has run (v1.7): half a day. Not
 * saved: after a reload a ploughed paddy in the dry season is dry again (planted ones keep their
 * watering, which is saved).
 */
export const PUMP_FLOOD_MS = 12 * 60_000;

/** Whether a ploughed paddy stands under water: the rains, or the pump not long ago. */
export function ploughedPaddyFlooded(now: number, pumpedAt: number | null): boolean {
  return paddiesFlooded(now) || (pumpedAt !== null && now >= pumpedAt && now - pumpedAt < PUMP_FLOOD_MS);
}

/** Why the watering can isn't for paddies (v1.7). */
export const PADDY_PUMP_MESSAGE = 'Paddies get their water from the pump by the embung, not from the watering can.';

/** Most a flock can take from one paddy (v1.7); a harvest never drops below one sack of grain. */
export const MAX_PECKED = 2;

/** A rice paddy that is planted, still growing, and not watered by the rains, a shower or the pump. */
export function paddyNeedsWater(plot: Plot, now: number): boolean {
  return isPaddy(plot.id) && plot.state.kind === 'planted' && !isReady(plot, now) && !isWatered(plot, now);
}

/** The pump by the embung (v1.7): floods every paddy that needs water. */
export function pumpWater(plots: readonly Plot[], now: number): { plots: Plot[]; watered: string[] } {
  const watered: string[] = [];
  const out = plots.map((p) => {
    if (!paddyNeedsWater(p, now) || p.state.kind !== 'planted') return p;
    watered.push(p.id);
    return { id: p.id, state: { ...p.state, wateredAt: now } };
  });
  return { plots: watered.length ? out : [...plots], watered };
}

/**
 * A crop counts as watered if the player or a worker watered it, or if it rained on its
 * region at any point between planting and the moment it became ready (or now). Paddies
 * planted in the rainy season are irrigated.
 */
export function isWatered(plot: Plot, now: number): boolean {
  const s = plot.state;
  if (s.kind !== 'planted') return false;
  if (s.wateredAt !== null) return true;
  if (isPaddy(plot.id) && paddyIrrigated(s.plantedAt)) return true;
  const crop = getCrop(s.cropId);
  if (!crop) return false;
  const readyAt = s.plantedAt + crop.growthDurationSec * 1000;
  return rainedOn(slotFor(plot.id)?.region ?? 'tropical-lowland', s.plantedAt, Math.min(now, readyAt));
}

/** Watered by rain rather than by hand. */
export function wateredByRain(plot: Plot, now: number): boolean {
  return plot.state.kind === 'planted' && plot.state.wateredAt === null && isWatered(plot, now);
}

/**
 * Watering makes a crop grow this much faster (v1.9.1: 35%, was 15% in v1.8, so that a watered
 * corn is ready in about 40 seconds); rain and a flooded paddy count as watering. It counts for
 * the whole growth, so watering a crop late brings its harvest nearer at once. A crop only ever
 * gains care (rain or watering stays, compost stays), so its growth never goes backwards.
 */
export const WATER_SPEEDUP = 0.35;
/** Compost makes a crop grow this much faster (v1.8); with watering, half the time. */
export const COMPOST_SPEEDUP = 0.15;

/** How long a planted crop takes to grow, with the care it has had so far (v1.8). */
export function growthSeconds(plot: Plot, now: number): number {
  const s = plot.state;
  if (s.kind !== 'planted') return 0;
  const crop = getCrop(s.cropId);
  if (!crop) return 0;
  const cut = (isWatered(plot, now) ? WATER_SPEEDUP : 0) + (s.fertilized ? COMPOST_SPEEDUP : 0);
  return crop.growthDurationSec * (1 - cut);
}

/** How far a planted crop has grown, 0–1 (0 for anything else). */
export function plotProgress(plot: Plot, now: number): number {
  if (plot.state.kind !== 'planted' || !getCrop(plot.state.cropId)) return 0;
  return growthProgress(plot.state.plantedAt, growthSeconds(plot, now), now);
}

/** A planted crop's growth stage, with its care (null for anything else). */
export function plotStage(plot: Plot, now: number): GrowthStage | null {
  const crop = plot.state.kind === 'planted' ? getCrop(plot.state.cropId) : undefined;
  return crop ? stageForProgress(plotProgress(plot, now), crop.stageThresholds) : null;
}

/** Milliseconds until a planted crop is ready, with its care. */
export function plotRemainingMs(plot: Plot, now: number): number {
  if (plot.state.kind !== 'planted') return 0;
  return remainingMs(plot.state.plantedAt, growthSeconds(plot, now), now);
}

export function isReady(plot: Plot, now: number): boolean {
  return plot.state.kind === 'planted' && getCrop(plot.state.cropId) !== undefined && plotProgress(plot, now) >= 1;
}

/** The tutorial's "skip the wait" (v1.7) ripens only quick crops: the starter ones, three minutes at most (v1.8 times). */
export const TUTORIAL_RIPEN_MAX_SEC = 3 * 60;

/**
 * The growing crop the tutorial's harvest step may ripen at once (v1.7): in a field plot, one
 * of the quick crops, the one closest to ready. Null when none is growing.
 */
export function tutorialRipenCandidate(plots: readonly Plot[], now: number): { plotId: string; remainingMs: number } | null {
  let best: { plotId: string; remainingMs: number } | null = null;
  for (const p of plots) {
    const s = p.state;
    if (s.kind !== 'planted' || slotFor(p.id)?.type !== 'field') continue;
    const crop = getCrop(s.cropId);
    if (!crop || crop.growthDurationSec > TUTORIAL_RIPEN_MAX_SEC) continue;
    const remainingMs = plotRemainingMs(p, now);
    if (remainingMs <= 0) continue;
    if (!best || remainingMs < best.remainingMs) best = { plotId: p.id, remainingMs };
  }
  return best;
}

/** Ripe at once: as if planted as long ago as the crop takes to grow. Watering and compost stay. */
export function ripenPlot(plot: Plot, now: number): Plot {
  const s = plot.state;
  if (s.kind !== 'planted') return plot;
  const crop = getCrop(s.cropId);
  if (!crop) return plot;
  return { id: plot.id, state: { ...s, plantedAt: Math.min(s.plantedAt, now - crop.growthDurationSec * 1000 - 1) } };
}

export function tillPlot(plot: Plot, backpack: Container): FarmResult {
  if (plot.state.kind !== 'wild') return { ok: false, error: 'invalid-state' };
  return { ok: true, plot: { id: plot.id, state: { kind: 'tilled' } }, backpack };
}

/** Whether a crop can grow in a plot: tree saplings need tree slots, and each crop has its regions. */
export function cropFitsPlot(crop: CropDefinition, plotId: string): boolean {
  const slot = slotFor(plotId);
  const type = slot?.type ?? 'field';
  const region = slot?.region ?? 'tropical-lowland';
  return crop.plotType === type && crop.regions.includes(region);
}

export function plantPlot(plot: Plot, backpack: Container, cropId: string, now: number): FarmResult {
  if (plot.state.kind !== 'tilled') return { ok: false, error: 'invalid-state' };
  const crop = getCrop(cropId);
  if (!crop) return { ok: false, error: 'unknown-crop' };
  if (!cropFitsPlot(crop, plot.id)) return { ok: false, error: 'wrong-plot' };
  const spent = applyDeltas(backpack, [{ itemId: crop.seed.itemId, delta: -crop.seed.quantity }]);
  if (!spent.ok) return { ok: false, error: 'no-seeds' };
  return {
    ok: true,
    plot: { id: plot.id, state: { kind: 'planted', cropId, plantedAt: now, wateredAt: null, fertilized: false } },
    backpack: spent.container,
  };
}

export function waterPlot(plot: Plot, backpack: Container, now: number): FarmResult {
  const s = plot.state;
  if (s.kind !== 'planted') return { ok: false, error: 'invalid-state' };
  if (isReady(plot, now)) return { ok: false, error: 'crop-ready' };
  if (isWatered(plot, now)) return { ok: false, error: 'already-watered' };
  return { ok: true, plot: { id: plot.id, state: { ...s, wateredAt: now } }, backpack };
}

export function fertilizePlot(plot: Plot, backpack: Container, now: number): FarmResult {
  const s = plot.state;
  if (s.kind !== 'planted') return { ok: false, error: 'invalid-state' };
  if (isReady(plot, now)) return { ok: false, error: 'crop-ready' };
  if (s.fertilized) return { ok: false, error: 'already-fertilized' };
  const spent = applyDeltas(backpack, [{ itemId: FERTILIZER_ITEM_ID, delta: -1 }]);
  if (!spent.ok) return { ok: false, error: 'no-fertilizer' };
  return { ok: true, plot: { id: plot.id, state: { ...s, fertilized: true } }, backpack: spent.container };
}

/** Extra rice when the farmer keeps ducks (v1.4): in the paddies they eat snails and weeds. */
export const DUCK_RICE_BONUS = 1;

export function harvestPlot(plot: Plot, backpack: Container, now: number, opts: { ducks?: boolean } = {}): FarmResult {
  const s = plot.state;
  if (s.kind !== 'planted') return { ok: false, error: 'invalid-state' };
  const crop = getCrop(s.cropId);
  if (!crop) return { ok: false, error: 'unknown-crop' };
  if (!isReady(plot, now)) return { ok: false, error: 'not-ready' };
  const base = harvestOutcome(crop, { watered: isWatered(plot, now), fertilized: s.fertilized, inSeason: plantedInSeason(crop.id, s.plantedAt) });
  const fed = opts.ducks && crop.plotType === 'paddy' ? { ...base, produceQuantity: base.produceQuantity + DUCK_RICE_BONUS } : base;
  // What birds ate (v1.7), never the last of it.
  const pecked = Math.min(MAX_PECKED, Math.max(0, Math.floor(s.pecked ?? 0)));
  const outcome = pecked > 0 ? { ...fed, produceQuantity: Math.max(1, fed.produceQuantity - pecked), lostToBirds: fed.produceQuantity - Math.max(1, fed.produceQuantity - pecked) } : fed;
  const stored = applyDeltas(backpack, [
    { itemId: outcome.produceItemId, delta: outcome.produceQuantity },
    { itemId: outcome.seedItemId, delta: outcome.seedQuantity },
  ]);
  // A full backpack blocks the harvest; the crop stays ready in the field, nothing is lost.
  if (!stored.ok) return { ok: false, error: 'backpack-full' };
  return { ok: true, plot: { id: plot.id, state: { kind: 'tilled' } }, backpack: stored.container, harvest: outcome };
}

export interface ActionContext {
  now: number;
  backpack: Container;
  selectedSeedCropId: string | null;
  /** Waterings left in the farmer's watering can (see wateringCan.ts). */
  canWater: number;
  /** Whether the farmer keeps ducks, which help in the paddies (v1.4). */
  ducks?: boolean;
}

export function performAction(action: FarmAction, plot: Plot, ctx: ActionContext): FarmResult {
  switch (action) {
    case 'till':
      return tillPlot(plot, ctx.backpack);
    case 'plant': {
      const seed = chooseSeed(ctx.backpack, ctx.selectedSeedCropId, plot.id);
      if (!seed) return { ok: false, error: 'no-seeds' };
      return plantPlot(plot, ctx.backpack, seed.id, ctx.now);
    }
    case 'water':
      // The farmer waters from the can; workers and rain water without it (waterPlot itself).
      // Not paddies: they are flooded from the pump (v1.7).
      if (isPaddy(plot.id)) return { ok: false, error: 'use-pump' };
      if (ctx.canWater <= 0) return { ok: false, error: 'can-empty' };
      return waterPlot(plot, ctx.backpack, ctx.now);
    case 'fertilize':
      return fertilizePlot(plot, ctx.backpack, ctx.now);
    case 'harvest':
      return harvestPlot(plot, ctx.backpack, ctx.now, { ducks: ctx.ducks ?? false });
  }
}

/** Crops the player currently holds seeds or saplings for, in catalog order. */
export function availableSeeds(backpack: Container): CropDefinition[] {
  return CROPS.filter((c) => countItem(backpack, c.seed.itemId) >= c.seed.quantity);
}

/**
 * The preferred seed if the player has it and it fits the plot, otherwise the first held
 * seed that fits. Without a plot, any held seed counts.
 */
export function chooseSeed(backpack: Container, preferredCropId: string | null, plotId?: string): CropDefinition | null {
  const seeds = availableSeeds(backpack).filter((c) => (plotId ? cropFitsPlot(c, plotId) : true));
  return seeds.find((c) => c.id === preferredCropId) ?? seeds[0] ?? null;
}

export interface ActionPlan {
  action: FarmAction | null;
  tool: ToolId | null;
  label: string;
  enabled: boolean;
  /** Why an action is unavailable, shown to the player. */
  reason?: string;
}

function canPerformWithTool(plot: Plot, tool: ToolId, now: number): boolean {
  const s = plot.state;
  switch (tool) {
    case 'hoe':
      return s.kind === 'wild';
    case 'seeds':
      return s.kind === 'tilled';
    case 'can':
      // Paddies take their water from the pump (v1.7).
      return s.kind === 'planted' && !isPaddy(plot.id) && !isWatered(plot, now) && !isReady(plot, now);
    case 'fertilizer':
      return s.kind === 'planted' && !s.fertilized && !isReady(plot, now);
    case 'auto':
    case 'axe':
    case 'sickle':
      return false;
  }
}

function planFor(action: FarmAction, plot: Plot, ctx: ActionContext): ActionPlan {
  const tool = ACTION_TOOL[action];
  switch (action) {
    case 'till':
      return { action, tool, label: isPaddy(plot.id) ? t('Plough the paddy') : t('Till soil'), enabled: true };
    case 'plant': {
      const seed = chooseSeed(ctx.backpack, ctx.selectedSeedCropId, plot.id);
      if (!seed) {
        const slot = slotFor(plot.id);
        const reason = slot?.type === 'orchard'
          ? t('This is a tree slot. Plant a sapling here; the seed kiosk sells saplings once you reach their level.')
          : slot?.type === 'paddy'
            ? t('This is a rice paddy. Plant rice seedlings here; the seed kiosk sells them.')
            : slot && slot.region !== 'tropical-lowland'
            ? t('You have no seeds that grow in this region. Check the seed kiosk.')
            : t('You’re out of seeds. The seed crate by the gate has free corn seeds.');
        return { action, tool, label: t('Plant'), enabled: false, reason };
      }
      return { action, tool, label: t('Plant {crop}', { crop: t(seed.displayName).toLowerCase() }), enabled: true };
    }
    case 'water':
      return ctx.canWater > 0 ? { action, tool, label: t('Water'), enabled: true } : { action, tool, label: t('Water'), enabled: false, reason: t(CAN_EMPTY_MESSAGE) };
    case 'fertilize': {
      const has = countItem(ctx.backpack, FERTILIZER_ITEM_ID) > 0;
      return has
        ? { action, tool, label: t('Add compost'), enabled: true }
        : { action, tool, label: t('Add compost'), enabled: false, reason: t('You have no compost. Turn spare harvest into compost at the bin.') };
    }
    case 'harvest': {
      const cropId = plot.state.kind === 'planted' ? plot.state.cropId : '';
      const crop = getCrop(cropId);
      const name = crop ? t(crop.displayName).toLowerCase() : t('crop');
      return { action, tool, label: t('Harvest {crop}', { crop: name }), enabled: true };
    }
  }
}

/** The next sensible step for a plot, used by the Auto tool and as a fallback. */
export function recommendAction(plot: Plot, ctx: ActionContext): ActionPlan {
  const s = plot.state;
  if (s.kind === 'wild') return planFor('till', plot, ctx);
  if (s.kind === 'tilled') return planFor('plant', plot, ctx);
  if (isReady(plot, ctx.now)) return planFor('harvest', plot, ctx);
  const canCompost = !s.fertilized && countItem(ctx.backpack, FERTILIZER_ITEM_ID) > 0;
  if (!isWatered(plot, ctx.now) && isPaddy(plot.id)) {
    // A paddy is flooded from the pump by the embung (v1.7); compost meanwhile, if there is any.
    if (canCompost) return planFor('fertilize', plot, ctx);
    return { action: null, tool: null, label: t('Needs water'), enabled: false, reason: t(PADDY_PUMP_MESSAGE) };
  }
  if (!isWatered(plot, ctx.now)) {
    // With an empty can, compost (if any) comes first; then it asks for water again.
    if (ctx.canWater <= 0 && canCompost) return planFor('fertilize', plot, ctx);
    return planFor('water', plot, ctx);
  }
  if (canCompost) return planFor('fertilize', plot, ctx);
  return { action: null, tool: null, label: t('Growing'), enabled: false };
}

/**
 * Hybrid tool selection: a manually chosen tool is used when it makes sense for the plot,
 * otherwise the recommended action is offered (and the tool switches on use).
 */
export function resolveAction(plot: Plot, selectedTool: ToolId, ctx: ActionContext): ActionPlan {
  const manual = TOOL_ACTION[selectedTool];
  if (manual && canPerformWithTool(plot, selectedTool, ctx.now)) return planFor(manual, plot, ctx);
  return recommendAction(plot, ctx);
}

export const FARM_ERROR_MESSAGES: Record<FarmError, string> = {
  'invalid-state': 'That doesn’t work on this plot right now.',
  'unknown-crop': 'That seed can’t grow in this field.',
  'no-seeds': 'You’re out of seeds. The seed crate by the gate has free corn seeds.',
  'no-fertilizer': 'You have no compost. Turn spare harvest into compost at the bin.',
  'already-watered': 'Already watered (by you or the rain). Once per crop is all it needs.',
  'already-fertilized': 'This crop already has compost.',
  'not-ready': 'Not ready yet. It keeps growing even while you’re away.',
  'crop-ready': 'This crop is ready. Harvest it instead.',
  'wrong-plot': 'That doesn’t grow here. Trees need tree slots, rice needs a paddy, and each crop has its own region.',
  'backpack-full': 'Your backpack is full. Make compost from spare harvest to free up space.',
  'can-empty': CAN_EMPTY_MESSAGE,
  'use-pump': PADDY_PUMP_MESSAGE,
};
