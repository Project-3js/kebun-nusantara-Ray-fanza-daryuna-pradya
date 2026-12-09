import { describe, expect, it } from 'vitest';
import { DAY_MS } from '../../src/config/environment';
import { plotLayout } from '../../src/config/gameConfig';
import { getCrop } from '../../src/config/crops';
import { guideActivities, placeHint, suggestion, thingHint } from '../../src/guide/advice';
import { dueFirstVisit, guidePlaces, LABEL_FAR, LABEL_MAX, LABEL_NEAR, visibleLabels } from '../../src/guide/places';
import { createNewGameState, type GameState } from '../../src/game/state';
import { applyDeltas } from '../../src/inventory/inventory';
import { clampToScreen, layoutLabels, LABEL_HEIGHT } from '../../src/rendering/PlaceLabels';
import { FACILITY_SITES, HOUSE, WELL } from '../../src/world/layout';

/**
 * v1.8: a player who skips the tutorial still finds the way. Places carry their names and say
 * what they are the first time the farmer comes near; things (trees, villagers…) too; when the
 * player seems stuck, the game suggests what to do next; the Guide lists it all.
 */

/** Ten in the morning on some day, so nobody is told to go to bed. */
const MORNING = 400 * DAY_MS + (10 / 24) * DAY_MS;
const fresh = (): GameState => createNewGameState(MORNING);
const field = plotLayout().filter((s) => /^plot-/.test(s.id));

