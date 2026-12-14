import { DISCOVERIES } from '../config/exploration';
import { FACILITY_SITES, WORKSHOP_IDS } from './layout';
import { REGION_DAYS, regionWays } from '../npc/regionDay';
import { kaliKeepOut } from './kali';
import { naturalHeight } from './terrain';
import { FISHING_SPOTS } from '../config/fishing';

/**
 * Ground kept clear of scenery after it has been scattered (v1.9). A plant standing here is
 * not drawn (and gets no collider), but it is still placed and its random numbers still drawn,
 * so every other plant in the world keeps exactly its place and look.
 *
 * `big` clearings only remove tall scenery (trees, bushes, rocks); `all` clearings also take
 * the grass and the flowers, where something lies flat on the ground (water, a floor).
 */
export interface SceneryClearing {
  x: number;
  z: number;
  /** Radius for everything. */
  all: number;
  /** Radius for tall scenery (at least `all`). */
  big: number;
}

const CLEARINGS: SceneryClearing[] = [];

// The waterfall's cliff, boulders and pool turn with the prop, so clear the whole circle.
for (const d of DISCOVERIES) if (d.prop === 'waterfall') CLEARINGS.push({ x: d.x, z: d.z, all: 4.0, big: 5.8 });

// The region workshops (v1.9), with room in front to work them and no tree over the roof.
for (const id of WORKSHOP_IDS) {
  const s = FACILITY_SITES[id];
  const half = Math.max(s.width, s.depth) / 2;
  CLEARINGS.push({ x: s.x, z: s.z, all: half + 1.6, big: half + 3.4 });
}

// The region villagers' ways (v1.9): nothing tall to walk into.
for (const id of Object.keys(REGION_DAYS)) {
  for (const w of regionWays(id)) {
    const len = Math.hypot(w.bx - w.ax, w.bz - w.az);
    const n = Math.max(1, Math.ceil(len / 0.8));
    for (let i = 0; i <= n; i++) CLEARINGS.push({ x: w.ax + ((w.bx - w.ax) * i) / n, z: w.az + ((w.bz - w.az) * i) / n, all: 0, big: 1.6 });
  }
}

// The kali (v1.9): no plant in the water or on its banks, nothing tall on its valley sides, and
// the ways onto its crossings open.
{
  const keep = kaliKeepOut(naturalHeight);
  for (const c of keep.band) CLEARINGS.push({ x: c.x, z: c.z, all: c.bank + 0.4, big: Math.max(c.bank + 1.8, c.reach) });
  for (const a of keep.approach) CLEARINGS.push({ x: a.x, z: a.z, all: 0, big: 1.8 });
}

// The fishing landings (v1.10): the plank landing on the ground, room around it and nothing tall
// between the farmer and the float.
for (const f of FISHING_SPOTS) {
  CLEARINGS.push({ x: f.stand.x, z: f.stand.z, all: 1.0, big: 3.2 });
  CLEARINGS.push({ x: (f.stand.x + f.bob.x) / 2, z: (f.stand.z + f.bob.z) / 2, all: 0, big: 1.6 });
  // Behind the farmer, where the camera looks from, so no frond hangs in front of the view.
  const dx = f.stand.x - f.bob.x;
  const dz = f.stand.z - f.bob.z;
  const d = Math.hypot(dx, dz);
  CLEARINGS.push({ x: f.stand.x + (dx / d) * 3.5, z: f.stand.z + (dz / d) * 3.5, all: 0, big: 3.0 });
}

/** Whether a scattered plant at (x, z) is left out; `big` for trees, bushes and rocks. */
export function sceneryCleared(x: number, z: number, big: boolean): boolean {
  for (const c of CLEARINGS) {
    const d = Math.hypot(x - c.x, z - c.z);
    if (d < (big ? c.big : c.all)) return true;
  }
  return false;
}
