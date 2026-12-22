import { BUILDING_INFO } from '../config/buildingInfo';
import type { ItemView, PanelView, PlotCardView, PromptView, QueueView, RecipeView, ShopRow } from '../app/uiStore';
import { cropForSeedItem } from '../config/crops';
import { CROP_SEASON } from '../config/seasons';
import { seasonAt } from '../environment/environment';
import { WAREHOUSE_LEVELS } from '../config/economy';
import { getItem } from '../config/items';
import { getBuilding, getRecipe, recipesFor } from '../config/production';
import { formatDuration } from '../farming/growth';
import { countAcross } from '../inventory/ledger';
import { summarize, totalItems, usedSlots, type Container } from '../inventory/inventory';
import { ledgerOf } from '../economy/ledgerState';
import { sellableItems, shopItems } from '../economy/market';
import { hotItemOn, marketPrice } from '../economy/prices';
import { orderProgress } from '../economy/orders';
import { getBuildingState, handMadeAvailability, jobDurationMs, levelOf, productionStatus, recipeAvailability } from '../economy/production';
import { buyerWants, middlemanPrice } from '../economy/buyers';
import { backpackUpgradeCost, warehouseUpgradeCost } from '../economy/warehouse';
import type { FacilityId } from '../world/layout';
import type { GameState } from './state';
import { workersView } from './worldView';
import { maxWorkers } from '../workers/workers';
import { mark, t } from '../i18n/i18n';

/** Pure builders that turn game state into what the facility panels and cards display. */

export function itemView(itemId: string, quantity: number): ItemView {
  const item = getItem(itemId);
  return {
    itemId,
    name: t(item?.name ?? itemId),
    ...(item?.localName ? { localName: item.localName } : {}),
    quantity,
    kind: item?.kind ?? 'supply',
    color: item?.color ?? '#888888',
  };
}

export function itemsView(container: Container): ItemView[] {
  return summarize(container).map((s) => itemView(s.itemId, s.quantity));
}

/** Whether a seed's crop does best if planted now, and in which season (v1.4). */
function seedSeason(itemId: string, now: number): ShopRow['season'] {
  const crop = cropForSeedItem(itemId);
  if (!crop) return null;
  const best = CROP_SEASON[crop.id] ?? null;
  return { inSeason: best !== null && best === seasonAt(now).id, best };
}

