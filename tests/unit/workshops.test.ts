import { describe, expect, it } from 'vitest';
import { getCrop } from '../../src/config/crops';
import { DISCOVERIES, FORAGE_SPOTS } from '../../src/config/exploration';
import { plotLayout } from '../../src/config/gameConfig';
import { getItem } from '../../src/config/items';
import { NATURE_TREES, WEED_PATCHES } from '../../src/config/nature';
import { NPCS } from '../../src/config/npcs';
import { BUILDINGS, recipesFor } from '../../src/config/production';
import { regionAt } from '../../src/config/worldMap';
import { buildFacility } from '../../src/economy/production';
import { orderableItems } from '../../src/economy/orders';
import { buildPanelView, facilityPrompt } from '../../src/game/economyView';
import { createNewGameState, type GameState, type PlacedStructure } from '../../src/game/state';
import { guidePlaces } from '../../src/guide/places';
import { createContainer } from '../../src/inventory/inventory';
import { SCHEMA_VERSION, migrate, validateGameState } from '../../src/persistence/schema';
import { clearTheWay } from '../../src/persistence/v11';
import { validatePlacement } from '../../src/structures/placement';
import { FACILITY_SITES, WORKSHOP_IDS, isReservedForScenery, nearFacility } from '../../src/world/layout';
import { sceneryCleared } from '../../src/world/clearings';

const T0 = 1_700_000_000_000;
const ALL_REGIONS = ['tropical-lowland', 'highland-plantation', 'spice-garden', 'fruit-orchard'] as const;

function farm(): GameState {
  return { ...createNewGameState(T0), regions: [...ALL_REGIONS], coins: 5000 };
}

