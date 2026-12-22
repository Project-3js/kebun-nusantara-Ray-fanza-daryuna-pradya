import { getNpc } from '../config/npcs';
import type { Point2 } from '../world/colliders';
import { FACILITY_SITES, facilityFront } from '../world/layout';
import { Frame } from '../world/walkIn';
import { WARUNG_BENCH_TOP, WARUNG_COOK, WARUNG_FRAME, WARUNG_SEAT_Z, WARUNG_SEATS_X } from '../world/warung';
import { FRUIT_STALL } from '../world/marketSquare';

/**
 * Where villagers go about their day (v1.6): behind the market counter, at Mbok Ijah's warung,
 * in front of the mill, round the farm. Every spot is checked by tests to be free to stand on
 * and reachable on foot.
 */

export interface Spot {
  x: number;
  z: number;
  /** The way to face there (world yaw: 0 faces +z). */
  face: number;
}

/** A seat: where the body sits (and how high), and the free spot in front to stand up to. */
export interface Seat {
  id: string;
  /** The free spot in front of the seat, where the sitter stands before and after. */
  stand: Spot;
  /** Where the hips go, on the seat. */
  x: number;
  z: number;
  /** Seat height above the ground. */
  height: number;
  face: number;
}

function at(frame: Frame, lx: number, lz: number, localYaw: number): Spot {
  return { ...frame.toWorld(lx, lz), face: frame.yaw(localYaw) };
}

/** The way from one point towards another (world yaw). */
export function faceTowards(from: Point2, to: Point2): number {
  return Math.atan2(to.x - from.x, to.z - from.z);
}

const market = new Frame(FACILITY_SITES.market.x, FACILITY_SITES.market.z, 0, FACILITY_SITES.market.rotY);
const mill = new Frame(FACILITY_SITES['corn-mill'].x, FACILITY_SITES['corn-mill'].z, 0, FACILITY_SITES['corn-mill'].rotY);

export const MARKET = {
  /**
   * Bu Sari beside the end of her counter, turned to her customers: out from under the awning,
   * where the farmer's camera (looking down) can see her and the farmer can walk up to her.
   * v1.14: at the east end, where her customers stand, away from the buyers' line.
   */
  vendor: at(market, -1.98, 0.35, 0.86),
  /**
   * Behind the counter under the awning, where she keeps the stall when it rains. v1.14: at its
   * east end, clear of the middle, where the farmer stands to serve.
   */
  underAwning: at(market, -1.1, -0.68, 0.3),
  /**
   * Room behind the counter, under the awning, to wait out a shower. v1.14: none; that is where
   * the farmer serves now, so villagers shelter on the warung's bench (or under a banana leaf).
   */
  behind: [] as Spot[],
  /**
   * In front of the counter, buying: v1.14, at its east end, clear of the line of buyers the
   * farmer serves (which runs back west along the road, towards the gapura they come from).
   */
  customers: [at(market, -0.95, 1.5, Math.PI), at(market, -1.9, 1.4, Math.PI)],
  /** v1.14: behind the counter, under the awning's back edge: where the farmer serves. */
  seller: at(market, 0, -1.55, 0),
  /** v1.14: the buyers' line: at the counter, then two places back along the road. */
  line: [at(market, 0, 1.45, Math.PI), at(market, 1.35, 2.0, Math.PI + 1.18), at(market, 2.7, 2.45, Math.PI + 1.2)],
  /** Beside Bu Sari, where Pak Budi hands over a sack of flour. */
  delivery: at(market, -2.0, -0.55, -(Math.PI / 2 + 0.6)),
} as const;

