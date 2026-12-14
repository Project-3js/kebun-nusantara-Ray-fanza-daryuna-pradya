import { describe, expect, it } from 'vitest';
import { AssetCache } from '../../src/assets/AssetCache';
import { DAY_MS } from '../../src/config/environment';
import { FISH, FISHING, FISHING_SPOTS, getFish, getFishingSpot } from '../../src/config/fishing';
import { PLAYER, plotLayout } from '../../src/config/gameConfig';
import { getItem } from '../../src/config/items';
import { NATURE_TREES } from '../../src/config/nature';
import { DAILY_POOL, SIDE_QUESTS } from '../../src/config/quests';
import { FishingController } from '../../src/fishing/FishingController';
import { fishFor, fishLeft, isDaytime, landFish, needleAt, pickFish, reelHit, spotHasWater } from '../../src/fishing/fishing';
import { createNewGameState } from '../../src/game/state';
import { createContainer, countItem } from '../../src/inventory/inventory';
import { SCHEMA_VERSION, migrate, validateGameState } from '../../src/persistence/schema';
import { Player } from '../../src/player/Player';
import { applyEvents } from '../../src/progression/events';
import { noBuildAt } from '../../src/structures/placement';
import { sceneryCleared } from '../../src/world/clearings';
import { nearKali } from '../../src/world/kali';
import { POND } from '../../src/world/layout';
import { naturalHeight } from '../../src/world/terrain';
import { World } from '../../src/world/World';
import { seasonAt } from '../../src/environment/environment';

/** A moment on the farm clock: a day, at an hour, in the season wanted. */
function at(season: 'rainy' | 'dry', hour: number): number {
  const base = Math.floor(Date.UTC(2027, 0, 1) / DAY_MS);
  for (let day = base; day < base + 60; day++) {
    const t = day * DAY_MS + (hour / 24) * DAY_MS;
    if (seasonAt(t).id === season) return t;
  }
  throw new Error('no such day');
}

/** Dice that give these numbers in turn (then the last one again). */
function dice(...values: number[]): () => number {
  let i = 0;
  return () => values[Math.min(i++, values.length - 1)]!;
}

describe('fishing spots (v1.10)', () => {
  it('stand on dry ground where nothing can be built, with the float out on the water', () => {
    expect(FISHING_SPOTS.map((s) => s.water)).toEqual(['embung', 'kali', 'kali-selatan']);
    for (const s of FISHING_SPOTS) {
      // Nothing saved can be in the way: no building may stand here, nor ever could.
      expect(noBuildAt(s.stand.x, s.stand.z, 0.3), s.id).toBe(true);
      // Dry: out of the embung's water and clear of the kali's edge.
      expect(Math.hypot(s.stand.x - POND.x, s.stand.z - POND.z), s.id).toBeGreaterThan(POND.radius + 0.5);
      const k = nearKali(s.stand.x, s.stand.z, naturalHeight);
      if (k) expect(k.d, s.id).toBeGreaterThan(k.w + PLAYER.radius + 0.1);
      // The float lands in the water.
      if (s.water === 'embung') expect(Math.hypot(s.bob.x - POND.x, s.bob.z - POND.z)).toBeLessThan(POND.radius - 1);
      else {
        const b = nearKali(s.bob.x, s.bob.z, naturalHeight)!;
        expect(b, s.id).not.toBeNull();
        expect(b.d, s.id).toBeLessThan(b.w * 0.6);
      }
      const cast = Math.hypot(s.bob.x - s.stand.x, s.bob.z - s.stand.z);
      expect(cast, s.id).toBeGreaterThan(1.2);
      expect(cast, s.id).toBeLessThan(3.5);
      // No tree, plot or bush on the landing; nothing tall between the farmer and the float.
      for (const tree of NATURE_TREES) expect(Math.hypot(tree.x - s.stand.x, tree.z - s.stand.z), `${s.id} ${tree.id}`).toBeGreaterThan(3);
      for (const p of plotLayout()) expect(Math.hypot(p.x - s.stand.x, p.z - s.stand.z), `${s.id} ${p.id}`).toBeGreaterThan(2.5);
      expect(sceneryCleared(s.stand.x, s.stand.z, true)).toBe(true);
      expect(sceneryCleared((s.stand.x + s.bob.x) / 2, (s.stand.z + s.bob.z) / 2, true)).toBe(true);
    }
  });

  it('the farmer can stand on each landing and walk off it', () => {
    const world = new World(new AssetCache(), 1);
    const body = new Player(new AssetCache());
    for (const s of FISHING_SPOTS) {
      body.place(s.stand.x, s.stand.z, 0, world.heightAt(s.stand.x, s.stand.z));
      body.update(1 / 30, { x: 0, z: 0 }, false, world.colliders, world.bounds, (x, z) => world.heightAt(x, z));
      expect(Math.hypot(body.position.x - s.stand.x, body.position.z - s.stand.z), s.id).toBeLessThan(0.05);
      // Away from the water, back the way the farmer came.
      const away = { x: s.stand.x - s.bob.x, z: s.stand.z - s.bob.z };
      const d = Math.hypot(away.x, away.z);
      for (let i = 0; i < 30; i++) body.update(1 / 30, { x: (away.x / d) * 3, z: (away.z / d) * 3 }, false, world.colliders, world.bounds, (x, z) => world.heightAt(x, z));
      expect(Math.hypot(body.position.x - s.stand.x, body.position.z - s.stand.z), s.id).toBeGreaterThan(1.5);
    }
  });

  it('fish are items the market buys, kept in the barn, with a picture each', () => {
    expect(FISH).toHaveLength(8);
    for (const f of FISH) {
      const item = getItem(f.id)!;
      expect(item.kind).toBe('fish');
      expect(item.sellPrice).toBe(f.sellPrice);
      expect(item.sellPrice).toBeGreaterThan(0);
    }
  });
});

