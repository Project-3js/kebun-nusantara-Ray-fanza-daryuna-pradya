import { smoothstep } from '../core/math';

/**
 * The village (v1.13): the bare, swept earth of the kampung around the farm, the roads that
 * join its buildings and leave it through a gapura on each side, its street lamps and the
 * white boundary stones round its edge. Outside the edge the grass begins.
 *
 * All of this is scenery: the roads are drawn on the ground and no one has to keep to them, so
 * villagers walk the ways they always did. Lamps, gapura and stones stand where nothing was
 * built in a saved farm (villageView.ts leaves out any a saved building stands on).
 */

/**
 * The village's ground: an oval round the farm, wider east–west than north–south, so the meadow
 * (its weed patches), the woodlot, the old shrine and the far kali stay out in the grass. v1.14:
 * further west, for the market square by the west gapura.
 */
export const VILLAGE = { x: -3, z: 4, rx: 33, rz: 22 } as const;

/** How far out the edge lies in a direction (radians, from the middle), as a share of the oval. */
export function villageEdge(angle: number): number {
  return 1 + 0.035 * Math.sin(angle * 5 + 0.7) + 0.022 * Math.sin(angle * 11 + 2.1);
}

/** How far out a point lies: 0 in the middle, 1 on the plain oval (before the edge's wobble). */
export function villageReach(x: number, z: number): { r: number; angle: number } {
  const dx = (x - VILLAGE.x) / VILLAGE.rx;
  const dz = (z - VILLAGE.z) / VILLAGE.rz;
  return { r: Math.hypot(dx, dz), angle: Math.atan2(dz, dx) };
}

/** How much a point is village ground: 1 well inside, 0 out in the grass, a short blend between. */
export function villageGround(x: number, z: number): number {
  const { r, angle } = villageReach(x, z);
  const edge = villageEdge(angle);
  return 1 - smoothstep(edge - 0.075, edge + 0.02, r);
}

/** The point on the village's edge in a direction (radians, as villageReach measures it). */
export function villageEdgePoint(angle: number, inset = 0): { x: number; z: number } {
  const e = villageEdge(angle) - inset;
  return { x: VILLAGE.x + Math.cos(angle) * VILLAGE.rx * e, z: VILLAGE.z + Math.sin(angle) * VILLAGE.rz * e };
}

export type RoadPoint = readonly [number, number];

export interface VillageRoad {
  id: string;
  /** Full width of the road surface (metres). */
  width: number;
  points: readonly RoadPoint[];
  /** Metres at the far end over which the road fades into the dirt of a region's pass. */
  fadeOut?: number;
}

/**
 * The roads, each a line of points. The house path is the one the farm always had (layout's
 * PATH_POINTS); the others are new in v1.13. The three main roads leave through the gapura and
 * run on to the passes, where the regions' own dirt roads take over.
 */
export const VILLAGE_ROADS: readonly VillageRoad[] = [
  {
    id: 'house-path',
    width: 1.7,
    points: [
      [-12.8, -5.3],
      [-9.5, -4.5],
      [-5.5, -3.2],
      [-1.9, -1.3],
      [-1.9, -0.2],
    ],
  },
  {
    // Past the mill and the sambal kitchen, then east to the fruit orchard's pass.
    id: 'east-road',
    width: 2.4,
    points: [
      [-5.6, -3.4],
      [-1.0, -4.3],
      [3.4, -4.4],
      [7.4, -3.6],
      [9.6, -2.0],
      [13.6, 0.9],
      [19.5, 3.4],
      [27.0, 4.2],
      [36.0, 4.2],
      [50.0, 4.4],
    ],
    fadeOut: 6,
  },
  {
    // North past the meadow's weed patches to the highland pass.
    id: 'north-road',
    width: 2.2,
    points: [
      [1.2, -4.4],
      [1.6, -13.0],
      [2.7, -18.5],
      [3.0, -25.0],
      [0.8, -31.0],
      [0.0, -36.0],
      [0.0, -50.0],
    ],
    fadeOut: 6,
  },
  {
    // In front of the order board, the barn and the market.
    id: 'market-lane',
    width: 2.0,
    points: [
      [-6.4, -3.5],
      [-6.2, 0.5],
      [-6.3, 6.3],
      [-6.5, 11.6],
    ],
  },
  {
    // Past the barn and the workers' hut, through the market square (v1.14) and out by the
    // gapura to the spice garden.
    id: 'west-road',
    width: 2.4,
    points: [
      [-6.3, 6.3],
      [-13.0, 6.4],
      [-20.5, 6.1],
      [-34.2, 6.0],
      [-38.0, 4.4],
      [-50.0, 4.4],
    ],
    fadeOut: 6,
  },
  {
    // South of the field, along the fruit trees, to the paddies; v1.14: from the worker hut.
    id: 'south-lane',
    width: 1.8,
    points: [
      [-11.2, 11.6],
      [-6.5, 11.6],
      [2.0, 11.7],
      [10.2, 11.6],
    ],
  },
  {
    // From the east road down past the paddies to the embung's fishing spot.
    id: 'sawah-lane',
    width: 1.8,
    points: [
      [13.6, 0.9],
      [10.3, 4.6],
      [10.2, 11.6],
      [10.4, 16.2],
      [14.6, 18.4],
      [16.8, 21.0],
    ],
  },
];

