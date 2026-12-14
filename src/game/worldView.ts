import type { PanelView, QuestView, WorkerView } from '../app/uiStore';
import type { RegionId } from '../config/crops';
import { CROPS } from '../config/crops';
import { DISCOVERIES, FORAGE_SPOTS } from '../config/exploration';
import { NATURE_TREES, TREE_SPECIES, WEED_PATCHES, WEED_SPECIES } from '../config/nature';
import { regionAt } from '../config/worldMap';
import { getNpc, type NpcOpens } from '../config/npcs';
import { getBuildingState } from '../economy/production';
import { getBuilding, getRecipe, recipesFor } from '../config/production';
import { workerSlots } from '../config/progression';
import { MAIN_QUESTS, SIDE_QUESTS, DAILY_POOL, type QuestDefinition } from '../config/quests';
import { getRegion } from '../config/regions';
import { KEEP_OPTIONS, WORKER_KINDS, WORKER_LEVELS } from '../config/workers';
import { getItem } from '../config/items';
import { levelProgress, nextUnlock, playerLevel } from '../progression/progression';
import { currentMainQuest, describeObjective, mainStatus, nextDayInMs, objectiveStatus, rewardText, sideQuestsOffered, sideStatus } from '../quests/quests';
import { unlockStatus } from '../regions/regions';
import { maxWorkers, validAssignments, workerLevel, workerStatus } from '../workers/workers';
import type { GameState } from './state';
import { t } from '../i18n/i18n';
import { pickGreeting } from '../npc/greetings';
import { slotFor } from '../config/gameConfig';
import { isPaddy, isReady } from '../farming/farming';
import { seasonAt, dayPhase } from '../environment/environment';
import { usedSlots } from '../inventory/inventory';
import { facilityActivity } from './economyView';
import { FISH } from '../config/fishing';

/** Pure builders for the Phase 3 panels: journal, gates, villagers and the worker hut. */

function questView(def: QuestDefinition, status: { current: number; target: number; done: boolean }, claimable: boolean): QuestView {
  return {
    id: def.id,
    title: t(def.title),
    description: t(def.description),
    objective: describeObjective(def.objective),
    current: status.current,
    target: status.target,
    done: status.done,
    reward: rewardText(def.reward),
    claimable,
  };
}

export function mainQuestView(state: GameState): QuestView | null {
  const q = currentMainQuest(state);
  const status = mainStatus(state);
  return q && status ? questView(q, status, status.done) : null;
}

export function claimableCount(state: GameState): number {
  let n = mainStatus(state)?.done ? 1 : 0;
  for (const s of state.quests.side) if (sideStatus(state, s.id)?.done) n++;
  for (const d of state.quests.daily.items) {
    const def = DAILY_POOL.find((q) => q.id === d.id);
    if (def && !d.claimed && objectiveStatus(def.objective, d.progress, state).done) n++;
  }
  return n;
}

function sideViews(state: GameState, giver?: string): QuestView[] {
  return state.quests.side
    .map((s) => SIDE_QUESTS.find((q) => q.id === s.id))
    .filter((q): q is NonNullable<typeof q> => !!q && (!giver || q.giver === giver))
    .map((q) => {
      const status = sideStatus(state, q.id)!;
      return { ...questView(q, status, status.done), giver: getNpc(q.giver)?.name ?? q.giver };
    });
}

export function journalView(state: GameState, now: number): PanelView {
  const daily = state.quests.daily.items.map((d) => {
    const def = DAILY_POOL.find((q) => q.id === d.id)!;
    const status = objectiveStatus(def.objective, d.progress, state);
    return { ...questView(def, status, status.done && !d.claimed), claimed: d.claimed };
  });
  const lp = levelProgress(state.xp);
  return {
    kind: 'journal',
    main: mainQuestView(state),
    mainFinished: state.quests.mainIndex >= MAIN_QUESTS.length,
    side: sideViews(state),
    daily,
    dailyResetInMs: nextDayInMs(now),
    discoveries: DISCOVERIES.map((d) => ({ id: d.id, name: state.exploration.discovered.includes(d.id) ? t(d.name) : t('Undiscovered place'), region: t(getRegion(d.region)?.name ?? d.region), found: state.exploration.discovered.includes(d.id) })),
    level: lp.level,
    nextUnlock: nextUnlock(lp.level),
    fish: FISH.map((f) => ({ id: f.id, name: t(f.name), caught: state.fishing.caught[f.id] ?? 0, hint: t(f.hint), rarity: f.rarity, price: f.sellPrice })),
  };
}

