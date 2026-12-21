import type { FacilityId, WorkshopId } from '../world/layout';

/**
 * Names and one-line purposes of the farm's buildings, for their signs and info cards.
 * All in one table so they can be translated together (planned localization).
 */
export interface BuildingInfo {
  name: string;
  purpose: string;
}

export const BUILDING_INFO: Readonly<Record<FacilityId | 'farmhouse', BuildingInfo>> = {
  farmhouse: { name: 'Farmhouse', purpose: 'Home · sleep here at night' },
  barn: { name: 'Barn', purpose: 'Stores your harvest and goods' },
  market: { name: 'Market Stall', purpose: 'Sell your harvest to buyers' },
  // v1.14: buying moved to a kiosk of its own across the road.
  'seed-shop': { name: 'Seed Kiosk', purpose: 'Seeds and compost' },
  'order-board': { name: 'Order Board', purpose: 'Village orders for coins' },
  'corn-mill': { name: 'Mill', purpose: 'Beras, corn flour, chili powder' },
  'sambal-kitchen': { name: 'Sambal Kitchen', purpose: 'Sambal, sauces and snacks' },
  'worker-hut': { name: 'Worker Hut', purpose: 'Hire helpers for the fields' },
  // v1.9: the region workshops.
  'tea-house': { name: 'Tea House', purpose: 'Dried tea, coffee and jam' },
  'spice-shed': { name: 'Spice Shed', purpose: 'Jamu, spice mix and vanilla' },
  'fruit-kitchen': { name: 'Fruit Kitchen', purpose: 'Candied salak, es buah, dodol' },
};

/** The sign on the empty plot where the sambal kitchen can be built. */
export const SAMBAL_SITE_SIGN: BuildingInfo = { name: 'Sambal Kitchen', purpose: 'Build it here' };

/** The same for the region workshops (v1.9). */
export const WORKSHOP_SITE_SIGNS: Readonly<Record<WorkshopId, BuildingInfo>> = {
  'tea-house': { name: 'Tea House', purpose: 'Build it here' },
  'spice-shed': { name: 'Spice Shed', purpose: 'Build it here' },
  'fruit-kitchen': { name: 'Fruit Kitchen', purpose: 'Build it here' },
};
