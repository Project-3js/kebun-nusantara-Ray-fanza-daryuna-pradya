import * as THREE from 'three';
import type { AssetCache } from '../assets/AssetCache';
import type { NpcLook } from '../config/npcs';
import { PLAYER } from '../config/gameConfig';
import { BUYER_PACE, stepToward, type Waypoint } from '../economy/marketDay';
import { Player } from '../player/Player';
import type { Point2 } from './colliders';
import { FACILITY_SITES } from './layout';
import { FRUIT_STALL } from './marketSquare';
import { Frame } from './walkIn';
import { MARKET } from '../npc/places';
import { WARUNG_FRAME } from './warung';

/**
 * The market's people (v1.14): the seed seller behind the kiosk's counter and the fruit seller
 * behind her table; a few shoppers who stroll between the stalls while the market is open; and
 * the buyers, who walk in from the gapura, wait in line at Bu Sari's stall and walk off when
 * they have bought (or given up). Buyers follow the ways laid out here, clear of the stalls, so
 * they need no walking grid; they wait while the farmer stands in their way.
 */

/** Skin and clothes by the buyer's look (as their faces on the stall's panel are drawn). */
const SKIN = ['#e7b48a', '#c98c5e', '#a8714a', '#f0c49b', '#8d5b3a', '#d9a173'];
const CLOTH = ['#c0392b', '#2e86ab', '#7d5ba6', '#e1a522', '#3c8d5a', '#d35d8d'];
const SARONG = ['#3c2a52', '#5a3a24', '#2f4f3a', '#4a3a2a', '#7a2a2a', '#2a2a3a'];

export function buyerLook(look: number): NpcLook {
  const cloth = CLOTH[(look * 5 + 1) % CLOTH.length]!;
  const hat = look % 3 === 0 ? 'kerudung' : look % 3 === 1 ? 'peci' : 'none';
  return { skin: SKIN[look % SKIN.length]!, shirt: cloth, sarong: SARONG[(look * 2 + 1) % SARONG.length]!, hat, hatColor: hat === 'peci' ? '#2a2420' : cloth };
}

const seedShop = new Frame(FACILITY_SITES['seed-shop'].x, FACILITY_SITES['seed-shop'].z, 0, FACILITY_SITES['seed-shop'].rotY);
const fruit = new Frame(FRUIT_STALL.x, FRUIT_STALL.z, 0, FRUIT_STALL.rotY);

/**
 * The road in from the gapura (buyers come from other villages, along the west road). They
 * appear a little way outside it, about ten seconds' walk from the counter.
 */
export const BUYER_ROAD: readonly Waypoint[] = [
  { x: -41, z: 4.4 },
  { x: -38, z: 4.4 },
  { x: -34.2, z: 6.0 },
  { x: -29.6, z: 6.6 },
];

/** The line at Bu Sari's stall: at the counter first, then back along the road. */
export const BUYER_LINE: readonly Waypoint[] = MARKET.line;
/** Which way each place in the line looks: towards the counter. */
export const BUYER_LINE_FACES: readonly number[] = MARKET.line.map((s) => s.face);

/** The way to the line's place `slot` from the road. */
export function wayIn(slot: number): Waypoint[] {
  return [...BUYER_ROAD, BUYER_LINE[slot]!];
}

/** The way out from the line's place `slot`: onto the road, past the line, out by the gapura. */
export function wayOut(slot: number): Waypoint[] {
  const from = BUYER_LINE[slot]!;
  return [from, { x: from.x + 0.5, z: 6.0 }, { x: -29.6, z: 5.8 }, { x: -34.2, z: 6.0 }, { x: -38, z: 4.4 }, { x: -47, z: 4.4 }];
}

interface Walker {
  body: Player;
  path: Waypoint[];
  next: number;
  /** Faces this way once at the end of the path (world yaw). */
  endFace: number | null;
  done: boolean;
}

