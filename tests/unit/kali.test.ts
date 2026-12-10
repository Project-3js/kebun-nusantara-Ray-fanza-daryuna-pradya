import { describe, expect, it } from 'vitest';
import { AssetCache } from '../../src/assets/AssetCache';
import { PLAYER } from '../../src/config/gameConfig';
import { DISCOVERIES } from '../../src/config/exploration';
import { buildLowlandGrid } from '../../src/npc/lowland';
import { Player } from '../../src/player/Player';
import { noBuildAt } from '../../src/structures/placement';
import { sceneryCleared } from '../../src/world/clearings';
import { CROSSINGS, KALI, KALI_IDS, MOUTH_LEVEL, OUTLET_LEVEL, crossingEnds, kaliLength, levelAt, nearKali, onCrossing, outOfKali, waterHalfWidth } from '../../src/world/kali';
import { FACILITY_SITES, POND, WELL } from '../../src/world/layout';
import { EMBUNG_LEVEL, PUMP } from '../../src/world/sawah';
import { naturalHeight, terrainHeight } from '../../src/world/terrain';
import { World } from '../../src/world/World';

const inBasin = (p: { x: number; z: number }) => Math.hypot(p.x, p.z) < 50;
const byPond = (p: { x: number; z: number }) => Math.hypot(p.x - POND.x, p.z - POND.z) < POND.radius + 1.2;

