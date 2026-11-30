import { describe, expect, it } from 'vitest';
import { addItems, applyDeltas, countItem, createContainer, freeSpaceFor, totalItems, validateContainer, withCapacity, type Container } from '../../src/inventory/inventory';
import { applyLedger, countAcross, planTake, transfer, type Ledger } from '../../src/inventory/ledger';

function bag(items: Record<string, number>, capacity = 12, maxItems?: number): Container {
  const r = applyDeltas(createContainer(capacity, [], maxItems), Object.entries(items).map(([itemId, delta]) => ({ itemId, delta })));
  if (!r.ok) throw new Error(r.error);
  return r.container;
}

const ledger = (): Ledger => ({ coins: 50, storages: { backpack: bag({ corn: 10 }, 2), warehouse: bag({ corn: 5, chili: 3 }, 3) } });

describe('item-count limited containers (production storage)', () => {
  it('refuses additions beyond maxItems', () => {
    const c = bag({ 'corn-flour': 5 }, 10, 6);
    expect(addItems(c, 'corn-flour', 1).ok).toBe(true);
    expect(addItems(c, 'corn-flour', 2)).toMatchObject({ ok: false, error: 'no-space' });
    expect(freeSpaceFor(c, 'sambal')).toBe(1);
  });

  it('upgrades capacity without changing contents', () => {
    const c = bag({ 'corn-flour': 6 }, 10, 6);
    const up = withCapacity(c, 10, 10);
    expect(up.stacks).toEqual(c.stacks);
    expect(totalItems(up)).toBe(6);
    expect(up.maxItems).toBe(10);
    expect(validateContainer(up)).toEqual([]);
  });
});

describe('ledger transactions across storages', () => {
  it('transfers between storages atomically', () => {
    const r = transfer(ledger(), 'corn', 4, 'backpack', 'warehouse');
    if (!r.ok) throw new Error(r.error);
    expect(countItem(r.ledger.storages.backpack!, 'corn')).toBe(6);
    expect(countItem(r.ledger.storages.warehouse!, 'corn')).toBe(9);
  });

  it('a failed transfer changes neither side', () => {
    const l = ledger();
    const before = structuredClone(l);
    // Backpack has 2 slots: corn plus one free. Two new item types can’t both fit.
    expect(transfer(l, 'corn', 11, 'backpack', 'warehouse')).toMatchObject({ ok: false, error: 'insufficient-items' });
    const full = { ...l, storages: { ...l.storages, backpack: bag({ corn: 10, tomato: 1 }, 2) } };
    expect(transfer(full, 'chili', 1, 'warehouse', 'backpack')).toMatchObject({ ok: false, error: 'no-space', storage: 'backpack' });
    expect(l).toEqual(before);
  });

  it('never lets coins go negative and rejects fractional coins', () => {
    expect(applyLedger(ledger(), [], -51)).toMatchObject({ ok: false, error: 'insufficient-coins' });
    expect(applyLedger(ledger(), [], 1.5)).toMatchObject({ ok: false, error: 'invalid-coins' });
    expect(applyLedger(ledger(), [], -50)).toMatchObject({ ok: true, ledger: { coins: 0 } });
  });

  it('pays and takes items in one step, or not at all', () => {
    const l = ledger();
    const r = applyLedger(l, [{ storage: 'warehouse', itemId: 'chili', delta: -3 }], 27);
    expect(r.ok && r.ledger.coins).toBe(77);
    const bad = applyLedger(l, [{ storage: 'warehouse', itemId: 'chili', delta: -4 }], 36);
    expect(bad.ok).toBe(false);
    expect(l.coins).toBe(50);
  });

  it('rejects unknown storages', () => {
    expect(applyLedger(ledger(), [{ storage: 'building:nope', itemId: 'corn', delta: 1 }])).toMatchObject({ ok: false, error: 'unknown-storage' });
  });

  it('plans takes across storages in priority order', () => {
    expect(planTake(ledger(), 'corn', 12, ['backpack', 'warehouse'])).toEqual([
      { storage: 'backpack', itemId: 'corn', delta: -10 },
      { storage: 'warehouse', itemId: 'corn', delta: -2 },
    ]);
    expect(planTake(ledger(), 'corn', 16, ['backpack', 'warehouse'])).toBeNull();
    expect(planTake(ledger(), 'corn', 0, ['backpack'])).toBeNull();
    expect(countAcross(ledger(), 'corn', ['backpack', 'warehouse'])).toBe(15);
  });

  it('conserves items over many random transfers (no duplication, never negative)', () => {
    let l = ledger();
    let seed = 7;
    const rand = (): number => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    const total = (x: Ledger): number => countAcross(x, 'corn', ['backpack', 'warehouse']);
    const start = total(l);
    for (let i = 0; i < 1500; i++) {
      const forward = rand() < 0.5;
      const r = transfer(l, 'corn', 1 + Math.floor(rand() * 20), forward ? 'backpack' : 'warehouse', forward ? 'warehouse' : 'backpack');
      if (r.ok) l = r.ledger;
      expect(total(l)).toBe(start);
      expect(validateContainer(l.storages.backpack!)).toEqual([]);
      expect(validateContainer(l.storages.warehouse!)).toEqual([]);
    }
  });
});
