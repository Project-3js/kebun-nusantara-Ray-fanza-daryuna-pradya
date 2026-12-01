import { describe, expect, it } from 'vitest';
import { getRecipe } from '../../src/config/production';
import { BACKPACK_LEVELS } from '../../src/config/structures';
import { queueRecipe, upgradeFacility } from '../../src/economy/production';
import { upgradeBackpack } from '../../src/economy/warehouse';
import { createNewGameState, type GameState } from '../../src/game/state';
import { applyDeltas, createContainer } from '../../src/inventory/inventory';
import { validateGameState } from '../../src/persistence/schema';

const T0 = 1_700_000_000_000;

function ok(r: { ok: true; state: GameState } | { ok: false; message: string }): GameState {
  if (!r.ok) throw new Error(r.message);
  const v = validateGameState(r.state);
  if (!v.ok) throw new Error(v.errors.join('; '));
  return r.state;
}

describe('upgrades', () => {
  it('a bigger backpack keeps everything and costs coins', () => {
    const s = { ...createNewGameState(T0), coins: 1000 };
    const up = ok(upgradeBackpack(s));
    expect(up.backpack.capacity).toBe(BACKPACK_LEVELS[1]!.capacity);
    expect(up.backpack.stacks).toEqual(s.backpack.stacks);
    expect(up.coins).toBe(1000 - BACKPACK_LEVELS[0]!.upgradeCost!);
    expect(upgradeBackpack({ ...s, coins: 1 }).ok).toBe(false);
  });

  it('upgraded production buildings make new jobs faster; queued jobs keep their time', () => {
    const r = applyDeltas(createContainer(12), [{ itemId: 'corn', delta: 30 }]);
    if (!r.ok) throw new Error(r.error);
    let s: GameState = { ...createNewGameState(T0), coins: 1000, backpack: r.container };
    s = ok(queueRecipe(s, 'corn-mill', 'corn-flour', T0));
    s = ok(upgradeFacility(s, 'corn-mill'));
    s = ok(queueRecipe(s, 'corn-mill', 'corn-flour', T0));
    const [first, second] = s.buildings[0]!.queue;
    const base = getRecipe('corn-flour')!.durationSec * 1000;
    expect(first!.durationMs).toBe(base);
    expect(second!.durationMs).toBeLessThan(base);
  });
});
