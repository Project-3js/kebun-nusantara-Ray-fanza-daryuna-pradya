import { mark } from '../i18n/i18n';

/**
 * Fishing (v1.10): a different thing to do besides farming, at the embung and the kali. The
 * farmer casts from a fishing spot, waits for the float to bob, strikes, then reels the fish in
 * by holding the button and letting go while it thrashes (v1.11). The catch is shown before it
 * goes in the bag or back in the water. Which fish bites depends on the water, the hour and the
 * season; each spot gives a few fish a day, so fishing adds to the farm rather than replacing it.
 */

export type FishWater = 'embung' | 'kali' | 'kali-selatan';
export type FishRarity = 'common' | 'uncommon' | 'rare';

export interface FishDefinition {
  id: string;
  name: string;
  /** Where it lives. */
  waters: readonly FishWater[];
  /** When it bites: by day (6:00–18:00), at night, or any time. */
  hours: 'day' | 'night' | 'any';
  /** Only in this season, if set. */
  season?: 'rainy' | 'dry';
  rarity: FishRarity;
  /** Coins at the market. */
  sellPrice: number;
  /** Colours for its picture and its catch: body, back, belly. */
  colors: { body: string; back: string; belly: string };
  /** Its shape in pictures. */
  shape: 'fish' | 'long' | 'eel' | 'prawn';
  /** Where and when to look, for the Journal. */
  hint: string;
}

export const FISH: readonly FishDefinition[] = [
  { id: 'ikan-mas', name: mark('Carp'), waters: ['embung'], hours: 'any', rarity: 'common', sellPrice: 18, colors: { body: '#e8a23a', back: '#c9762a', belly: '#f6d58c' }, shape: 'fish', hint: mark('The embung, any time.') },
  { id: 'nila', name: mark('Tilapia'), waters: ['embung'], hours: 'day', rarity: 'common', sellPrice: 16, colors: { body: '#8f9aa0', back: '#5e6b72', belly: '#d9dfe1' }, shape: 'fish', hint: mark('The embung, by day.') },
  { id: 'lele', name: mark('Catfish'), waters: ['embung', 'kali-selatan'], hours: 'night', rarity: 'common', sellPrice: 20, colors: { body: '#6b5a4a', back: '#3f342b', belly: '#b9a48a' }, shape: 'long', hint: mark('The embung or the southern kali, at night.') },
  { id: 'gurame', name: mark('Gourami'), waters: ['embung'], hours: 'day', rarity: 'rare', sellPrice: 60, colors: { body: '#b7a36a', back: '#7d6d3e', belly: '#efe2b4' }, shape: 'fish', hint: mark('The embung, by day. Rare.') },
  { id: 'wader', name: mark('Wader minnow'), waters: ['kali', 'kali-selatan'], hours: 'day', rarity: 'common', sellPrice: 10, colors: { body: '#c7d3d6', back: '#7c9198', belly: '#f1f5f5' }, shape: 'long', hint: mark('Either kali, by day.') },
  { id: 'belut', name: mark('Eel'), waters: ['kali', 'kali-selatan'], hours: 'night', rarity: 'uncommon', sellPrice: 32, colors: { body: '#7a6a3a', back: '#4e4424', belly: '#c9b77a' }, shape: 'eel', hint: mark('Either kali, at night.') },
  { id: 'gabus', name: mark('Snakehead'), waters: ['kali-selatan'], hours: 'any', season: 'rainy', rarity: 'uncommon', sellPrice: 38, colors: { body: '#5d6a4a', back: '#33402b', belly: '#c9cfa8' }, shape: 'long', hint: mark('The southern kali, which only runs in the rainy season.') },
  { id: 'udang-galah', name: mark('River prawn'), waters: ['kali'], hours: 'any', rarity: 'rare', sellPrice: 70, colors: { body: '#5f86a8', back: '#355a7a', belly: '#b8d0e2' }, shape: 'prawn', hint: mark('The kali from the spring, any time. Rare.') },
];

const FISH_INDEX = new Map(FISH.map((f) => [f.id, f]));