describe('the farm’s places', () => {
  it('names every place a new player needs, where it is', () => {
    const places = guidePlaces(fresh());
    const ids = places.map((p) => p.id);
    for (const id of ['farmhouse', 'barn', 'market', 'order-board', 'corn-mill', 'sambal-kitchen', 'worker-hut', 'well', 'seed-crate', 'compost-bin', 'warung', 'sawah', 'pump', 'rope', 'field:tropical-lowland', 'trees:tropical-lowland', 'gate:highland-plantation', 'gate:spice-garden', 'gate:fruit-orchard']) {
      expect(ids, id).toContain(id);
    }
    const at = (id: string) => places.find((p) => p.id === id)!;
    expect(at('farmhouse')).toMatchObject({ name: 'Farmhouse', x: HOUSE.x, z: HOUSE.z, status: 'open' });
    expect(at('barn')).toMatchObject({ name: 'Barn', x: FACILITY_SITES.barn.x, z: FACILITY_SITES.barn.z });
    expect(at('well')).toMatchObject({ name: 'Well', x: WELL.x, z: WELL.z });
    // The lowland field's label is over the middle of its plots.
    const f = at('field:tropical-lowland');
    expect(f.x).toBeCloseTo(field.reduce((n, s) => n + s.x, 0) / field.length);
    expect(f.z).toBeCloseTo(field.reduce((n, s) => n + s.z, 0) / field.length);
    // Every place says what it is for.
    for (const p of places) expect(p.what.length, p.id).toBeGreaterThan(10);
  });

  it('knows what is not built or not open yet', () => {
    const s = fresh();
    const places = guidePlaces(s);
    expect(places.find((p) => p.id === 'sambal-kitchen')).toMatchObject({ status: 'unbuilt', what: expect.stringContaining('Build it here') });
    expect(places.find((p) => p.id === 'gate:highland-plantation')).toMatchObject({ status: 'locked', name: 'Gate to the Highland Plantation', what: expect.stringContaining('level 5') });
    expect(places.find((p) => p.id === 'field:highland-plantation')!.status).toBe('locked');
    const built = { ...s, buildings: s.buildings.map((b) => (b.id === 'sambal-kitchen' ? { ...b, owned: true } : b)), regions: [...s.regions, 'highland-plantation' as const] };
    const after = guidePlaces(built);
    expect(after.find((p) => p.id === 'sambal-kitchen')!.status).toBe('open');
    expect(after.find((p) => p.id === 'gate:highland-plantation')).toMatchObject({ status: 'open', name: 'Road to the Highland Plantation' });
    expect(after.find((p) => p.id === 'field:highland-plantation')!.status).toBe('open');
  });

  it('labels the animal houses the player built (not paths or torches)', () => {
    const s = { ...fresh(), structures: [{ id: 's1', kind: 'chicken-coop', gx: 20, gz: -10, rot: 0 as const }, { id: 's2', kind: 'torch', gx: 24, gz: -10, rot: 0 as const }] };
    const ids = guidePlaces(s).map((p) => p.id);
    expect(ids).toContain('structure:s1');
    expect(ids).not.toContain('structure:s2');
  });

  it('shows the nearest labels only, fading out with distance, at most a few at once', () => {
    const places = guidePlaces(fresh());
    const barn = FACILITY_SITES.barn;
    const near = visibleLabels(places, { x: barn.x, z: barn.z + 1 }, null);
    expect(near[0]!.id).toBe('barn');
    expect(near.length).toBeLessThanOrEqual(LABEL_MAX);
    for (const l of near) {
      expect(l.distance).toBeLessThan(LABEL_FAR);
      if (l.distance <= LABEL_NEAR) expect(l.opacity).toBe(1);
      else expect(l.opacity).toBeLessThan(1);
    }
    // Sorted nearest first.
    expect(near.map((l) => l.distance)).toEqual([...near.map((l) => l.distance)].sort((a, b) => a - b));
    // A field in a region not yet open is never labelled; its gate is.
    const atGate = visibleLabels(places, { x: 0, z: -54 }, null).map((l) => l.id);
    expect(atGate).toContain('gate:highland-plantation');
    expect(atGate).not.toContain('field:highland-plantation');
  });

  it('a place lit by Show is labelled however far, and first', () => {
    const places = guidePlaces(fresh());
    const lit = visibleLabels(places, { x: HOUSE.x, z: HOUSE.z }, 'pump');
    expect(lit[0]).toMatchObject({ id: 'pump', opacity: 1 });
    expect(lit[0]!.distance).toBeGreaterThan(30);
  });

  it('explains a place once, the first time the farmer comes near, nearest first', () => {
    const places = guidePlaces(fresh());
    const barn = FACILITY_SITES.barn;
    expect(dueFirstVisit(places, { x: barn.x + 2, z: barn.z }, [])!.id).toBe('barn');
    expect(dueFirstVisit(places, { x: barn.x + 2, z: barn.z }, ['place:barn'])?.id).not.toBe('barn');
    // Far from everything: nothing.
    expect(dueFirstVisit(places, { x: 30, z: -30 }, [])).toBeNull();
    // Fields share one explanation.
    const highland = { ...fresh(), regions: ['tropical-lowland' as const, 'highland-plantation' as const] };
    const hp = guidePlaces(highland).find((p) => p.id === 'field:highland-plantation')!;
    expect(dueFirstVisit(guidePlaces(highland), { x: hp.x, z: hp.z }, ['place:field'])?.hintId).not.toBe('field');
  });

  it('the first word on a place names it; the field adds how the Auto tool helps', () => {
    const places = guidePlaces(fresh());
    const barn = placeHint(places.find((p) => p.id === 'barn')!, false);
    expect(barn).toMatchObject({ id: 'place:barn', placeId: 'barn' });
    expect(barn.text).toMatch(/^Barn: Store your harvest/);
    const f = places.find((p) => p.id === 'field:tropical-lowland')!;
    expect(placeHint(f, false).text).toContain('Auto tool (1), E always');
    expect(placeHint(f, true).text).toContain('the action button always');
  });
});

describe('first meetings with things', () => {
  it('says how to chop a tree, clear weeds, talk, sleep and forage, for keys or touch', () => {
    expect(thingHint('tree', false)!.text).toContain('hold E');
    expect(thingHint('tree', true)!.text).toContain('hold the action button');
    expect(thingHint('tree', true)!.id).toBe('thing:tree');
    expect(thingHint('weed', false)!.text).toContain('sickle');
    expect(thingHint('npc', false)!.text).toContain('Press E to talk');
    expect(thingHint('bed', false)!.text).toContain('From 18:00');
    expect(thingHint('forage', true)!.text).toContain('Tap the action button'.toLowerCase());
    // Plots, facilities and the like are places, explained by place.
    expect(thingHint('plot', false)).toBeNull();
    expect(thingHint('facility', false)).toBeNull();
  });
});