/** A shopper's round of the stalls: where to stand, and which way to look there. */
const BROWSE: ReadonlyArray<Waypoint & { face: number; wait: number }> = [
  { ...seedShop.toWorld(-0.7, 2.05), face: seedShop.yaw(Math.PI), wait: 9 },
  { ...fruit.toWorld(1.1, 1.9), face: fruit.yaw(Math.PI), wait: 11 },
  { ...WARUNG_FRAME.toWorld(1.6, 1.9), face: WARUNG_FRAME.yaw(Math.PI), wait: 8 },
  { ...seedShop.toWorld(1.0, 2.0), face: seedShop.yaw(Math.PI), wait: 7 },
  { ...fruit.toWorld(-1.1, 1.9), face: fruit.yaw(Math.PI), wait: 10 },
];

const SHOPPER_LOOKS: readonly NpcLook[] = [
  { skin: '#c08a5c', shirt: '#f2b531', sarong: '#5a3a24', hat: 'kerudung', hatColor: '#3f8a8a' },
  { skin: '#9c6a40', shirt: '#f4f0e6', sarong: '#2f4f3a', hat: 'peci', hatColor: '#1f1a17' },
  { skin: '#d8a578', shirt: '#7a5a8f', sarong: '#8a4a2a', hat: 'caping', hatColor: '#cfa75a' },
];

const SELLERS: ReadonlyArray<{ key: string; look: NpcLook; at: Waypoint; face: number }> = [
  { key: 'seed-seller', look: { skin: '#a5703f', shirt: '#3f7a52', sarong: '#4a3a2a', hat: 'peci', hatColor: '#3a2a1c' }, at: seedShop.toWorld(0, -0.45), face: seedShop.yaw(0) },
  { key: 'fruit-seller', look: { skin: '#c98c5e', shirt: '#e8762f', sarong: '#3c2a52', hat: 'kerudung', hatColor: '#f6ecd3' }, at: fruit.toWorld(0.6, -0.6), face: fruit.yaw(0) },
];

/** A walker's share of the farmer's top walking speed (Player.update moves by fractions of it). */
const PACE = BUYER_PACE / PLAYER.walkSpeed;
/** A walker waits while the farmer stands this close ahead. */
const FARMER_ROOM = 0.75;
/** Further than this from the farmer, the market's people are not drawn (and don't move). */
const SHOWN_WITHIN = 60;

export class MarketCrowd {
  readonly group = new THREE.Group();
  private readonly cache: AssetCache;
  private readonly heightAt: (x: number, z: number) => number;
  private readonly buyers = new Map<number, Walker>();
  private readonly sellers: Player[] = [];
  private readonly shoppers: Array<{ walker: Walker; stop: number; wait: number }> = [];

  constructor(cache: AssetCache, heightAt: (x: number, z: number) => number) {
    this.cache = cache;
    this.heightAt = heightAt;
    this.group.name = 'market-crowd';
    for (const s of SELLERS) {
      const body = new Player(cache, s.look, s.key);
      body.place(s.at.x, s.at.z, s.face, heightAt(s.at.x, s.at.z));
      this.group.add(body.object);
      this.sellers.push(body);
    }
    SHOPPER_LOOKS.forEach((look, i) => {
      const body = new Player(cache, look, `shopper-${i}`);
      const stop = (i * 2) % BROWSE.length;
      const at = BROWSE[stop]!;
      body.place(at.x, at.z, at.face, heightAt(at.x, at.z));
      body.object.visible = false;
      this.group.add(body.object);
      this.shoppers.push({ walker: { body, path: [], next: 0, endFace: at.face, done: true }, stop, wait: 3 + i * 4 });
    });
  }

  /** A buyer sets off along `path` (their look as on the stall's panel). */
  addBuyer(id: number, look: number, path: readonly Waypoint[], endFace: number | null): void {
    const body = new Player(this.cache, buyerLook(look), `buyer-${look % 6}`);
    const start = path[0]!;
    const second = path[1] ?? start;
    body.place(start.x, start.z, Math.atan2(second.x - start.x, second.z - start.z), this.heightAt(start.x, start.z));
    this.group.add(body.object);
    this.buyers.set(id, { body, path: [...path], next: 1, endFace, done: path.length < 2 });
  }

