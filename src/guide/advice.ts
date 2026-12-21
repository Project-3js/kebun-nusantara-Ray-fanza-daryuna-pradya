import { BEDTIME_HOUR } from '../config/environment';
import { getItem } from '../config/items';
import { slotFor } from '../config/gameConfig';
import { canSleep } from '../sleep/sleep';
import { COMPOST_SPEEDUP, WATER_SPEEDUP, isPaddy, isReady, isWatered, paddyNeedsWater, plotRemainingMs } from '../farming/farming';
import { recipesFor } from '../config/production';
import { handMadeAvailability } from '../economy/production';
import { totalSeeds } from '../farming/farmProps';
import type { GameState } from '../game/state';
import { claimableCount } from '../game/worldView';
import { mark, t } from '../i18n/i18n';
import { summarize, usedSlots } from '../inventory/inventory';
import type { GuidePlace } from './places';
import { fishLeft } from '../fishing/fishing';

/**
 * What the game tells a player who skipped the tutorial, or forgot it (v1.8): a short word
 * the first time they meet something, a suggestion when they seem unsure what to do next,
 * and the Guide's list of everything there is to do. Nothing here changes the farm.
 */

export interface Advice {
  /** Stable id: what was said, so it isn't said again too soon (or ever, for first meetings). */
  id: string;
  text: string;
  /** A place the Show button turns the camera to. */
  placeId: string | null;
}

const BEDTIME = `${String(BEDTIME_HOUR).padStart(2, '0')}:00`;

/** Things met one by one rather than at a place: what to say the first time. */
const THING_HINTS: Readonly<Record<string, { desktop: string; touch: string }>> = {
  tree: { desktop: mark('Trees give wood for building. Pick the axe (6) and hold E to chop; the tree grows back.'), touch: mark('Trees give wood for building. Pick the axe and hold the action button to chop; the tree grows back.') },
  weed: { desktop: mark('Weeds: clear them with the sickle (7) to get fiber.'), touch: mark('Weeds: clear them with the sickle to get fiber.') },
  npc: { desktop: mark('A villager. Press E to talk: they have news, and some have jobs for you.'), touch: mark('A villager. Tap the action button to talk: they have news, and some have jobs for you.') },
  bed: { desktop: mark('Your bed. From {time}, sleep here to skip to morning. Crops keep growing while you sleep.'), touch: mark('Your bed. From {time}, sleep here to skip to morning. Crops keep growing while you sleep.') },
  forage: { desktop: mark('Wild food: press E to pick it for free. It grows back.'), touch: mark('Wild food: tap the action button to pick it for free. It grows back.') },
};

/** The first-meeting word for something the farmer is next to (an interaction target's kind). */
export function thingHint(kind: string, touch: boolean): Advice | null {
  const h = THING_HINTS[kind];
  if (!h) return null;
  return { id: `thing:${kind}`, text: t(touch ? h.touch : h.desktop, { time: BEDTIME }), placeId: null };
}

/** More to say on a first visit than the place's one line, by its kind. */
const PLACE_EXTRA: Readonly<Record<string, { desktop: string; touch: string }>> = {
  field: { desktop: mark('With the Auto tool (1), E always does the right step.'), touch: mark('With the Auto tool, the action button always does the right step.') },
  farmhouse: { desktop: mark('Walk in through the door.'), touch: mark('Walk in through the door.') },
};

/** What a place says the first time the farmer comes near. */
export function placeHint(place: GuidePlace, touch: boolean): Advice {
  const extra = PLACE_EXTRA[place.hintId];
  const text = extra ? `${place.name}: ${place.what} ${t(touch ? extra.touch : extra.desktop)}` : `${place.name}: ${place.what}`;
  return { id: `place:${place.hintId}`, text, placeId: place.id };
}

/** Which of the farm's groups of plots a plot belongs to, as a Guide place id. */
function placeOfPlot(plotId: string): string {
  if (isPaddy(plotId)) return 'sawah';
  const slot = slotFor(plotId);
  const region = slot?.region ?? 'tropical-lowland';
  return `${slot?.type === 'orchard' ? 'trees' : 'field'}:${region}`;
}

const lowlandField = (id: string): boolean => /^plot-/.test(id);

/**
 * What to do next, when the player seems to be waiting (v1.8): the first that applies, from
 * what needs doing now to what can be done while crops grow. `skip` holds ids said recently.
 */
