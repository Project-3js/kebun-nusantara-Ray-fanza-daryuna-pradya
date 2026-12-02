import type { FacilityId } from '../world/layout';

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
  market: { name: 'Market Stall', purpose: 'Sell harvest · buy seeds' },
  'order-board': { name: 'Order Board', purpose: 'Village orders for coins' },
  'corn-mill': { name: 'Corn Mill', purpose: 'Makes corn flour, chili powder' },
  'sambal-kitchen': { name: 'Sambal Kitchen', purpose: 'Sambal, sauces and snacks' },
  'worker-hut': { name: 'Worker Hut', purpose: 'Hire helpers for the fields' },
};

/** The sign on the empty plot where the sambal kitchen can be built. */
export const SAMBAL_SITE_SIGN: BuildingInfo = { name: 'Sambal Kitchen', purpose: 'Build it here' };