/** The day's most wanted item and its price. */
function hotView(now: number): { item: ItemView; price: number } | null {
  const hot = hotItemOn(now);
  return hot ? { item: itemView(hot, 1), price: marketPrice(hot, now) } : null;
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
        sell: sellableItems(state, now).map((v) => ({
          item: itemView(v.itemId, v.inBackpack + v.inWarehouse),
          price: v.price,
          usual: v.usual,
          hot: v.hot,
          supply: v.supply,
          inBackpack: v.inBackpack,
          inWarehouse: v.inWarehouse,
          middleman: middlemanPrice(v.price),
        })),
        hot: hotView(now),
        buyer: null,
        crates: sellableItems(state, now)
          .filter((v) => buyerWants(v.itemId))
          .map((v) => itemView(v.itemId, v.inBackpack + v.inWarehouse)),
        farewell: null,
        status: null,
      };
    case 'seed-shop':
      return { kind: 'seed-shop', shop: shopItems(state).map((v) => ({ item: itemView(v.itemId, 1), price: v.price, owned: have(state, v.itemId), season: seedSeason(v.itemId, now) })) };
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
    case 'sambal-kitchen':
    case 'tea-house':
    case 'spice-shed':
    case 'fruit-kitchen': {
      const def = getBuilding(panel)!;
      const b = getBuildingState(state, panel)!;
      const level = levelOf(b);
      const status = productionStatus(b, now);
      const recipes: RecipeView[] = recipesFor(panel).map((r) => {
        const availability = recipeAvailability(state, panel, r);
        const hand = handMadeAvailability(state, panel, r);
        return {
          id: r.id,
          output: itemView(r.output.itemId, r.output.quantity),
          inputs: r.inputs.map((i) => ({ item: itemView(i.itemId, i.quantity), need: i.quantity, have: have(state, i.itemId) })),
          durationSec: r.durationSec,
          canMake: availability.ok,
          ...(availability.reason ? { reason: availability.reason } : {}),
          craft: r.craft,
          canHandMake: hand.ok,
          ...(hand.reason ? { handReason: hand.reason } : {}),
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
        name: t(def.name),
        localName: def.localName,
        description: t(def.description),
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
  barn: mark('Barn (lumbung)'),
  market: mark('Market stall'),
  'seed-shop': mark('Seed kiosk'),
  'order-board': mark('Order board'),
  'corn-mill': mark('Mill'),
  'sambal-kitchen': mark('Sambal kitchen'),
  'worker-hut': mark('Worker hut'),
  'tea-house': mark('Tea house'),
  'spice-shed': mark('Spice drying shed'),
  'fruit-kitchen': mark('Fruit kitchen'),
};

const USE_LABEL: Partial<Record<FacilityId, string>> = {
  'tea-house': mark('Use the tea house'),
  'spice-shed': mark('Use the spice shed'),
  'fruit-kitchen': mark('Use the fruit kitchen'),
};

export function facilityPrompt(state: GameState, id: FacilityId): PromptView {
  switch (id) {
    case 'barn':
      return { label: t('Open the barn'), tool: null, enabled: true };
    case 'market':
      return { label: t('Serve buyers'), tool: null, enabled: true };
    case 'seed-shop':
      return { label: t('Buy seeds'), tool: null, enabled: true };
    case 'order-board':
      return { label: t('Read the orders'), tool: null, enabled: true };
    case 'corn-mill':
      return { label: t('Use the mill'), tool: null, enabled: true };
    case 'sambal-kitchen':
      return getBuildingState(state, id)?.owned ? { label: t('Use the sambal kitchen'), tool: null, enabled: true } : { label: t('Look at the building site'), tool: null, enabled: true };
    case 'worker-hut':
      return { label: t('Visit the worker hut'), tool: null, enabled: true };
    case 'tea-house':
    case 'spice-shed':
    case 'fruit-kitchen':
      return getBuildingState(state, id)?.owned ? { label: t(USE_LABEL[id]!), tool: null, enabled: true } : { label: t('Look at the building site'), tool: null, enabled: true };
  }
}

export function facilityCard(state: GameState, id: FacilityId, now: number): PlotCardView {
  const base = { title: t(FACILITY_TITLES[id]), progress: null, watered: null, fertilized: null, ready: false, label: 'Building details', lines: [{ text: t(BUILDING_INFO[id].purpose) }] };
  switch (id) {
    case 'barn':
      return { ...base, detail: t("{storage} of {capacity} slots used", { storage: usedSlots(state.warehouse.storage), capacity: state.warehouse.storage.capacity }) };
    case 'market':
      return { ...base, detail: t('Sell your harvest to the buyers who come by, or all at once to the tengkulak.') };
    case 'seed-shop':
      return { ...base, detail: t('Seeds of every crop you can grow, and compost.') };
    case 'worker-hut': {
      const max = maxWorkers(state);
      return { ...base, detail: max === 0 ? t('Hiring opens at level 3') : t('{n} of {max} workers hired', { n: state.workers.list.length, max }) };
    }
    case 'order-board': {
      const ready = state.orders.active.filter((o) => orderProgress(state, o).every((l) => l.have >= l.need)).length;
      const detail = ready === 1 ? t('1 order is ready to deliver') : ready > 1 ? t('{n} orders are ready to deliver', { n: ready }) : t('{n} open orders', { n: state.orders.active.length });
      return { ...base, detail, ready: ready > 0 };
    }
    case 'corn-mill':
    case 'sambal-kitchen':
    case 'tea-house':
    case 'spice-shed':
    case 'fruit-kitchen': {
      const b = getBuildingState(state, id)!;
      if (!b.owned) return { ...base, detail: t("Build it for {buildCost} coins.", { buildCost: getBuilding(id)!.buildCost }) };
      const status = productionStatus(b, now);
      const stored = totalItems(b.storage);
      const outputName = status.activeRecipeId ? getItem(getRecipe(status.activeRecipeId)!.output.itemId)?.name : undefined;
      const making = outputName ? t(outputName).toLowerCase() : null;
      const detail = status.paused
        ? t('Storage full: production paused')
        : making
          ? t('Making {item}, {time} left', { item: making, time: formatDuration(status.remainingMs) })
          : stored > 0
            ? t('{n} ready to collect', { n: stored })
            : t('Idle');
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