export function suggestion(state: GameState, now: number, skip: ReadonlySet<string>): Advice | null {
  const out: Advice[] = [];
  const add = (id: string, text: string, placeId: string | null): void => {
    if (!skip.has(id)) out.push({ id, text, placeId });
  };
  const plots = state.plots;

  const ready = plots.filter((p) => isReady(p, now));
  if (ready.length > 0) add('ready', ready.length === 1 ? t('A crop is ready: harvest it.') : t('{n} crops are ready: harvest them.', { n: ready.length }), placeOfPlot(ready[0]!.id));

  if (usedSlots(state.backpack) >= state.backpack.capacity - 1) add('backpack-full', t('Your backpack is nearly full. Store the harvest in the barn, or sell it at the market.'), 'barn');

  if (canSleep(now).ok) add('night', t('It’s night. Sleep in your bed to skip to morning; crops keep growing.'), 'farmhouse');

  if (plots.some((p) => paddyNeedsWater(p, now))) add('pump', t('The paddies are dry. Start the water pump by the embung.'), 'pump');

  const thirsty = plots.filter((p) => p.state.kind === 'planted' && !isPaddy(p.id) && !isWatered(p, now) && !isReady(p, now));
  if (thirsty.length > 0 && state.wateringCan.water === 0) add('can-empty', t('Your watering can is empty. Fill it at the well.'), 'well');
  if (thirsty.length > 0) {
    const n = thirsty.length;
    const pct = Math.round(WATER_SPEEDUP * 100);
    add('thirsty', n === 1 ? t('A crop is thirsty. Water it to make it grow {pct}% faster.', { pct }) : t('{n} crops are thirsty. Water them to make them grow {pct}% faster.', { n, pct }), placeOfPlot(thirsty[0]!.id));
  }

  const field = plots.filter((p) => lowlandField(p.id));
  const seeds = totalSeeds(state.backpack);
  const growing = plots.some((p) => p.state.kind === 'planted');
  if (seeds === 0 && field.some((p) => p.state.kind !== 'planted')) add('no-seeds', t('You’re out of seeds. Buy them at the seed kiosk in the market, or take free ones from the seed crate.'), 'seed-crate');
  if (!growing && field.every((p) => p.state.kind === 'wild')) add('start', t('Start farming: till a plot in the field with the hoe, then plant seeds in it.'), 'field:tropical-lowland');
  if (seeds > 0 && field.some((p) => p.state.kind === 'tilled')) add('empty-plots', t('Tilled plots are waiting. Plant seeds in them.'), 'field:tropical-lowland');

  const produce = summarize(state.backpack).filter((s) => getItem(s.itemId)?.kind === 'produce');
  if (produce.reduce((n, s) => n + s.quantity, 0) >= 6) add('sell', t('Sell some of your harvest at the market for coins.'), 'market');
  if (claimableCount(state) > 0) add('reward', t('A reward is waiting in your Journal.'), null);

  // While crops grow, there is plenty else to do. v1.13: how long the wait is comes first, and
  // the livelier things (fishing, making goods, serving buyers) before chopping wood.
  if (growing) {
    const wait = nextHarvestMs(state, now);
    const when = wait === null ? '' : wait < 60_000 ? t('Next harvest in under a minute.') : t('Next harvest in about {n} min.', { n: Math.round(wait / 60_000) });
    const w = (text: string): string => (when ? `${when} ${text}` : text);
    // v1.10: fishing at the embung.
    if (fishLeft(state, 'embung', now) > 0) add('wait-fish', w(t('While crops grow: go fishing at the landing by the embung.')), 'fishing:embung');
    if (recipesFor('corn-mill').some((r) => handMadeAvailability(state, 'corn-mill', r).ok)) add('wait-make', w(t('While crops grow: make goods by hand at the mill. They sell for more.')), 'corn-mill');
    if (produce.length > 0) add('wait-sell', w(t('While crops grow: serve the buyers at the market stall.')), 'market');
    add('wait-orders', w(t('While crops grow: see what villagers want at the order board.')), 'order-board');
    add('wait-talk', w(t('While crops grow: talk to the villagers. Some have jobs for you.')), 'warung');
    if (produce.some((s) => s.quantity >= 4)) add('wait-compost', w(t('While crops grow: make compost from 4 of any crop at the compost bin.')), 'compost-bin');
    add('wait-chop', w(t('While crops grow: chop trees for wood with the axe. Wood is for building.')), null);
  }
  return out[0] ?? null;
}

/** How long until the first growing crop is ready (v1.13); null when nothing is growing. */
export function nextHarvestMs(state: GameState, now: number): number | null {
  let best: number | null = null;
  for (const p of state.plots) {
    if (p.state.kind !== 'planted' || isReady(p, now)) continue;
    const left = plotRemainingMs(p, now);
    if (best === null || left < best) best = left;
  }
  return best;
}

