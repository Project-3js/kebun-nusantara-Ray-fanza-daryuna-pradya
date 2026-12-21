import type { RegionId } from '../config/crops';
import { DISCOVERIES, FORAGE_SPOTS } from '../config/exploration';
import { SAWAH_CENTRE, plotLayout } from '../config/gameConfig';
import { NPCS } from '../config/npcs';
import { getStructure, STRUCTURES, type StructureDefinition } from '../config/structures';
import { REGION_AREAS, distanceToSegment, regionAt } from '../config/worldMap';
import { createContainer } from '../inventory/inventory';
import { applyToState, ledgerOf, type EconomyResult } from '../economy/ledgerState';
import { planTake, type LedgerOp } from '../inventory/ledger';
import { getItem } from '../config/items';
import type { GameState, PlacedStructure } from '../game/state';
import { playerLevel } from '../progression/progression';
import { COMPOST_BIN_POS, FACILITY_SITES, FENCE, HOUSE, MARKET_SQUARE, POND, SAWAH, SEED_CRATE_POS, WELL } from '../world/layout';
import { naturalHeight, terrainHeight } from '../world/terrain';
import { kaliKeepOut } from '../world/kali';
import { REGION_DAYS, regionWays } from '../npc/regionDay';
import { constrainToWorld } from '../world/walkable';
import { t } from '../i18n/i18n';

/**
 * Placement rules for buildings, decorations, paths and fences. Everything is on a 1 m
 * grid. A placement is valid only if every part of the footprint is on open, fairly flat,
 * walkable ground in an unlocked region and touches nothing else.
 */

export type Rotation = 0 | 1 | 2 | 3;

export interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export function footprint(def: StructureDefinition, gx: number, gz: number, rot: Rotation): Rect {
  const quarter = rot % 2 === 1;
  const w = quarter ? def.d : def.w;
  const d = quarter ? def.w : def.d;
  return { minX: gx, maxX: gx + w, minZ: gz, maxZ: gz + d };
}

export function centreOf(r: Rect): { x: number; z: number } {
  return { x: (r.minX + r.maxX) / 2, z: (r.minZ + r.maxZ) / 2 };
}

