import { getItem } from '../config/items';
import { DAILY_COUNT, DAILY_POOL, MAIN_QUESTS, MAX_ACTIVE_SIDE_QUESTS, SIDE_QUESTS, type Objective, type QuestDefinition, type QuestReward, type SideQuestDefinition } from '../config/quests';
import { createRng } from '../core/rng';
import { countAcross, planTake, type LedgerOp } from '../inventory/ledger';
import { applyToState, ledgerMessage, ledgerOf } from '../economy/ledgerState';
import type { GameState, QuestsState } from '../game/state';
import type { GameEvent } from '../progression/events';
import { addXp, playerLevel } from '../progression/progression';
import { t } from '../i18n/i18n';

/**
 * Quests. Event objectives count player actions after the quest became active; state
 * objectives (level, building, region, workers, items held) are read from the game state.
 * Every claim removes or marks the quest in the same step that pays, so nothing pays twice.
 */

export type ClaimResult = { ok: true; state: GameState; message: string; levelUps: number[] } | { ok: false; message: string };

function eventAmount(objective: Objective, e: GameEvent): number {
  switch (objective.kind) {
    case 'harvest':
      // Counts harvests (one per plot), not the number of items they produced.
      return e.type === 'harvest' && (!objective.cropId || objective.cropId === e.cropId) ? 1 : 0;
    case 'plant':
      return e.type === 'plant' ? 1 : 0;
    case 'water':
      return e.type === 'water' ? 1 : 0;
    case 'sell':
      return e.type === 'sell' ? e.quantity : 0;
    case 'earn':
      return e.type === 'sell' ? e.coins : 0;
    case 'store':
      return e.type === 'store' ? e.quantity : 0;
    case 'collect':
      return e.type === 'collect' && (!objective.itemId || objective.itemId === e.itemId) ? e.quantity : 0;
    case 'deliver':
      return e.type === 'deliver' ? 1 : 0;
    case 'discover':
      return e.type === 'discover' ? 1 : 0;
    case 'forage':
      return e.type === 'forage' ? 1 : 0;
    case 'fish':
      return e.type === 'fish' && (!objective.fishId || objective.fishId === e.fishId) ? 1 : 0;
    default:
      return 0;
  }
}

function count(objective: Objective, events: readonly GameEvent[]): number {
  return events.reduce((n, e) => n + eventAmount(objective, e), 0);
}

export function recordQuestEvents(quests: QuestsState, events: readonly GameEvent[]): QuestsState {
  const main = MAIN_QUESTS[quests.mainIndex];
  const mainProgress = main ? quests.mainProgress + count(main.objective, events) : quests.mainProgress;
  const side = quests.side.map((q) => {
    const def = SIDE_QUESTS.find((d) => d.id === q.id);
    return def ? { ...q, progress: q.progress + count(def.objective, events) } : q;
  });
  const daily = {
    day: quests.daily.day,
    items: quests.daily.items.map((q) => {
      const def = DAILY_POOL.find((d) => d.id === q.id);
      return def && !q.claimed ? { ...q, progress: q.progress + count(def.objective, events) } : q;
    }),
  };
  return { ...quests, mainProgress, side, daily };
}

export interface ObjectiveStatus {
  current: number;
  target: number;
  done: boolean;
}

export function objectiveStatus(objective: Objective, counter: number, state: GameState): ObjectiveStatus {
  let current: number;
  let target: number;
  switch (objective.kind) {
    case 'reach-level':
      current = playerLevel(state);
      target = objective.level;
      break;
    case 'own-building':
      current = state.buildings.find((b) => b.id === objective.buildingId)?.owned ? 1 : 0;
      target = 1;
      break;
    case 'hire':
      current = state.workers.list.length;
      target = objective.count;
      break;
    case 'unlock-region':
      current = state.regions.includes(objective.regionId) ? 1 : 0;
      target = 1;
      break;
    case 'bring':
      current = countAcross(ledgerOf(state), objective.itemId, ['backpack', 'warehouse']);
      target = objective.count;
      break;
    default:
      current = counter;
      target = objective.count;
  }
  return { current: Math.min(current, target), target, done: current >= target };
}

