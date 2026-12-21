import { getBuilding, getRecipe, recipesFor, type BuildingLevel, type RecipeDefinition } from '../config/production';
import { applyDeltas, freeSpaceFor, summarize, withCapacity } from '../inventory/inventory';
import { planTake, type LedgerOp, type StorageId } from '../inventory/ledger';
import type { BuildingState, GameState, ProductionJob } from '../game/state';
import { applyToState, buildingStorage, ledgerMessage, ledgerOf, type EconomyResult } from './ledgerState';
import { t } from '../i18n/i18n';
import { getItem } from '../config/items';
import { GREAT_BONUS, type CraftQuality } from '../crafting/minigames';

/**
 * Timestamp-based production. Jobs run one at a time per building. A finished job moves
 * its output into the building’s storage; if storage is full it waits there (paused)
 * and nothing is lost. Advancing is idempotent: each job id completes exactly once
 * because it is removed from the queue in the same step that stores its output.
 *
 * Invariant: storage only shrinks through `collectProducts`, which advances the building
 * first. So if a finished job finds room now, there was room when it finished too.
 */

export function levelOf(building: BuildingState): BuildingLevel {
  const def = getBuilding(building.id);
  const levels = def?.levels ?? [];
  return levels[Math.min(levels.length, Math.max(1, building.level)) - 1] ?? { queueSlots: 1, storageItems: 1, upgradeCost: null, speed: 1 };
}

export function jobDurationMs(job: ProductionJob): number {
  return job.durationMs;
}

/** How long a recipe takes in this building at its current level. */
export function recipeDurationMs(building: BuildingState, recipe: RecipeDefinition): number {
  return Math.round((recipe.durationSec * 1000) / levelOf(building).speed);
}

export interface AdvanceResult {
  building: BuildingState;
  completed: Array<{ jobId: string; recipeId: string }>;
}

export function advanceBuilding(building: BuildingState, now: number): AdvanceResult {
  if (building.queue.length === 0) return { building, completed: [] };
  let storage = building.storage;
  const queue = building.queue.map((j) => ({ ...j }));
  const completed: AdvanceResult['completed'] = [];
  let changed = false;
  while (queue.length > 0) {
    const head = queue[0]!;
    const recipe = getRecipe(head.recipeId);
    if (!recipe) {
      queue.shift();
      changed = true;
      continue;
    }
    if (head.startedAt === null) {
      head.startedAt = now;
      changed = true;
    }
    const finish = head.startedAt + head.durationMs;
    if (finish > now) break;
    const stored = applyDeltas(storage, [{ itemId: recipe.output.itemId, delta: recipe.output.quantity }]);
    if (!stored.ok) {
      if (head.blockedAt === null) {
        head.blockedAt = now;
        changed = true;
      }
      break;
    }
    storage = stored.container;
    const depositedAt = head.blockedAt !== null ? now : finish;
    queue.shift();
    completed.push({ jobId: head.id, recipeId: head.recipeId });
    changed = true;
    if (queue[0]) queue[0] = { ...queue[0], startedAt: depositedAt, blockedAt: null };
  }
  if (!changed) return { building, completed };
  return { building: { ...building, queue, storage }, completed };
}

/** Advances every building. Returns the same state object when nothing changed. */
export function advanceAll(state: GameState, now: number): { state: GameState; completed: Array<{ buildingId: string; jobId: string; recipeId: string }> } {
  let changed = false;
  const completed: Array<{ buildingId: string; jobId: string; recipeId: string }> = [];
  const buildings = state.buildings.map((b) => {
    const r = advanceBuilding(b, now);
    if (r.building !== b) changed = true;
    for (const c of r.completed) completed.push({ buildingId: b.id, ...c });
    return r.building;
  });
  if (!changed) return { state, completed };
  return { state: { ...state, buildings, stats: { ...state.stats, produced: state.stats.produced + completed.length } }, completed };
}

function replaceBuilding(state: GameState, building: BuildingState): GameState {
  return { ...state, buildings: state.buildings.map((b) => (b.id === building.id ? building : b)) };
}

export function getBuildingState(state: GameState, id: string): BuildingState | undefined {
  return state.buildings.find((b) => b.id === id);
}

/** Can this recipe be queued right now, and if not, why? */
export function recipeAvailability(state: GameState, buildingId: string, recipe: RecipeDefinition, from: readonly StorageId[] = ['backpack', 'warehouse']): { ok: boolean; reason?: string } {
  const building = getBuildingState(state, buildingId);
  if (!building?.owned) return { ok: false, reason: t('Build this first.') };
  if (building.queue.length >= levelOf(building).queueSlots) return { ok: false, reason: t('The queue is full.') };
  const ledger = ledgerOf(state);
  for (const input of recipe.inputs) {
    if (!planTake(ledger, input.itemId, input.quantity, from)) return { ok: false, reason: t('Not enough ingredients.') };
  }
  return { ok: true };
}