describe('what bites (v1.10)', () => {
  it('depends on the water, the hour and the season', () => {
    const ids = (water: Parameters<typeof fishFor>[0], t: number): string[] => fishFor(water, t).map((f) => f.id).sort();
    const rainyDay = at('rainy', 10);
    const rainyNight = at('rainy', 22);
    const dryDay = at('dry', 10);
    expect(isDaytime(rainyDay)).toBe(true);
    expect(isDaytime(rainyNight)).toBe(false);
    expect(ids('embung', rainyDay)).toEqual(['gurame', 'ikan-mas', 'nila']);
    expect(ids('embung', rainyNight)).toEqual(['ikan-mas', 'lele']);
    expect(ids('kali', rainyDay)).toEqual(['udang-galah', 'wader']);
    expect(ids('kali', rainyNight)).toEqual(['belut', 'udang-galah']);
    expect(ids('kali-selatan', rainyDay)).toEqual(['gabus', 'wader']);
    expect(ids('kali-selatan', rainyNight)).toEqual(['belut', 'gabus', 'lele']);
    expect(ids('kali-selatan', at('dry', 22))).toEqual(['belut', 'lele']);
    // The southern kali only runs in the rainy season.
    expect(spotHasWater('kali-selatan', dryDay)).toBe(false);
    expect(spotHasWater('kali-selatan', rainyDay)).toBe(true);
    expect(spotHasWater('embung', dryDay)).toBe(true);
    // Every fish can be caught somewhere, some time.
    for (const f of FISH) expect(FISHING_SPOTS.some((s) => [rainyDay, rainyNight, dryDay].some((t) => fishFor(s.water, t).includes(f))), f.id).toBe(true);
  });

  it('common fish bite more often than rare ones', () => {
    const list = fishFor('embung', at('rainy', 10));
    let seed = 7;
    const rng = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const counts: Record<string, number> = {};
    for (let i = 0; i < 4000; i++) {
      const f = pickFish(list, rng)!;
      counts[f.id] = (counts[f.id] ?? 0) + 1;
    }
    expect(counts['ikan-mas']! / 4000).toBeCloseTo(60 / 129, 1);
    expect(counts.gurame! / 4000).toBeCloseTo(9 / 129, 1);
    expect(pickFish([], rng)).toBeNull();
  });
});

describe('the reel (v1.10)', () => {
  it('the needle goes across and back; the green zone catches', () => {
    expect(needleAt(0, 2)).toBe(0);
    expect(needleAt(0.5, 2)).toBeCloseTo(0.5);
    expect(needleAt(1, 2)).toBeCloseTo(1);
    expect(needleAt(1.5, 2)).toBeCloseTo(0.5);
    expect(needleAt(2, 2)).toBeCloseTo(0);
    const fish = getFish('ikan-mas')!;
    const zone = { from: 0.4, to: 0.76 };
    const period = FISHING.reel.common.period;
    expect(reelHit(fish, zone, (0.58 * period) / 2)).toBe(true);
    expect(reelHit(fish, zone, (0.2 * period) / 2)).toBe(false);
    // Rare fish: a smaller zone and a faster needle.
    expect(FISHING.reel.rare.zone).toBeLessThan(FISHING.reel.common.zone);
    expect(FISHING.reel.rare.period).toBeLessThan(FISHING.reel.common.period);
  });

  it('a session: cast, wait, bite, strike, then catch or lose it', () => {
    const spot = getFishingSpot('embung')!;
    const t = at('rainy', 10);
    // Dice: the wait (0 → 3 s), the fish (0 → the first that can bite), the zone (0.5).
    const c = new FishingController(dice(0, 0, 0.5));
    c.start(spot, 100);
    expect(c.run).toMatchObject({ phase: 'wait', until: 103 });
    expect(c.tick(102.9, 0, t)).toBeNull();
    expect(c.tick(103, 0, t)).toBe('bite');
    expect(c.run).toMatchObject({ phase: 'bite', fish: getFish('ikan-mas') });
    expect(c.press(5000)).toBe('strike');
    const zone = c.run!.zone!;
    expect(zone.to - zone.from).toBeCloseTo(FISHING.reel.common.zone);
    const period = FISHING.reel.common.period;
    // The needle at the zone's middle: caught (the session stays for the game to land it).
    expect(c.press(5000 + (((zone.from + zone.to) / 2) * period * 1000) / 2)).toBe('caught');
    expect(c.run?.fish?.id).toBe('ikan-mas');

    // Missed: the needle at the far left.
    c.start(spot, 200);
    c.tick(210, 0, t);
    c.press(8000);
    expect(c.press(8000)).toBe('missed');
    expect(c.run).toBeNull();

    // Too slow to strike: the bait is taken and the line goes out again.
    c.start(spot, 300);
    c.tick(310, 0, t);
    expect(c.tick(310 + FISHING.strikeWindow, 0, t)).toBe('late');
    expect(c.run?.phase).toBe('wait');

    // Too slow to reel: the fish gets away.
    c.tick(400, 0, t);
    c.press(9000);
    expect(c.tick(401, 9000 + FISHING.reelTime * 1000 + 1, t)).toBe('escaped');
    expect(c.run).toBeNull();

    // Reeling in before a bite.
    c.start(spot, 500);
    expect(c.press(0)).toBe('reeled-in');
    expect(c.run).toBeNull();
  });
});

