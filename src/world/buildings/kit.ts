import * as THREE from 'three';
import { createRng } from '../../core/rng';
import { mergeParts, paint, type Vec3 } from '../../rendering/geometry';
import type { LocalCollider, Rect, Steps } from '../walkIn';

/**
 * Parts shared by the walk-in buildings (v1.5): walls with doors and windows, thatched
 * roofs, stilts, steps, and the props that fill the rooms. All in local coordinates (+z is
 * the front), in the game's flat-shaded low-poly style with baked vertex colours.
 */

export type Parts = THREE.BufferGeometry[];

export const C = {
  wood: '#8a5a34',
  woodDark: '#5e3b22',
  woodLight: '#a7754a',
  plank: '#b98a55',
  plankDark: '#a3743f',
  bamboo: '#c9ad6a',
  bambooDark: '#a88b4c',
  bambooWall: '#e6cf98',
  thatch: '#8c5a30',
  thatchLight: '#a8703c',
  clay: '#b0623a',
  clayDark: '#8a4a2a',
  stone: '#a09a8c',
  cement: '#b9b2a2',
  soot: '#2a1d14',
  goni: '#b08a52',
  goniDark: '#94723f',
  white: '#f1ece0',
  straw: '#d9b45a',
  strawDark: '#b8913c',
  metal: '#6f747a',
  metalDark: '#4a4e53',
  green: '#4f7f3a',
} as const;

export function box(parts: Parts, w: number, h: number, d: number, color: string, position: Vec3, rotation?: Vec3, variation = 0.04, rng?: () => number): void {
  parts.push(paint(new THREE.BoxGeometry(w, h, d), color, { position, ...(rotation ? { rotation } : {}) }, variation, rng));
}

export function cyl(parts: Parts, rTop: number, rBottom: number, h: number, color: string, position: Vec3, rotation?: Vec3, segments = 8): void {
  parts.push(paint(new THREE.CylinderGeometry(rTop, rBottom, h, segments), color, { position, ...(rotation ? { rotation } : {}) }));
}

/** A wall panel along x or along z between two points, from y0 to y1, with plank bands. */
export function wall(parts: Parts, x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, color: string, thickness = 0.1, bands = 0, bandColor?: string): void {
  const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0);
  const len = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
  if (len < 0.01 || y1 - y0 < 0.01) return;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  if (bands <= 0) {
    const geo = alongX ? new THREE.BoxGeometry(len, y1 - y0, thickness) : new THREE.BoxGeometry(thickness, y1 - y0, len);
    parts.push(paint(geo, color, { position: [cx, (y0 + y1) / 2, cz] }, 0.04, createRng(Math.round(cx * 97 + cz * 31 + y0 * 13))));
    return;
  }
  // Horizontal planks, alternating slightly in colour.
  const n = Math.max(1, Math.round((y1 - y0) / bands));
  const bh = (y1 - y0) / n;
  for (let i = 0; i < n; i++) {
    const yb = y0 + i * bh;
    const geo = alongX ? new THREE.BoxGeometry(len, bh * 0.96, thickness) : new THREE.BoxGeometry(thickness, bh * 0.96, len);
    parts.push(paint(geo, i % 2 && bandColor ? bandColor : color, { position: [cx, yb + bh / 2, cz] }, 0.03, createRng(i * 7 + Math.round(cx * 13))));
  }
}

/** A room's four walls between two heights, with a door gap centred on `doorX` in the front wall. */
export function roomWalls(parts: Parts, room: Rect, y0: number, y1: number, door: { x: number; halfW: number; top: number }, color: string, t = 0.1, bands = 0, bandColor?: string, headerColor: string = C.woodDark): void {
  const h = t / 2;
  wall(parts, room.minX, room.minZ + h, room.maxX, room.minZ + h, y0, y1, color, t, bands, bandColor);
  wall(parts, room.minX + h, room.minZ, room.minX + h, room.maxZ, y0, y1, color, t, bands, bandColor);
  wall(parts, room.maxX - h, room.minZ, room.maxX - h, room.maxZ, y0, y1, color, t, bands, bandColor);
  const fz = room.maxZ - h;
  wall(parts, room.minX, fz, door.x - door.halfW, fz, y0, y1, color, t, bands, bandColor);
  wall(parts, door.x + door.halfW, fz, room.maxX, fz, y0, y1, color, t, bands, bandColor);
  if (y1 > door.top) wall(parts, door.x - door.halfW, fz, door.x + door.halfW, fz, Math.max(y0, door.top), y1, headerColor, t);
}