/** Queues a recipe, taking ingredients from the backpack first, then the barn. */
export function queueRecipe(state: GameState, buildingId: string, recipeId: string, now: number, from: readonly StorageId[] = ['backpack', 'warehouse']): EconomyResult {
  const recipe = getRecipe(recipeId);
  if (!recipe || recipe.buildingId !== buildingId) return { ok: false, message: t('That recipe isn’t made here.') };
  const advanced = advanceAll(state, now).state;
  const available = recipeAvailability(advanced, buildingId, recipe, from);
  if (!available.ok) return { ok: false, message: available.reason ?? t('Not possible right now.') };
  const ledger = ledgerOf(advanced);
  const ops: LedgerOp[] = [];
  for (const input of recipe.inputs) ops.push(...(planTake(ledger, input.itemId, input.quantity, from) ?? []));
  const paid = applyToState(advanced, ops);
  if (!paid.ok) return { ok: false, message: ledgerMessage(paid.result.error, paid.result.storage, paid.result.itemId) };
  const building = getBuildingState(paid.state, buildingId)!;
  const job: ProductionJob = { id: `job-${advanced.jobSeq + 1}`, recipeId, startedAt: building.queue.length === 0 ? now : null, blockedAt: null, durationMs: recipeDurationMs(building, recipe) };
  const next = replaceBuilding({ ...paid.state, jobSeq: advanced.jobSeq + 1 }, { ...building, queue: [...building.queue, job] });
  return { ok: true, state: next, message: t('Added to the queue.') };
}

/** What a hand-made batch gives (v1.12): the recipe's output, and one more for a great job. */
export function handMadeQuantity(recipe: RecipeDefinition, quality: CraftQuality): number {
  return recipe.output.quantity + (quality === 'great' ? GREAT_BONUS : 0);
}

/**
 * Can this recipe be made by hand now (v1.12)? It needs the building and the ingredients (the
 * queue has nothing to do with it), and room for a great batch in the backpack or the barn.
 */
export function handMadeAvailability(state: GameState, buildingId: string, recipe: RecipeDefinition, from: readonly StorageId[] = ['backpack', 'warehouse']): { ok: boolean; reason?: string } {
  const building = getBuildingState(state, buildingId);
  if (!building?.owned) return { ok: false, reason: t('Build this first.') };
  const ledger = ledgerOf(state);
  for (const input of recipe.inputs) {
    if (!planTake(ledger, input.itemId, input.quantity, from)) return { ok: false, reason: t('Not enough ingredients.') };
  }
  const made = makeByHand(state, buildingId, recipe.id, 'great', from);
  return made.ok ? { ok: true } : { ok: false, reason: made.message };
}

/**
 * Makes a recipe by hand (v1.12), once its task is done: the ingredients are taken (backpack
 * first, then the barn) and what was made goes straight into the backpack, or the barn if the
 * backpack has no room, in one transaction. No waiting, and a great job gives one more.
 */
export function makeByHand(state: GameState, buildingId: string, recipeId: string, quality: CraftQuality, from: readonly StorageId[] = ['backpack', 'warehouse'], streakBonus = 0): EconomyResult & { made?: number } {
  const recipe = getRecipe(recipeId);
  if (!recipe || recipe.buildingId !== buildingId) return { ok: false, message: t('That recipe isn’t made here.') };
  if (!getBuildingState(state, buildingId)?.owned) return { ok: false, message: t('Build this first.') };
  const ledger = ledgerOf(state);
  const takes: LedgerOp[] = [];
  for (const input of recipe.inputs) {
    const ops = planTake(ledger, input.itemId, input.quantity, from);
    if (!ops) return { ok: false, message: t('Not enough ingredients.') };
    takes.push(...ops);
  }
  // v1.13: a perfect streak's extra (see nextStreak).
  const made = handMadeQuantity(recipe, quality) + (quality === 'great' ? streakBonus : 0);
  const name = t(getItem(recipe.output.itemId)?.name ?? recipe.output.itemId).toLowerCase();
  for (const destination of ['backpack', 'warehouse'] as const) {
    const r = applyToState(state, [...takes, { storage: destination, itemId: recipe.output.itemId, delta: made }]);
    if (!r.ok) {
      if (r.result.error === 'no-space') continue;
      return { ok: false, message: ledgerMessage(r.result.error, r.result.storage, r.result.itemId) };
    }
    const message =
      quality === 'great' && streakBonus > 0
        ? t('Perfect streak! You made {n} {name}, two extra.', { n: made, name })
        : quality === 'great'
        ? t('Perfect! You made {n} {name}, one extra.', { n: made, name })
        : quality === 'good'
          ? t('Well done! You made {n} {name}.', { n: made, name })
          : t('A bit rough, but you made {n} {name}.', { n: made, name });
    const where = destination === 'warehouse' ? ` ${t('(sent to the barn)')}` : '';
    return { ok: true, state: { ...r.state, stats: { ...r.state.stats, produced: r.state.stats.produced + 1 } }, message: `${message}${where}`, made };
  }
  return { ok: false, message: t('There’s no room in your backpack or the barn.') };
}