export function getFish(id: string): FishDefinition | undefined {
  return FISH_INDEX.get(id);
}

export interface FishingSpot {
  id: string;
  name: string;
  water: FishWater;
  /** Where the farmer stands to fish, and the marker (a little plank landing) beside it. */
  stand: { x: number; z: number };
  /** Where the float lands, on the water. */
  bob: { x: number; z: number };
}

/**
 * The spots (v1.10), each on ground where nothing can be built (beside the kali's banks or the
 * embung's outlet; see tests/unit/fishing.test.ts), so no saved building is ever in the way.
 */
export const FISHING_SPOTS: readonly FishingSpot[] = [
  { id: 'embung', name: mark('Embung fishing spot'), water: 'embung', stand: { x: 17.6, z: 21.6 }, bob: { x: 19.0, z: 19.6 } },
  { id: 'kali-timur', name: mark('Kali fishing spot'), water: 'kali', stand: { x: 38.9, z: 14.5 }, bob: { x: 39.05, z: 16.05 } },
  { id: 'kali-selatan', name: mark('Southern kali fishing spot'), water: 'kali-selatan', stand: { x: 16.7, z: 40.1 }, bob: { x: 18.4, z: 40.45 } },
];

export function getFishingSpot(id: string): FishingSpot | undefined {
  return FISHING_SPOTS.find((s) => s.id === id);
}

/**
 * How a fish fights on the line (v1.11). Holding the button reels it in; while it thrashes,
 * holding pulls the line tight and letting go lets it run a little. Per second, as shares of
 * the distance (1 = out at the float) or of the line's strength (1 = it snaps).
 */
export interface TugProfile {
  /** Reeled in while holding and the fish is calm. */
  reel: number;
  /** Tension added while holding against a full thrash. */
  pull: number;
  /** Tension let off while not holding. */
  slack: number;
  /** The fish swims off while not held: when calm, and in a full thrash. */
  drift: number;
  run: number;
  /** Seconds calm between thrashes, and seconds a thrash lasts, least and most. */
  calm: readonly [number, number];
  burst: readonly [number, number];
}

export const FISHING = {
  /** Fish a spot gives each day; it fills again the next morning. */
  perSpotPerDay: 5,
  /** Seconds from the cast until a bite, at least and at most. */
  biteDelay: [3, 7] as const,
  /** Seconds to strike once the float bobs. */
  strikeWindow: 1.8,
  /** How likely each kind is, among those that can bite. */
  rarityWeight: { common: 60, uncommon: 26, rare: 9 } as Record<FishRarity, number>,
  /**
   * The tug (v1.11). A struck fish starts at `start` of the way out; it is landed at 0 and gets
   * away at 1. Holding while calm settles the line to `base` tension. Each thrash is shown for
   * `warn` seconds (the rod twitches) before it pulls, and reaches full strength over `ramp`
   * seconds, at 75–100% of the fish's `pull`. Tuned by simulation (tests/unit/fishing.test.ts):
   * a common fish forgives a slow hand, a rare one wants you to let go within about 0.8 s,
   * and holding all the way snaps the line on all but the luckiest common fish.
   */
  tug: {
    start: 0.8,
    base: 0.25,
    warn: 0.3,
    ramp: 0.25,
    common: { reel: 0.25, pull: 1.2, slack: 0.8, drift: 0.04, run: 0.08, calm: [1.0, 2.0], burst: [0.7, 1.0] },
    uncommon: { reel: 0.22, pull: 1.5, slack: 0.8, drift: 0.05, run: 0.1, calm: [1.0, 1.9], burst: [0.8, 1.1] },
    rare: { reel: 0.24, pull: 2.0, slack: 0.8, drift: 0.06, run: 0.12, calm: [0.9, 1.7], burst: [0.8, 1.2] },
  } as { start: number; base: number; warn: number; ramp: number } & Record<FishRarity, TugProfile>,
  xp: { common: 3, uncommon: 6, rare: 10 } as Record<FishRarity, number>,
} as const;
