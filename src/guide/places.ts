import { plotLayout, SAWAH_CENTRE } from '../config/gameConfig';
import { getNpc } from '../config/npcs';
import { getRegion } from '../config/regions';
import { getStructure } from '../config/structures';
import { REGION_AREAS } from '../config/worldMap';
import type { RegionId } from '../config/crops';
import { getBuildingState } from '../economy/production';
import type { GameState } from '../game/state';
import { mark, t } from '../i18n/i18n';
import { centreOf, footprint, structureRegion } from '../structures/placement';
import { COMPOST_BIN_POS, FACILITY_SITES, HOUSE, SEED_CRATE_POS, WELL, WORKSHOP_IDS, type WorkshopId } from '../world/layout';
import { PUMP, ROPE_POST } from '../world/sawah';
import { CROSSINGS, KALI } from '../world/kali';
import { FISHING_SPOTS } from '../config/fishing';

/**
 * The farm's places, for players who skip the tutorial or forget it (v1.8): their names float
 * over them, each says what it is for the first time the farmer comes near, and the Guide lists
 * them all with a way to find each one.
 */

export type PlaceStatus = 'open' | 'locked' | 'unbuilt';

export interface GuidePlace {
  id: string;
  /** Shown on the label and in the Guide (translated). */
  name: string;
  /** What it is for, in one line (translated). */
  what: string;
  x: number;
  z: number;
  /** Height of the label above the ground there. */
  lift: number;
  /** The first time the farmer comes this close, the place explains itself (0: never). */
  hintRadius: number;
  /** Places of one kind share their first-visit explanation (all the fields, say). */
  hintId: string;
  status: PlaceStatus;
  region: RegionId;
}

interface PlaceDef {
  id: string;
  name: string;
  what: string;
  x: number;
  z: number;
  lift: number;
  hintRadius: number;
  hintId?: string;
}

const FACILITY_TEXT = {
  barn: { name: mark('Barn'), what: mark('Store your harvest here so your backpack never fills up.'), lift: 4.3, hint: 5 },
  market: { name: mark('Market Stall'), what: mark('Stand behind Bu Sari’s stall and serve the buyers who come, or sell in bulk to the tengkulak. Prices change every day.'), lift: 3.4, hint: 5 },
  // v1.14: buying moved to its own kiosk, across the road in the market square.
  'seed-shop': { name: mark('Seed Kiosk'), what: mark('Buy seeds and compost here.'), lift: 3.4, hint: 5 },
  'order-board': { name: mark('Order Board'), what: mark('Villagers ask for goods here. Deliver them for coins and XP.'), lift: 3.0, hint: 4 },
  'corn-mill': { name: mark('Mill'), what: mark('Turns paddy into rice, corn into flour and chili into powder, which sell for more.'), lift: 4.6, hint: 6 },
  'sambal-kitchen': { name: mark('Sambal Kitchen'), what: mark('Cooks sambal, sauces and snacks from your harvest.'), lift: 4.3, hint: 6 },
  'worker-hut': { name: mark('Worker Hut'), what: mark('Hire workers who water and harvest the fields for you.'), lift: 4.0, hint: 6 },
} as const;

/** The region workshops (v1.9): what they make, and what to do while their site is empty. */
const WORKSHOP_TEXT: Readonly<Record<WorkshopId, { name: string; what: string; unbuilt: string }>> = {
  'tea-house': { name: mark('Tea House'), what: mark('Dries tea, roasts and grinds coffee and cooks strawberry jam.'), unbuilt: mark('Build it here to dry tea, grind coffee and cook jam from the highland harvest.') },
  'spice-shed': { name: mark('Spice Shed'), what: mark('Brews jamu, mixes spices and cures vanilla.'), unbuilt: mark('Build it here to brew jamu, mix spices and cure vanilla.') },
  'fruit-kitchen': { name: mark('Fruit Kitchen'), what: mark('Candies salak, makes es buah and stirs durian dodol.'), unbuilt: mark('Build it here to make candied salak, es buah and durian dodol.') },
};

const mbokIjah = getNpc('mbok-ijah')!.home;

