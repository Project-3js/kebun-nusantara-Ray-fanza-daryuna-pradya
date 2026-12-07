import { getAnimal, type AnimalDefinition } from '../config/livestock';
import { getStructure } from '../config/structures';
import { applyDeltas, freeSpaceFor, summarize, withCapacity } from '../inventory/inventory';
import { countAcross, planTake, type LedgerOp } from '../inventory/ledger';
import { applyToState, ledgerMessage, ledgerOf, type EconomyResult } from '../economy/ledgerState';
import type { AnimalHouseState, GameState, PlacedStructure } from '../game/state';
import { t } from '../i18n/i18n';
import { getItem } from '../config/items';

/**
 * Livestock. Feeding an animal starts one production cycle; when it ends, one product is
 * put into the house’s storage and the animal is hungry again. If storage is full the
 * product waits with the animal and nothing is lost. Everything runs from timestamps.
 */

export function animalOf(s: PlacedStructure): AnimalDefinition | undefined {
  const kind = getStructure(s.kind)?.animal;
  return kind ? getAnimal(kind) : undefined;
}

/** How many ducks the farmer keeps, in all duck pens (v1.4: they help in the paddies). */
export function duckCount(state: GameState): number {
  return state.structures.reduce((n, s) => n + (animalOf(s)?.kind === 'duck' ? (s.house?.animals.length ?? 0) : 0), 0);
}

export function keepsDucks(state: GameState): boolean {
  return duckCount(state) > 0;
}

export function houseLevel(s: PlacedStructure) {
  const levels = getStructure(s.kind)?.levels ?? [];
  return levels[Math.min(levels.length, Math.max(1, s.house?.level ?? 1)) - 1]!;
}

export function advanceHouse(s: PlacedStructure, now: number): { structure: PlacedStructure; produced: number } {
  const house = s.house;
  const animal = animalOf(s);
  if (!house || !animal) return { structure: s, produced: 0 };
  let storage = house.storage;
  let produced = 0;
  const animals = house.animals.map((a) => {
    if (a.fedAt === null || a.fedAt + animal.durationSec * 1000 > now) return a;
    const r = applyDeltas(storage, [{ itemId: animal.product, delta: 1 }]);
    if (!r.ok) return a; // storage full: the product waits with the animal
    storage = r.container;
    produced += 1;
    return { fedAt: null };
  });
  if (produced === 0) return { structure: s, produced: 0 };
  return { structure: { ...s, house: { ...house, animals, storage } }, produced };
}

export function advanceAllHouses(state: GameState, now: number): { state: GameState; produced: number } {
  let produced = 0;
  let changed = false;
  const structures = state.structures.map((s) => {
    const r = advanceHouse(s, now);
    if (r.structure !== s) changed = true;
    produced += r.produced;
    return r.structure;
  });
  return changed ? { state: { ...state, structures }, produced } : { state, produced: 0 };
}

function replace(state: GameState, s: PlacedStructure): GameState {
  return { ...state, structures: state.structures.map((x) => (x.id === s.id ? s : x)) };
}

function findHouse(state: GameState, id: string): PlacedStructure | undefined {
  const s = state.structures.find((x) => x.id === id);
  return s?.house ? s : undefined;
}

export function buyAnimal(state: GameState, id: string): EconomyResult {
  const s = findHouse(state, id);
  const animal = s && animalOf(s);
  if (!s || !animal) return { ok: false, message: t('That isn’t an animal house.') };
  if (s.house!.animals.length >= houseLevel(s).capacity) return { ok: false, message: t('The house is full. Upgrade it for more room.') };
  const paid = applyToState(state, [], -animal.price);
  if (!paid.ok) return { ok: false, message: t("A {name} costs {price} coins.", { name: t(animal.name).toLowerCase(), price: animal.price }) };
  const house: AnimalHouseState = { ...s.house!, animals: [...s.house!.animals, { fedAt: null }] };
  return { ok: true, state: replace(paid.state, { ...s, house }), message: t("A new {name} moved in.", { name: t(animal.name).toLowerCase() }) };
}

