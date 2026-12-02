import { BUILDING_INFO } from '../config/buildingInfo';
import type { ItemView, PanelView, PlotCardView, PromptView, QueueView, RecipeView } from '../app/uiStore';
import { WAREHOUSE_LEVELS } from '../config/economy';
import { getItem } from '../config/items';
import { getBuilding, getRecipe, recipesFor } from '../config/production';
import { formatDuration } from '../farming/growth';
import { countAcross } from '../inventory/ledger';
import { summarize, totalItems, usedSlots, type Container } from '../inventory/inventory';
import { ledgerOf } from '../economy/ledgerState';
import { sellableItems, shopItems } from '../economy/market';
import { orderProgress } from '../economy/orders';
import { getBuildingState, jobDurationMs, levelOf, productionStatus, recipeAvailability } from '../economy/production';
import { backpackUpgradeCost, warehouseUpgradeCost } from '../economy/warehouse';
import type { FacilityId } from '../world/layout';
import type { GameState } from './state';
import { workersView } from './worldView';
import { maxWorkers } from '../workers/workers';

/** Pure builders that turn game state into what the facility panels and cards display. */

export function itemView(itemId: string, quantity: number): ItemView {
  const item = getItem(itemId);
  return {
    itemId,
    name: item?.name ?? itemId,
    ...(item?.localName ? { localName: item.localName } : {}),
    quantity,
    kind: item?.kind ?? 'supply',
    color: item?.color ?? '#888888',
  };
}

export function itemsView(container: Container): ItemView[] {
  return summarize(container).map((s) => itemView(s.itemId, s.quantity));
}

function have(state: GameState, itemId: string): number {
  return countAcross(ledgerOf(state), itemId, ['backpack', 'warehouse']);
}

export function buildPanelView(state: GameState, panel: FacilityId, now: number): PanelView {
  switch (panel) {
    case 'barn':
      return {
        kind: 'barn',
        backpackLevel: state.backpackLevel,
        backpackUpgradeCost: backpackUpgradeCost(state),
        level: state.warehouse.level,
        maxLevel: WAREHOUSE_LEVELS.length,
        upgradeCost: warehouseUpgradeCost(state),
        backpack: itemsView(state.backpack),
        warehouse: itemsView(state.warehouse.storage),
        backpackUsed: usedSlots(state.backpack),
        backpackCapacity: state.backpack.capacity,
        warehouseUsed: usedSlots(state.warehouse.storage),
        warehouseCapacity: state.warehouse.storage.capacity,
      };
    case 'market':
      return {
        kind: 'market',
        sell: sellableItems(state).map((v) => ({ item: itemView(v.itemId, v.inBackpack + v.inWarehouse), price: v.price, inBackpack: v.inBackpack, inWarehouse: v.inWarehouse })),
        shop: shopItems(state).map((v) => ({ item: itemView(v.itemId, 1), price: v.price, owned: have(state, v.itemId) })),
      };
    case 'order-board': {
      const due = state.orders.refillAt.length ? Math.min(...state.orders.refillAt) - now : null;
      return {
        kind: 'orders',
        orders: state.orders.active.map((o) => {
          const lines = orderProgress(state, o).map((l) => ({ item: itemView(l.itemId, l.need), need: l.need, have: l.have }));
          return { id: o.id, requester: o.requester, reward: o.reward, lines, ready: lines.every((l) => l.have >= l.need) };
        }),
        nextOrderInMs: due === null ? null : Math.max(0, due),
      };
    }
    case 'worker-hut':
      return workersView(state, now);
    case 'corn-mill':
    case 'sambal-kitchen': {
      const def = getBuilding(panel)!;
      const b = getBuildingState(state, panel)!;
      const level = levelOf(b);
      const status = productionStatus(b, now);
      const recipes: RecipeView[] = recipesFor(panel).map((r) => {
        const availability = recipeAvailability(state, panel, r);
        return {
          id: r.id,
          output: itemView(r.output.itemId, r.output.quantity),
          inputs: r.inputs.map((i) => ({ item: itemView(i.itemId, i.quantity), need: i.quantity, have: have(state, i.itemId) })),
          durationSec: r.durationSec,
          canMake: availability.ok,
          ...(availability.reason ? { reason: availability.reason } : {}),
        };
      });
      const queue: QueueView[] = b.queue.map((job, i) => {
        const recipe = getRecipe(job.recipeId)!;
        if (i === 0) {
          return { jobId: job.id, output: itemView(recipe.output.itemId, recipe.output.quantity), progress: status.progress, remainingMs: status.remainingMs, state: status.paused ? 'paused' : 'working' };
        }
        return { jobId: job.id, output: itemView(recipe.output.itemId, recipe.output.quantity), progress: 0, remainingMs: jobDurationMs(job), state: 'waiting' };
      });
      return {
        kind: 'building',
        id: panel,
        name: def.name,
        localName: def.localName,
        description: def.description,
        owned: b.owned,
        buildCost: def.buildCost,
        level: b.level,
        maxLevel: def.levels.length,
        upgradeCost: level.upgradeCost,
        queueSlots: level.queueSlots,
        storageItems: level.storageItems,
        storageUsed: totalItems(b.storage),
        recipes,
        queue,
        storage: itemsView(b.storage),
        paused: status.paused,
      };
    }
  }
}

