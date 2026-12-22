import { describe, expect, it } from 'vitest';
import { AssetCache } from '../../src/assets/AssetCache';
import { DAY_MS } from '../../src/config/environment';
import { FISH, FISHING, FISHING_SPOTS, getFish, getFishingSpot } from '../../src/config/fishing';
import { PLAYER, plotLayout } from '../../src/config/gameConfig';
import { getItem } from '../../src/config/items';
import { NATURE_TREES } from '../../src/config/nature';
import { DAILY_POOL, SIDE_QUESTS } from '../../src/config/quests';
import { FishingController } from '../../src/fishing/FishingController';
import { canKeepFish, fishFor, fishLeft, isDaytime, keepFish, pickFish, recordCatch, spotHasWater } from '../../src/fishing/fishing';
import { isWarning, startTug, stepTug, thrashLevel, type TugState } from '../../src/fishing/tug';
import type { FishRarity } from '../../src/config/fishing';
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

/** Seeded dice, the same every run. */
function seeded(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A player at the tug: holds while the fish is calm and lets go when it starts to thrash,
 * seeing it `react` seconds late (or always holds, or never does).
 */
function play(rarity: FishRarity, seed: number, hand: number | 'always' | 'never'): { outcome: string; time: number } {
  const rng = seeded(seed);
  let s: TugState = startTug(rarity, rng);
  const dt = 1 / 30;
  const seen: boolean[] = [];
  for (let i = 0; i < 60 * 30; i++) {
    seen.push(s.thrashing);
    const holding = hand === 'always' ? true : hand === 'never' ? false : !seen[Math.max(0, seen.length - 1 - Math.round(hand / dt))];
    const r = stepTug(s, rarity, dt, holding, rng);
    s = r.state;
    if (r.outcome) return { outcome: r.outcome, time: s.time };
  }
  return { outcome: 'none', time: s.time };
}

function tally(rarity: FishRarity, hand: number | 'always' | 'never', runs = 300): { landed: number; snapped: number; escaped: number; time: number } {
  let landed = 0;
  let snapped = 0;
  let escaped = 0;
  let time = 0;
  for (let seed = 1; seed <= runs; seed++) {
    const r = play(rarity, seed, hand);
    if (r.outcome === 'landed') {
      landed++;
      time += r.time;
    } else if (r.outcome === 'snapped') snapped++;
    else if (r.outcome === 'escaped') escaped++;
  }
  return { landed: landed / runs, snapped: snapped / runs, escaped: escaped / runs, time: landed ? time / landed : 0 };
}

describe('the tug (v1.11)', () => {
  it('a struck fish is out near the float, calm, on an easy line', () => {
    const s = startTug('common', dice(0));
    expect(s).toMatchObject({ distance: FISHING.tug.start, tension: FISHING.tug.base, thrashing: false });
    expect(s.phaseLeft).toBe(FISHING.tug.common.calm[0]);
    expect(thrashLevel(s)).toBe(0);
  });

  it('holding reels a calm fish in on an easy line; letting go, it swims off', () => {
    const calm: TugState = { ...startTug('common', dice(0)), phaseLeft: 99, tension: 0.6 };
    const held = stepTug(calm, 'common', 1, true, dice(0)).state;
    expect(held.distance).toBeCloseTo(FISHING.tug.start - FISHING.tug.common.reel, 5);
    expect(held.tension).toBeLessThan(0.6);
    expect(held.tension).toBeGreaterThan(FISHING.tug.base);
    const loose = stepTug(calm, 'common', 0.5, false, dice(0)).state;
    expect(loose.distance).toBeCloseTo(FISHING.tug.start + 0.5 * FISHING.tug.common.drift, 5);
    expect(loose.tension).toBeCloseTo(0.6 - 0.5 * FISHING.tug.common.slack, 5);
    expect(stepTug(calm, 'common', 2, false, dice(0)).state.tension).toBe(0);
    // Left alone, it gets away.
    expect(stepTug({ ...calm, distance: 0.99 }, 'common', 1, false, dice(0)).outcome).toBe('escaped');
    // Reeled all the way: landed.
    expect(stepTug({ ...calm, distance: 0.02 }, 'common', 1, true, dice(0)).outcome).toBe('landed');
  });

  it('a thrash is shown first, then pulls: held against it the line snaps, let go it eases', () => {
    const thrash: TugState = { ...startTug('rare', dice(0)), thrashing: true, phaseT: 0, phaseLeft: 5, power: 1 };
    // The warning: the rod twitches but nothing pulls yet.
    expect(isWarning(thrash)).toBe(true);
    const warned = stepTug(thrash, 'rare', FISHING.tug.warn * 0.9, true, dice(0)).state;
    expect(warned.tension).toBeLessThanOrEqual(FISHING.tug.base + 1e-9);
    // Then it pulls: held, the line snaps within a second or so.
    const pulling = { ...thrash, phaseT: 1 };
    expect(isWarning(pulling)).toBe(false);
    expect(thrashLevel(pulling)).toBe(1);
    const held = stepTug(pulling, 'rare', 0.8, true, dice(0));
    expect(held.outcome).toBe('snapped');
    // Let go: the line eases and the fish runs back a little.
    const eased = stepTug({ ...pulling, tension: 0.8 }, 'rare', 0.5, false, dice(0));
    expect(eased.outcome).toBeNull();
    expect(eased.state.tension).toBeCloseTo(0.8 - 0.5 * FISHING.tug.rare.slack, 5);
    expect(eased.state.distance).toBeCloseTo(FISHING.tug.start + 0.5 * FISHING.tug.rare.run, 5);
  });

  it('a long frame is taken in small steps, as if the frames had come', () => {
    const s = startTug('uncommon', seeded(3));
    const once = stepTug(s, 'uncommon', 0.6, true, seeded(9));
    let many = { state: s, outcome: null as string | null };
    const rng = seeded(9);
    for (let i = 0; i < 6; i++) many = stepTug(many.state, 'uncommon', 0.1, true, rng);
    expect(once.state.distance).toBeCloseTo(many.state.distance, 9);
    expect(once.state.tension).toBeCloseTo(many.state.tension, 9);
  });

  it('is won by letting go when the fish thrashes: forgiving with common fish, sharp with rare ones', () => {
    for (const rarity of ['common', 'uncommon', 'rare'] as const) {
      // Never holding: every fish swims off. Letting go within 0.4 s of a thrash: every fish is landed.
      expect(tally(rarity, 'never').escaped, rarity).toBe(1);
      const good = tally(rarity, 0.4);
      expect(good.landed, rarity).toBe(1);
      // A few seconds' work, not a chore.
      expect(good.time, rarity).toBeGreaterThan(4);
      expect(good.time, rarity).toBeLessThan(11);
    }
    // Holding all the way: the line snaps on all but the luckiest common fish.
    expect(tally('common', 'always').landed).toBeLessThan(0.6);
    expect(tally('uncommon', 'always').landed).toBeLessThan(0.15);
    expect(tally('rare', 'always').landed).toBe(0);
    // A slow hand (0.8 s): fine with common fish, loses some rare ones.
    expect(tally('common', 0.8).landed).toBe(1);
    expect(tally('rare', 0.8).landed).toBeLessThan(1);
    expect(tally('rare', 1.0).landed).toBeLessThan(0.5);
  });
});

describe('a fishing session (v1.10, the tug v1.11)', () => {
  it('cast, wait, bite, strike, then the tug until the fish is landed', () => {
    const spot = getFishingSpot('embung')!;
    const t = at('rainy', 10);
    // Dice: the wait (0 → 3 s), the fish (0 → the first that can bite), then the tug's.
    const c = new FishingController(dice(0, 0, 0.5));
    c.start(spot, 100);
    expect(c.run).toMatchObject({ phase: 'wait', until: 103 });
    expect(c.tick(102.9, 1 / 30, false, t)).toBeNull();
    expect(c.tick(103, 1 / 30, false, t)).toBe('bite');
    expect(c.run).toMatchObject({ phase: 'bite', fish: getFish('ikan-mas') });
    expect(c.press()).toBe('strike');
    expect(c.run?.phase).toBe('fight');
    expect(c.run?.tug?.distance).toBe(FISHING.tug.start);
    // Pressing during the tug does nothing: it is held.
    expect(c.press()).toBeNull();
    // A calm fish, held: in it comes.
    c.run!.tug!.phaseLeft = 99;
    let last: string | null = null;
    for (let i = 0; i < 300 && !last; i++) last = c.tick(104, 1 / 30, true, t);
    expect(last).toBe('landed');
    expect(c.run).toMatchObject({ phase: 'landed', fish: getFish('ikan-mas') });
    // Landed, it waits for the player: the clock moves nothing.
    expect(c.tick(200, 1, true, t)).toBeNull();
  });

  it('the line snaps, the fish swims off, the strike comes too late, or the line is reeled in', () => {
    const spot = getFishingSpot('embung')!;
    const t = at('rainy', 10);
    const c = new FishingController(dice(0, 0, 0.5));
    // Held against a thrash: snapped.
    c.start(spot, 0);
    c.tick(10, 0, false, t);
    c.press();
    Object.assign(c.run!.tug!, { thrashing: true, phaseT: 1, phaseLeft: 9, power: 1 });
    let r: string | null = null;
    for (let i = 0; i < 90 && !r; i++) r = c.tick(10, 1 / 30, true, t);
    expect(r).toBe('snapped');
    expect(c.run).toBeNull();
    // Never held: it swims off.
    c.start(spot, 0);
    c.tick(10, 0, false, t);
    c.press();
    r = null;
    for (let i = 0; i < 30 * 30 && !r; i++) r = c.tick(10, 1 / 30, false, t);
    expect(r).toBe('escaped');
    // Too slow to strike: the bait is taken and the line goes out again.
    c.start(spot, 300);
    c.tick(310, 0, false, t);
    expect(c.tick(310 + FISHING.strikeWindow, 0, false, t)).toBe('late');
    expect(c.run?.phase).toBe('wait');
    // Reeling in before a bite.
    c.start(spot, 500);
    expect(c.press()).toBe('reeled-in');
    expect(c.run).toBeNull();
  });
});

describe('landing a fish (v1.10; keep or let go, v1.11)', () => {
  it('counts when landed; goes in the backpack only when kept', () => {
    const t = at('rainy', 10);
    let s = createNewGameState(t);
    expect(fishLeft(s, 'embung', t)).toBe(FISHING.perSpotPerDay);
    const r = recordCatch(s, 'embung', 'nila', t);
    expect(r.ok && r.first).toBe(true);
    if (!r.ok) return;
    s = r.state;
    // Caught: in the collection and counted against the spot, but not in the bag yet.
    expect(s.fishing.caught).toEqual({ nila: 1 });
    expect(countItem(s.backpack, 'nila')).toBe(0);
    expect(fishLeft(s, 'embung', t)).toBe(FISHING.perSpotPerDay - 1);
    expect(fishLeft(s, 'kali-timur', t)).toBe(FISHING.perSpotPerDay);
    // Kept.
    expect(canKeepFish(s, 'nila')).toBe(true);
    const kept = keepFish(s, 'nila');
    expect(kept.ok).toBe(true);
    if (kept.ok) expect(countItem(kept.state.backpack, 'nila')).toBe(1);
    const again = recordCatch(s, 'embung', 'nila', t + 1000);
    expect(again.ok && again.first).toBe(false);
    // The spot fills again the next day, kept or let go.
    for (let i = 0; i < 4; i++) {
      const n = recordCatch(s, 'embung', 'ikan-mas', t);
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
    expect(recordCatch(s, 'embung', 'shark', t).ok).toBe(false);
  });

  it('a full backpack can only let the fish go', () => {
    const t = at('rainy', 10);
    const s = createNewGameState(t);
    const full = { ...s, backpack: createContainer(1, [{ itemId: 'corn', quantity: 50 }]) };
    expect(canKeepFish(full, 'nila')).toBe(false);
    expect(keepFish(full, 'nila').ok).toBe(false);
    // A stack of the same fish with room in it takes one more.
    const stack = { ...s, backpack: createContainer(1, [{ itemId: 'nila', quantity: 3 }]) };
    expect(canKeepFish(stack, 'nila')).toBe(true);
  });

  it('the fish comes in over water: the ground is below the surface where it is landed', () => {
    const world = new World(new AssetCache(), 1);
    for (const s of FISHING_SPOTS) {
      const water = world.fishingWaterY(s);
      // FISH_SHORE in Game.ts: the fish is landed this share of the way out to the float.
      for (const f of [0.45, 0.7, 1]) {
        const x = s.stand.x + (s.bob.x - s.stand.x) * f;
        const z = s.stand.z + (s.bob.z - s.stand.z) * f;
        expect(world.heightAt(x, z), `${s.id} at ${f}`).toBeLessThan(water);
      }
    }
  });
});

describe('save schema 12 (v1.10)', () => {
  it('adds an empty fishing record to older saves; a new farm has one; it is checked', () => {
    expect(SCHEMA_VERSION).toBeGreaterThanOrEqual(12);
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