/** Feeds every hungry animal there is feed for, from the backpack first, then the barn. */
export function feedAnimals(state: GameState, id: string, now: number): EconomyResult {
  const before = advanceAllHouses(state, now).state;
  const s = findHouse(before, id);
  const animal = s && animalOf(s);
  if (!s || !animal) return { ok: false, message: t('That isn’t an animal house.') };
  const hungry = s.house!.animals.map((a, i) => (a.fedAt === null ? i : -1)).filter((i) => i >= 0);
  if (s.house!.animals.length === 0) return { ok: false, message: t('No animals yet. Buy one first.') };
  if (hungry.length === 0) return { ok: false, message: t('Everyone is already fed.') };
  const have = countAcross(ledgerOf(before), animal.feed.itemId, ['backpack', 'warehouse']);
  const canFeed = Math.min(hungry.length, Math.floor(have / animal.feed.quantity));
  if (canFeed === 0) return { ok: false, message: t('They eat {feed}. You have none.', { feed: t(getItem(animal.feed.itemId)?.name ?? animal.feed.itemId).toLowerCase() }) };
  const ops: LedgerOp[] = planTake(ledgerOf(before), animal.feed.itemId, canFeed * animal.feed.quantity, ['backpack', 'warehouse']) ?? [];
  const paid = applyToState(before, ops);
  if (!paid.ok) return { ok: false, message: ledgerMessage(paid.result.error, paid.result.storage, paid.result.itemId) };
  const fed = new Set(hungry.slice(0, canFeed));
  const fresh = paid.state.structures.find((x) => x.id === id)!;
  const house: AnimalHouseState = { ...fresh.house!, animals: fresh.house!.animals.map((a, i) => (fed.has(i) ? { fedAt: now } : a)) };
  return { ok: true, state: replace(paid.state, { ...fresh, house }), message: canFeed === 1 ? t('Fed 1 {animal}.', { animal: t(animal.name).toLowerCase() }) : t('Fed {n} {animal}s.', { n: canFeed, animal: t(animal.name).toLowerCase() }) };
}

export function collectAnimalProducts(state: GameState, id: string, destination: 'backpack' | 'warehouse', now: number): EconomyResult {
  const before = advanceAllHouses(state, now).state;
  const s = findHouse(before, id);
  if (!s || s.house!.storage.stacks.length === 0) return { ok: false, message: t('Nothing to collect yet.') };
  let target = ledgerOf(before).storages[destination]!;
  let storage = s.house!.storage;
  const ops: LedgerOp[] = [];
  let moved = 0;
  for (const stack of summarize(storage)) {
    const fit = Math.min(stack.quantity, freeSpaceFor(target, stack.itemId));
    if (fit <= 0) continue;
    const t = applyDeltas(target, [{ itemId: stack.itemId, delta: fit }]);
    const out = applyDeltas(storage, [{ itemId: stack.itemId, delta: -fit }]);
    if (!t.ok || !out.ok) continue;
    target = t.container;
    storage = out.container;
    ops.push({ storage: destination, itemId: stack.itemId, delta: fit });
    moved += fit;
  }
  if (moved === 0) return { ok: false, message: destination === 'backpack' ? 'Your backpack is full. Send it to the barn instead.' : 'The barn is full.' };
  const paid = applyToState(before, ops);
  if (!paid.ok) return { ok: false, message: ledgerMessage(paid.result.error, paid.result.storage, paid.result.itemId) };
  const fresh = paid.state.structures.find((x) => x.id === id)!;
  const resumed = advanceAllHouses(replace(paid.state, { ...fresh, house: { ...fresh.house!, storage } }), now).state;
  return { ok: true, state: resumed, message: t("Collected {moved}.", { moved }) };
}

export function upgradeHouse(state: GameState, id: string): EconomyResult {
  const s = findHouse(state, id);
  const def = s && getStructure(s.kind);
  if (!s || !def?.levels) return { ok: false, message: t('That isn’t an animal house.') };
  const current = houseLevel(s);
  const next = def.levels[s.house!.level];
  if (current.upgradeCost === null || !next) return { ok: false, message: t('Already at the highest level.') };
  const paid = applyToState(state, [], -current.upgradeCost);
  if (!paid.ok) return { ok: false, message: t("Upgrading costs {upgradeCost} coins.", { upgradeCost: current.upgradeCost }) };
  const fresh = paid.state.structures.find((x) => x.id === id)!;
  const house: AnimalHouseState = { ...fresh.house!, level: fresh.house!.level + 1, storage: withCapacity(fresh.house!.storage, fresh.house!.storage.capacity, next.storageItems) };
  return { ok: true, state: replace(paid.state, { ...fresh, house }), message: t("{name} upgraded to level {level}.", { name: t(def.name), level: house.level }) };
}

export type AnimalStatus = { kind: 'hungry' } | { kind: 'producing'; remainingMs: number; progress: number } | { kind: 'waiting' };

export function animalStatus(s: PlacedStructure, index: number, now: number): AnimalStatus {
  const a = s.house?.animals[index];
  const def = animalOf(s);
  if (!a || !def || a.fedAt === null) return { kind: 'hungry' };
  const duration = def.durationSec * 1000;
  const elapsed = now - a.fedAt;
  if (elapsed >= duration) return { kind: 'waiting' };
  return { kind: 'producing', remainingMs: duration - elapsed, progress: Math.max(0, elapsed) / duration };
}
