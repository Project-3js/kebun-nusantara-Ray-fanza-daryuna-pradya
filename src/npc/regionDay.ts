import { mark } from '../i18n/i18n';
import type { ActionAnimation } from '../player/Player';
import { FACILITY_SITES, type WorkshopId } from '../world/layout';

/**
 * The days of the villagers in the outer regions (v1.9): Pak Made, Pak Wayan and Ci Mei live by
 * their fields. They tend the field in the morning and the afternoon, work at their region's
 * workshop before and after lunch, and rest at home in between and at night. They walk between
 * three nearby spots along straight lines kept clear of everything solid (tests check this), so
 * they need no walking grid. Like everyone else's, their day is a function of the clock.
 */

export type RegionActivity = 'rest' | 'tend' | 'craft';

export interface RegionSpot {
  x: number;
  z: number;
  /** The way they face there. */
  face: number;
  anim: ActionAnimation | null;
}

export interface RegionDay {
  workshop: WorkshopId;
  spots: Readonly<Record<RegionActivity, RegionSpot>>;
}

const toward = (from: { x: number; z: number }, to: { x: number; z: number }): number => Math.atan2(to.x - from.x, to.z - from.z);

function day(workshop: WorkshopId, rest: [number, number, number], tend: [number, number], field: { x: number; z: number }, craft: [number, number]): RegionDay {
  const site = FACILITY_SITES[workshop];
  return {
    workshop,
    spots: {
      rest: { x: rest[0], z: rest[1], face: rest[2], anim: null },
      tend: { x: tend[0], z: tend[1], face: toward({ x: tend[0], z: tend[1] }, field), anim: 'harvest' },
      craft: { x: craft[0], z: craft[1], face: toward({ x: craft[0], z: craft[1] }, site), anim: 'use' },
    },
  };
}

export const REGION_DAYS: Readonly<Record<string, RegionDay>> = {
  // Home spots are where they always stood; the field spot is at the field's edge, the workshop
  // spot just off its corner, out of the way of whoever comes to use it.
  'pak-made': day('tea-house', [6, -110, -Math.PI / 2], [4.6, -106.9], { x: 0, z: -104 }, [5.2, -105.2]),
  'pak-wayan': day('spice-shed', [-98, 12, Math.PI], [-100.0, 7.4], { x: -103, z: 4 }, [-100.2, 11.1]),
  'ci-mei': day('fruit-kitchen', [100, 2, Math.PI / 2], [102, 8.4], { x: 102, z: 11 }, [107.6, 10.6]),
};

/** What a region villager does at an hour of the farm clock. */
export function regionActivityAt(hour: number): RegionActivity {
  if (hour >= 6 && hour < 9) return 'tend';
  if (hour >= 9 && hour < 12) return 'craft';
  if (hour >= 13 && hour < 16) return 'tend';
  if (hour >= 16 && hour < 18) return 'craft';
  return 'rest';
}

export const REGION_ACTIVITY_LABELS: Readonly<Record<RegionActivity, string>> = {
  rest: mark('Resting at home'),
  tend: mark('Tending the field'),
  craft: mark('Working at the workshop'),
};

/** The straight lines they walk, every way between their three spots. */
export function regionWays(id: string): Array<{ ax: number; az: number; bx: number; bz: number }> {
  const d = REGION_DAYS[id];
  if (!d) return [];
  const { rest, tend, craft } = d.spots;
  const pairs: Array<[RegionSpot, RegionSpot]> = [
    [rest, tend],
    [tend, craft],
    [craft, rest],
  ];
  return pairs.map(([a, b]) => ({ ax: a.x, az: a.z, bx: b.x, bz: b.z }));
}
