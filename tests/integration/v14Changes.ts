import { expect } from 'vitest';
import { plotLayout } from '../../src/config/gameConfig';
import { PADDY_GIFT } from '../../src/persistence/schema';
import { V12_STEP_TO_V13, V13_STEP_TO_V14, migrateV14Tutorial, type TutorialState } from '../../src/tutorial/tutorial';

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

/**
 * The loaded state without v1.9's three region workshops (schema 11), after the mill and the
 * sambal kitchen; checks that they were added, not built and empty.
 */
export function beforeV19(state: object, saved?: SavedTutorial): Record<string, unknown> {
  const s = beforeV110(state, saved);
  const buildings = s.buildings as Array<{ id: string; owned: boolean; level: number; queue: unknown[]; storage: Container }>;
  expect(buildings.slice(2).map((b) => b.id)).toEqual(['tea-house', 'spice-shed', 'fruit-kitchen']);
  expect(buildings.slice(2).every((b) => !b.owned && b.level === 1 && b.queue.length === 0 && b.storage.stacks.length === 0)).toBe(true);
  s.buildings = buildings.slice(0, 2);
  return s;
}

/** A save's tutorial, and the schema it was saved with. */
export interface SavedTutorial {
  tutorial: { status: string; stepIndex: number; seen: string[] };
  schema: number;
}

/**
 * What a saved tutorial becomes on loading: moved onto the v1.3 list (schema ≤ 7), the v1.4
 * one (≤ 8), then v1.12's core steps (schema 13).
 */
export function expectedTutorial({ tutorial, schema }: SavedTutorial): TutorialState {
  let index = tutorial.stepIndex;
  if (schema <= 7) index = V12_STEP_TO_V13[index] ?? index;
  if (schema <= 8) index = V13_STEP_TO_V14[index] ?? index;
  return migrateV14Tutorial({ ...tutorial, stepIndex: index });
}

/**
 * The loaded state without v1.10's fishing (schema 12); checks that nothing is caught yet. With
 * the save's tutorial, also checks what it became (v1.12, schema 13) and puts it back as saved,
 * so the rest can be compared with the save.
 */
export function beforeV110(state: object, saved?: SavedTutorial): Record<string, unknown> {
  const s = { ...(state as Record<string, unknown>) };
  expect(s.fishing).toEqual({ caught: {}, day: -1, bySpot: {} });
  delete s.fishing;
  if (saved) {
    expect(s.tutorial, 'the tutorial, moved onto v1.12’s steps').toEqual(expectedTutorial(saved));
    s.tutorial = saved.tutorial;
  }
  return s;
}

/** The loaded state without what v1.4 (and v1.9) added; checks that it was added. */
export function beforeV14(state: object, oldPlotCount: number, saved?: SavedTutorial): Record<string, unknown> {
  const s = beforeV19(state, saved);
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
