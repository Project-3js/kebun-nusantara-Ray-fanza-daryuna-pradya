import { getCrop } from '../config/crops';
import { slotFor } from '../config/gameConfig';
import { getItem } from '../config/items';
import { workerSlots } from '../config/progression';
import { getRecipe } from '../config/production';
import { MAX_CATCH_UP_ROUNDS, WORKER_KINDS, WORKER_LEVELS, WORKER_NAMES, KEEP_OPTIONS, type WorkerKind } from '../config/workers';
import { harvestPlot, isReady, plantPlot, waterPlot } from '../farming/farming';
import { keepsDucks } from '../livestock/animals';
import { countItem, summarize } from '../inventory/inventory';
import { applyToState, type EconomyResult } from '../economy/ledgerState';
import { sellItem } from '../economy/market';
import { advanceAll, collectProducts, getBuildingState, levelOf, queueRecipe } from '../economy/production';
import type { GameState, WorkerState } from '../game/state';
import { playerLevel } from '../progression/progression';
import { t } from '../i18n/i18n';

/**
 * Semi-automatic workers. Each worker does a round of work every interval, only on its
 * assignment. Rounds are processed from `lastRoundAt` in time order across all workers,
 * so offline work happens exactly as it would have live, and each round happens once.
 * Workers use only the barn, never the player’s backpack, and pause when the barn is full.
 */

export interface WorkReport {
  rounds: number;
  harvested: number;
  planted: number;
  watered: number;
  collected: number;
  queued: number;
  sold: number;
  coins: number;
}

const emptyReport = (): WorkReport => ({ rounds: 0, harvested: 0, planted: 0, watered: 0, collected: 0, queued: 0, sold: 0, coins: 0 });

export function workerLevel(w: WorkerState) {
  return WORKER_LEVELS[Math.min(WORKER_LEVELS.length, Math.max(1, w.level)) - 1]!;
}

export function maxWorkers(state: GameState): number {
  return workerSlots(playerLevel(state));
}

function replaceWorker(state: GameState, worker: WorkerState): GameState {
  return { ...state, workers: { ...state.workers, list: state.workers.list.map((w) => (w.id === worker.id ? worker : w)) } };
}

export function hireWorker(state: GameState, kind: WorkerKind, now: number): EconomyResult {
  const def = WORKER_KINDS.find((k) => k.kind === kind);
  if (!def) return { ok: false, message: t('Unknown kind of worker.') };
  const max = maxWorkers(state);
  if (max === 0) return { ok: false, message: t('Hiring opens at level 3.') };
  if (state.workers.list.length >= max) return { ok: false, message: t('All worker places are taken. Higher levels add more.') };
  const paid = applyToState(state, [], -def.hireCost);
  if (!paid.ok) return { ok: false, message: t("Hiring costs {hireCost} coins.", { hireCost: def.hireCost }) };
  const seq = state.workers.seq + 1;
  const worker: WorkerState = {
    id: `worker-${seq}`,
    kind,
    name: WORKER_NAMES[(seq - 1) % WORKER_NAMES.length]!,
    level: 1,
    assignment: null,
    replant: true,
    recipeId: null,
    keep: 20,
    lastRoundAt: now,
    rounds: 0,
  };
  return { ok: true, state: { ...paid.state, workers: { list: [...paid.state.workers.list, worker], seq } }, message: t("{name} joined your farm as a {title}.", { name: t(worker.name), title: t(def.title).toLowerCase() }) };
}

export function validAssignments(state: GameState, kind: WorkerKind): string[] {
  if (kind === 'field') return [...state.regions];
  if (kind === 'production') return state.buildings.filter((b) => b.owned).map((b) => b.id);
  return ['barn'];
}

export function assignWorker(state: GameState, workerId: string, assignment: string | null, now: number): EconomyResult {
  const w = state.workers.list.find((x) => x.id === workerId);
  if (!w) return { ok: false, message: t('Unknown worker.') };
  if (assignment !== null && !validAssignments(state, w.kind).includes(assignment)) return { ok: false, message: t('They can’t work there.') };
  // Rounds count from the moment of assignment; idle time never builds up a backlog.
  const next: WorkerState = { ...w, assignment, lastRoundAt: now, recipeId: w.kind === 'production' && assignment !== w.assignment ? null : w.recipeId };
  return { ok: true, state: replaceWorker(state, next), message: assignment === null ? t('{name} is taking a break.', { name: w.name }) : t('{name} has a new job.', { name: w.name }) };
}