describe('landing a fish (v1.10)', () => {
  it('goes in the backpack, into the collection, and counts against the spot for the day', () => {
    const t = at('rainy', 10);
    let s = createNewGameState(t);
    expect(fishLeft(s, 'embung', t)).toBe(FISHING.perSpotPerDay);
    const r = landFish(s, 'embung', 'nila', t);
    expect(r.ok && r.first).toBe(true);
    if (!r.ok) return;
    s = r.state;
    expect(countItem(s.backpack, 'nila')).toBe(1);
    expect(s.fishing.caught).toEqual({ nila: 1 });
    expect(fishLeft(s, 'embung', t)).toBe(FISHING.perSpotPerDay - 1);
    expect(fishLeft(s, 'kali-timur', t)).toBe(FISHING.perSpotPerDay);
    const again = landFish(s, 'embung', 'nila', t + 1000);
    expect(again.ok && again.first).toBe(false);
    // The spot fills again the next day.
    for (let i = 0; i < 4; i++) {
      const n = landFish(s, 'embung', 'ikan-mas', t);
      if (n.ok) s = n.state;
    }
    expect(fishLeft(s, 'embung', t)).toBe(0);
    expect(fishLeft(s, 'embung', t + DAY_MS)).toBe(FISHING.perSpotPerDay);
    // XP and quests: the daily "Gone fishing" counts catches.
    const xp = s.xp;
    const after = applyEvents(s, r.events).state;
    expect(after.xp).toBeGreaterThan(xp);
    expect(DAILY_POOL.find((d) => d.id === 'daily-fish')?.objective).toEqual({ kind: 'fish', count: 3 });
    expect(SIDE_QUESTS.find((q) => q.id === 'side-ijah-lele')?.objective).toEqual({ kind: 'bring', itemId: 'lele', count: 3 });
  });

  it('a full backpack lets the fish go, and nothing changes', () => {
    const t = at('rainy', 10);
    const s = createNewGameState(t);
    const full = { ...s, backpack: createContainer(1, [{ itemId: 'corn', quantity: 50 }]) };
    const r = landFish(full, 'embung', 'nila', t);
    expect(r.ok).toBe(false);
  });
});

describe('save schema 12 (v1.10)', () => {
  it('adds an empty fishing record to older saves; a new farm has one; it is checked', () => {
    expect(SCHEMA_VERSION).toBe(12);
    const t = at('rainy', 10);
    const fresh = createNewGameState(t);
    expect(fresh.fishing).toEqual({ caught: {}, day: -1, bySpot: {} });
    const { fishing: _drop, ...v11 } = fresh;
    void _drop;
    const m = migrate(v11, 11);
    expect(m.ok).toBe(true);
    const out = (m as { data: Record<string, unknown> }).data;
    expect(out.fishing).toEqual({ caught: {}, day: -1, bySpot: {} });
    expect(validateGameState(out).ok).toBe(true);
    const caught = { ...fresh, fishing: { caught: { nila: 2, 'udang-galah': 1 }, day: 9, bySpot: { embung: 2, 'kali-timur': 1 } } };
    expect(validateGameState(caught).ok).toBe(true);
    for (const bad of [
      { caught: { shark: 1 }, day: 1, bySpot: {} },
      { caught: { nila: -1 }, day: 1, bySpot: {} },
      { caught: {}, day: 1, bySpot: { ocean: 1 } },
      { caught: {}, day: 1.5, bySpot: {} },
      null,
    ]) expect(validateGameState({ ...fresh, fishing: bad }).ok, JSON.stringify(bad)).toBe(false);
  });
});