  /** Sends a buyer on along a new way (to a place further up the line, or out). */
  walkBuyer(id: number, path: readonly Waypoint[], endFace: number | null): void {
    const w = this.buyers.get(id);
    if (!w) return;
    w.path = [...path];
    w.next = 1;
    w.endFace = endFace;
    w.done = path.length < 2;
  }

  /** Puts a buyer straight at a place (the tutorial's first buyer, already waiting). */
  placeBuyer(id: number, look: number, at: Waypoint, face: number): void {
    this.addBuyer(id, look, [at], face);
    this.buyers.get(id)!.body.place(at.x, at.z, face, this.heightAt(at.x, at.z));
  }

  /** Whether a buyer has come to the end of their way. */
  arrived(id: number): boolean {
    return this.buyers.get(id)?.done ?? false;
  }

  removeBuyer(id: number): void {
    const w = this.buyers.get(id);
    if (!w) return;
    this.group.remove(w.body.object);
    this.buyers.delete(id);
  }

  /** Where each buyer is (for tests and the camera). */
  buyerPositions(): Array<{ id: number; x: number; z: number; done: boolean }> {
    return [...this.buyers].map(([id, w]) => ({ id, x: w.body.position.x, z: w.body.position.z, done: w.done }));
  }

  /** A buyer carries what they bought off with them. */
  setBuyerCarry(id: number, carrying: boolean): void {
    this.buyers.get(id)?.body.setCarry(carrying ? 'sack' : 'none');
  }

  private walk(w: Walker, dt: number, farmer: Point2): void {
    if (w.done) {
      if (w.endFace !== null) {
        const p = w.body.position;
        w.body.faceTowards(p.x + Math.sin(w.endFace), p.z + Math.cos(w.endFace), dt, 6);
      }
      w.body.idle(dt);
      return;
    }
    const target = w.path[w.next]!;
    const p = w.body.position;
    const dx = target.x - p.x;
    const dz = target.z - p.z;
    const d = Math.hypot(dx, dz);
    // Waits while the farmer is right in the way.
    const fx = farmer.x - p.x;
    const fz = farmer.z - p.z;
    if (Math.hypot(fx, fz) < FARMER_ROOM && fx * dx + fz * dz > 0) {
      w.body.idle(dt);
      return;
    }
    const stepped = stepToward(p, target, BUYER_PACE * dt * 1.6);
    if (d < 0.12 || stepped.arrived) {
      w.next += 1;
      if (w.next >= w.path.length) {
        w.done = true;
        w.body.idle(dt);
        return;
      }
    }
    w.body.update(dt, { x: (dx / Math.max(d, 1e-6)) * PACE, z: (dz / Math.max(d, 1e-6)) * PACE }, false, [], 1000, this.heightAt);
  }

  update(dt: number, farmer: Point2, open: boolean): void {
    const near = Math.hypot(farmer.x - FACILITY_SITES.market.x, farmer.z - FACILITY_SITES.market.z) < SHOWN_WITHIN;
    this.group.visible = near || this.buyers.size > 0;
    if (!this.group.visible) return;
    for (const s of this.sellers) s.idle(dt);
    for (const w of this.buyers.values()) this.walk(w, dt, farmer);
    for (const s of this.shoppers) {
      const w = s.walker;
      // The shoppers are about only while the market is open.
      w.body.object.visible = open;
      if (!open) continue;
      if (w.done) {
        s.wait -= dt;
        if (s.wait <= 0) {
          s.stop = (s.stop + 1 + (this.shoppers.indexOf(s) % 2)) % BROWSE.length;
          const to = BROWSE[s.stop]!;
          const from = { x: w.body.position.x, z: w.body.position.z };
          // Across the square by the road's middle, so nobody cuts through a stall.
          w.path = [from, { x: from.x, z: 6.0 }, { x: to.x, z: 6.0 }, to];
          w.next = 1;
          w.endFace = to.face;
          w.done = false;
          s.wait = to.wait;
        }
      }
      this.walk(w, dt, farmer);
    }
  }
}