/**
 * Moves finished goods to the backpack or barn. Moves as much as fits, all in one
 * transaction; anything that doesn’t fit stays safely in the building.
 */
export function collectProducts(state: GameState, buildingId: string, destination: 'backpack' | 'warehouse', now: number): EconomyResult {
  const before = advanceAll(state, now).state;
  const building = getBuildingState(before, buildingId);
  if (!building || building.storage.stacks.length === 0) return { ok: false, message: t('Nothing to collect yet.') };
  const ledger = ledgerOf(before);
  let target = ledger.storages[destination]!;
  const ops: LedgerOp[] = [];
  let moved = 0;
  for (const stack of summarize(building.storage)) {
    const fit = Math.min(stack.quantity, freeSpaceFor(target, stack.itemId));
    if (fit <= 0) continue;
    const r = applyDeltas(target, [{ itemId: stack.itemId, delta: fit }]);
    if (!r.ok) continue;
    target = r.container;
    ops.push({ storage: buildingStorage(buildingId), itemId: stack.itemId, delta: -fit }, { storage: destination, itemId: stack.itemId, delta: fit });
    moved += fit;
  }
  if (moved === 0) return { ok: false, message: destination === 'backpack' ? t('Your backpack is full. Send it to the barn instead.') : t('The barn is full.') };
  const applied = applyToState(before, ops);
  if (!applied.ok) return { ok: false, message: ledgerMessage(applied.result.error, applied.result.storage, applied.result.itemId) };
  // Space was freed: a paused job can now finish and the next one starts.
  const resumed = advanceAll(applied.state, now).state;
  const left = getBuildingState(resumed, buildingId)!.storage.stacks.length > 0;
  return { ok: true, state: resumed, message: left ? t('Collected {n}. Some didn’t fit and are still here.', { n: moved }) : t('Collected {n}.', { n: moved }) };
}

export function buildFacility(state: GameState, buildingId: string): EconomyResult {
  const def = getBuilding(buildingId);
  const building = getBuildingState(state, buildingId);
  if (!def || !building) return { ok: false, message: t('Unknown building.') };
  if (building.owned) return { ok: false, message: t('Already built.') };
  const paid = applyToState(state, [], -def.buildCost);
  if (!paid.ok) return { ok: false, message: t("Building it costs {buildCost} coins.", { buildCost: def.buildCost }) };
  return { ok: true, state: replaceBuilding(paid.state, { ...building, owned: true }), message: t("{name} built!", { name: t(def.name) }) };
}

export function upgradeFacility(state: GameState, buildingId: string): EconomyResult {
  const def = getBuilding(buildingId);
  const building = getBuildingState(state, buildingId);
  if (!def || !building?.owned) return { ok: false, message: t('Build this first.') };
  const current = levelOf(building);
  const next = def.levels[building.level];
  if (current.upgradeCost === null || !next) return { ok: false, message: t('Already at the highest level.') };
  const paid = applyToState(state, [], -current.upgradeCost);
  if (!paid.ok) return { ok: false, message: t("Upgrading costs {upgradeCost} coins.", { upgradeCost: current.upgradeCost }) };
  const fresh = getBuildingState(paid.state, buildingId)!;
  // Contents and queued jobs are kept; only the limits grow.
  const upgraded: BuildingState = { ...fresh, level: building.level + 1, storage: withCapacity(fresh.storage, fresh.storage.capacity, next.storageItems) };
  return { ok: true, state: replaceBuilding(paid.state, upgraded), message: t("{name} upgraded to level {level}.", { name: t(def.name), level: building.level + 1 }) };
}

export interface ProductionStatus {
  activeRecipeId: string | null;
  progress: number;
  remainingMs: number;
  /** A finished job is waiting because storage is full. */
  paused: boolean;
  waiting: number;
}

export function productionStatus(building: BuildingState, now: number): ProductionStatus {
  const head = building.queue[0];
  if (!head || head.startedAt === null) return { activeRecipeId: null, progress: 0, remainingMs: 0, paused: false, waiting: 0 };
  const duration = jobDurationMs(head);
  const elapsed = Math.max(0, now - head.startedAt);
  const done = elapsed >= duration;
  return {
    activeRecipeId: head.recipeId,
    progress: duration > 0 ? Math.min(1, elapsed / duration) : 1,
    remainingMs: Math.max(0, duration - elapsed),
    paused: done,
    waiting: building.queue.length - 1,
  };
}

export { recipesFor };