describe('the kali (v1.9)', () => {
  it('only ever runs downhill: from the spring into the embung, and out of it over its south rim', () => {
    for (const id of KALI_IDS) {
      let prev = Infinity;
      for (const p of KALI[id]) {
        const l = levelAt(id, p.s, naturalHeight);
        expect(l, `${id} at ${p.s}`).toBeLessThanOrEqual(prev + 1e-9);
        prev = l;
      }
    }
    const spring = KALI.spring;
    // In above the embung's rainy level (and above its dry level, by a little fall)…
    expect(levelAt('spring', spring[spring.length - 1]!.s, naturalHeight)).toBe(MOUTH_LEVEL);
    expect(MOUTH_LEVEL).toBeGreaterThan(EMBUNG_LEVEL.rainy);
    // …and out below it, so the full embung spills.
    expect(levelAt('spill', 0, naturalHeight)).toBe(OUTLET_LEVEL);
    expect(OUTLET_LEVEL).toBeLessThan(EMBUNG_LEVEL.rainy);
    // The spring rises in the hills, outside the basin; the spill leaves it through them.
    expect(Math.hypot(spring[0]!.x, spring[0]!.z)).toBeGreaterThan(52);
    const end = KALI.spill[KALI.spill.length - 1]!;
    expect(Math.hypot(end.x, end.z)).toBeGreaterThan(90);
    expect(naturalHeight(end.x, end.z) - levelAt('spill', end.s, naturalHeight)).toBeGreaterThan(4);
  });

  it('lies in a channel: the bed under the water, the banks above it, the stream starting and ending in the embung', () => {
    for (const id of KALI_IDS) {
      const list = KALI[id];
      for (let i = 0; i < list.length; i += 3) {
        const p = list[i]!;
        const level = levelAt(id, p.s, naturalHeight);
        expect(terrainHeight(p.x, p.z), `${id} bed at ${p.x.toFixed(1)},${p.z.toFixed(1)}`).toBeLessThan(level - 0.3);
        if (byPond(p) || !inBasin(p)) continue;
        const w = waterHalfWidth(id, p.s, kaliLength(id));
        for (const side of [1, -1]) {
          const x = p.x - p.dz * (w + 0.6) * side;
          const z = p.z + p.dx * (w + 0.6) * side;
          expect(terrainHeight(x, z), `${id} bank at ${x.toFixed(1)},${z.toFixed(1)}`).toBeGreaterThan(level + 0.12);
        }
      }
      // Both ends of the embung's streams lie inside its water.
      const embungEnd = id === 'spring' ? list[list.length - 1]! : list[0]!;
      expect(Math.hypot(embungEnd.x - POND.x, embungEnd.z - POND.z)).toBeLessThan(POND.radius + 0.6);
    }
  });

  it('keeps clear of the farm: the saung, the pump, the well, the chest by the pond and every building', () => {
    const away = (x: number, z: number, d: number, what: string) => {
      const k = nearKali(x, z, naturalHeight, 0);
      expect(k === null || k.d > d, `${what}: ${k?.d.toFixed(2)}`).toBe(true);
    };
    away(21.45, 17.25, 0, 'saung');
    away(PUMP.x, PUMP.z, 2.5, 'pump');
    away(WELL.x, WELL.z, 10, 'well');
    const chest = DISCOVERIES.find((d) => d.id === 'pond-chest')!;
    away(chest.x, chest.z, 3.4, 'chest');
    for (const s of Object.values(FACILITY_SITES)) away(s.x, s.z, 10, s.id);
    // The terrain under the farm is as it was.
    for (const [x, z] of [[0, 0], [-10, 3], [4.6, -6.6], [15.6, 12.4], [-17.6, 3.4]] as const) expect(terrainHeight(x, z)).toBe(naturalHeight(x, z));
  });

  it('keeps the farmer out of the water, but lets him cross on the stones and the bridge', () => {
    const world = new World(new AssetCache(), 1);
    const body = new Player(new AssetCache());
    const walk = (from: { x: number; z: number }, to: { x: number; z: number }) => {
      body.place(from.x, from.z, 0, world.heightAt(from.x, from.z));
      let maxRise = 0;
      let prevY = body.position.y;
      let waded = false;
      for (let k = 0; k < 400; k++) {
        const dx = to.x - body.position.x;
        const dz = to.z - body.position.z;
        if (Math.hypot(dx, dz) < 0.2) break;
        body.update(1 / 30, { x: dx, z: dz }, false, world.colliders, world.bounds, (x, z) => world.heightAt(x, z));
        maxRise = Math.max(maxRise, Math.abs(body.position.y - prevY));
        prevY = body.position.y;
        const p = { x: body.position.x, z: body.position.z };
        const k2 = nearKali(p.x, p.z, naturalHeight);
        if (k2 && k2.d < k2.w - 0.15 && !CROSSINGS.some((c) => onCrossing(c, p.x, p.z))) waded = true;
      }
      return { at: { x: body.position.x, z: body.position.z }, maxRise, waded };
    };
    for (const c of CROSSINGS) {
      const [a, b] = crossingEnds(c, 0.8);
      const there = walk(a, b);
      expect(Math.hypot(there.at.x - b.x, there.at.z - b.z), `${c.kind}: across`).toBeLessThan(0.3);
      // No step up or down on the way bigger than a stair.
      expect(there.maxRise, c.kind).toBeLessThan(0.15);
      // Over the water the farmer walks on the stones or the deck, not in the stream.
      const level = levelAt(c.id, KALI[c.id][c.i]!.s, naturalHeight);
      expect(world.heightAt(c.x, c.z)).toBeGreaterThan(level);
    }
    // Elsewhere the same walk never gets into the water: it is stopped at the edge (or slides
    // along it to a crossing).
    for (const c of CROSSINGS) {
      for (const along of [-6, -2.5, 2.5, 6]) {
        const [a, b] = crossingEnds(c, 0.8);
        const shift = (p: { x: number; z: number }) => ({ x: p.x + c.dx * along, z: p.z + c.dz * along });
        expect(walk(shift(a), shift(b)).waded, `${c.kind} ${along}`).toBe(false);
      }
    }
    // Straight at the water, square to it, away from any crossing: stopped at the edge.
    for (const id of KALI_IDS) {
      const list = KALI[id];
      for (let i = 6; i < list.length; i += 9) {
        const p = list[i]!;
        if (!inBasin(p) || byPond(p) || CROSSINGS.some((c) => c.id === id && Math.abs(list[c.i]!.s - p.s) < 3)) continue;
        const w = waterHalfWidth(id, p.s, kaliLength(id));
        const from = { x: p.x - p.dz * (w + 1.5), z: p.z + p.dx * (w + 1.5) };
        const to = { x: p.x + p.dz * (w + 1.5), z: p.z - p.dx * (w + 1.5) };
        const r = walk(from, to);
        expect(r.waded, `${id} at ${p.x.toFixed(1)},${p.z.toFixed(1)}`).toBe(false);
      }
    }
  });

  it('a farmer saved where a stream now runs is put on its bank, free to walk (v1.9)', () => {
    const world = new World(new AssetCache(), 1);
    const body = new Player(new AssetCache());
    const clear = PLAYER.radius + 0.25;
    let checked = 0;
    for (const id of KALI_IDS) {
      const list = KALI[id];
      for (let i = 2; i < list.length; i += 3) {
        const p = list[i]!;
        if (!inBasin(p) || CROSSINGS.some((c) => onCrossing(c, p.x, p.z))) continue;
        const w = waterHalfWidth(id, p.s, kaliLength(id));
        for (const off of [-0.8, -0.3, 0, 0.3, 0.8]) {
          const at = { x: p.x - p.dz * w * off, z: p.z + p.dx * w * off };
          if (CROSSINGS.some((c) => onCrossing(c, at.x, at.z))) continue;
          const dry = outOfKali(at.x, at.z, naturalHeight, clear);
          expect(dry, `${id} ${i} ${off}`).not.toBeNull();
          const k = nearKali(dry!.x, dry!.z, naturalHeight);
          if (k) expect(k.d, `${id} ${i} ${off}`).toBeGreaterThanOrEqual(k.w + clear - 0.08);
          // On the bank, the farmer is not pushed back into the water and can walk away.
          body.place(dry!.x, dry!.z, 0, world.heightAt(dry!.x, dry!.z));
          body.update(1 / 30, { x: 0, z: 0 }, false, world.colliders, world.bounds, (x, z) => world.heightAt(x, z));
          const still = nearKali(body.position.x, body.position.z, naturalHeight);
          if (still) expect(still.d, `${id} ${i} ${off}`).toBeGreaterThan(still.w);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(140);
    // Dry ground and the crossings stay as they are.
    expect(outOfKali(0, 0, naturalHeight, clear)).toBeNull();
    expect(outOfKali(WELL.x + 2, WELL.z, naturalHeight, clear)).toBeNull();
    for (const c of CROSSINGS) expect(outOfKali(c.x, c.z, naturalHeight, clear), c.kind).toBeNull();
  });

  it('villagers find their way across it too (by the bridge), and never wade through it', () => {
    const world = new World(new AssetCache(), 1);
    const grid = buildLowlandGrid(world.npcColliders);
    const path = grid.findPath({ x: 10, z: 24 }, { x: 28, z: 26 });
    expect(path).not.toBeNull();
    for (let i = 1; i < path!.length; i++) {
      const a = path![i - 1]!;
      const b = path![i]!;
      for (let t = 0; t <= 1; t += 0.1) {
        const x = a.x + (b.x - a.x) * t;
        const z = a.z + (b.z - a.z) * t;
        const k = nearKali(x, z, naturalHeight);
        const crossing = CROSSINGS.some((c) => Math.abs((x - c.x) * c.dx + (z - c.z) * c.dz) < c.halfWidth + 0.05 && Math.hypot(x - c.x, z - c.z) < c.halfLength + 0.5);
        if (k && k.d < k.w - 0.2) expect(crossing, `wading at ${x.toFixed(1)},${z.toFixed(1)}`).toBe(true);
      }
    }
  });

  it('nothing may be built on it, its banks or the ways onto its crossings, and no plant grows there', () => {
    for (const id of KALI_IDS) {
      for (const p of KALI[id]) {
        if (!inBasin(p)) continue;
        expect(noBuildAt(p.x, p.z), `${id} ${p.x},${p.z}`).toBe(true);
        expect(sceneryCleared(p.x, p.z, false)).toBe(true);
      }
    }
    for (const c of CROSSINGS) for (const e of crossingEnds(c, 1.0)) {
      expect(noBuildAt(e.x, e.z)).toBe(true);
      expect(sceneryCleared(e.x, e.z, true)).toBe(true);
    }
  });
});