export function gateView(state: GameState, regionId: RegionId): PanelView {
  const def = getRegion(regionId)!;
  const status = unlockStatus(state, regionId);
  return {
    kind: 'gate',
    regionId,
    name: t(def.name),
    description: t(def.description),
    unlocked: status.unlocked,
    level: status.level,
    coins: status.coins,
    levelMet: status.levelMet,
    coinsMet: status.coinsMet,
    crops: CROPS.filter((c) => !c.rare && c.regions.includes(regionId)).map((c) => t('{crop} (level {level})', { crop: t(c.displayName), level: c.unlockLevel })),
    resources: regionPreview(state, regionId).resources,
  };
}

export interface RegionPreview {
  name: string;
  description: string;
  crops: string[];
  /** Things to gather there (wood, fiber, foraging), from the world data. Never hidden places. */
  resources: string[];
  level: number;
  playerLevel: number;
  coins: number;
  unlocked: boolean;
  levelMet: boolean;
  coinsMet: boolean;
}

/** What a region offers and what it takes to open it, for the gate preview. */
export function regionPreview(state: GameState, regionId: RegionId): RegionPreview {
  const def = getRegion(regionId)!;
  const status = unlockStatus(state, regionId);
  const resources: string[] = [];
  const woods = new Set(NATURE_TREES.filter((tree) => regionAt(tree.x, tree.z) === regionId && TREE_SPECIES[tree.species].wood > 0).map((tree) => t(TREE_SPECIES[tree.species].name)));
  if (woods.size > 0) resources.push(t('wood ({list})', { list: [...woods].join(', ') }));
  const weeds = WEED_PATCHES.filter((w) => regionAt(w.x, w.z) === regionId);
  if (weeds.length > 0) resources.push(t('fiber ({list})', { list: [...new Set(weeds.map((w) => t(WEED_SPECIES[w.species].localName).toLowerCase()))].join(', ') }));
  for (const f of FORAGE_SPOTS.filter((x) => x.region === regionId)) {
    const name = t(f.name);
    resources.push(name[0]!.toLowerCase() + name.slice(1));
  }
  return {
    name: t(def.name),
    description: t(def.description),
    crops: CROPS.filter((c) => !c.rare && c.regions.includes(regionId)).map((c) => t(c.displayName)),
    resources,
    level: status.level,
    playerLevel: playerLevel(state),
    coins: status.coins,
    unlocked: status.unlocked,
    levelMet: status.levelMet,
    coinsMet: status.coinsMet,
  };
}

/** What the world shows of a villager right now (v1.6): what they're doing, whether it rains. */
export interface VillagerLive {
  /** The activity's kind ('stall', 'herd', 'shelter', 'chat'…), if they have a schedule. */
  kind: string | null;
  /** Its label for the panel (English, translated here). */
  label: string | null;
  raining: boolean;
}

/** What the villager's button says: the market, the mill, or (v1.9) their region's workshop. */
function opensLabel(state: GameState, opens: NpcOpens): string {
  if (opens === 'market') return t('Trade at the market');
  if (opens === 'corn-mill') return t('Use the mill');
  const name = t(getBuilding(opens)?.name ?? opens).toLowerCase();
  return getBuildingState(state, opens)?.owned ? t('Use the {building}', { building: name }) : t('See where the {building} can be built', { building: name });
}

