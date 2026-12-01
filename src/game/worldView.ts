import type { PanelView, QuestView, WorkerView } from '../app/uiStore';
import type { RegionId } from '../config/crops';
import { CROPS } from '../config/crops';
import { DISCOVERIES } from '../config/exploration';
import { getNpc } from '../config/npcs';
import { getRecipe, recipesFor } from '../config/production';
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

/** Pure builders for the Phase 3 panels: journal, gates, villagers and the worker hut. */

function questView(def: QuestDefinition, status: { current: number; target: number; done: boolean }, claimable: boolean): QuestView {
  return {
    id: def.id,
    title: def.title,
    description: def.description,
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
    discoveries: DISCOVERIES.map((d) => ({ id: d.id, name: state.exploration.discovered.includes(d.id) ? d.name : 'Undiscovered place', region: getRegion(d.region)?.name ?? d.region, found: state.exploration.discovered.includes(d.id) })),
    level: lp.level,
    nextUnlock: nextUnlock(lp.level),
  };
}

export function gateView(state: GameState, regionId: RegionId): PanelView {
  const def = getRegion(regionId)!;
  const status = unlockStatus(state, regionId);
  return {
    kind: 'gate',
    regionId,
    name: def.name,
    description: def.description,
    unlocked: status.unlocked,
    level: status.level,
    coins: status.coins,
    levelMet: status.levelMet,
    coinsMet: status.coinsMet,
    crops: CROPS.filter((c) => !c.rare && c.regions.includes(regionId)).map((c) => `${c.displayName} (level ${c.unlockLevel})`),
  };
}

export function npcView(state: GameState, npcId: string, now: number): PanelView {
  const def = getNpc(npcId)!;
  const greeting = def.greetings[Math.floor(now / 15_000) % def.greetings.length]!;
  return {
    kind: 'npc',
    npcId,
    name: def.name,
    role: def.role === 'merchant' ? 'Market trader' : def.role === 'village-head' ? 'Village head (kepala desa)' : def.role === 'miller' ? 'Miller' : 'Villager',
    greeting,
    ...(def.opens ? { opens: def.opens } : {}),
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
    if (kind === 'field') return getRegion(value as RegionId)?.name ?? value;
    if (kind === 'production') return value === 'corn-mill' ? 'Corn mill' : value === 'sambal-kitchen' ? 'Sambal kitchen' : value;
    return 'Barn';
  };
  const workers: WorkerView[] = state.workers.list.map((w) => {
    const lv = workerLevel(w);
    return {
      id: w.id,
      name: w.name,
      kind: w.kind,
      kindTitle: WORKER_KINDS.find((k) => k.kind === w.kind)!.title,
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
      recipeOptions: w.kind === 'production' && w.assignment ? recipesFor(w.assignment).map((r) => ({ value: r.id, label: getItem(getRecipe(r.id)!.output.itemId)?.name ?? r.id })) : [],
      keep: w.keep,
      keepOptions: [...KEEP_OPTIONS],
    };
  });
  return {
    kind: 'workers',
    used: state.workers.list.length,
    max,
    nextSlotLevel,
    hireOptions: WORKER_KINDS.map((k) => ({ kind: k.kind, title: k.title, description: k.description, cost: k.hireCost, canHire: max > state.workers.list.length && state.coins >= k.hireCost })),
    workers,
  };
}