describe('region workshops (v1.9)', () => {
  it('stand in their own region, clear of its plots, finds, villager, trees and weeds', () => {
    for (const id of WORKSHOP_IDS) {
      const s = FACILITY_SITES[id];
      expect(regionAt(s.x, s.z), id).toBe(s.region);
      const half = Math.max(s.width, s.depth) / 2;
      for (const p of plotLayout()) expect(Math.hypot(p.x - s.x, p.z - s.z), `${id} / ${p.id}`).toBeGreaterThan(half + 2.4);
      for (const d of DISCOVERIES) expect(Math.hypot(d.x - s.x, d.z - s.z), `${id} / ${d.id}`).toBeGreaterThan(half + 5);
      for (const f of FORAGE_SPOTS) expect(Math.hypot(f.x - s.x, f.z - s.z), `${id} / ${f.id}`).toBeGreaterThan(half + 3);
      for (const n of NPCS) expect(Math.hypot(n.home.x - s.x, n.home.z - s.z), `${id} / ${n.id}`).toBeGreaterThan(half + 1.5);
      for (const t of NATURE_TREES) expect(Math.hypot(t.x - s.x, t.z - s.z), `${id} / ${t.id}`).toBeGreaterThan(half + 4);
      for (const w of WEED_PATCHES) expect(Math.hypot(w.x - s.x, w.z - s.z), `${id} / ${w.id}`).toBeGreaterThan(half + 3);
    }
  });

  it('leave the scenery where it always was: only the farm’s six facilities reserve ground for it', () => {
    for (const id of WORKSHOP_IDS) {
      const s = FACILITY_SITES[id];
      // nearFacility() decides where scenery may be scattered; the workshops must not change it…
      expect(nearFacility(s.x + 3.5, s.z + 3.5)).toBe(false);
      // …and plants that would stand in them are left out afterwards instead.
      expect(sceneryCleared(s.x, s.z, true)).toBe(true);
      expect(sceneryCleared(s.x, s.z, false)).toBe(true);
    }
    expect(isReservedForScenery(FACILITY_SITES.barn.x, FACILITY_SITES.barn.z)).toBe(true);
  });

  it('make goods from their own region’s crops, each worth more than what goes in', () => {
    const regionOf: Record<string, string> = { 'tea-house': 'highland-plantation', 'spice-shed': 'spice-garden', 'fruit-kitchen': 'fruit-orchard' };
    for (const id of WORKSHOP_IDS) {
      const recipes = recipesFor(id);
      expect(recipes.length, id).toBeGreaterThanOrEqual(3);
      for (const r of recipes) {
        for (const i of r.inputs) expect(getCrop(i.itemId)?.regions, `${r.id} / ${i.itemId}`).toContain(regionOf[id]);
        const value = r.inputs.reduce((n, i) => n + getItem(i.itemId)!.sellPrice * i.quantity, 0);
        expect(getItem(r.output.itemId)!.sellPrice / value, r.id).toBeGreaterThan(1.3);
      }
    }
  });

  it('start unbuilt, cost coins to build, and then open like the mill', () => {
    const s = farm();
    for (const id of WORKSHOP_IDS) {
      const def = BUILDINGS.find((b) => b.id === id)!;
      expect(s.buildings.find((b) => b.id === id)?.owned).toBe(false);
      expect(facilityPrompt(s, id).label).toBe('Look at the building site');
      const panel = buildPanelView(s, id, T0);
      expect(panel.kind === 'building' && !panel.owned && panel.buildCost === def.buildCost).toBe(true);
      const built = buildFacility(s, id);
      expect(built.ok).toBe(true);
      if (!built.ok) continue;
      expect(built.state.coins).toBe(s.coins - def.buildCost);
      expect(facilityPrompt(built.state, id).label).toMatch(/^Use the /);
    }
  });

  it('show in the Guide once their region is open, as a site to build until built', () => {
    const fresh = createNewGameState(T0);
    expect(guidePlaces(fresh).find((p) => p.id === 'tea-house')?.status).toBe('locked');
    const open = farm();
    const tea = guidePlaces(open).find((p) => p.id === 'tea-house')!;
    expect(tea).toMatchObject({ status: 'unbuilt', region: 'highland-plantation' });
    const built = buildFacility(open, 'tea-house');
    expect(built.ok && guidePlaces(built.state).find((p) => p.id === 'tea-house')?.status).toBe('open');
  });

  it('bring their goods to the order board only once their crops can be grown', () => {
    const s = farm();
    const owned = { ...s, buildings: s.buildings.map((b) => ({ ...b, owned: true })) };
    expect(orderableItems(createNewGameState(T0))).not.toContain('dried-tea');
    // At level 1 no highland crop grows yet, even with the region open.
    expect(orderableItems(owned)).not.toContain('dried-tea');
  });
});