/** The nearest point on a road's centre line: how far, and how far along the road (metres). */
export function nearestOnRoad(road: VillageRoad, x: number, z: number): { d: number; along: number; length: number } {
  let best = Infinity;
  let bestAlong = 0;
  let run = 0;
  for (let i = 0; i < road.points.length - 1; i++) {
    const [ax, az] = road.points[i]!;
    const [bx, bz] = road.points[i + 1]!;
    const vx = bx - ax;
    const vz = bz - az;
    const len = Math.hypot(vx, vz);
    const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / (len * len)));
    const d = Math.hypot(x - (ax + vx * t), z - (az + vz * t));
    if (d < best) {
      best = d;
      bestAlong = run + len * t;
    }
    run += len;
  }
  return { d: best, along: bestAlong, length: run };
}

/** How far a point is from the edge of the nearest road (negative on the road). */
export function distanceToRoadEdge(x: number, z: number): number {
  let best = Infinity;
  for (const r of VILLAGE_ROADS) best = Math.min(best, nearestOnRoad(r, x, z).d - r.width / 2);
  return best;
}

export interface StreetLamp {
  id: string;
  x: number;
  z: number;
  /** Which way the lamp's arm reaches out (radians about y, 0 = +z), over the road. */
  facing: number;
}

/** Street lamps along the roads, at the junctions and by the places the farmer works at night. */
export const STREET_LAMPS: readonly StreetLamp[] = [
  { id: 'house-path', x: -10.7, z: -3.3, facing: Math.PI },
  { id: 'well-corner', x: -5.0, z: -6.0, facing: 0.3 },
  { id: 'north-junction', x: -0.5, z: -6.0, facing: Math.PI / 2 },
  { id: 'mill', x: 7.2, z: -5.5, facing: 0 },
  { id: 'east-road', x: 17.3, z: 0.6, facing: 0.4 },
  { id: 'meadow', x: -0.3, z: -14.0, facing: Math.PI / 2 },
  { id: 'order-board', x: -7.8, z: 1.4, facing: Math.PI / 2 },
  { id: 'west-road', x: -14.0, z: 4.6, facing: 0 },
  // v1.14: the market square, on its north side (the stalls across the road keep the south side
  // clear for the buyers' line, the warung's customers and the villagers walking by).
  { id: 'market-north', x: -27.6, z: 3.4, facing: 0 },
  { id: 'market-arch', x: -21.6, z: 3.3, facing: 0 },
  { id: 'orchard', x: 2.0, z: 10.0, facing: 0 },
  { id: 'sawah', x: 11.8, z: 5.6, facing: -Math.PI / 2 },
  { id: 'embung', x: 12.6, z: 18.6, facing: Math.PI * 0.8 },
];

export interface Gapura {
  id: 'west' | 'east' | 'north';
  /** On the road's centre line. */
  x: number;
  z: number;
  /** The road's direction through it (radians about y, 0 = +z). */
  rotY: number;
}

/** Half the distance between a gapura's pillars (centre to centre). */
export const GAPURA_HALF_SPAN = 1.95;
/** Each pillar's half width. */
export const GAPURA_PILLAR = 0.3;

/** Where each main road leaves the village, a gapura over it. */
export const GAPURAS: readonly Gapura[] = [
  { id: 'west', x: -33.6, z: 6.0, rotY: Math.atan2(-34.2 - -20.5, 6.0 - 6.1) },
  { id: 'east', x: 28.0, z: 4.2, rotY: Math.PI / 2 },
  { id: 'north', x: 2.5, z: -17.4, rotY: Math.atan2(2.7 - 1.6, -18.5 - -13.0) },
];

/** The two pillars of a gapura, in the world. */
export function gapuraPillars(g: Gapura): Array<{ x: number; z: number }> {
  // Across the road: perpendicular to its direction (sin, cos).
  const ax = Math.cos(g.rotY);
  const az = -Math.sin(g.rotY);
  return [-1, 1].map((s) => ({ x: g.x + ax * GAPURA_HALF_SPAN * s, z: g.z + az * GAPURA_HALF_SPAN * s }));
}
