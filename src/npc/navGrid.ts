import type { Collider, Point2 } from '../world/colliders';

/**
 * A walking grid for villagers and workers (v1.6). Cells are marked solid from the world's
 * colliders, grown by the walker's radius, so any path through free cells keeps a body clear
 * of walls, trees and the buildings a player placed. Plots are soft: villagers keep off the
 * crops, workers may cross them. Paths and roads cost a little less, so people use them, and
 * cells right beside a wall cost a little more, so nobody scrapes along it.
 */

export type Walker = 'villager' | 'worker';

export interface NavArea {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  /** Cell size in metres. */
  cell: number;
}

/** The ground's own layer (water, crops, paths), worked out once and shared by every rebuild. */
export interface NavBase {
  solid: Uint8Array;
  flags: Uint8Array;
}

export interface NavMasks {
  /** Ground nobody walks on besides colliders: water, outside the world. */
  solid?: (x: number, z: number) => boolean;
  /** Crops: villagers keep off them, workers may cross. */
  plot?: (x: number, z: number) => boolean;
  /** Paths and roads, preferred when walking. */
  path?: (x: number, z: number) => boolean;
}

const PLOT = 1;
const PATH = 2;
const NEAR = 4;
/** Extra clearance beyond the walker's radius for a cell to count as free. */
const PAD = 0.06;
/** Cells this much further out from a wall cost a little more. */
const NEAR_BAND = 0.45;
/** A search gives up after this many cells (only when there is no way at all). */
const MAX_EXPANSIONS = 40_000;

/** Distance from a point to a collider's surface (0 or less when inside). */
export function colliderDistance(x: number, z: number, c: Collider): number {
  switch (c.kind) {
    case 'circle':
      return Math.hypot(x - c.x, z - c.z) - c.r;
    case 'segment': {
      const vx = c.bx - c.ax;
      const vz = c.bz - c.az;
      const len2 = vx * vx + vz * vz;
      const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - c.ax) * vx + (z - c.az) * vz) / len2)) : 0;
      return Math.hypot(x - (c.ax + vx * t), z - (c.az + vz * t)) - c.r;
    }
    case 'box': {
      const dx = Math.max(c.minX - x, 0, x - c.maxX);
      const dz = Math.max(c.minZ - z, 0, z - c.maxZ);
      return Math.hypot(dx, dz);
    }
  }
}

function bounds(c: Collider): { minX: number; maxX: number; minZ: number; maxZ: number } {
  switch (c.kind) {
    case 'circle':
      return { minX: c.x - c.r, maxX: c.x + c.r, minZ: c.z - c.r, maxZ: c.z + c.r };
    case 'segment':
      return { minX: Math.min(c.ax, c.bx) - c.r, maxX: Math.max(c.ax, c.bx) + c.r, minZ: Math.min(c.az, c.bz) - c.r, maxZ: Math.max(c.az, c.bz) + c.r };
    case 'box':
      return c;
  }
}

export class NavGrid {
  readonly area: NavArea;
  readonly radius: number;
  readonly cols: number;
  readonly rows: number;
  private readonly colliders: readonly Collider[];
  private readonly masks: NavMasks;
  private readonly solid: Uint8Array;
  private readonly flags: Uint8Array;
  // Search scratch, reused between searches (stamps avoid clearing the arrays).
  private readonly g: Float32Array;
  private readonly parent: Int32Array;
  private readonly seen: Uint32Array;
  private readonly closed: Uint32Array;
  private run = 0;
  private heapNodes: Int32Array;
  private heapKeys: Float32Array;
  private heapSize = 0;
  /** How many cells the last search looked at (diagnostics, tests). */
  lastExpansions = 0;

  constructor(area: NavArea, radius: number, colliders: readonly Collider[], masks: NavMasks = {}, base?: NavBase) {
    this.area = area;
    this.radius = radius;
    this.colliders = colliders;
    this.masks = masks;
    this.cols = Math.ceil((area.maxX - area.minX) / area.cell);
    this.rows = Math.ceil((area.maxZ - area.minZ) / area.cell);
    const n = this.cols * this.rows;
    const ground = base ?? NavGrid.ground(area, masks);
    this.solid = ground.solid.slice();
    this.flags = ground.flags.slice();
    this.g = new Float32Array(n);
    this.parent = new Int32Array(n);
    this.seen = new Uint32Array(n);
    this.closed = new Uint32Array(n);
    this.heapNodes = new Int32Array(1024);
    this.heapKeys = new Float32Array(1024);
    for (const c of colliders) this.mark(c);
  }