/** Places that are always there, around the farm. */
const FIXED: readonly PlaceDef[] = [
  { id: 'farmhouse', name: mark('Farmhouse'), what: mark('Your home. Upstairs is your bed: sleep there at night to skip to morning.'), x: HOUSE.x, z: HOUSE.z, lift: 6.2, hintRadius: 6.5 },
  ...(Object.keys(FACILITY_TEXT) as Array<keyof typeof FACILITY_TEXT>).map((id) => ({ id, name: FACILITY_TEXT[id].name, what: FACILITY_TEXT[id].what, x: FACILITY_SITES[id].x, z: FACILITY_SITES[id].z, lift: FACILITY_TEXT[id].lift, hintRadius: FACILITY_TEXT[id].hint })),
  { id: 'well', name: mark('Well'), what: mark('Fill your watering can here.'), x: WELL.x, z: WELL.z, lift: 2.9, hintRadius: 3.6 },
  { id: 'seed-crate', name: mark('Seed crate'), what: mark('Free seeds whenever you are nearly out.'), x: SEED_CRATE_POS.x, z: SEED_CRATE_POS.z, lift: 1.9, hintRadius: 3.2 },
  { id: 'compost-bin', name: mark('Compost bin'), what: mark('Turn 4 of any crop into compost. Compost makes crops grow faster and give more.'), x: COMPOST_BIN_POS.x, z: COMPOST_BIN_POS.z, lift: 2.0, hintRadius: 3.2 },
  // v1.14: the market square, as a whole, from the road coming in from the village.
  { id: 'market-square', name: mark('Village Market'), what: mark('Buyers come to Bu Sari’s stall here by day; seeds are sold at the kiosk across the road.'), x: -21.4, z: 6.1, lift: 4.4, hintRadius: 3.2 },
  { id: 'warung', name: mark('Warung Mbok Ijah'), what: mark('Villagers eat and chat here. Mbok Ijah sometimes has a job for you.'), x: mbokIjah.x, z: mbokIjah.z, lift: 3.4, hintRadius: 5 },
  { id: 'sawah', name: mark('Sawah'), what: mark('Rice grows in these paddies. Rain floods them in the rainy season; in the dry season, start the water pump.'), x: SAWAH_CENTRE.x, z: SAWAH_CENTRE.z, lift: 2.0, hintRadius: 6.5 },
  { id: 'pump', name: mark('Water pump'), what: mark('Floods the dry paddies with water from the embung.'), x: PUMP.x, z: PUMP.z, lift: 2.4, hintRadius: 3.4 },
  { id: 'rope', name: mark('Tali kaleng'), what: mark('Pull it to scare the birds off ripening rice.'), x: ROPE_POST.x, z: ROPE_POST.z, lift: 2.5, hintRadius: 3.2 },
  // v1.9: the kali and its crossings.
  ...CROSSINGS.map((c) =>
    c.kind === 'bridge'
      ? { id: 'kali-bridge', name: mark('Footbridge'), what: mark('Over the kali that carries the full embung’s water out of the valley in the rainy season. In the dry season its bed lies dry.'), x: c.x, z: c.z, lift: 2.0, hintRadius: 4 }
      : { id: 'kali-stones', name: mark('Stepping stones'), what: mark('Across the stream from the spring in the east hills, which keeps the embung filled all year.'), x: c.x, z: c.z, lift: 1.2, hintRadius: 3.5 },
  ),
  { id: 'kali-spring', name: mark('Spring'), what: mark('Clear water wells up from the hill here and runs down to the embung.'), x: KALI.spring[0]!.x, z: KALI.spring[0]!.z, lift: 2.6, hintRadius: 0 },
  // v1.10: the fishing landings (one explanation for all of them).
  ...FISHING_SPOTS.map((s) => ({ id: `fishing:${s.id}`, name: s.name, what: mark('Fish here: cast, wait for the float to bob, strike, then hold to reel in and let go while the fish thrashes. A few fish a day at each spot.'), x: s.stand.x, z: s.stand.z, lift: 1.9, hintRadius: 3.2, hintId: 'fishing' })),
];

/** Groups of plots: a region's field and its tree plots. */
const PLOT_GROUPS: ReadonlyArray<{ id: string; prefix: RegExp; kind: 'field' | 'trees' }> = [
  { id: 'field:tropical-lowland', prefix: /^plot-/, kind: 'field' },
  { id: 'trees:tropical-lowland', prefix: /^lowland-tree-/, kind: 'trees' },
  { id: 'field:highland-plantation', prefix: /^highland-/, kind: 'field' },
  { id: 'field:spice-garden', prefix: /^spice-\d/, kind: 'field' },
  { id: 'trees:spice-garden', prefix: /^spice-tree-/, kind: 'trees' },
  { id: 'field:fruit-orchard', prefix: /^orchard-\d/, kind: 'field' },
  { id: 'trees:fruit-orchard', prefix: /^orchard-tree-/, kind: 'trees' },
];

const GROUPS = PLOT_GROUPS.map((g) => {
  const slots = plotLayout().filter((s) => g.prefix.test(s.id));
  const x = slots.reduce((n, s) => n + s.x, 0) / slots.length;
  const z = slots.reduce((n, s) => n + s.z, 0) / slots.length;
  return { ...g, x, z, region: slots[0]!.region };
});

