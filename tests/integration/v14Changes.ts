import { expect } from 'vitest';
import { plotLayout } from '../../src/config/gameConfig';
import { PADDY_GIFT } from '../../src/persistence/schema';

/**
 * What loading an older save adds since v1.4 (schema 9): the six paddies after the old plots,
 * and four rice seedlings in the backpack (or the barn when the backpack is full). Tests of
 * older migrations take these away to compare the rest with the save as it was.
 */

type Stack = { itemId: string; quantity: number };
type Container = { capacity: number; stacks: Stack[] };

function withoutGift(c: Container): Container | null {
  const i = c.stacks.findIndex((s) => s.itemId === PADDY_GIFT.itemId && s.quantity >= PADDY_GIFT.quantity);
  if (i < 0) return null;
  const stack = c.stacks[i]!;
  const stacks = stack.quantity === PADDY_GIFT.quantity ? c.stacks.filter((_, j) => j !== i) : c.stacks.map((s, j) => (j === i ? { ...s, quantity: s.quantity - PADDY_GIFT.quantity } : s));
  return { ...c, stacks };
}

/** The loaded state without what v1.4 added; checks that it was added. */
export function beforeV14(state: object, oldPlotCount: number): Record<string, unknown> {
  const s = { ...(state as Record<string, unknown>) };
  const plots = s.plots as Array<{ id: string; state: unknown }>;
  const added = plotLayout().slice(oldPlotCount);
  expect(added.map((p) => p.type)).toEqual(['paddy', 'paddy', 'paddy', 'paddy', 'paddy', 'paddy']);
  expect(plots.slice(oldPlotCount)).toEqual(added.map((slot) => ({ id: slot.id, state: { kind: 'wild' } })));
  s.plots = plots.slice(0, oldPlotCount);
  const backpack = withoutGift(s.backpack as Container);
  if (backpack) s.backpack = backpack;
  else {
    const warehouse = s.warehouse as { level: number; storage: Container };
    const storage = withoutGift(warehouse.storage);
    expect(storage, 'rice seedlings in the backpack or the barn').not.toBeNull();
    s.warehouse = { ...warehouse, storage };
  }
  return s;
}
