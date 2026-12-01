import { describe, expect, it } from 'vitest';
import { getAnimal } from '../../src/config/livestock';
import { xpForLevel } from '../../src/config/progression';
import { getStructure } from '../../src/config/structures';
import { createNewGameState, type GameState } from '../../src/game/state';
import { applyDeltas, countItem, createContainer } from '../../src/inventory/inventory';
import { advanceAllHouses, animalStatus, buyAnimal, collectAnimalProducts, feedAnimals, upgradeHouse } from '../../src/livestock/animals';
import { placeStructure, storeStructure } from '../../src/structures/placement';
import { validateGameState } from '../../src/persistence/schema';

const T0 = 1_700_000_000_000;
const CHICKEN = getAnimal('chicken')!;
const EGG_MS = CHICKEN.durationSec * 1000;

function ok(r: { ok: true; state: GameState } | { ok: false; message: string }): GameState {
  if (!r.ok) throw new Error(r.message);
  const v = validateGameState(r.state);
  if (!v.ok) throw new Error(v.errors.join('; '));
  return r.state;
}

/** A coop with `count` chickens and `corn` corn in the backpack. */
function coop(count: number, corn: number): { s: GameState; id: string } {
  const base = { ...createNewGameState(T0), coins: 5000, xp: xpForLevel(4), levelRewardsClaimed: 4 };
  const r = applyDeltas(createContainer(12), corn > 0 ? [{ itemId: 'corn', delta: corn }] : []);
  if (!r.ok) throw new Error(r.error);
  let s = ok(placeStructure({ ...base, backpack: r.container }, 'chicken-coop', 24, -10, 0));
  const id = s.structures[0]!.id;
  for (let i = 0; i < count; i++) s = ok(buyAnimal(s, id));
  return { s, id };
}

const house = (s: GameState, id: string) => s.structures.find((x) => x.id === id)!.house!;

describe('animals', () => {
  it('can be bought up to the house’s capacity', () => {
    const { s, id } = coop(3, 0);
    expect(house(s, id).animals).toHaveLength(3);
    expect(buyAnimal(s, id).ok).toBe(false);
    expect(s.coins).toBe(5000 - getStructure('chicken-coop')!.cost - 3 * CHICKEN.price);
  });

  it('eat feed atomically from the backpack, then the barn, only when hungry', () => {
    const { s, id } = coop(3, 2);
    const fed = ok(feedAnimals(s, id, T0));
    expect(countItem(fed.backpack, 'corn')).toBe(0);
    expect(house(fed, id).animals.filter((a) => a.fedAt === T0)).toHaveLength(2);
    expect(feedAnimals(fed, id, T0).ok).toBe(false); // the third is hungry but there is no corn
    expect(feedAnimals(coop(1, 0).s, coop(1, 0).id, T0).ok).toBe(false);
  });

  it('produce once per feeding from timestamps, offline too, and never twice', () => {
    const { s, id } = coop(2, 4);
    const fed = ok(feedAnimals(s, id, T0));
    expect(advanceAllHouses(fed, T0 + EGG_MS - 1).produced).toBe(0);
    const later = advanceAllHouses(fed, T0 + 10 * EGG_MS);
    expect(later.produced).toBe(2);
    expect(countItem(house(later.state, id).storage, 'egg')).toBe(2);
    expect(house(later.state, id).animals.every((a) => a.fedAt === null)).toBe(true);
    const again = advanceAllHouses(later.state, T0 + 100 * EGG_MS);
    expect(again.produced).toBe(0);
    expect(again.state).toBe(later.state);
  });

  it('keep the product waiting when storage is full, and lose nothing', () => {
    const { s, id } = coop(3, 3);
    let full = ok(feedAnimals(s, id, T0));
    full = { ...full, structures: full.structures.map((x) => (x.id === id ? { ...x, house: { ...x.house!, storage: createContainer(6, [{ itemId: 'egg', quantity: 8 }], 8) } } : x)) };
    const stuck = advanceAllHouses(full, T0 + 5 * EGG_MS);
    expect(stuck.produced).toBe(0);
    expect(animalStatus(stuck.state.structures[0]!, 0, T0 + 5 * EGG_MS)).toEqual({ kind: 'waiting' });
    const collected = ok(collectAnimalProducts(stuck.state, id, 'warehouse', T0 + 6 * EGG_MS));
    expect(countItem(collected.warehouse.storage, 'egg')).toBe(8);
    expect(countItem(house(collected, id).storage, 'egg')).toBe(3);
  });

  it('show their status', () => {
    const { s, id } = coop(1, 1);
    const fed = ok(feedAnimals(s, id, T0));
    expect(animalStatus(fed.structures[0]!, 0, T0 + EGG_MS / 2)).toMatchObject({ kind: 'producing', remainingMs: EGG_MS / 2, progress: 0.5 });
    expect(animalStatus(s.structures[0]!, 0, T0)).toEqual({ kind: 'hungry' });
  });

  it('house upgrades add room and keep everything', () => {
    const { s, id } = coop(3, 0);
    const up = ok(upgradeHouse(s, id));
    expect(house(up, id).level).toBe(2);
    expect(house(up, id).animals).toHaveLength(3);
    expect(ok(buyAnimal(up, id)) && true).toBe(true);
  });

  it('a house with animals can’t be put away', () => {
    const { s, id } = coop(1, 0);
    expect(storeStructure(s, id).ok).toBe(false);
  });
});