/** Every place, as it is on this farm now. */
export function guidePlaces(state: GameState): GuidePlace[] {
  const out: GuidePlace[] = [];
  for (const p of FIXED) {
    const unbuilt = p.id === 'sambal-kitchen' && !getBuildingState(state, 'sambal-kitchen')?.owned;
    out.push({
      id: p.id,
      name: t(p.name),
      what: unbuilt ? t('Build it here to cook sambal, sauces and snacks from your harvest.') : t(p.what),
      x: p.x,
      z: p.z,
      lift: p.lift,
      hintRadius: p.hintRadius,
      hintId: p.hintId ?? p.id,
      status: unbuilt ? 'unbuilt' : 'open',
      region: 'tropical-lowland',
    });
  }
  for (const g of GROUPS) {
    const open = state.regions.includes(g.region);
    out.push({
      id: g.id,
      name: g.kind === 'field' ? t('Field') : t('Tree plots'),
      what: g.kind === 'field' ? t('Your field plots: till, plant, water and harvest here.') : t('Plant fruit or spice trees here. They take longer and give a big harvest.'),
      x: g.x,
      z: g.z,
      lift: g.kind === 'field' ? 0.8 : 1.7,
      hintRadius: 6,
      hintId: g.kind,
      status: open ? 'open' : 'locked',
      region: g.region,
    });
  }
  for (const r of REGION_AREAS) {
    if (!r.gateFront) continue;
    const region = getRegion(r.id);
    const open = state.regions.includes(r.id);
    const name = t(region?.name ?? '');
    out.push({
      id: `gate:${r.id}`,
      name: open ? t('Road to the {region}', { region: name }) : t('Gate to the {region}', { region: name }),
      what: open
        ? t('Open: new crops grow beyond it.')
        : t('Opens at level {level} for {coins} coins. New crops grow beyond it.', { level: region?.unlock.level ?? 1, coins: region?.unlock.coins ?? 0 }),
      x: r.gateFront.x,
      z: r.gateFront.z,
      lift: 4.2,
      hintRadius: 5,
      hintId: 'gate',
      status: open ? 'open' : 'locked',
      region: 'tropical-lowland',
    });
  }
  for (const id of WORKSHOP_IDS) {
    const site = FACILITY_SITES[id];
    const text = WORKSHOP_TEXT[id];
    const region = site.region!;
    const unbuilt = !getBuildingState(state, id)?.owned;
    out.push({
      id,
      name: t(text.name),
      what: t(unbuilt ? text.unbuilt : text.what),
      x: site.x,
      z: site.z,
      lift: 4.4,
      hintRadius: 6,
      hintId: id,
      status: !state.regions.includes(region) ? 'locked' : unbuilt ? 'unbuilt' : 'open',
      region,
    });
  }
  // What the player built themself: animal houses get a name too (no first-visit text).
  for (const s of state.structures) {
    const def = getStructure(s.kind);
    if (!def || def.category !== 'animal') continue;
    const c = centreOf(footprint(def, s.gx, s.gz, s.rot));
    out.push({ id: `structure:${s.id}`, name: t(def.name), what: t('Feed the animals and collect what they make.'), x: c.x, z: c.z, lift: 2.6, hintRadius: 0, hintId: `structure:${s.id}`, status: 'open', region: structureRegion(s) });
  }
  return out;
}

/** How far away (metres) labels show: fully up to LABEL_NEAR, fading out to LABEL_FAR. */
export const LABEL_NEAR = 15;
export const LABEL_FAR = 18;
/** At most this many labels at once, the nearest. */
export const LABEL_MAX = 7;

/** Which labels show from where the farmer is, nearest first, with how strongly (0–1). */
export function visibleLabels(places: readonly GuidePlace[], at: { x: number; z: number }, highlight: string | null): Array<{ id: string; opacity: number; distance: number }> {
  const out: Array<{ id: string; opacity: number; distance: number }> = [];
  for (const p of places) {
    const distance = Math.hypot(p.x - at.x, p.z - at.z);
    if (p.id === highlight) {
      out.push({ id: p.id, opacity: 1, distance });
      continue;
    }
    if (p.status === 'locked' && !p.id.startsWith('gate:')) continue;
    if (distance >= LABEL_FAR) continue;
    out.push({ id: p.id, opacity: distance <= LABEL_NEAR ? 1 : (LABEL_FAR - distance) / (LABEL_FAR - LABEL_NEAR), distance });
  }
  out.sort((a, b) => (a.id === highlight ? -1 : b.id === highlight ? 1 : a.distance - b.distance));
  return out.slice(0, LABEL_MAX);
}

/** The place whose first-visit explanation is due: the nearest one within its radius not yet seen. */
export function dueFirstVisit(places: readonly GuidePlace[], at: { x: number; z: number }, seen: readonly string[]): GuidePlace | null {
  let best: GuidePlace | null = null;
  let bestD = Infinity;
  for (const p of places) {
    if (p.hintRadius <= 0 || (p.status === 'locked' && !p.id.startsWith('gate:'))) continue;
    if (seen.includes(`place:${p.hintId}`)) continue;
    const d = Math.hypot(p.x - at.x, p.z - at.z);
    if (d <= p.hintRadius && d < bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}