  /** The ground layer of an area: what the masks say about each cell's centre. */
  static ground(area: NavArea, masks: NavMasks): NavBase {
    const cols = Math.ceil((area.maxX - area.minX) / area.cell);
    const rows = Math.ceil((area.maxZ - area.minZ) / area.cell);
    const solid = new Uint8Array(cols * rows);
    const flags = new Uint8Array(cols * rows);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const x = area.minX + (c + 0.5) * area.cell;
        const z = area.minZ + (r + 0.5) * area.cell;
        if (masks.solid?.(x, z)) solid[i] = 1;
        if (masks.plot?.(x, z)) flags[i]! |= PLOT;
        if (masks.path?.(x, z)) flags[i]! |= PATH;
      }
    }
    return { solid, flags };
  }

  private cx(c: number): number {
    return this.area.minX + (c + 0.5) * this.area.cell;
  }

  private cz(r: number): number {
    return this.area.minZ + (r + 0.5) * this.area.cell;
  }

  private col(x: number): number {
    return Math.floor((x - this.area.minX) / this.area.cell);
  }

  private row(z: number): number {
    return Math.floor((z - this.area.minZ) / this.area.cell);
  }

  private mark(c: Collider): void {
    const b = bounds(c);
    const grow = this.radius + NEAR_BAND;
    const c0 = Math.max(0, this.col(b.minX - grow));
    const c1 = Math.min(this.cols - 1, this.col(b.maxX + grow));
    const r0 = Math.max(0, this.row(b.minZ - grow));
    const r1 = Math.min(this.rows - 1, this.row(b.maxZ + grow));
    for (let r = r0; r <= r1; r++) {
      for (let col = c0; col <= c1; col++) {
        const d = colliderDistance(this.cx(col), this.cz(r), c);
        const i = r * this.cols + col;
        if (d < this.radius + PAD) this.solid[i] = 1;
        else if (d < this.radius + NEAR_BAND) this.flags[i]! |= NEAR;
      }
    }
  }

  private index(x: number, z: number): number {
    const c = this.col(x);
    const r = this.row(z);
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return -1;
    return r * this.cols + c;
  }

  private passable(i: number, who: Walker): boolean {
    if (i < 0 || this.solid[i]) return false;
    return who === 'worker' || (this.flags[i]! & PLOT) === 0;
  }

  /** Whether a body of the grid's radius can stand at a point. */
  isFree(x: number, z: number, who: Walker = 'villager'): boolean {
    return this.passable(this.index(x, z), who);
  }

  /**
   * Whether a body can stand exactly here, measured against the colliders themselves rather
   * than the grid's cells: for snug spots such as behind a counter or in front of a bench,
   * which a path reaches with a short last step from the nearest free cell.
   */
  standable(p: Point2, who: Walker = 'villager'): boolean {
    if (this.index(p.x, p.z) < 0 || this.masks.solid?.(p.x, p.z)) return false;
    if (who === 'villager' && this.masks.plot?.(p.x, p.z)) return false;
    return this.colliders.every((c) => colliderDistance(p.x, p.z, c) >= this.radius + 0.015);
  }

  /** Whether a straight walk from a to b stays on passable cells. */
  lineClear(a: Point2, b: Point2, who: Walker): boolean {
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    const steps = Math.max(1, Math.ceil(d / (this.area.cell * 0.35)));
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      if (!this.passable(this.index(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t), who)) return false;
    }
    return true;
  }

  /** The nearest passable cell centre to a point, searching outwards up to `maxDistance`. */
  nearestFree(p: Point2, who: Walker, maxDistance = 3): Point2 | null {
    const i = this.index(p.x, p.z);
    if (this.passable(i, who)) return p;
    const c0 = this.col(p.x);
    const r0 = this.row(p.z);
    const reach = Math.ceil(maxDistance / this.area.cell);
    let best: Point2 | null = null;
    let bestD = Infinity;
    for (let ring = 1; ring <= reach; ring++) {
      for (let dr = -ring; dr <= ring; dr++) {
        for (let dc = -ring; dc <= ring; dc++) {
          if (Math.max(Math.abs(dr), Math.abs(dc)) !== ring) continue;
          const c = c0 + dc;
          const r = r0 + dr;
          if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) continue;
          if (!this.passable(r * this.cols + c, who)) continue;
          const q = { x: this.cx(c), z: this.cz(r) };
          const d = Math.hypot(q.x - p.x, q.z - p.z);
          if (d < bestD) {
            bestD = d;
            best = q;
          }
        }
      }
      // A closer cell can't be found on a ring further out than the best distance allows.
      if (best && bestD <= ring * this.area.cell) break;
    }
    return best;
  }

  private push(node: number, key: number): void {
    if (this.heapSize === this.heapNodes.length) {
      const nodes = new Int32Array(this.heapNodes.length * 2);
      nodes.set(this.heapNodes);
      const keys = new Float32Array(this.heapKeys.length * 2);
      keys.set(this.heapKeys);
      this.heapNodes = nodes;
      this.heapKeys = keys;
    }
    let i = this.heapSize++;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.heapKeys[p]! <= key) break;
      this.heapNodes[i] = this.heapNodes[p]!;
      this.heapKeys[i] = this.heapKeys[p]!;
      i = p;
    }
    this.heapNodes[i] = node;
    this.heapKeys[i] = key;
  }

  private pop(): number {
    const top = this.heapNodes[0]!;
    const lastNode = this.heapNodes[--this.heapSize]!;
    const lastKey = this.heapKeys[this.heapSize]!;
    let i = 0;
    for (;;) {
      const l = i * 2 + 1;
      if (l >= this.heapSize) break;
      const r = l + 1;
      const c = r < this.heapSize && this.heapKeys[r]! < this.heapKeys[l]! ? r : l;
      if (this.heapKeys[c]! >= lastKey) break;
      this.heapNodes[i] = this.heapNodes[c]!;
      this.heapKeys[i] = this.heapKeys[c]!;
      i = c;
    }
    this.heapNodes[i] = lastNode;
    this.heapKeys[i] = lastKey;
    return top;
  }

  private cost(i: number, who: Walker): number {
    const f = this.flags[i]!;
    let k = f & PATH ? 0.75 : 1;
    if (f & NEAR) k += 0.5;
    if (who === 'worker' && f & PLOT) k += 1.2;
    return k;
  }

  /**
   * A walkable way from `from` to `to`: corner points to walk through in turn, ending at `to`
   * (or the nearest free spot to it). Null when there is no way at all.
   */
  findPath(from: Point2, to: Point2, who: Walker = 'villager'): Point2[] | null {
    const start = this.nearestFree(from, who, 2.5);
    const goal = this.nearestFree(to, who, 3);
    if (!start || !goal) return null;
    const s = this.index(start.x, start.z);
    const t = this.index(goal.x, goal.z);
    // A snug spot whose cell counts as solid is reached with a short last step.
    const exact = goal === to || this.standable(to, who);
    const end = exact ? to : goal;
    if (this.lineClear(from, end, who)) return [end];
    if (s === t) return end === goal ? [end] : [goal, end];

    const run = ++this.run;
    this.heapSize = 0;
    const tc = t % this.cols;
    const tr = (t - tc) / this.cols;
    const h = (i: number): number => {
      const c = i % this.cols;
      const r = (i - c) / this.cols;
      const dx = Math.abs(c - tc);
      const dz = Math.abs(r - tr);
      return (Math.max(dx, dz) + (Math.SQRT2 - 1) * Math.min(dx, dz)) * 0.75;
    };
    this.g[s] = 0;
    this.seen[s] = run;
    this.parent[s] = -1;
    this.push(s, h(s));
    let found = false;
    let expansions = 0;
    while (this.heapSize > 0) {
      const cur = this.pop();
      if (this.closed[cur] === run) continue;
      this.closed[cur] = run;
      if (cur === t) {
        found = true;
        break;
      }
      if (++expansions > MAX_EXPANSIONS) break;
      const c = cur % this.cols;
      const r = (cur - c) / this.cols;
      for (let dr = -1; dr <= 1; dr++) {
        for (let dc = -1; dc <= 1; dc++) {
          if (dr === 0 && dc === 0) continue;
          const nc = c + dc;
          const nr = r + dr;
          if (nc < 0 || nr < 0 || nc >= this.cols || nr >= this.rows) continue;
          const ni = nr * this.cols + nc;
          if (!this.passable(ni, who) || this.closed[ni] === run) continue;
          // No cutting corners past a solid cell.
          if (dr !== 0 && dc !== 0 && (!this.passable(r * this.cols + nc, who) || !this.passable(nr * this.cols + c, who))) continue;
          const step = (dr !== 0 && dc !== 0 ? Math.SQRT2 : 1) * this.cost(ni, who);
          const ng = this.g[cur]! + step;
          if (this.seen[ni] === run && ng >= this.g[ni]!) continue;
          this.seen[ni] = run;
          this.g[ni] = ng;
          this.parent[ni] = cur;
          this.push(ni, ng + h(ni));
        }
      }
    }
    this.lastExpansions = expansions;
    if (!found) return null;

    const cells: Point2[] = [];
    for (let i = t; i !== -1 && i !== s; i = this.parent[i]!) {
      const c = i % this.cols;
      cells.push({ x: this.cx(c), z: this.cz((i - c) / this.cols) });
    }
    cells.reverse();
    cells[cells.length - 1] = goal;
    if (end !== goal) cells.push(end);
    // Pull the string: walk straight to the furthest corner still in plain sight. From a snug
    // spot (a solid cell), first step out to the nearest free cell.
    const out: Point2[] = [];
    let anchor = from;
    if (!this.passable(this.index(from.x, from.z), who)) {
      out.push(start);
      anchor = start;
    }
    let k = 0;
    while (k < cells.length) {
      let far = k;
      while (far + 1 < cells.length && this.lineClear(anchor, cells[far + 1]!, who)) far++;
      out.push(cells[far]!);
      anchor = cells[far]!;
      k = far + 1;
    }
    return out;
  }
}