export function describeObjective(objective: Objective): string {
  const item = (id: string): string => t(getItem(id)?.name ?? id).toLowerCase();
  switch (objective.kind) {
    case 'harvest':
      return objective.cropId ? t('Harvest {item}', { item: item(objective.cropId) }) : t('Harvest crops');
    case 'plant':
      return t('Plant seeds');
    case 'water':
      return t('Water crops');
    case 'sell':
      return t('Sell items');
    case 'earn':
      return t('Earn coins at the market');
    case 'store':
      return t('Store items in the barn');
    case 'collect':
      return objective.itemId ? t('Collect {item}', { item: item(objective.itemId) }) : t('Collect products');
    case 'deliver':
      return t('Deliver orders');
    case 'discover':
      return t('Discover hidden places');
    case 'forage':
      return t('Forage');
    case 'fish':
      return objective.fishId ? t('Catch {item}', { item: item(objective.fishId) }) : t('Catch fish');
    case 'reach-level':
      return t('Reach level {level}', { level: objective.level });
    case 'own-building':
      return t('Build it');
    case 'hire':
      return t('Hire workers');
    case 'unlock-region':
      return t('Open the gate');
    case 'bring':
      return t('Bring {item}', { item: item(objective.itemId) });
  }
}

/** Pays coins, items (backpack first, then barn) and XP together, or nothing at all. */
export function grantReward(state: GameState, reward: QuestReward, extraOps: readonly LedgerOp[] = []): ClaimResult {
  const ops: LedgerOp[] = [...extraOps];
  for (const it of reward.items ?? []) {
    // Try the backpack; fall back to the barn for this item.
    let placed = false;
    for (const storage of ['backpack', 'warehouse'] as const) {
      const attempt = applyToState(state, [...ops, { storage, itemId: it.itemId, delta: it.quantity }]);
      if (attempt.ok) {
        ops.push({ storage, itemId: it.itemId, delta: it.quantity });
        placed = true;
        break;
      }
    }
    if (!placed) return { ok: false, message: t('Make room in your backpack or the barn first.') };
  }
  const paid = applyToState(state, ops, reward.coins);
  if (!paid.ok) return { ok: false, message: ledgerMessage(paid.result.error, paid.result.storage, paid.result.itemId) };
  const leveled = addXp(paid.state, reward.xp);
  return { ok: true, state: leveled.state, message: '', levelUps: leveled.levelUps };
}

export function rewardText(reward: QuestReward): string {
  const parts: string[] = [];
  if (reward.coins) parts.push(t('{n} coins', { n: reward.coins }));
  if (reward.xp) parts.push(t('{n} XP', { n: reward.xp }));
  for (const it of reward.items ?? []) parts.push(`${it.quantity} ${t(getItem(it.itemId)?.name ?? it.itemId).toLowerCase()}`);
  return parts.join(', ');
}

// ---------------------------------------------------------------- main

export function currentMainQuest(state: GameState): QuestDefinition | null {
  return MAIN_QUESTS[state.quests.mainIndex] ?? null;
}

export function mainStatus(state: GameState): ObjectiveStatus | null {
  const q = currentMainQuest(state);
  return q ? objectiveStatus(q.objective, state.quests.mainProgress, state) : null;
}

export function claimMain(state: GameState, questId: string): ClaimResult {
  const q = currentMainQuest(state);
  if (!q || q.id !== questId) return { ok: false, message: t('That quest has already been completed.') };
  if (!mainStatus(state)!.done) return { ok: false, message: t('Not finished yet.') };
  const paid = grantReward(state, q.reward);
  if (!paid.ok) return paid;
  const next: GameState = {
    ...paid.state,
    quests: { ...paid.state.quests, mainIndex: state.quests.mainIndex + 1, mainProgress: 0 },
    stats: { ...paid.state.stats, questsClaimed: paid.state.stats.questsClaimed + 1 },
  };
  return { ok: true, state: next, message: t("Quest complete: {title}. You got {reward}.", { title: t(q.title), reward: rewardText(q.reward) }), levelUps: paid.levelUps };
}

// ---------------------------------------------------------------- side

export function sideQuestsOffered(state: GameState, giver: string): SideQuestDefinition[] {
  const level = playerLevel(state);
  return SIDE_QUESTS.filter(
    (q) =>
      q.giver === giver &&
      !state.quests.sideDone.includes(q.id) &&
      !state.quests.side.some((s) => s.id === q.id) &&
      level >= q.minLevel &&
      state.regions.includes(q.region) &&
      (!q.requiresBuilding || state.buildings.some((b) => b.id === q.requiresBuilding && b.owned)),
  );
}

export function acceptSide(state: GameState, questId: string): ClaimResult {
  const def = SIDE_QUESTS.find((q) => q.id === questId);
  if (!def) return { ok: false, message: t('Unknown quest.') };
  if (!sideQuestsOffered(state, def.giver).some((q) => q.id === questId)) return { ok: false, message: t('That quest isn’t on offer.') };
  if (state.quests.side.length >= MAX_ACTIVE_SIDE_QUESTS) return { ok: false, message: t('You can take on {n} side quests at a time.', { n: MAX_ACTIVE_SIDE_QUESTS }) };
  return { ok: true, state: { ...state, quests: { ...state.quests, side: [...state.quests.side, { id: questId, progress: 0 }] } }, message: t("New quest: {title}.", { title: t(def.title) }), levelUps: [] };
}

