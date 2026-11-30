import { describe, expect, it } from 'vitest';
import { addItems, applyDeltas, countItem, createContainer, freeSpaceFor, removeItems, validateContainer, type Container } from '../../src/inventory/inventory';

function expectOk(r: ReturnType<typeof applyDeltas>): Container {
  if (!r.ok) throw new Error(`expected ok, got ${r.error}`);
  return r.container;
}

describe('inventory containers', () => {
  it('adds and stacks items up to the stack size, then opens new stacks', () => {
    let c = createContainer(3);
    c = expectOk(addItems(c, 'corn', 30));
    c = expectOk(addItems(c, 'corn', 30));
    expect(c.stacks).toEqual([{ itemId: 'corn', quantity: 50 }, { itemId: 'corn', quantity: 10 }]);
    expect(countItem(c, 'corn')).toBe(60);
    expect(validateContainer(c)).toEqual([]);
  });

  it('refuses to exceed capacity and leaves the container unchanged', () => {
    const c = expectOk(addItems(createContainer(1), 'corn', 50));
    const before = structuredClone(c);
    const r = addItems(c, 'chili', 1);
    expect(r).toMatchObject({ ok: false, error: 'no-space' });
    expect(c).toEqual(before);
  });

  it('refuses to remove more than is held and never goes negative', () => {
    const c = expectOk(addItems(createContainer(4), 'seed-corn', 2));
    const r = removeItems(c, 'seed-corn', 3);
    expect(r).toMatchObject({ ok: false, error: 'insufficient-items' });
    expect(countItem(c, 'seed-corn')).toBe(2);
  });

  it('removes the last item and frees its slot', () => {
    const c = expectOk(removeItems(expectOk(addItems(createContainer(2), 'seed-corn', 1)), 'seed-corn', 1));
    expect(c.stacks).toEqual([]);
  });

  it('rejects zero, fractional, non-finite and unknown deltas', () => {
    const c = createContainer(2);
    expect(applyDeltas(c, [{ itemId: 'corn', delta: 0 }])).toMatchObject({ ok: false, error: 'invalid-quantity' });
    expect(applyDeltas(c, [{ itemId: 'corn', delta: 1.5 }])).toMatchObject({ ok: false, error: 'invalid-quantity' });
    expect(applyDeltas(c, [{ itemId: 'corn', delta: Number.POSITIVE_INFINITY }])).toMatchObject({ ok: false, error: 'invalid-quantity' });
    expect(applyDeltas(c, [{ itemId: 'gold-bar', delta: 1 }])).toMatchObject({ ok: false, error: 'unknown-item' });
  });

  it('applies multi-item changes atomically: all or nothing', () => {
    const c = expectOk(applyDeltas(createContainer(2), [{ itemId: 'corn', delta: 50 }, { itemId: 'chili', delta: 5 }]));
    const before = structuredClone(c);
    // The chili removal is fine but the tomato addition has no room: nothing may change.
    const r = applyDeltas(c, [{ itemId: 'chili', delta: -2 }, { itemId: 'tomato', delta: 1 }]);
    expect(r.ok).toBe(false);
    expect(c).toEqual(before);
  });

  it('lets a removal free the slot needed by an addition in the same transaction', () => {
    const c = expectOk(applyDeltas(createContainer(1), [{ itemId: 'seed-corn', delta: 1 }]));
    const next = expectOk(applyDeltas(c, [{ itemId: 'seed-corn', delta: -1 }, { itemId: 'corn', delta: 3 }]));
    expect(next.stacks).toEqual([{ itemId: 'corn', quantity: 3 }]);
  });

  it('never duplicates items: total quantity is conserved across many random operations', () => {
    let c = createContainer(6);
    let expected = 0;
    let seed = 42;
    const rand = (): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let i = 0; i < 2000; i++) {
      const amount = 1 + Math.floor(rand() * 40);
      const adding = rand() < 0.55;
      const r = adding ? addItems(c, 'corn', amount) : removeItems(c, 'corn', amount);
      if (r.ok) {
        expected += adding ? amount : -amount;
        c = r.container;
      }
      expect(countItem(c, 'corn')).toBe(expected);
      expect(countItem(c, 'corn')).toBeGreaterThanOrEqual(0);
      expect(validateContainer(c)).toEqual([]);
    }
  });

  it('reports free space for an item, counting partial stacks and empty slots', () => {
    const c = expectOk(addItems(createContainer(2), 'corn', 45));
    expect(freeSpaceFor(c, 'corn')).toBe(5 + 50);
    expect(freeSpaceFor(c, 'chili')).toBe(50);
    expect(freeSpaceFor(c, 'not-an-item')).toBe(0);
  });

  it('detects integrity problems', () => {
    expect(validateContainer({ capacity: 1, stacks: [{ itemId: 'corn', quantity: -1 }] })).not.toEqual([]);
    expect(validateContainer({ capacity: 1, stacks: [{ itemId: 'corn', quantity: 51 }] })).not.toEqual([]);
    expect(validateContainer({ capacity: 1, stacks: [{ itemId: 'corn', quantity: 1 }, { itemId: 'chili', quantity: 1 }] })).not.toEqual([]);
    expect(validateContainer({ capacity: 1, stacks: [{ itemId: 'nope', quantity: 1 }] })).not.toEqual([]);
  });
});