export const WARUNG = {
  cook: at(WARUNG_FRAME, WARUNG_COOK.x, WARUNG_COOK.z, 0),
  seats: WARUNG_SEATS_X.map((sx, i): Seat => {
    const hips = WARUNG_FRAME.toWorld(sx, WARUNG_SEAT_Z + 0.02);
    return { id: `warung-${i}`, stand: at(WARUNG_FRAME, sx, 1.3, Math.PI), x: hips.x, z: hips.z, height: WARUNG_BENCH_TOP, face: WARUNG_FRAME.yaw(Math.PI) };
  }),
  /** Beside the table, chatting with Mbok Ijah. */
  side: at(WARUNG_FRAME, -1.12, -0.3, Math.PI / 2 + 0.35),
} as const;

export const MILL = {
  /** In front of the mill, to the side of its steps: where Pak Budi ties and lifts sacks. */
  yard: at(mill, 1.75, 2.08, Math.PI + 0.4),
} as const;

/**
 * Pak Darto's place in the afternoon, by the farmhouse: a step out from where he always stood,
 * which was against the house's wall.
 */
export const DARTO_POST: Spot = { x: getNpc('pak-darto')!.home.x + 0.6, z: getNpc('pak-darto')!.home.z + 0.3, face: getNpc('pak-darto')!.home.facing };

/** Where the village head looks over the farm on his rounds. */
export const INSPECTION: readonly Spot[] = [
  { x: -3.0, z: -2.2, face: 0 }, // the field, through its gate
  { x: 9.4, z: 4.0, face: -Math.PI / 2 }, // the field from the east
  { x: 2.0, z: 11.6, face: 0 }, // the orchard's trees
  { x: 10.4, z: 12.4, face: Math.PI / 2 }, // the rice paddies
  { x: 15.8, z: 19.0, face: Math.PI / 2 }, // the embung
  { x: 8.0, z: -1.4, face: faceTowards({ x: 8.0, z: -1.4 }, FACILITY_SITES['sambal-kitchen']) }, // the mill and the sambal kitchen
  { x: -7.6, z: 3.2, face: -Math.PI / 2 }, // the barn
];

/** Kang Asep's grazing grounds in the east meadow. */
export const GRAZING: readonly Spot[] = [
  { x: 13, z: -12, face: 0.6 },
  { x: 19, z: -7, face: 2.2 },
  { x: 22, z: 1, face: -1.0 },
  { x: 17, z: 5.5, face: 3.0 },
  { x: 25, z: -4, face: 1.4 },
  { x: 14, z: -18, face: -2.4 },
];

/** Bu Ratna sweeps the yard in front of the barn and the market, up and down this line. */
export const SWEEP_LINE: readonly [Point2, Point2] = [
  { x: -8.0, z: 4.3 },
  { x: -8.0, z: 7.9 },
];

/** Bu Ratna's morning walk. */
export const STROLL: readonly Spot[] = [
  { x: -14, z: -2.2, face: 0 },
  { x: -4.2, z: -5.8, face: 1.2 },
  { x: -21, z: -1, face: -2 },
  { x: -20, z: -4, face: 0 },
];

/**
 * Under the fruit seller's big umbrella, in front of her table (v1.14), out of the rain.
 */
const fruitStall = new Frame(FRUIT_STALL.x, FRUIT_STALL.z, 0, FRUIT_STALL.rotY);
export const UMBRELLA: readonly Spot[] = [at(fruitStall, -0.55, 1.15, Math.PI), at(fruitStall, 0.55, 1.15, Math.PI)];

/**
 * Under cover from the rain: on the warung's bench, and (v1.14) under the fruit seller's
 * umbrella; no longer behind the market counter, where the farmer serves.
 */
export const SHELTERS: readonly { spot: Spot; seat?: Seat }[] = [
  ...MARKET.behind.map((spot) => ({ spot })),
  ...UMBRELLA.map((spot) => ({ spot })),
  ...WARUNG.seats.map((seat) => ({ spot: seat.stand, seat })),
];

/** The worker hut's front, where workers come and go. */
export const HUT_FRONT = facilityFront(FACILITY_SITES['worker-hut'], 1.0);