function overlaps(a: Rect, b: Rect): boolean {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

function rectNearPoint(r: Rect, x: number, z: number, radius: number): boolean {
  const cx = Math.max(r.minX, Math.min(x, r.maxX));
  const cz = Math.max(r.minZ, Math.min(z, r.maxZ));
  return Math.hypot(x - cx, z - cz) < radius;
}

/** Fixed things in the world that nothing may be built on. */
function fixedBlockers(): { rects: Rect[]; circles: Array<{ x: number; z: number; r: number }> } {
  const rects: Rect[] = [
    { minX: FENCE.minX - 0.6, maxX: FENCE.maxX + 0.6, minZ: FENCE.minZ - 0.6, maxZ: FENCE.maxZ + 0.6 },
    { minX: HOUSE.x - HOUSE.width / 2 - 0.8, maxX: HOUSE.x + HOUSE.width / 2 + 0.8, minZ: HOUSE.z - HOUSE.depth / 2 - 0.8, maxZ: HOUSE.z + HOUSE.depth / 2 + 3 },
    // v1.4: the paddy terraces and the strip north of them (the bamboo pipe until v1.7, the
    // tali kaleng's post since). Like the embung below, they
    // stay inside the ground the old pond kept free, so no building placed before v1.4 is in
    // the way (saved buildings are checked again when a farm loads).
    { minX: SAWAH.minX, maxX: SAWAH.maxX, minZ: SAWAH.minZ, maxZ: SAWAH.maxZ },
    { minX: SAWAH_CENTRE.x - 0.5, maxX: SAWAH_CENTRE.x + 0.5, minZ: SAWAH.minZ - 2.1, maxZ: SAWAH.minZ },
    // v1.14: the market square, stalls, square and all (schema 15 moves out what stood there).
    { ...MARKET_SQUARE },
  ];
  for (const s of Object.values(FACILITY_SITES)) {
    const r = Math.max(s.width, s.depth) / 2 + 1.2;
    rects.push({ minX: s.x - r, maxX: s.x + r, minZ: s.z - r, maxZ: s.z + r });
  }
  const circles: Array<{ x: number; z: number; r: number }> = [
    { x: WELL.x, z: WELL.z, r: 2 },
    { x: SEED_CRATE_POS.x, z: SEED_CRATE_POS.z, r: 1.6 },
    { x: COMPOST_BIN_POS.x, z: COMPOST_BIN_POS.z, r: 1.6 },
    { x: POND.x, z: POND.z, r: POND.radius + 0.5 },
    ...plotLayout().map((p) => ({ x: p.x, z: p.z, r: 2 })),
    ...NPCS.map((n) => ({ x: n.home.x, z: n.home.z, r: 1.5 })),
    ...DISCOVERIES.map((d) => ({ x: d.x, z: d.z, r: 2.5 })),
    ...FORAGE_SPOTS.map((f) => ({ x: f.x, z: f.z, r: 1.8 })),
  ];
  // v1.9: the kali, its banks and the ways onto its crossings.
  const kali = kaliKeepOut(naturalHeight);
  for (const c of kali.band) circles.push({ x: c.x, z: c.z, r: c.bank + 1.0 });
  for (const a of kali.approach) circles.push({ x: a.x, z: a.z, r: 1.6 });
  // v1.9: the region villagers' ways between home, field and workshop stay open.
  for (const id of Object.keys(REGION_DAYS)) {
    for (const w of regionWays(id)) {
      const len = Math.hypot(w.bx - w.ax, w.bz - w.az);
      const n = Math.max(1, Math.ceil(len / 0.7));
      for (let i = 0; i <= n; i++) circles.push({ x: w.ax + ((w.bx - w.ax) * i) / n, z: w.az + ((w.bz - w.az) * i) / n, r: 1.1 });
    }
  }
  return { rects, circles };
}

const FIXED = fixedBlockers();

/**
 * Whether nothing may be built at a point (within `margin` of the edge of a blocked area, or
 * deeper). Fixed scenery added later (v1.7: the pump, the saung, the scarecrow) is drawn only
 * where this holds, so no building placed earlier can stand in its way.
 */
export function noBuildAt(x: number, z: number, margin = 0): boolean {
  for (const r of FIXED.rects) if (x > r.minX + margin && x < r.maxX - margin && z > r.minZ + margin && z < r.maxZ - margin) return true;
  for (const c of FIXED.circles) if (Math.hypot(x - c.x, z - c.z) < c.r - margin) return true;
  return false;
}

export type PlacementCheck = { ok: true } | { ok: false; reason: string };

export interface PlacementOptions {
  /** A structure being moved does not block itself. */
  ignoreId?: string;
  /** Extra round obstacles known only at runtime, such as trees. */
  extraCircles?: ReadonlyArray<{ x: number; z: number; r: number }>;
}

export function validatePlacement(state: GameState, kind: string, gx: number, gz: number, rot: Rotation, options: PlacementOptions = {}): PlacementCheck {
  const def = getStructure(kind);
  if (!def) return { ok: false, reason: t('Unknown building.') };
  if (!Number.isInteger(gx) || !Number.isInteger(gz) || ![0, 1, 2, 3].includes(rot)) return { ok: false, reason: t('Not on the grid.') };
  const rect = footprint(def, gx, gz, rot);
  const centre = centreOf(rect);
  const region = regionAt(centre.x, centre.z);
  if (!state.regions.includes(region)) return { ok: false, reason: t('That region isn’t open yet.') };

  const corners = [
    { x: rect.minX, z: rect.minZ },
    { x: rect.maxX, z: rect.minZ },
    { x: rect.minX, z: rect.maxZ },
    { x: rect.maxX, z: rect.maxZ },
    centre,
  ];
  for (const c of corners) {
    const p = constrainToWorld(c);
    if (Math.abs(p.x - c.x) > 1e-6 || Math.abs(p.z - c.z) > 1e-6) return { ok: false, reason: t('Too close to the edge of the farm.') };
  }
  for (const r of REGION_AREAS) {
    if (r.corridor) {
      const d = Math.min(...corners.map((c) => distanceToSegment(c.x, c.z, r.corridor!).d));
      const inCorridor = d < r.corridor.halfWidth + 1.2 && Math.hypot(centre.x - r.cx, centre.z - r.cz) > r.radius - 2;
      if (inCorridor) return { ok: false, reason: t('That would block the road.') };
    }
  }

  const heights = corners.map((c) => terrainHeight(c.x, c.z));
  if (Math.max(...heights) - Math.min(...heights) > 0.8) return { ok: false, reason: t('The ground is too steep here.') };

  for (const b of FIXED.rects) if (overlaps(rect, b)) return { ok: false, reason: t('Something is already there.') };
  for (const c of [...FIXED.circles, ...(options.extraCircles ?? [])]) if (rectNearPoint(rect, c.x, c.z, c.r)) return { ok: false, reason: t('Something is already there.') };

  for (const s of state.structures) {
    if (s.id === options.ignoreId) continue;
    const other = getStructure(s.kind);
    if (other && overlaps(rect, footprint(other, s.gx, s.gz, s.rot))) return { ok: false, reason: t("It overlaps the {name}.", { name: t(other.name).toLowerCase() }) };
  }
  return { ok: true };
}

export function structureRegion(s: PlacedStructure): RegionId {
  const def = getStructure(s.kind)!;
  const c = centreOf(footprint(def, s.gx, s.gz, s.rot));
  return regionAt(c.x, c.z);
}

/** What the build menu offers at the player’s level. */
export function buildableStructures(state: GameState): StructureDefinition[] {
  const level = playerLevel(state);
  return STRUCTURES.filter((s) => s.unlockLevel <= level);
}

function newHouse(def: StructureDefinition) {
  const level = def.levels![0]!;
  return { level: 1, animals: [] as Array<{ fedAt: number | null }>, storage: createContainer(6, [], level.storageItems) };
}

/** Places a structure, using a stored one if available, otherwise paying for it. */
export function placeStructure(state: GameState, kind: string, gx: number, gz: number, rot: Rotation, options: PlacementOptions = {}): EconomyResult {
  const def = getStructure(kind);
  if (!def) return { ok: false, message: t('Unknown building.') };
  if (def.unlockLevel > playerLevel(state)) return { ok: false, message: t("Unlocks at level {unlockLevel}.", { unlockLevel: def.unlockLevel }) };
  const check = validatePlacement(state, kind, gx, gz, rot, options);
  if (!check.ok) return { ok: false, message: check.reason };
  const stored = state.storedStructures[kind] ?? 0;
  let next = state;
  if (stored > 0) {
    const rest = { ...state.storedStructures, [kind]: stored - 1 };
    if (rest[kind] === 0) delete rest[kind];
    next = { ...state, storedStructures: rest };
  } else {
    // Coins and materials are paid together, or not at all.
    const ops: LedgerOp[] = [];
    for (const m of def.materials ?? []) {
      const take = planTake(ledgerOf(state), m.itemId, m.quantity, ['backpack', 'warehouse']);
      if (!take) return { ok: false, message: t('You need {quantity} {name} (backpack or barn).', { quantity: m.quantity, name: t(getItem(m.itemId)?.name ?? m.itemId).toLowerCase() }) };
      ops.push(...take);
    }
    const paid = applyToState(state, ops, -def.cost);
    if (!paid.ok) return { ok: false, message: t("That costs {cost} coins.", { cost: def.cost }) };
    next = paid.state;
  }
  const seq = state.structureSeq + 1;
  const placed: PlacedStructure = { id: `structure-${seq}`, kind, gx, gz, rot, ...(def.animal ? { house: newHouse(def) } : {}) };
  return { ok: true, state: { ...next, structures: [...next.structures, placed], structureSeq: seq }, message: t("{name} placed.", { name: t(def.name) }) };
}

export function moveStructure(state: GameState, id: string, gx: number, gz: number, rot: Rotation, options: PlacementOptions = {}): EconomyResult {
  const s = state.structures.find((x) => x.id === id);
  if (!s) return { ok: false, message: t('Nothing to move.') };
  const check = validatePlacement(state, s.kind, gx, gz, rot, { ...options, ignoreId: id });
  if (!check.ok) return { ok: false, message: check.reason };
  return { ok: true, state: { ...state, structures: state.structures.map((x) => (x.id === id ? { ...x, gx, gz, rot } : x)) }, message: t('Moved.') };
}

/** Puts a structure away to place again later. Animal houses must be empty first. */
export function storeStructure(state: GameState, id: string): EconomyResult {
  const s = state.structures.find((x) => x.id === id);
  if (!s) return { ok: false, message: t('Nothing to put away.') };
  if (s.house && (s.house.animals.length > 0 || s.house.storage.stacks.length > 0)) return { ok: false, message: t('Move the animals and collect everything first.') };
  const def = getStructure(s.kind)!;
  if (s.house && s.house.level > 1) return { ok: false, message: t('Upgraded animal houses stay where they are.') };
  return {
    ok: true,
    state: { ...state, structures: state.structures.filter((x) => x.id !== id), storedStructures: { ...state.storedStructures, [s.kind]: (state.storedStructures[s.kind] ?? 0) + 1 } },
    message: t("{name} put away. Place it again for free from the build menu.", { name: t(def.name) }),
  };
}