/** Solid walls with the door gap, as colliders. */
export function roomWallColliders(room: Rect, door: { x: number; halfW: number }, t = 0.1): LocalCollider[] {
  const h = t / 2;
  const fz = room.maxZ - h;
  return [
    { kind: 'segment', ax: room.minX, az: room.minZ + h, bx: room.maxX, bz: room.minZ + h },
    { kind: 'segment', ax: room.minX + h, az: room.minZ, bx: room.minX + h, bz: room.maxZ },
    { kind: 'segment', ax: room.maxX - h, az: room.minZ, bx: room.maxX - h, bz: room.maxZ },
    { kind: 'segment', ax: room.minX, az: fz, bx: door.x - door.halfW, bz: fz },
    { kind: 'segment', ax: door.x + door.halfW, az: fz, bx: room.maxX, bz: fz },
  ];
}

/** The edge of a raised floor, open only where the steps come up, plus the steps' sides. */
export function platformRimColliders(p: Rect, steps?: Steps): LocalCollider[] {
  const out: LocalCollider[] = [
    { kind: 'segment', ax: p.minX, az: p.minZ, bx: p.maxX, bz: p.minZ },
    { kind: 'segment', ax: p.minX, az: p.minZ, bx: p.minX, bz: p.maxZ },
    { kind: 'segment', ax: p.maxX, az: p.minZ, bx: p.maxX, bz: p.maxZ },
  ];
  if (steps) {
    out.push({ kind: 'segment', ax: p.minX, az: p.maxZ, bx: steps.x - steps.halfW, bz: p.maxZ });
    out.push({ kind: 'segment', ax: steps.x + steps.halfW, az: p.maxZ, bx: p.maxX, bz: p.maxZ });
    out.push({ kind: 'segment', ax: steps.x - steps.halfW, az: p.maxZ, bx: steps.x - steps.halfW, bz: steps.bottomZ });
    out.push({ kind: 'segment', ax: steps.x + steps.halfW, az: p.maxZ, bx: steps.x + steps.halfW, bz: steps.bottomZ });
  } else out.push({ kind: 'segment', ax: p.minX, az: p.maxZ, bx: p.maxX, bz: p.maxZ });
  return out;
}

/** Wooden steps down the front, as blocks under a straight ramp. */
export function stepsGeometry(parts: Parts, s: Steps, floorY: number, color: string): void {
  const count = Math.max(1, Math.round(floorY / 0.25));
  const run = (s.bottomZ - s.topZ) / count;
  for (let i = 0; i < count; i++) {
    // Treads evenly between the floor and the ground; solid blocks underneath.
    const top = (floorY * (count - i)) / (count + 1);
    box(parts, s.halfW * 2, top, run + 0.02, color, [s.x, top / 2, s.topZ + run * (i + 0.5)]);
  }
  // Stringers along the sides.
  const len = Math.hypot(s.bottomZ - s.topZ, floorY);
  const tilt = Math.atan2(floorY, s.bottomZ - s.topZ);
  for (const sx of [-1, 1]) box(parts, 0.07, 0.14, len, C.woodDark, [s.x + sx * (s.halfW + 0.03), floorY / 2, (s.topZ + s.bottomZ) / 2], [tilt, 0, 0]);
}

/** A stilt with a round rat guard (jelepeng) near its top, as on a lumbung. */
export function stilt(parts: Parts, x: number, z: number, top: number, guard = true): void {
  cyl(parts, 0.11, 0.14, top, C.woodDark, [x, top / 2, z], undefined, 6);
  if (guard) cyl(parts, 0.3, 0.3, 0.05, '#6b5a48', [x, top - 0.22, z], undefined, 10);
  box(parts, 0.34, 0.08, 0.34, C.stone, [x, 0.04, z], undefined, 0.08);
}

/**
 * A steep saddle roof of thatch with its ridge along z: two sloping slabs meeting at the
 * ridge, from `z0` (back) to `z1` (front), eaves at `eaveY` and ±halfW.
 */
export function saddleRoofZ(parts: Parts, halfW: number, z0: number, z1: number, eaveY: number, ridgeY: number, color: string, colorB: string, rng: () => number): void {
  const len = z1 - z0;
  const rise = ridgeY - eaveY;
  const slope = Math.hypot(halfW, rise);
  const angle = Math.atan2(rise, halfW);
  for (const sx of [-1, 1]) {
    const g = new THREE.BoxGeometry(slope + 0.12, 0.16, len);
    parts.push(paint(g, sx < 0 ? color : colorB, { position: [(sx * halfW) / 2, (eaveY + ridgeY) / 2, (z0 + z1) / 2], rotation: [0, 0, sx * angle * -1] }, 0.06, rng));
  }
  box(parts, 0.18, 0.18, len + 0.1, C.woodDark, [0, ridgeY + 0.06, (z0 + z1) / 2]);
}