export function npcView(state: GameState, npcId: string, now: number, live: VillagerLive = { kind: null, label: null, raining: false }): PanelView {
  const def = getNpc(npcId)!;
  const ready = state.plots.filter((p) => slotFor(p.id)?.region === 'tropical-lowland' && isReady(p, now));
  const rice = ready.filter((p) => isPaddy(p.id)).length;
  const activity = facilityActivity(state, now);
  const greeting = pickGreeting({
    npcId,
    activity: live.kind,
    hour: dayPhase(now) * 24,
    raining: live.raining,
    season: seasonAt(now).id,
    readyCrops: ready.length - rice,
    readyRice: rice,
    barnFill: usedSlots(state.warehouse.storage) / Math.max(1, state.warehouse.storage.capacity),
    millWorking: activity.some((a) => a.id === 'corn-mill' && a.working),
    kitchenBuilt: activity.some((a) => a.id === 'sambal-kitchen' && a.built),
    workshopBuilt: def.opens && def.opens !== 'market' && def.opens !== 'corn-mill' ? (getBuildingState(state, def.opens)?.owned ?? false) : null,
    workers: state.workers.list.length,
    sayings: def.greetings,
    now,
  });
  return {
    kind: 'npc',
    npcId,
    name: def.name,
    role: t(def.role === 'merchant' ? 'Market trader' : def.role === 'village-head' ? 'Village head (kepala desa)' : def.role === 'miller' ? 'Miller' : 'Villager'),
    greeting: t(greeting),
    doing: live.label ? t(live.label) : null,
    ...(def.opens ? { opens: def.opens, opensLabel: opensLabel(state, def.opens) } : {}),
    main: def.role === 'village-head' ? mainQuestView(state) : null,
    offers: sideQuestsOffered(state, npcId).slice(0, 1).map((q) => questView(q, objectiveStatus(q.objective, 0, state), false)),
    active: sideViews(state, npcId),
  };
}

export function workersView(state: GameState, now: number): PanelView {
  const level = playerLevel(state);
  let nextSlotLevel: number | null = null;
  for (let l = level + 1; l <= 20; l++) {
    if (workerSlots(l) > workerSlots(level)) {
      nextSlotLevel = l;
      break;
    }
  }
  const max = maxWorkers(state);
  const assignmentLabel = (kind: string, value: string): string => {
    if (kind === 'field') return t(getRegion(value as RegionId)?.name ?? value);
    if (kind === 'production') return t(getBuilding(value)?.name ?? value);
    return t('Barn');
  };
  const workers: WorkerView[] = state.workers.list.map((w) => {
    const lv = workerLevel(w);
    return {
      id: w.id,
      name: w.name,
      kind: w.kind,
      kindTitle: t(WORKER_KINDS.find((k) => k.kind === w.kind)!.title),
      level: w.level,
      maxLevel: WORKER_LEVELS.length,
      upgradeCost: lv.upgradeCost,
      roundSec: Math.round(lv.intervalMs / 1000),
      capacity: lv.capacity,
      assignment: w.assignment,
      assignmentOptions: validAssignments(state, w.kind).map((v) => ({ value: v, label: assignmentLabel(w.kind, v) })),
      status: workerStatus(state, w, now),
      replant: w.replant,
      recipeId: w.recipeId,
      recipeOptions: w.kind === 'production' && w.assignment ? recipesFor(w.assignment).map((r) => ({ value: r.id, label: t(getItem(getRecipe(r.id)!.output.itemId)?.name ?? r.id) })) : [],
      keep: w.keep,
      keepOptions: [...KEEP_OPTIONS],
    };
  });
  return {
    kind: 'workers',
    used: state.workers.list.length,
    max,
    nextSlotLevel,
    hireOptions: WORKER_KINDS.map((k) => ({ kind: k.kind, title: t(k.title), description: t(k.description), cost: k.hireCost, canHire: max > state.workers.list.length && state.coins >= k.hireCost })),
    workers,
  };
}
