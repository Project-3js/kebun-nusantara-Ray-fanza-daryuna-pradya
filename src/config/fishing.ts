import { mark } from '../i18n/i18n';

/**
 * Fishing (v1.10): a different thing to do besides farming, at the embung and the kali. The
 * farmer casts from a fishing spot, waits for the float to bob, strikes, then reels in by
 * stopping a needle in a green zone. Which fish bites depends on the water, the hour and the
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

export const FISHING = {
  /** Fish a spot gives each day; it fills again the next morning. */
  perSpotPerDay: 5,
  /** Seconds from the cast until a bite, at least and at most. */
  biteDelay: [3, 7] as const,
  /** Seconds to strike once the float bobs. */
  strikeWindow: 1.8,
  /** Seconds the reel needle keeps going before the fish gets away. */
  reelTime: 5,
  /** How likely each kind is, among those that can bite. */
  rarityWeight: { common: 60, uncommon: 26, rare: 9 } as Record<FishRarity, number>,
  /** The green zone (share of the bar) and the needle's time across and back (seconds). */
  reel: {
    common: { zone: 0.36, period: 1.9 },
    uncommon: { zone: 0.27, period: 1.5 },
    rare: { zone: 0.2, period: 1.15 },
  } as Record<FishRarity, { zone: number; period: number }>,
  xp: { common: 3, uncommon: 6, rare: 10 } as Record<FishRarity, number>,
} as const;