/**
 * Nothing on the farm needs the farmer now and something is growing (v1.13): the wait the
 * game fills with a suggestion sooner than when the player has simply stopped.
 */
export function waitingOnCrops(state: GameState, now: number): boolean {
  const first = suggestion(state, now, NOTHING_SAID);
  return first !== null && first.id.startsWith('wait-');
}

const NOTHING_SAID: ReadonlySet<string> = new Set();

export interface GuideActivity {
  id: string;
  title: string;
  how: string;
  /** Done at least once on this farm (null: nothing records it). */
  done: boolean | null;
}

/** Everything there is to do, with how, for the Guide (v1.8). */
export function guideActivities(state: GameState, touch: boolean): GuideActivity[] {
  const s = state.stats;
  const pick = (desktop: string, mobile: string): string => (touch ? mobile : desktop);
  const water = Math.round(WATER_SPEEDUP * 100);
  const compost = Math.round(COMPOST_SPEEDUP * 100);
  return [
    { id: 'farm', title: t('Grow crops'), how: pick(t('Till a plot with the hoe, sow the seeds (press E as each is over its hole), water, then harvest. With the Auto tool (1), E always does the right step.'), t('Till a plot with the hoe, sow the seeds (tap as each is over its hole), water, then harvest. With the Auto tool, the action button always does the right step.')), done: s.harvested > 0 },
    { id: 'care', title: t('Water and compost'), how: t('Watering makes a crop grow {water}% faster and compost {compost}% more, and both give more. Fill the can at the well; make compost at the compost bin.', { water, compost }), done: s.watered > 0 && s.fertilized > 0 },
    { id: 'sell', title: t('Sell and buy'), how: t('Serve the buyers who come to the market stall yourself, or sell in bulk to the tengkulak for less. Seeds and saplings are sold at the seed kiosk across the road.'), done: s.sold > 0 },
    { id: 'store', title: t('Store your harvest'), how: t('The barn keeps what your backpack can’t carry.'), done: state.warehouse.storage.stacks.length > 0 },
    { id: 'wood', title: t('Chop trees'), how: pick(t('Pick the axe (6) and hold E by a tree. Wood is for building, and the tree grows back.'), t('Pick the axe and hold the action button by a tree. Wood is for building, and the tree grows back.')), done: Object.keys(state.nature.trees).length > 0 },
    { id: 'weeds', title: t('Clear weeds'), how: pick(t('Pick the sickle (7) and press E by a weed patch. Weeds give fiber.'), t('Pick the sickle and tap the action button by a weed patch. Weeds give fiber.')), done: Object.keys(state.nature.weeds).length > 0 },
    { id: 'rice', title: t('Grow rice'), how: t('Plant rice in the sawah. In the dry season, start the water pump first. When birds come for the rice, pull the tali kaleng.'), done: null },
    { id: 'orders', title: t('Fill orders'), how: t('The order board lists what villagers want. Deliver it for coins and XP.'), done: s.ordersDelivered > 0 },
    { id: 'fish', title: t('Go fishing'), how: pick(t('Stand on a landing by the embung or the kali and press E to cast. When the float bobs, press E to strike, then hold E to reel in and let go while the fish thrashes.'), t('Stand on a landing by the embung or the kali and tap the action button to cast. When the float bobs, tap to strike, then hold the button to reel in and let go while the fish thrashes.')), done: Object.keys(state.fishing.caught).length > 0 },
    { id: 'goods', title: t('Make goods'), how: t('Make goods by hand at the mill and the sambal kitchen: pound, turn, grind or roast. They sell for more. Each new region has a workshop of its own.'), done: s.produced > 0 },
    { id: 'villagers', title: t('Talk to villagers'), how: t('Villagers go about their day around the village. Talk to them for news and jobs.'), done: state.quests.side.length > 0 || state.quests.sideDone.length > 0 },
    { id: 'build', title: t('Build'), how: t('Build, in the Menu (☰), makes coops, pens, torches and paths.'), done: state.structures.length > 0 },
    { id: 'sleep', title: t('Sleep'), how: t('From {time}, sleep in your bed upstairs in the farmhouse to skip to morning.', { time: BEDTIME }), done: null },
    { id: 'explore', title: t('Explore'), how: t('Look around the village for hidden spots, and wild food to forage.'), done: s.discovered > 0 || s.foraged > 0 },
    { id: 'quests', title: t('Quests'), how: t('The Journal shows your main quest. Finish it for a reward and the next step.'), done: s.questsClaimed > 0 },
    { id: 'regions', title: t('New regions'), how: t('Gates lead to new regions with new crops. Open them as you level up.'), done: state.regions.length > 1 },
  ];
}
