import { CROPS, harvestXp, type CropDefinition, type RegionId } from '../config/crops';
import { plotLayout } from '../config/gameConfig';
import { getItem } from '../config/items';
import { ANIMALS } from '../config/livestock';
import { RECIPES } from '../config/production';
import { WATER_SPEEDUP } from '../farming/farming';
import { XP, xpForLevel } from '../config/progression';
import { REGIONS } from '../config/regions';

/**
 * A simple, explicit model of the economy, used to check balance in tests and to write the
 * balance report. It is not the game; it estimates what an engaged player earns.
 */

/** Seconds of the player’s own time per plot per cycle (walk, plant, water, harvest). */
const HANDLING_SEC = 15;

export interface CropEconomy {
  id: string;
  /** Minutes it grows, watered (watering makes it grow faster: v1.8 15%, v1.9.1 35%). */
  minutes: number;
  /** Coins from one harvest (watered) minus the seed. */
  profit: number;
  coinsPerHour: number;
  xpPerHour: number;
}

export function cropEconomy(crop: CropDefinition): CropEconomy {
  const minutes = (crop.growthDurationSec * (1 - WATER_SPEEDUP)) / 60;
  const seed = getItem(crop.seed.itemId)?.buyPrice ?? 0;
  const produce = crop.baseYield + crop.care.wateredYieldBonus;
  const profit = produce * crop.baseSellPrice - (crop.rare ? 0 : seed * crop.seed.quantity) + (crop.seedReturn - crop.seed.quantity) * seed;
  const cycleMinutes = minutes + HANDLING_SEC / 60;
  const xp = harvestXp(crop) + XP.plant + XP.water + Math.max(1, Math.floor((produce * crop.baseSellPrice) / XP.sellCoinsPerXp));
  return { id: crop.id, minutes, profit, coinsPerHour: (profit / cycleMinutes) * 60, xpPerHour: (xp / cycleMinutes) * 60 };
}

export function animalMargins(): Array<{ kind: string; margin: number }> {
  return ANIMALS.map((a) => ({ kind: a.kind, margin: (getItem(a.product)?.sellPrice ?? 0) - (getItem(a.feed.itemId)?.sellPrice ?? 0) * a.feed.quantity }));
}

export function recipeMargins(): Array<{ id: string; margin: number }> {
  return RECIPES.map((r) => ({
    id: r.id,
    margin: (getItem(r.output.itemId)?.sellPrice ?? 0) * r.output.quantity - r.inputs.reduce((n, i) => n + (getItem(i.itemId)?.sellPrice ?? 0) * i.quantity, 0),
  }));
}

/** Plots of each type the player can use once a region is open. */
function plotsIn(region: RegionId): number {
  return plotLayout().filter((p) => p.region === region && p.type === 'field').length;
}

/** One player can handle about this many plot actions (plant, water, harvest) per minute. */
const PLOT_CYCLES_PER_MINUTE = 60 / HANDLING_SEC;

export interface PacingRow {
  level: number;
  minutes: number;
  coins: number;
}

/**
 * Estimates active play time to reach each level: the player keeps every open field plot
 * busy with whichever unlocked crop gives the most XP per hour, sells the harvest, and opens
 * each region as soon as level and coins allow. Quests, orders and daily tasks are left out,
 * so real progress is faster than this.
 */
export function estimatePacing(maxLevel = 12): PacingRow[] {
  const rows: PacingRow[] = [];
  let xp = 0;
  let coins = 60;
  let minutes = 0;
  const open = new Set<RegionId>(['tropical-lowland']);
  let level = 1;
  rows.push({ level: 1, minutes: 0, coins });
  while (level < maxLevel && minutes < 60 * 60) {
    // The player’s own time is the limit: plots beyond what one person can tend add nothing.
    let xpRate = 0;
    let coinRate = 0;
    let handled = 0;
    const choices: Array<{ e: CropEconomy; plots: number; xpPerCycle: number; coinsPerCycle: number }> = [];
    for (const region of open) {
      const options = CROPS.filter((c) => !c.rare && c.plotType === 'field' && c.unlockLevel <= level && c.regions.includes(region)).map(cropEconomy);
      const best = options.sort((a, b) => b.xpPerHour - a.xpPerHour)[0];
      if (!best) continue;
      const cycle = best.minutes + HANDLING_SEC / 60;
      choices.push({ e: best, plots: plotsIn(region), xpPerCycle: (best.xpPerHour / 60) * cycle, coinsPerCycle: (best.coinsPerHour / 60) * cycle });
    }
    for (const c of choices.sort((a, b) => b.xpPerCycle / (b.e.minutes + 0.25) - a.xpPerCycle / (a.e.minutes + 0.25))) {
      const cyclesPerMinute = Math.min(c.plots / (c.e.minutes + HANDLING_SEC / 60), PLOT_CYCLES_PER_MINUTE - handled);
      if (cyclesPerMinute <= 0) break;
      handled += cyclesPerMinute;
      xpRate += cyclesPerMinute * c.xpPerCycle;
      coinRate += cyclesPerMinute * c.coinsPerCycle;
    }
    minutes += 1;
    xp += xpRate;
    coins += coinRate;
    for (const r of REGIONS) {
      if (!open.has(r.id) && level >= r.unlock.level && coins >= r.unlock.coins) {
        open.add(r.id);
        coins -= r.unlock.coins;
      }
    }
    while (level < maxLevel && xp >= xpForLevel(level + 1)) {
      level += 1;
      coins += 15 * level;
      rows.push({ level, minutes: Math.round(minutes), coins: Math.round(coins) });
    }
  }
  return rows;
}
