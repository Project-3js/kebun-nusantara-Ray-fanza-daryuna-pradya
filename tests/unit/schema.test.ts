import { describe, expect, it } from 'vitest';
import { createNewGameState } from '../../src/game/state';
import { SCHEMA_VERSION, checksum, checksumOf, migrate, sanitizeSettings, validateGameState } from '../../src/persistence/schema';

const T0 = 1_700_000_000_000;

describe('save validation', () => {
  it('accepts a fresh game state', () => {
    const r = validateGameState(createNewGameState(T0));
    expect(r.ok).toBe(true);
  });

  it('returns a clean copy without unexpected fields', () => {
    const state = { ...createNewGameState(T0), injected: 'nope' };
    const r = validateGameState(state);
    expect(r.ok && 'injected' in r.value).toBe(false);
  });

  const broken: Array<[string, (s: ReturnType<typeof createNewGameState>) => unknown]> = [
    ['negative item quantity', (s) => ({ ...s, backpack: { ...s.backpack, stacks: [{ itemId: 'corn', quantity: -5 }] } })],
    ['fractional item quantity', (s) => ({ ...s, backpack: { ...s.backpack, stacks: [{ itemId: 'corn', quantity: 1.5 }] } })],
    ['unknown item', (s) => ({ ...s, backpack: { ...s.backpack, stacks: [{ itemId: 'diamond', quantity: 1 }] } })],
    ['too many stacks', (s) => ({ ...s, backpack: { capacity: 1, stacks: [{ itemId: 'corn', quantity: 1 }, { itemId: 'chili', quantity: 1 }] } })],
    ['wrong plot count', (s) => ({ ...s, plots: s.plots.slice(1) })],
    ['unknown crop', (s) => ({ ...s, plots: s.plots.map((p, i) => (i === 0 ? { ...p, state: { kind: 'planted', cropId: 'oil-palm', plantedAt: T0, wateredAt: null, fertilized: false } } : p)) })],
    ['orchard crop in a field plot', (s) => ({ ...s, plots: s.plots.map((p, i) => (i === 0 ? { ...p, state: { kind: 'planted', cropId: 'durian', plantedAt: T0, wateredAt: null, fertilized: false } } : p)) })],
    ['NaN planting time', (s) => ({ ...s, plots: s.plots.map((p, i) => (i === 0 ? { ...p, state: { kind: 'planted', cropId: 'corn', plantedAt: Number.NaN, wateredAt: null, fertilized: false } } : p)) })],
    ['invalid tool', (s) => ({ ...s, selectedTool: 'chainsaw' })],
    ['negative stat', (s) => ({ ...s, stats: { ...s.stats, harvested: -1 } })],
    ['missing player', (s) => ({ ...s, player: undefined })],
    ['not an object', () => 'hello'],
    ['negative coins', (s) => ({ ...s, coins: -1 })],
    ['fractional coins', (s) => ({ ...s, coins: 10.5 })],
    ['barn capacity that does not match its level', (s) => ({ ...s, warehouse: { level: 1, storage: { capacity: 999, stacks: [] } } })],
    ['unknown barn level', (s) => ({ ...s, warehouse: { level: 9, storage: s.warehouse.storage } })],
    ['production storage over its limit', (s) => ({ ...s, buildings: s.buildings.map((b, i) => (i === 0 ? { ...b, storage: { ...b.storage, stacks: [{ itemId: 'corn-flour', quantity: 7 }] } } : b)) })],
    ['production storage with a forged limit', (s) => ({ ...s, buildings: s.buildings.map((b, i) => (i === 0 ? { ...b, storage: { ...b.storage, maxItems: 500 } } : b)) })],
    ['a job for a recipe of another building', (s) => ({ ...s, buildings: s.buildings.map((b, i) => (i === 0 ? { ...b, queue: [{ id: 'job-1', recipeId: 'sambal', startedAt: T0, blockedAt: null }] } : b)) })],
    ['duplicate job ids', (s) => ({ ...s, buildings: s.buildings.map((b, i) => (i === 0 ? { ...b, queue: [{ id: 'job-1', recipeId: 'corn-flour', startedAt: T0, blockedAt: null }, { id: 'job-1', recipeId: 'corn-flour', startedAt: null, blockedAt: null }] } : b)) })],
    ['a waiting job marked as started', (s) => ({ ...s, buildings: s.buildings.map((b, i) => (i === 0 ? { ...b, queue: [{ id: 'job-1', recipeId: 'corn-flour', startedAt: T0, blockedAt: null }, { id: 'job-2', recipeId: 'corn-flour', startedAt: T0, blockedAt: null }] } : b)) })],
    ['a queue longer than the level allows', (s) => ({ ...s, buildings: s.buildings.map((b, i) => (i === 0 ? { ...b, queue: [1, 2, 3].map((n) => ({ id: `job-${n}`, recipeId: 'corn-flour', startedAt: n === 1 ? T0 : null, blockedAt: null })) } : b)) })],
    ['an unbuilt building with contents', (s) => ({ ...s, buildings: s.buildings.map((b, i) => (i === 1 ? { ...b, queue: [{ id: 'job-1', recipeId: 'sambal', startedAt: T0, blockedAt: null }] } : b)) })],
    ['a missing building', (s) => ({ ...s, buildings: s.buildings.slice(1) })],
    ['an order for an unknown item', (s) => ({ ...s, orders: { active: [{ id: 'order-1', requester: 'Bu Sari', items: [{ itemId: 'gold', quantity: 1 }], reward: 10, createdAt: T0 }], refillAt: [T0, T0], seq: 1 } })],
    ['order slots that do not add up', (s) => ({ ...s, orders: { active: [], refillAt: [T0], seq: 0 } })],
    ['a negative job counter', (s) => ({ ...s, jobSeq: -1 })],
  ];
  for (const [name, mutate] of broken) {
    it(`rejects ${name}`, () => {
      expect(validateGameState(mutate(createNewGameState(T0))).ok).toBe(false);
    });
  }
});