/** A triangular gable wall in the x–y plane at depth z, from the wall top up to the ridge. */
export function gable(parts: Parts, halfW: number, z: number, y0: number, ridgeY: number, color: string, thickness = 0.08): void {
  const shape = new THREE.Shape();
  shape.moveTo(-halfW, 0);
  shape.lineTo(halfW, 0);
  shape.lineTo(0, ridgeY - y0);
  shape.closePath();
  const g = new THREE.ExtrudeGeometry(shape, { depth: thickness, bevelEnabled: false });
  g.translate(0, y0, z - thickness / 2);
  parts.push(paint(g, color, undefined, 0.03, createRng(Math.round(z * 100))));
}

/** A four-sided thatched roof (like the farm's other buildings). */
export function hipRoof(parts: Parts, radius: number, height: number, y: number, scale: Vec3, color: string, rng: () => number, rotY = Math.PI / 4): void {
  parts.push(paint(new THREE.ConeGeometry(radius, height, 4, 1), color, { position: [0, y, 0], rotation: [0, rotY, 0], scale }, 0.06, rng));
}

/** A window opening (dark) with a propped-open wooden shutter, on a wall facing +z or ±x. */
export function windowOnFront(parts: Parts, x: number, y: number, z: number, w: number, h: number): void {
  box(parts, w, h, 0.06, '#3a2a1c', [x, y, z]);
  box(parts, w + 0.08, 0.06, 0.08, C.woodDark, [x, y - h / 2 - 0.03, z + 0.02]);
}

export function windowOnSide(parts: Parts, side: 1 | -1, x: number, y: number, z: number, w: number, h: number): void {
  box(parts, 0.06, h, w, '#3a2a1c', [x + side * 0.005, y, z]);
  box(parts, 0.08, 0.06, w + 0.08, C.woodDark, [x + side * 0.02, y - h / 2 - 0.03, z]);
}

// ---------------------------------------------------------------- props

/** A filled sack (karung) standing on the floor, about 0.5 m tall. */
export function sackGeometry(color: string): THREE.BufferGeometry {
  const rng = createRng(color.length * 31 + color.charCodeAt(1));
  const body = new THREE.CylinderGeometry(0.2, 0.24, 0.46, 7);
  return mergeParts([
    paint(body, color, { position: [0, 0.23, 0], scale: [1, 1, 0.75] }, 0.08, rng),
    paint(new THREE.CylinderGeometry(0.07, 0.17, 0.1, 6), color, { position: [0, 0.5, 0], scale: [1, 1, 0.75] }, 0.08, rng),
    paint(new THREE.CylinderGeometry(0.05, 0.05, 0.05, 6), '#6b4a2a', { position: [0, 0.56, 0] }),
  ]);
}

/** A bundle of rice stalks (ikatan padi) lying on its side, heads to one end. */
export function padiBundleGeometry(): THREE.BufferGeometry {
  const rng = createRng(77);
  const parts: Parts = [];
  const stalks = new THREE.CylinderGeometry(0.09, 0.07, 0.55, 7);
  parts.push(paint(stalks, C.strawDark, { position: [0, 0.09, 0], rotation: [0, 0, Math.PI / 2] }, 0.1, rng));
  parts.push(paint(new THREE.CylinderGeometry(0.13, 0.1, 0.22, 7), '#d8b048', { position: [0.36, 0.1, 0], rotation: [0, 0, Math.PI / 2] }, 0.12, rng));
  parts.push(paint(new THREE.CylinderGeometry(0.095, 0.095, 0.05, 7), '#6b4a2a', { position: [0.12, 0.09, 0], rotation: [0, 0, Math.PI / 2] }));
  return mergeParts(parts);
}

/** Three ears of corn tied by their husks, hung from a peg (origin at the peg). */
export function cornBunchGeometry(): THREE.BufferGeometry {
  const parts: Parts = [];
  const rng = createRng(91);
  for (let i = 0; i < 3; i++) {
    const a = (i - 1) * 0.35;
    parts.push(paint(new THREE.CylinderGeometry(0.045, 0.03, 0.26, 6), '#f2c230', { position: [Math.sin(a) * 0.08, -0.2, Math.cos(a) * 0.02], rotation: [0, 0, a * 0.5] }, 0.12, rng));
    parts.push(paint(new THREE.ConeGeometry(0.04, 0.12, 4), '#d9c58a', { position: [Math.sin(a) * 0.04, -0.04, 0], rotation: [0, 0, a * 0.4] }, 0.1, rng));
  }
  parts.push(paint(new THREE.CylinderGeometry(0.02, 0.02, 0.06, 4), '#6b4a2a', { position: [0, 0.01, 0] }));
  return mergeParts(parts);
}