/** Dropping a side quest has no penalty; it can be taken again later. */
export function abandonSide(state: GameState, questId: string): ClaimResult {
  if (!state.quests.side.some((q) => q.id === questId)) return { ok: false, message: t('That quest isn’t active.') };
  return { ok: true, state: { ...state, quests: { ...state.quests, side: state.quests.side.filter((q) => q.id !== questId) } }, message: t('Quest dropped. You can pick it up again later.'), levelUps: [] };
}

export function sideStatus(state: GameState, questId: string): ObjectiveStatus | null {
  const def = SIDE_QUESTS.find((q) => q.id === questId);
  const active = state.quests.side.find((q) => q.id === questId);
  return def && active ? objectiveStatus(def.objective, active.progress, state) : null;
}

export function claimSide(state: GameState, questId: string): ClaimResult {
  const def = SIDE_QUESTS.find((q) => q.id === questId);
  if (!def || !state.quests.side.some((q) => q.id === questId)) return { ok: false, message: t('That quest isn’t active.') };
  if (!sideStatus(state, questId)!.done) return { ok: false, message: t('Not finished yet.') };
  let ops: LedgerOp[] = [];
  if (def.objective.kind === 'bring') {
    const take = planTake(ledgerOf(state), def.objective.itemId, def.objective.count, ['backpack', 'warehouse']);
    if (!take) return { ok: false, message: t('You don’t have everything yet.') };
    ops = take;
  }
  const paid = grantReward(state, def.reward, ops);
  if (!paid.ok) return paid;
  const next: GameState = {
    ...paid.state,
    quests: { ...paid.state.quests, side: paid.state.quests.side.filter((q) => q.id !== questId), sideDone: [...paid.state.quests.sideDone, questId] },
    stats: { ...paid.state.stats, questsClaimed: paid.state.stats.questsClaimed + 1 },
  };
  return { ok: true, state: next, message: t("{title} complete. You got {reward}.", { title: t(def.title), reward: rewardText(def.reward) }), levelUps: paid.levelUps };
}

// ---------------------------------------------------------------- daily

/** Local calendar date, e.g. 2026-11-30. Daily quests reset when it changes. */
export function dayKey(now: number): string {
  const d = new Date(now);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function dailyIdsFor(day: string): string[] {
  let seed = 0;
  for (let i = 0; i < day.length; i++) seed = (seed * 31 + day.charCodeAt(i)) >>> 0;
  const rng = createRng(seed);
  const pool = DAILY_POOL.map((q) => q.id);
  const out: string[] = [];
  while (out.length < DAILY_COUNT && pool.length) out.push(pool.splice(Math.floor(rng() * pool.length), 1)[0]!);
  return out;
}

/**
 * Starts a new day’s tasks when the date moves forward. Yesterday’s unfinished tasks simply
 * disappear: no penalty, no streak. Because the game clock never runs backwards, setting the
 * device date back can’t bring back a day whose rewards were already claimed.
 */
export function refreshDaily(state: GameState, now: number): GameState {
  const day = dayKey(now);
  if (day <= state.quests.daily.day) return state;
  return { ...state, quests: { ...state.quests, daily: { day, items: dailyIdsFor(day).map((id) => ({ id, progress: 0, claimed: false })) } } };
}

export function nextDayInMs(now: number): number {
  const d = new Date(now);
  const midnight = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
  return Math.max(0, midnight - now);
}

export function claimDaily(state: GameState, questId: string): ClaimResult {
  const entry = state.quests.daily.items.find((q) => q.id === questId);
  const def = DAILY_POOL.find((q) => q.id === questId);
  if (!entry || !def) return { ok: false, message: t('That task isn’t on today’s list.') };
  if (entry.claimed) return { ok: false, message: t('Already claimed today.') };
  if (!objectiveStatus(def.objective, entry.progress, state).done) return { ok: false, message: t('Not finished yet.') };
  const paid = grantReward(state, def.reward);
  if (!paid.ok) return paid;
  const next: GameState = {
    ...paid.state,
    quests: { ...paid.state.quests, daily: { ...paid.state.quests.daily, items: paid.state.quests.daily.items.map((q) => (q.id === questId ? { ...q, claimed: true } : q)) } },
    stats: { ...paid.state.stats, questsClaimed: paid.state.stats.questsClaimed + 1 },
  };
  return { ok: true, state: next, message: t("Daily task done: {title}. You got {reward}.", { title: t(def.title), reward: rewardText(def.reward) }), levelUps: paid.levelUps };
}