const FACILITY_TITLES: Record<FacilityId, string> = {
  barn: 'Barn (lumbung)',
  market: 'Market stall',
  'order-board': 'Order board',
  'corn-mill': 'Corn mill',
  'sambal-kitchen': 'Sambal kitchen',
  'worker-hut': 'Worker hut',
};

export function facilityPrompt(state: GameState, id: FacilityId): PromptView {
  switch (id) {
    case 'barn':
      return { label: 'Open the barn', tool: null, enabled: true };
    case 'market':
      return { label: 'Visit the market', tool: null, enabled: true };
    case 'order-board':
      return { label: 'Read the orders', tool: null, enabled: true };
    case 'corn-mill':
      return { label: 'Use the corn mill', tool: null, enabled: true };
    case 'sambal-kitchen':
      return getBuildingState(state, id)?.owned ? { label: 'Use the sambal kitchen', tool: null, enabled: true } : { label: 'Look at the building site', tool: null, enabled: true };
    case 'worker-hut':
      return { label: 'Visit the worker hut', tool: null, enabled: true };
  }
}

export function facilityCard(state: GameState, id: FacilityId, now: number): PlotCardView {
  const base = { title: FACILITY_TITLES[id], progress: null, watered: null, fertilized: null, ready: false, label: 'Building details', lines: [{ text: BUILDING_INFO[id].purpose }] };
  switch (id) {
    case 'barn':
      return { ...base, detail: `${usedSlots(state.warehouse.storage)} of ${state.warehouse.storage.capacity} slots used` };
    case 'market':
      return { ...base, detail: 'Sell your harvest. Buy seeds and compost.' };
    case 'worker-hut': {
      const max = maxWorkers(state);
      return { ...base, detail: max === 0 ? 'Hiring opens at level 3' : `${state.workers.list.length} of ${max} workers hired` };
    }
    case 'order-board': {
      const ready = state.orders.active.filter((o) => orderProgress(state, o).every((l) => l.have >= l.need)).length;
      return { ...base, detail: ready > 0 ? `${ready} ${ready === 1 ? 'order is' : 'orders are'} ready to deliver` : `${state.orders.active.length} open orders`, ready: ready > 0 };
    }
    case 'corn-mill':
    case 'sambal-kitchen': {
      const b = getBuildingState(state, id)!;
      if (!b.owned) return { ...base, detail: `Build it for ${getBuilding(id)!.buildCost} coins.` };
      const status = productionStatus(b, now);
      const stored = totalItems(b.storage);
      const making = status.activeRecipeId ? getItem(getRecipe(status.activeRecipeId)!.output.itemId)?.name.toLowerCase() : null;
      const detail = status.paused
        ? 'Storage full: production paused'
        : making
          ? `Making ${making}, ${formatDuration(status.remainingMs)} left`
          : stored > 0
            ? `${stored} ready to collect`
            : 'Idle';
      return { ...base, detail, progress: making && !status.paused ? status.progress : null, ready: stored > 0 };
    }
  }
}

export interface FacilityActivity {
  id: FacilityId;
  built: boolean;
  working: boolean;
  ready: boolean;
}

export function facilityActivity(state: GameState, now: number): FacilityActivity[] {
  const out: FacilityActivity[] = [];
  for (const b of state.buildings) {
    const status = productionStatus(b, now);
    out.push({ id: b.id as FacilityId, built: b.owned, working: status.activeRecipeId !== null && !status.paused, ready: b.storage.stacks.length > 0 });
  }
  const deliverable = state.orders.active.some((o) => orderProgress(state, o).every((l) => l.have >= l.need));
  out.push({ id: 'order-board', built: true, working: false, ready: deliverable });
  return out;
}