/** A round woven basket (bakul), empty; its contents are a separate mesh. */
export function basketGeometry(): THREE.BufferGeometry {
  const rng = createRng(53);
  return mergeParts([
    paint(new THREE.CylinderGeometry(0.2, 0.15, 0.18, 9, 1, true), '#b08a4f', { position: [0, 0.09, 0] }, 0.1, rng),
    paint(new THREE.CylinderGeometry(0.15, 0.15, 0.02, 9), '#9a7642', { position: [0, 0.01, 0] }),
    paint(new THREE.TorusGeometry(0.2, 0.018, 4, 10), '#8a6a3a', { position: [0, 0.18, 0], rotation: [Math.PI / 2, 0, 0] }),
  ]);
}

/** A heap of produce filling a basket (white, tinted per instance). Scaled in y by how full. */
export function heapGeometry(): THREE.BufferGeometry {
  const rng = createRng(61);
  const parts: Parts = [];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    const r = i === 6 ? 0 : 0.1;
    parts.push(paint(new THREE.IcosahedronGeometry(0.065, 0), '#ffffff', { position: [Math.cos(a) * r, i === 6 ? 0.07 : 0.03, Math.sin(a) * r] }, 0.18, rng));
  }
  return mergeParts(parts);
}

/** A tampah: a wide, flat round winnowing tray of woven bamboo. */
export function tampahGeometry(): THREE.BufferGeometry {
  return mergeParts([
    paint(new THREE.CylinderGeometry(0.34, 0.32, 0.03, 12), '#c8a160', undefined, 0.08, createRng(19)),
    paint(new THREE.TorusGeometry(0.34, 0.02, 4, 14), '#8a6a3a', { position: [0, 0.015, 0], rotation: [Math.PI / 2, 0, 0] }),
  ]);
}

/** A glass jar (toples) with a coloured filling and a lid; filling is white, tinted per instance. */
export function jarGeometry(): THREE.BufferGeometry {
  return mergeParts([
    paint(new THREE.CylinderGeometry(0.06, 0.06, 0.13, 8), '#ffffff', { position: [0, 0.065, 0] }),
    paint(new THREE.CylinderGeometry(0.065, 0.065, 0.03, 8), '#d8d2c4', { position: [0, 0.145, 0] }),
  ]);
}

/** A bottle (botol) for sauce or wedang: white body, tinted per instance, with a cap. */
export function bottleGeometry(): THREE.BufferGeometry {
  return mergeParts([
    paint(new THREE.CylinderGeometry(0.045, 0.05, 0.18, 7), '#ffffff', { position: [0, 0.09, 0] }),
    paint(new THREE.CylinderGeometry(0.018, 0.04, 0.07, 6), '#ffffff', { position: [0, 0.21, 0] }),
    paint(new THREE.CylinderGeometry(0.02, 0.02, 0.025, 6), '#c7442e', { position: [0, 0.255, 0] }),
  ]);
}

/** A clay water jug (kendi) with its spout. */
export function kendi(parts: Parts, x: number, y: number, z: number): void {
  parts.push(paint(new THREE.SphereGeometry(0.12, 8, 6), C.clay, { position: [x, y + 0.12, z], scale: [1, 0.95, 1] }, 0.05, createRng(5)));
  cyl(parts, 0.035, 0.05, 0.1, C.clay, [x, y + 0.26, z]);
  cyl(parts, 0.018, 0.025, 0.12, C.clay, [x + 0.12, y + 0.17, z], [0, 0, -0.9], 5);
}

/** A caping (conical straw hat) hung flat against a wall facing +z. */
export function capingOnWall(parts: Parts, x: number, y: number, z: number, facing: 'z' | 'x' | '-x' = 'z'): void {
  const rot: Vec3 = facing === 'z' ? [Math.PI / 2, 0, 0] : facing === 'x' ? [0, 0, -Math.PI / 2] : [0, 0, Math.PI / 2];
  parts.push(paint(new THREE.ConeGeometry(0.3, 0.14, 12, 1, true), '#ddb86b', { position: [x, y, z], rotation: rot }, 0.06, createRng(Math.round(x * 10))));
}