describe('schema migration', () => {
  it('passes current-version data through unchanged', () => {
    const data = createNewGameState(T0);
    expect(migrate(data, SCHEMA_VERSION)).toEqual({ ok: true, data });
  });

  it('runs each migration step in order', () => {
    const table = {
      1: (d: Record<string, unknown>) => ({ ...d, v2: true }),
      2: (d: Record<string, unknown>) => ({ ...d, v3: true }),
    };
    expect(migrate({ a: 1 }, 1, table, 3)).toEqual({ ok: true, data: { a: 1, v2: true, v3: true } });
  });

  it('refuses saves from a newer game version and gaps in the migration chain', () => {
    expect(migrate({}, SCHEMA_VERSION + 1).ok).toBe(false);
    expect(migrate({}, 1, {}, 2).ok).toBe(false);
    expect(migrate({}, 0).ok).toBe(false);
  });

  it('does not mutate the input while migrating', () => {
    const input = { a: 1 };
    migrate(input, 1, { 1: (d) => Object.assign(d, { b: 2 }) }, 2);
    expect(input).toEqual({ a: 1 });
  });
});

describe('checksums and settings', () => {
  it('produces stable hashes that change with the content', () => {
    expect(checksum('abc')).toBe(checksum('abc'));
    expect(checksum('abc')).not.toBe(checksum('abd'));
    expect(checksumOf({ a: 1 })).toMatch(/^[0-9a-f]{8}$/);
  });

  it('sanitizes settings and falls back to defaults', () => {
    expect(sanitizeSettings(null)).toEqual({ graphicsQuality: 'auto', cameraSensitivity: 1, invertCameraY: false });
    expect(sanitizeSettings({ graphicsQuality: 'ultra', cameraSensitivity: 99, invertCameraY: 'yes' })).toEqual({ graphicsQuality: 'auto', cameraSensitivity: 2, invertCameraY: false });
    expect(sanitizeSettings({ graphicsQuality: 'low', cameraSensitivity: 0.8, invertCameraY: true })).toEqual({ graphicsQuality: 'low', cameraSensitivity: 0.8, invertCameraY: true });
  });
});

describe('new game state', () => {
  it('starts with the starter kit, an all-wild field and an active tutorial', () => {
    const s = createNewGameState(T0);
    expect(s.plots.every((p) => p.state.kind === 'wild')).toBe(true);
    expect(s.plots).toHaveLength(12);
    expect(s.backpack.stacks.map((x) => x.itemId)).toEqual(['seed-corn', 'seed-chili', 'seed-tomato', 'fertilizer']);
    expect(s.tutorial.status).toBe('active');
    expect(s.lastSeenAt).toBe(T0);
  });
});