describe('schema 10 → 11 (v1.9)', () => {
  /** A v1.8 farm (schema 10): the two lowland buildings only, and things built in the regions. */
  function v10(structures: PlacedStructure[]): Record<string, unknown> {
    const s = farm();
    return structuredClone({ ...s, buildings: s.buildings.slice(0, 2), structures, structureSeq: structures.length, storedStructures: {} }) as unknown as Record<string, unknown>;
  }
  const coop = (gx: number, gz: number): PlacedStructure => ({
    id: 'structure-1',
    kind: 'chicken-coop',
    gx,
    gz,
    rot: 0,
    house: { level: 2, animals: [{ fedAt: T0 }, { fedAt: null }], storage: createContainer(6, [{ itemId: 'egg', quantity: 3 }], 12) },
  });

  it('adds the three workshops, not built, after the mill and the sambal kitchen', () => {
    expect(SCHEMA_VERSION).toBeGreaterThanOrEqual(11);
    const before = v10([]);
    const out = migrate(before, 10);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    const after = out.data as GameState;
    expect(after.buildings.map((b) => b.id)).toEqual(['corn-mill', 'sambal-kitchen', 'tea-house', 'spice-shed', 'fruit-kitchen']);
    expect(after.buildings.slice(0, 2)).toEqual((before.buildings as unknown[]).slice(0, 2));
    expect(after.buildings.slice(2).every((b) => !b.owned && b.level === 1 && b.queue.length === 0 && b.storage.stacks.length === 0)).toBe(true);
    // Nothing else changes.
    const { buildings: _a, structures: _s, storedStructures: _ss, ...rest } = after;
    const { buildings: _b, structures: _s0, storedStructures: _ss0, ...restBefore } = before as unknown as GameState;
    expect(rest).toEqual(restBefore);
    expect(validateGameState(after).ok).toBe(true);
    // An old save from schema 1 also ends up with every building once, in order.
    const old = migrate({ ...before, buildings: [] }, 10);
    expect(old.ok && (old.data as GameState).buildings.length).toBe(5);
  });

  it('moves an animal house off a workshop site, with its animals, level and eggs', () => {
    const site = FACILITY_SITES['tea-house'];
    const house = coop(Math.floor(site.x) - 1, Math.floor(site.z) - 1);
    const bench: PlacedStructure = { id: 'structure-2', kind: 'bench', gx: Math.floor(FACILITY_SITES['spice-shed'].x), gz: Math.floor(FACILITY_SITES['spice-shed'].z), rot: 0 };
    const path: PlacedStructure = { id: 'structure-3', kind: 'stone-path', gx: -2, gz: -112, rot: 0 };
    const before = v10([house, bench, path]);
    // Built there before v1.9, it now stands in the way (and the farm could not load as it is).
    expect(validatePlacement(farm(), house.kind, house.gx, house.gz, house.rot, { ignoreId: house.id }).ok).toBe(false);
    const out = migrate(before, 10);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    const after = out.data as GameState;
    const moved = after.structures.find((s) => s.id === house.id)!;
    expect(moved.house).toEqual(house.house);
    expect(moved.kind).toBe('chicken-coop');
    expect(Math.hypot(moved.gx - house.gx, moved.gz - house.gz)).toBeLessThan(8);
    expect(regionAt(moved.gx + 1.5, moved.gz + 1.5)).toBe('highland-plantation');
    // The bench is put away, to place again for free; the path elsewhere stays where it was.
    expect(after.structures.find((s) => s.id === bench.id)).toBeUndefined();
    expect(after.storedStructures).toEqual({ bench: 1 });
    expect(after.structures.find((s) => s.id === path.id)).toEqual(path);
    expect(after.structureSeq).toBe(3);
    const valid = validateGameState(after);
    expect(valid.ok).toBe(true);
  });

  it('moves an animal house off the kali, and puts away a fence built across it', () => {
    // Both stood on the open meadow south and east of the embung before v1.9.
    const house: PlacedStructure = { ...coop(17, 33), id: 'structure-7' };
    const fence: PlacedStructure = { id: 'structure-8', kind: 'wood-fence', gx: 30, gz: 16, rot: 0 };
    const out = migrate(v10([house, fence]), 10);
    expect(out.ok).toBe(true);
    if (!out.ok) return;
    const after = out.data as GameState;
    const moved = after.structures.find((s) => s.id === house.id)!;
    expect(moved.house).toEqual(house.house);
    expect([moved.gx, moved.gz]).not.toEqual([house.gx, house.gz]);
    expect(Math.hypot(moved.gx - house.gx, moved.gz - house.gz)).toBeLessThan(8);
    expect(after.structures.find((s) => s.id === fence.id)).toBeUndefined();
    expect(after.storedStructures).toEqual({ 'wood-fence': 1 });
    expect(validateGameState(after).ok).toBe(true);
  });

  it('leaves farms with nothing in the way exactly as they were', () => {
    const path: PlacedStructure = { id: 'structure-1', kind: 'stone-path', gx: -20, gz: 14, rot: 0 };
    const r = clearTheWay(v10([path]));
    expect(r.moved).toEqual([]);
    expect(r.stored).toEqual([]);
    expect(r.data.structures).toEqual([path]);
  });
});
