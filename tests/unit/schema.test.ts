import { describe, expect, it } from 'vitest';
import { createNewGameState } from '../../src/game/state';
import { plotLayout } from '../../src/config/gameConfig';
import { SCHEMA_VERSION, checksum, checksumOf, migrate, sanitizeSettings, validateGameState, MAX_HINTS_SEEN } from '../../src/persistence/schema';
import { TUTORIAL_STEPS, V12_STEP_TO_V13, V13_STEP_TO_V14, V14_TUTORIAL_EVENTS, currentTutorialStep } from '../../src/tutorial/tutorial';
import { countItem, createContainer } from '../../src/inventory/inventory';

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
    ['a job for a recipe of another building', (s) => ({ ...s, buildings: s.buildings.map((b, i) => (i === 0 ? { ...b, queue: [{ id: 'job-1', recipeId: 'sambal', startedAt: T0, blockedAt: null, durationMs: 120_000 }] } : b)) })],
    ['duplicate job ids', (s) => ({ ...s, buildings: s.buildings.map((b, i) => (i === 0 ? { ...b, queue: [{ id: 'job-1', recipeId: 'corn-flour', startedAt: T0, blockedAt: null }, { id: 'job-1', recipeId: 'corn-flour', startedAt: null, blockedAt: null }] } : b)) })],
    ['a waiting job marked as started', (s) => ({ ...s, buildings: s.buildings.map((b, i) => (i === 0 ? { ...b, queue: [{ id: 'job-1', recipeId: 'corn-flour', startedAt: T0, blockedAt: null }, { id: 'job-2', recipeId: 'corn-flour', startedAt: T0, blockedAt: null }] } : b)) })],
    ['a queue longer than the level allows', (s) => ({ ...s, buildings: s.buildings.map((b, i) => (i === 0 ? { ...b, queue: [1, 2, 3].map((n) => ({ id: `job-${n}`, recipeId: 'corn-flour', startedAt: n === 1 ? T0 : null, blockedAt: null })) } : b)) })],
    ['an unbuilt building with contents', (s) => ({ ...s, buildings: s.buildings.map((b, i) => (i === 1 ? { ...b, queue: [{ id: 'job-1', recipeId: 'sambal', startedAt: T0, blockedAt: null }] } : b)) })],
    ['a missing building', (s) => ({ ...s, buildings: s.buildings.slice(1) })],
    ['an order for an unknown item', (s) => ({ ...s, orders: { active: [{ id: 'order-1', requester: 'Bu Sari', items: [{ itemId: 'gold', quantity: 1 }], reward: 10, createdAt: T0 }], refillAt: [T0, T0], seq: 1 } })],
    ['order slots that do not add up', (s) => ({ ...s, orders: { active: [], refillAt: [T0], seq: 0 } })],
    ['a negative job counter', (s) => ({ ...s, jobSeq: -1 })],
    ['negative XP', (s) => ({ ...s, xp: -5 })],
    ['level rewards claimed beyond the level', (s) => ({ ...s, xp: 0, levelRewardsClaimed: 5 })],
    ['an unknown region', (s) => ({ ...s, regions: ['tropical-lowland', 'atlantis'] })],
    ['regions without the lowland', (s) => ({ ...s, regions: ['highland-plantation'] })],
    ['duplicate regions', (s) => ({ ...s, regions: ['tropical-lowland', 'tropical-lowland'] })],
    ['a main quest index past the end', (s) => ({ ...s, quests: { ...s.quests, mainIndex: 999 } })],
    ['an unknown side quest', (s) => ({ ...s, quests: { ...s.quests, side: [{ id: 'side-free-money', progress: 0 }] } })],
    ['a side quest both active and done', (s) => ({ ...s, quests: { ...s.quests, side: [{ id: 'side-ijah-tomato', progress: 0 }], sideDone: ['side-ijah-tomato'] } })],
    ['a daily task not in the pool', (s) => ({ ...s, quests: { ...s.quests, daily: { day: '2026-11-30', items: [{ id: 'daily-free', progress: 0, claimed: false }] } } })],
    ['a malformed day', (s) => ({ ...s, quests: { ...s.quests, daily: { day: 'yesterday', items: [] } } })],
    ['a worker with an invalid level', (s) => ({ ...s, workers: { list: [{ id: 'worker-1', kind: 'field', name: 'A', level: 9, assignment: null, replant: true, recipeId: null, keep: 20, lastRoundAt: T0, rounds: 0 }], seq: 1 } })],
    ['a worker counter behind the list', (s) => ({ ...s, workers: { list: [{ id: 'worker-1', kind: 'field', name: 'A', level: 1, assignment: null, replant: true, recipeId: null, keep: 20, lastRoundAt: T0, rounds: 0 }], seq: 0 } })],
    ['an unknown discovery', (s) => ({ ...s, exploration: { discovered: ['gold-mine'], forage: {} } })],
    ['a forage time for an unknown spot', (s) => ({ ...s, exploration: { discovered: [], forage: { nowhere: T0 } } })],
    ['an unknown structure', (s) => ({ ...s, structures: [{ id: 'structure-1', kind: 'castle', gx: 24, gz: -10, rot: 0 }], structureSeq: 1 })],
    ['a structure off the grid', (s) => ({ ...s, structures: [{ id: 'structure-1', kind: 'torch', gx: 18.5, gz: -20, rot: 0 }], structureSeq: 1 })],
    ['overlapping structures', (s) => ({ ...s, structures: [{ id: 'structure-1', kind: 'torch', gx: 24, gz: -10, rot: 0 }, { id: 'structure-2', kind: 'torch', gx: 24, gz: -10, rot: 0 }], structureSeq: 2 })],
    ['a structure on the field', (s) => ({ ...s, structures: [{ id: 'structure-1', kind: 'torch', gx: 2, gz: 4, rot: 0 }], structureSeq: 1 })],
    ['a coop with more animals than room', (s) => ({ ...s, structures: [{ id: 'structure-1', kind: 'chicken-coop', gx: 24, gz: -10, rot: 0, house: { level: 1, animals: Array.from({ length: 9 }, () => ({ fedAt: null })), storage: { capacity: 6, maxItems: 8, stacks: [] } } }], structureSeq: 1 })],
    ['a torch holding animals', (s) => ({ ...s, structures: [{ id: 'structure-1', kind: 'torch', gx: 24, gz: -10, rot: 0, house: { level: 1, animals: [], storage: { capacity: 6, maxItems: 8, stacks: [] } } }], structureSeq: 1 })],
    ['a forged backpack size', (s) => ({ ...s, backpack: { ...s.backpack, capacity: 40 } })],
    ['negative stored structures', (s) => ({ ...s, storedStructures: { torch: -2 } })],
    ['a job faster than its recipe allows', (s) => ({ ...s, jobSeq: 1, buildings: s.buildings.map((b, i) => (i === 0 ? { ...b, queue: [{ id: 'job-1', recipeId: 'corn-flour', startedAt: T0, blockedAt: null, durationMs: 1 }] } : b)) })],
    ['a negative farm clock offset', (s) => ({ ...s, clockOffsetMs: -1 })],
    ['a fractional farm clock offset', (s) => ({ ...s, clockOffsetMs: 1.5 })],
    ['a tree planted in a field plot', (s) => ({ ...s, plots: s.plots.map((p, i) => (i === 0 ? { ...p, state: { kind: 'planted', cropId: 'banana', plantedAt: T0, wateredAt: null, fertilized: false } } : p)) })],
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

  it('schema 7 → 8 (v1.3): only the tutorial step moves, to the same place in the new tutorial', () => {
    const base = createNewGameState(T0);
    // v1.2 step 4 was "Water it": it carries on at the new explanation of the tools, just before watering.
    const v12 = { ...base, tutorial: { status: 'active', stepIndex: 4, seen: ['moved', 'camera', 'tilled', 'planted'] } };
    const out = migrate(structuredClone(v12), 7, undefined, 8);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    const { tutorial, ...rest } = out.data as typeof base;
    const { tutorial: _old, ...restBefore } = v12;
    expect(rest).toEqual(restBefore);
    expect(tutorial).toEqual({ status: 'active', stepIndex: V12_STEP_TO_V13[4], seen: ['moved', 'camera', 'tilled', 'planted'] });
    // In v1.3's list that is the explanation of the tools (v1.4's list, the same step).
    expect(V14_TUTORIAL_EVENTS[V13_STEP_TO_V14[tutorial.stepIndex]!]).toBe('tools');
    // A finished or skipped v1.2 tutorial stays finished or skipped.
    // A finished or skipped v1.2 tutorial stays finished or skipped (16: the v1.3 tutorial's end).
    const done = migrate({ ...base, tutorial: { status: 'completed', stepIndex: 10, seen: [] } }, 7, undefined, 8);
    expect(done.ok && (done.data as typeof base).tutorial).toEqual({ status: 'completed', stepIndex: 16, seen: [] });
    const skipped = migrate({ ...base, tutorial: { status: 'skipped', stepIndex: 2, seen: ['moved'] } }, 7, undefined, 8);
    expect(skipped.ok && currentTutorialStep((skipped.data as typeof base).tutorial)).toBeNull();
    // Anything odd is left for validation to judge, not guessed at.
    const odd = migrate({ ...base, tutorial: { status: 'active', stepIndex: 99, seen: [] } }, 7, undefined, 8);
    expect(odd.ok && (odd.data as typeof base).tutorial.stepIndex).toBe(99);
  });

  it('schema 8 → 9 (v1.4): adds the six paddies, moves the tutorial past the rice steps, gives rice seedlings', () => {
    expect(SCHEMA_VERSION).toBeGreaterThanOrEqual(9);
    const base = createNewGameState(T0);
    const paddies = plotLayout().filter((s) => s.type === 'paddy').map((s) => s.id);
    expect(paddies).toEqual(['paddy-0', 'paddy-1', 'paddy-2', 'paddy-3', 'paddy-4', 'paddy-5']);
    // A v1.3 farm: no paddies, no rice seedlings, about to harvest (v1.3 step 9).
    const v13 = {
      ...base,
      plots: base.plots.filter((p) => !paddies.includes(p.id)),
      backpack: createContainer(12, [{ itemId: 'corn', quantity: 4 }]),
      tutorial: { status: 'active', stepIndex: 9, seen: ['intro', 'moved'] },
    };
    const out = migrate(structuredClone(v13), 8, undefined, 9);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    const after = out.data as typeof base;
    expect(after.plots.slice(0, v13.plots.length)).toEqual(v13.plots);
    expect(after.plots.slice(v13.plots.length)).toEqual(paddies.map((id) => ({ id, state: { kind: 'wild' } })));
    // The rice steps come first, then the harvest as before.
    expect(after.tutorial).toEqual({ status: 'active', stepIndex: 9, seen: ['intro', 'moved'] });
    expect(V14_TUTORIAL_EVENTS[after.tutorial.stepIndex]).toBe('sawah');
    expect(V13_STEP_TO_V14.map((i) => V14_TUTORIAL_EVENTS[i] ?? 'done')).toEqual(['intro', 'moved', 'camera', 'tilled', 'planted', 'tools', 'watered', 'well', 'status', 'sawah', 'backpack', 'stored', 'sold', 'journal', 'build', 'pause', 'done']);
    expect(after.backpack.stacks).toEqual([{ itemId: 'corn', quantity: 4 }, { itemId: 'seed-rice', quantity: 4 }]);
    const { plots: _p, tutorial: _t, backpack: _b, ...rest } = after;
    const { plots: _p0, tutorial: _t0, backpack: _b0, ...restBefore } = v13;
    expect(rest).toEqual(restBefore);
    // On to today: v1.12's tutorial carries on at the harvest (it had walked, hoed, planted and
    // watered), and the farm is sound.
    const now = migrate(structuredClone(v13), 8);
    expect(now.ok && currentTutorialStep((now.data as typeof base).tutorial)?.id).toBe('harvest');
    expect(now.ok && validateGameState(now.data).ok).toBe(true);
    // A full backpack: the seedlings go to the barn; both full: no gift, nothing else lost.
    const full = createContainer(12, Array.from({ length: 12 }, (_, i) => ({ itemId: i % 2 ? 'corn' : 'chili', quantity: 50 })));
    const toBarn = migrate(structuredClone({ ...v13, backpack: full }), 8);
    expect(toBarn.ok && countItem((toBarn.data as typeof base).warehouse.storage, 'seed-rice')).toBe(4);
    expect(toBarn.ok && (toBarn.data as typeof base).backpack).toEqual(full);
    const barnFull = { ...v13.warehouse, storage: createContainer(16, Array.from({ length: 16 }, () => ({ itemId: 'corn', quantity: 50 }))) };
    const none = migrate(structuredClone({ ...v13, backpack: full, warehouse: barnFull }), 8);
    expect(none.ok && (none.data as typeof base).warehouse).toEqual(barnFull);
    expect(none.ok && validateGameState(none.data).ok).toBe(true);
    // A finished tutorial stays finished, at the new end.
    const done = migrate(structuredClone({ ...v13, tutorial: { status: 'completed', stepIndex: 16, seen: [] } }), 8);
    expect(done.ok && (done.data as typeof base).tutorial).toEqual({ status: 'completed', stepIndex: TUTORIAL_STEPS.length, seen: [] });
  });

  it('schema 9 → 10 (v1.7): nothing changes; a planted plot may now say what birds ate (0–2)', () => {
    expect(SCHEMA_VERSION).toBeGreaterThanOrEqual(10);
    const v9 = createNewGameState(T0);
    v9.plots[v9.plots.length - 1] = { id: v9.plots[v9.plots.length - 1]!.id, state: { kind: 'planted', cropId: 'rice', plantedAt: T0, wateredAt: null, fertilized: true } };
    const out = migrate(structuredClone(v9), 9, undefined, 10);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    expect(out.data).toEqual(v9);
    // What birds ate is kept, 1 or 2; 0 is left out; anything else is refused.
    const withPecked = (pecked: unknown) => {
      const s = structuredClone(v9) as unknown as { plots: Array<{ state: Record<string, unknown> }> };
      s.plots[s.plots.length - 1]!.state.pecked = pecked;
      return validateGameState(s);
    };
    for (const n of [1, 2]) {
      const r = withPecked(n);
      expect(r.ok).toBe(true);
      if (r.ok) expect(r.value.plots[r.value.plots.length - 1]!.state).toMatchObject({ kind: 'planted', pecked: n });
    }
    const zero = withPecked(0);
    expect(zero.ok && 'pecked' in zero.value.plots[zero.value.plots.length - 1]!.state).toBe(false);
    for (const bad of [3, -1, 1.5, '2', null]) expect(withPecked(bad).ok, String(bad)).toBe(false);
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
    // v1.8: place names and tips are on unless turned off; no tip seen yet.
    const audio = { masterVolume: 0.7, ambienceVolume: 0.8, muted: false, showStats: false, language: 'id', placeLabels: true, hints: true, hintsSeen: [], brightNights: true };
    expect(sanitizeSettings(null)).toEqual({ graphicsQuality: 'auto', cameraSensitivity: 1, invertCameraY: false, ...audio });
    expect(sanitizeSettings({ graphicsQuality: 'ultra', cameraSensitivity: 99, invertCameraY: 'yes', masterVolume: 7, muted: 'no' })).toEqual({ graphicsQuality: 'auto', cameraSensitivity: 2, invertCameraY: false, ...audio, masterVolume: 1 });
    expect(sanitizeSettings({ graphicsQuality: 'low', cameraSensitivity: 0.8, invertCameraY: true, masterVolume: 0.2, ambienceVolume: 0, muted: true, showStats: true, language: 'en' })).toEqual({ graphicsQuality: 'low', cameraSensitivity: 0.8, invertCameraY: true, masterVolume: 0.2, ambienceVolume: 0, muted: true, showStats: true, language: 'en', placeLabels: true, hints: true, hintsSeen: [], brightNights: true });
    // Settings saved before v1.3 (no language) or with an unknown one get Bahasa Indonesia.
    expect(sanitizeSettings({ language: 'fr' }).language).toBe('id');
    // v1.8 fields: kept when valid, defaults otherwise; the list of tips seen is cleaned and bounded.
    expect(sanitizeSettings({ placeLabels: false, hints: false, hintsSeen: ['place:barn'] })).toMatchObject({ placeLabels: false, hints: false, hintsSeen: ['place:barn'] });
    expect(sanitizeSettings({ placeLabels: 1, hints: 'off', hintsSeen: 'place:barn' })).toMatchObject({ placeLabels: true, hints: true, hintsSeen: [] });
    expect(sanitizeSettings({ hintsSeen: Array.from({ length: 500 }, (_, i) => `tip:${i}`) }).hintsSeen).toHaveLength(MAX_HINTS_SEEN);
  });
});

describe('new game state', () => {
  it('starts with the starter kit, an all-wild field and an active tutorial', () => {
    const s = createNewGameState(T0);
    expect(s.plots.every((p) => p.state.kind === 'wild')).toBe(true);
    expect(s.plots).toHaveLength(plotLayout().length);
    expect(s.regions).toEqual(['tropical-lowland']);
    expect(s.xp).toBe(0);
    expect(s.backpack.stacks.map((x) => x.itemId)).toEqual(['seed-corn', 'seed-chili', 'seed-tomato', 'seed-rice', 'fertilizer']);
    expect(s.tutorial.status).toBe('active');
    expect(s.lastSeenAt).toBe(T0);
  });
});