describe('what to do next', () => {
  const none = new Set<string>();

  it('a new farm: start farming in the field', () => {
    expect(suggestion(fresh(), MORNING, none)).toMatchObject({ id: 'start', placeId: 'field:tropical-lowland' });
  });

  it('ready crops come first, pointing to where they are', () => {
    const s = fresh();
    const corn = getCrop('corn')!;
    s.plots = s.plots.map((p) => (p.id === 'plot-0-0' ? { id: p.id, state: { kind: 'planted', cropId: 'corn', plantedAt: MORNING - corn.growthDurationSec * 1000 - 1, wateredAt: MORNING - 50_000, fertilized: false } } : p));
    expect(suggestion(s, MORNING, none)).toMatchObject({ id: 'ready', placeId: 'field:tropical-lowland', text: 'A crop is ready: harvest it.' });
    // Said recently: the next thing instead.
    expect(suggestion(s, MORNING, new Set(['ready']))?.id).not.toBe('ready');
  });

  it('a thirsty crop: water it, or first fill an empty can at the well', () => {
    const s = fresh();
    s.plots = s.plots.map((p) => (p.id === 'plot-0-0' ? { id: p.id, state: { kind: 'planted', cropId: 'cassava', plantedAt: MORNING - 1000, wateredAt: null, fertilized: false } } : p));
    const thirsty = suggestion(s, MORNING, none);
    // Rain may have watered it; only check when it hasn't.
    if (thirsty?.id === 'thirsty') {
      expect(thirsty.text).toBe('A crop is thirsty. Water it to make it grow 15% faster.');
      expect(suggestion({ ...s, wateringCan: { ...s.wateringCan, water: 0 } }, MORNING, none)).toMatchObject({ id: 'can-empty', placeId: 'well' });
    } else expect(thirsty?.id).not.toBe('can-empty');
  });

  it('a nearly full backpack: the barn or the market', () => {
    const s = fresh();
    let bag = s.backpack;
    for (const id of ['wood', 'fiber', 'corn', 'chili', 'tomato', 'rice', 'cassava', 'sweet-potato', 'pineapple', 'banana', 'mango', 'coconut']) {
      const r = applyDeltas(bag, [{ itemId: id, delta: 1 }]);
      if (r.ok) bag = r.container;
    }
    expect(suggestion({ ...s, backpack: bag }, MORNING, none)).toMatchObject({ id: 'backpack-full', placeId: 'barn' });
  });

  it('at night: go to bed', () => {
    const night = 400 * DAY_MS + (21 / 24) * DAY_MS;
    expect(suggestion(fresh(), night, none)).toMatchObject({ id: 'night', placeId: 'farmhouse' });
  });

  it('while crops grow: other things to do, one after another', () => {
    const s = fresh();
    s.plots = s.plots.map((p) => (p.id === 'plot-0-0' ? { id: p.id, state: { kind: 'planted', cropId: 'cassava', plantedAt: MORNING - 1000, wateredAt: MORNING - 500, fertilized: true } } : p));
    const said = new Set<string>();
    const seen: string[] = [];
    for (let i = 0; i < 6; i++) {
      const next = suggestion(s, MORNING, said);
      if (!next) break;
      seen.push(next.id);
      said.add(next.id);
    }
    expect(seen).toEqual(expect.arrayContaining(['wait-chop', 'wait-orders', 'wait-talk']));
    // Everything said: nothing more until some time has passed.
    expect(suggestion(s, MORNING, said)).toBeNull();
  });
});