export function setWorkerOptions(state: GameState, workerId: string, patch: { replant?: boolean; recipeId?: string | null; keep?: number }): EconomyResult {
  const w = state.workers.list.find((x) => x.id === workerId);
  if (!w) return { ok: false, message: t('Unknown worker.') };
  if (patch.recipeId !== undefined && patch.recipeId !== null) {
    const recipe = getRecipe(patch.recipeId);
    if (!recipe || recipe.buildingId !== w.assignment) return { ok: false, message: t('That recipe isn’t made there.') };
  }
  if (patch.keep !== undefined && !KEEP_OPTIONS.includes(patch.keep)) return { ok: false, message: t('Choose one of the keep amounts.') };
  return { ok: true, state: replaceWorker(state, { ...w, ...patch }), message: t('Instructions updated.') };
}

export function upgradeWorker(state: GameState, workerId: string): EconomyResult {
  const w = state.workers.list.find((x) => x.id === workerId);
  if (!w) return { ok: false, message: t('Unknown worker.') };
  const cost = workerLevel(w).upgradeCost;
  if (cost === null || w.level >= WORKER_LEVELS.length) return { ok: false, message: t("{name} is already a master.", { name: t(w.name) }) };
  const paid = applyToState(state, [], -cost);
  if (!paid.ok) return { ok: false, message: t("Training costs {cost} coins.", { cost }) };
  return { ok: true, state: replaceWorker(paid.state, { ...w, level: w.level + 1 }), message: t("{name} is now level {level}.", { name: t(w.name), level: w.level + 1 }) };
}

// ---------------------------------------------------------------- work rounds

function fieldRound(state: GameState, w: WorkerState, t: number, report: WorkReport): GameState {
  let s = state;
  let budget = workerLevel(w).capacity;
  const plots = s.plots.filter((p) => slotFor(p.id)?.region === w.assignment);
  for (const plot of plots) {
    if (budget <= 0) break;
    if (!isReady(plot, t) || plot.state.kind !== 'planted') continue;
    const cropId = plot.state.cropId;
    const harvested = harvestPlot(plot, s.warehouse.storage, t, { ducks: keepsDucks(s) });
    if (!harvested.ok) return s; // barn full: pause until there is room
    let nextPlot = harvested.plot;
    let barn = harvested.backpack;
    report.harvested += 1;
    budget -= 1;
    if (w.replant) {
      const replanted = plantPlot(nextPlot, barn, cropId, t);
      if (replanted.ok) {
        nextPlot = replanted.plot;
        barn = replanted.backpack;
        report.planted += 1;
      }
    }
    s = { ...s, plots: s.plots.map((p) => (p.id === plot.id ? nextPlot : p)), warehouse: { ...s.warehouse, storage: barn } };
  }
  for (const plot of s.plots.filter((p) => slotFor(p.id)?.region === w.assignment)) {
    if (budget <= 0) break;
    if (plot.state.kind !== 'planted' || plot.state.wateredAt !== null || isReady(plot, t)) continue;
    const watered = waterPlot(plot, s.warehouse.storage, t);
    if (!watered.ok) continue;
    s = { ...s, plots: s.plots.map((p) => (p.id === plot.id ? watered.plot : p)) };
    report.watered += 1;
    budget -= 1;
  }
  return s;
}

function productionRound(state: GameState, w: WorkerState, t: number, report: WorkReport): GameState {
  if (!w.assignment) return state;
  let s = advanceAll(state, t).state;
  const before = getBuildingState(s, w.assignment);
  if (!before?.owned) return s;
  if (before.storage.stacks.length > 0) {
    const collected = collectProducts(s, w.assignment, 'warehouse', t);
    if (collected.ok) {
      const after = getBuildingState(collected.state, w.assignment)!;
      report.collected += summarize(before.storage).reduce((n, x) => n + x.quantity, 0) - summarize(after.storage).reduce((n, x) => n + x.quantity, 0);
      s = collected.state;
    }
  }
  if (w.recipeId) {
    for (let i = 0; i < workerLevel(w).capacity; i++) {
      const b = getBuildingState(s, w.assignment)!;
      if (b.queue.length >= levelOf(b).queueSlots) break;
      const queued = queueRecipe(s, w.assignment, w.recipeId, t, ['warehouse']);
      if (!queued.ok) break;
      s = queued.state;
      report.queued += 1;
    }
  }
  return s;
}