/** A hoe (cangkul) leaning against a wall. */
export function cangkul(parts: Parts, x: number, z: number, lean: number, rotY: number, y = 0): void {
  const g = mergeParts([
    paint(new THREE.CylinderGeometry(0.02, 0.025, 1.1, 5), C.woodLight, { position: [0, 0.55, 0] }),
    paint(new THREE.BoxGeometry(0.2, 0.16, 0.02), C.metal, { position: [0, 0.06, 0.06], rotation: [0.3, 0, 0] }),
  ]);
  g.rotateX(lean);
  g.rotateY(rotY);
  g.translate(x, y, z);
  parts.push(g);
}

/** A woven mat (tikar) lying flat. */
export function tikar(parts: Parts, x: number, y: number, z: number, w: number, d: number, color = '#c9a964'): void {
  box(parts, w, 0.02, d, color, [x, y + 0.01, z], undefined, 0.07);
  // Two woven stripes.
  for (const t of [-0.3, 0.3]) box(parts, w * 0.98, 0.022, 0.05, '#a8432f', [x, y + 0.012, z + t * d]);
}

/** A bamboo bench-bed (bale-bale): slatted top on four legs, `h` high. */
export function baleBale(parts: Parts, x: number, z: number, w: number, d: number, h: number, floorY: number): void {
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(parts, 0.04, 0.045, h, C.bambooDark, [x + sx * (w / 2 - 0.06), floorY + h / 2, z + sz * (d / 2 - 0.06)], undefined, 6);
  const slats = Math.max(4, Math.round(w / 0.12));
  for (let i = 0; i < slats; i++) cyl(parts, 0.045, 0.045, d, i % 2 ? C.bamboo : C.bambooDark, [x - w / 2 + (i + 0.5) * (w / slats), floorY + h, z], [Math.PI / 2, 0, 0], 6);
  for (const sz of [-1, 1]) cyl(parts, 0.035, 0.035, w, C.bambooDark, [x, floorY + h - 0.06, z + sz * (d / 2 - 0.06)], [0, 0, Math.PI / 2], 6);
}

/** A clay stove (tungku) with fire holes along x; returns the hole centres (top surface). */
export function tungku(parts: Parts, x: number, z: number, floorY: number, holes: number, w = 1.1, d = 0.6, h = 0.62): Array<{ x: number; y: number; z: number }> {
  box(parts, w, h, d, C.clay, [x, floorY + h / 2, z], undefined, 0.06);
  box(parts, w + 0.04, 0.04, d + 0.04, C.clayDark, [x, floorY + h, z]);
  const out: Array<{ x: number; y: number; z: number }> = [];
  for (let i = 0; i < holes; i++) {
    const hx = x - w / 2 + (i + 0.5) * (w / holes);
    cyl(parts, 0.16, 0.16, 0.03, C.soot, [hx, floorY + h + 0.01, z], undefined, 9);
    // The fire mouth on the front.
    box(parts, 0.2, 0.18, 0.04, C.soot, [hx, floorY + 0.16, z + d / 2 + 0.005]);
    out.push({ x: hx, y: floorY + h + 0.02, z });
  }
  return out;
}

/** Split firewood stacked in a small pile. */
export function firewood(parts: Parts, x: number, z: number, floorY: number, rows = 3): void {
  for (let r = 0; r < rows; r++) {
    for (let i = 0; i < 4 - r; i++) {
      cyl(parts, 0.05, 0.05, 0.5, i % 2 ? C.woodLight : C.wood, [x + (i - (3 - r) / 2) * 0.11, floorY + 0.05 + r * 0.09, z], [Math.PI / 2, 0, 0.2 * (i % 2)], 6);
    }
  }
}

/** A low wooden table: top at `h` above the floor. */
export function table(parts: Parts, x: number, z: number, w: number, d: number, h: number, floorY: number, color: string = C.wood): void {
  box(parts, w, 0.06, d, color, [x, floorY + h, z]);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(parts, 0.06, h, 0.06, C.woodDark, [x + sx * (w / 2 - 0.06), floorY + h / 2, z + sz * (d / 2 - 0.06)], undefined, 0);
}

/** Open shelves (rak) against a wall facing +z: `tiers` boards from `y0` up, `w` wide. */
export function shelves(parts: Parts, x: number, z: number, w: number, d: number, tiers: number, y0: number, gap: number, floorY: number, color: string = C.bamboo): void {
  for (let i = 0; i < tiers; i++) box(parts, w, 0.04, d, color, [x, floorY + y0 + i * gap, z]);
  const top = y0 + (tiers - 1) * gap + 0.04;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(parts, 0.03, 0.03, top, C.bambooDark, [x + sx * (w / 2 - 0.03), floorY + top / 2, z + sz * (d / 2 - 0.03)], undefined, 5);
}