describe('the Guide’s list of things to do', () => {
  it('ticks what has been done on this farm, and says how for keys or touch', () => {
    const s = fresh();
    const before = guideActivities(s, false);
    expect(before.map((a) => a.id)).toEqual(expect.arrayContaining(['farm', 'care', 'sell', 'wood', 'weeds', 'rice', 'orders', 'goods', 'villagers', 'build', 'sleep', 'regions']));
    expect(before.filter((a) => a.done).length).toBe(0);
    const after = guideActivities({ ...s, stats: { ...s.stats, harvested: 3, sold: 1 }, nature: { trees: { 't-1': { hits: 2 } } as never, weeds: {} } }, true);
    const done = (id: string) => after.find((a) => a.id === id)!.done;
    expect(done('farm')).toBe(true);
    expect(done('sell')).toBe(true);
    expect(done('wood')).toBe(true);
    expect(done('weeds')).toBe(false);
    expect(done('sleep')).toBeNull();
    expect(after.find((a) => a.id === 'wood')!.how).toContain('hold the action button');
    expect(before.find((a) => a.id === 'wood')!.how).toContain('hold E');
  });
});

describe('label layout on the screen', () => {
  it('a label that would cover a nearer one moves up above it, or stays hidden', () => {
    const at = layoutLabels([
      { id: 'a', x: 100, y: 200, w: 80 },
      { id: 'b', x: 110, y: 205, w: 80 },
      { id: 'c', x: 400, y: 200, w: 80 },
    ]);
    expect(at.get('a')).toBe(200);
    expect(at.get('b')).toBe(200 - LABEL_HEIGHT - 3);
    expect(at.get('c')).toBe(200);
    // Four on one spot: the fourth finds no room.
    const crowd = layoutLabels(['a', 'b', 'c', 'd'].map((id) => ({ id, x: 100, y: 200, w: 80 })));
    expect(crowd.has('d')).toBe(false);
  });

  it('no label covers the farmer: one there moves up above him (v1.9)', () => {
    const farmer = { x0: 380, x1: 420, y0: 150, y1: 260 };
    const at = layoutLabels(
      [
        { id: 'field', x: 400, y: 200, w: 80 },
        { id: 'well', x: 700, y: 200, w: 60 },
      ],
      [farmer],
    );
    expect(at.get('field')).toBe(farmer.y0 - 3);
    expect(at.get('field')! <= farmer.y0).toBe(true);
    expect(at.get('well')).toBe(200);
  });

  it('no name hides half under a card over the game; the lit one steps below it (v1.9)', () => {
    const quest = { x0: 10, x1: 270, y0: 60, y1: 150 };
    const at = layoutLabels(
      [
        { id: 'field', x: 250, y: 120, w: 80 },
        { id: 'lit', x: 120, y: 100, w: 90, keep: true },
        { id: 'well', x: 500, y: 120, w: 60 },
      ],
      [],
      [quest],
    );
    expect(at.has('field')).toBe(false);
    expect(at.get('lit')).toBe(quest.y1 + LABEL_HEIGHT + 3);
    expect(at.get('well')).toBe(120);
    // A label moving up above a nearer one does not go under the card either.
    const up = layoutLabels(
      [
        { id: 'near', x: 200, y: 190, w: 80 },
        { id: 'far', x: 200, y: 195, w: 80 },
      ],
      [],
      [quest],
    );
    expect(up.get('near')).toBe(190);
    expect(up.has('far')).toBe(false);
  });

  it('a lit place off the screen sits on the edge nearest to it', () => {
    expect(clampToScreen(640, -300, false, 120, 1280, 720)).toMatchObject({ edge: 'top', x: 640 });
    expect(clampToScreen(-500, 300, false, 120, 1280, 720)).toMatchObject({ edge: 'left' });
    expect(clampToScreen(2000, 300, false, 120, 1280, 720)).toMatchObject({ edge: 'right' });
    expect(clampToScreen(640, 300, false, 120, 1280, 720)).toMatchObject({ edge: null, x: 640, y: 300 });
    // Behind the camera: mirrored, on the bottom edge.
    const behind = clampToScreen(200, 300, true, 120, 1280, 720);
    expect(behind.edge).toBe('bottom');
    expect(behind.x).toBe(1080);
  });
});