function warehouseRound(state: GameState, w: WorkerState, t: number, report: WorkReport): GameState {
  let s = state;
  let budget = workerLevel(w).capacity * 10;
  for (const stack of summarize(s.warehouse.storage)) {
    if (budget <= 0) break;
    const kind = getItem(stack.itemId)?.kind;
    if (kind !== 'produce' && kind !== 'product') continue;
    const surplus = countItem(s.warehouse.storage, stack.itemId) - w.keep;
    if (surplus <= 0) continue;
    const qty = Math.min(surplus, budget);
    const before = s.coins;
    // At the price of the day the round falls on, also during an offline catch-up.
    const sold = sellItem(s, stack.itemId, qty, t, ['warehouse']);
    if (!sold.ok) continue;
    s = sold.state;
    report.sold += qty;
    report.coins += s.coins - before;
    budget -= qty;
  }
  return s;
}

/** Processes every due work round for every assigned worker, in time order. */
export function runWorkers(state: GameState, now: number): { state: GameState; report: WorkReport } {
  const report = emptyReport();
  const due: Array<{ t: number; id: string }> = [];
  const finalLast = new Map<string, number>();
  for (const w of state.workers.list) {
    if (!w.assignment) continue;
    const interval = workerLevel(w).intervalMs;
    const elapsed = now - w.lastRoundAt;
    if (elapsed < interval) continue;
    const rounds = Math.floor(elapsed / interval);
    const processed = Math.min(rounds, MAX_CATCH_UP_ROUNDS);
    for (let k = 1; k <= processed; k++) due.push({ t: w.lastRoundAt + k * interval, id: w.id });
    // Rounds beyond the catch-up limit are skipped, never queued up for later.
    finalLast.set(w.id, rounds > processed ? now - (elapsed % interval) : w.lastRoundAt + processed * interval);
  }
  if (due.length === 0) return { state, report };
  due.sort((a, b) => a.t - b.t || a.id.localeCompare(b.id));
  let s = state;
  for (const { t, id } of due) {
    const w = s.workers.list.find((x) => x.id === id)!;
    if (w.kind === 'field') s = fieldRound(s, w, t, report);
    else if (w.kind === 'production') s = productionRound(s, w, t, report);
    else s = warehouseRound(s, w, t, report);
    report.rounds += 1;
  }
  const roundsBy = new Map<string, number>();
  for (const d of due) roundsBy.set(d.id, (roundsBy.get(d.id) ?? 0) + 1);
  s = {
    ...s,
    workers: { ...s.workers, list: s.workers.list.map((w) => (finalLast.has(w.id) ? { ...w, lastRoundAt: finalLast.get(w.id)!, rounds: w.rounds + (roundsBy.get(w.id) ?? 0) } : w)) },
  };
  return { state: s, report };
}

/** A short status line for the worker hut panel. */
export function workerStatus(state: GameState, w: WorkerState, now: number): string {
  if (!w.assignment) return t('Waiting for a job');
  const barnFree = state.warehouse.storage.capacity - state.warehouse.storage.stacks.length;
  if (w.kind === 'field') {
    const plots = state.plots.filter((p) => slotFor(p.id)?.region === w.assignment);
    const ready = plots.filter((p) => isReady(p, now)).length;
    const thirsty = plots.filter((p) => p.state.kind === 'planted' && p.state.wateredAt === null && !isReady(p, now)).length;
    const planted = plots.filter((p) => p.state.kind === 'planted').length;
    if (ready > 0 && barnFree === 0) return t('Paused: the barn is full');
    if (planted === 0) return t('Nothing planted in this region yet');
    return ready || thirsty ? t('{ready} to harvest, {thirsty} to water', { ready, thirsty }) : t('Tending the crops');
  }
  if (w.kind === 'production') {
    const b = getBuildingState(state, w.assignment);
    if (!b) return t('Building not found');
    if (b.storage.stacks.length > 0 && barnFree === 0) return t('Paused: the barn is full');
    if (!w.recipeId) return t('Collecting only (choose a recipe to keep making)');
    const recipe = getRecipe(w.recipeId)!;
    const missing = recipe.inputs.find((i) => countItem(state.warehouse.storage, i.itemId) < i.quantity);
    if (missing && b.queue.length === 0) return t('Waiting for {item} in the barn', { item: t(getCrop(missing.itemId)?.displayName ?? getItem(missing.itemId)?.name ?? missing.itemId).toLowerCase() });
    return t('Making {item}', { item: t(getItem(recipe.output.itemId)?.name ?? recipe.output.itemId).toLowerCase() });
  }
  const surplus = summarize(state.warehouse.storage).some((x) => ['produce', 'product'].includes(getItem(x.itemId)?.kind ?? '') && x.quantity > w.keep);
  return surplus ? t('Selling anything above {n}', { n: w.keep }) : t('Nothing above {n} to sell', { n: w.keep });
}
