import { mark } from '../i18n/i18n';
import type { RoadId } from './lowland';

/**
 * The lowland villagers' days (v1.6). Each villager follows the farm clock: they walk in from
 * the village in the morning, go about their work, have lunch at Mbok Ijah's warung, drop by the
 * market, and walk home along the road in the evening. A pure function of the hour, so after a
 * load or a night's sleep everyone is simply where their day has them.
 */

export type ActivityKind =
  | 'home'
  | 'stall'
  | 'pack'
  | 'cook'
  | 'lunch'
  | 'bench'
  | 'rounds'
  | 'post'
  | 'herd'
  | 'sweep'
  | 'stroll'
  | 'shop'
  | 'visit'
  | 'carry'
  | 'yard';

export interface Activity {
  kind: ActivityKind;
  /** For lunch and resting on the bench: which seat of the warung. */
  seat?: number;
  /** For shopping: which place at the counter. */
  slot?: number;
}

export interface Block {
  /** Game hours, 0–24; a block may wrap past midnight (from > to). */
  from: number;
  to: number;
  activity: Activity;
}

export interface VillagerDay {
  road: RoadId;
  blocks: readonly Block[];
}

const b = (from: number, to: number, kind: ActivityKind, extra: Omit<Activity, 'kind'> = {}): Block => ({ from, to, activity: { kind, ...extra } });

export const SCHEDULES: Readonly<Record<string, VillagerDay>> = {
  'bu-sari': {
    road: 'west',
    blocks: [b(5.75, 11.5, 'stall'), b(11.5, 12.25, 'lunch', { seat: 0 }), b(12.25, 17.25, 'stall'), b(17.25, 17.75, 'pack'), b(17.75, 5.75, 'home')],
  },
  'mbok-ijah': {
    road: 'west',
    blocks: [b(5.25, 19.5, 'cook'), b(19.5, 5.25, 'home')],
  },
  'pak-budi': {
    road: 'north',
    blocks: [b(6, 7, 'yard'), b(7, 10.5, 'carry'), b(10.5, 11.25, 'yard'), b(11.25, 12, 'lunch', { seat: 1 }), b(12, 14, 'yard'), b(14, 16, 'carry'), b(16, 17.25, 'yard'), b(17.25, 6, 'home')],
  },
  'pak-darto': {
    road: 'west',
    blocks: [b(6.5, 10.5, 'rounds'), b(10.5, 12.25, 'post'), b(12.25, 13, 'lunch', { seat: 0 }), b(13, 15.5, 'post'), b(15.5, 16.25, 'shop', { slot: 0 }), b(16.25, 17.5, 'rounds'), b(17.5, 6.5, 'home')],
  },
  'kang-asep': {
    road: 'east',
    // His goats graze far out in the east meadow, so he sets off for lunch a little earlier.
    blocks: [b(6, 12, 'herd'), b(12, 13, 'lunch', { seat: 1 }), b(13, 17, 'herd'), b(17, 6, 'home')],
  },
  'bu-ratna': {
    road: 'west',
    blocks: [
      b(6.25, 8, 'sweep'),
      b(8, 9.5, 'stroll'),
      b(9.5, 10.25, 'shop', { slot: 1 }),
      b(10.25, 12.25, 'visit'),
      b(12.25, 13, 'lunch', { seat: 2 }),
      b(13, 14.5, 'bench', { seat: 2 }),
      b(14.5, 16.5, 'stroll'),
      b(16.5, 17.25, 'visit'),
      b(17.25, 6.25, 'home'),
    ],
  },
};

function inBlock(block: Block, hour: number): boolean {
  return block.from <= block.to ? hour >= block.from && hour < block.to : hour >= block.from || hour < block.to;
}

/** What a villager is doing at a game hour, or null for villagers without a schedule. */
export function blockAt(npcId: string, hour: number): Block | null {
  const day = SCHEDULES[npcId];
  if (!day) return null;
  const h = ((hour % 24) + 24) % 24;
  return day.blocks.find((block) => inBlock(block, h)) ?? null;
}

/** Things done under a roof, which a shower doesn't interrupt. */
export function isCovered(kind: ActivityKind): boolean {
  return kind === 'cook' || kind === 'lunch' || kind === 'bench' || kind === 'home';
}

/** Things that carry on in the rain, moved under cover (Bu Sari keeps her stall from behind the counter). */
export function movesUnderCover(kind: ActivityKind): boolean {
  return kind === 'stall' || kind === 'pack';
}

/** What the villager panel says someone is doing. */
export const ACTIVITY_LABELS: Readonly<Record<ActivityKind | 'shelter' | 'chat', string>> = {
  home: mark('Gone home for the night'),
  stall: mark('Minding the stall'),
  pack: mark('Packing up the stall'),
  cook: mark('Cooking at the warung'),
  lunch: mark('Having lunch at the warung'),
  bench: mark('Resting at the warung'),
  rounds: mark('Walking round the farm'),
  post: mark('Waiting by the farmhouse'),
  herd: mark('Herding the goats'),
  sweep: mark('Sweeping the yard'),
  stroll: mark('Out for a walk'),
  shop: mark('Shopping at the market'),
  visit: mark('Chatting at the warung'),
  carry: mark('Carrying flour to the market'),
  yard: mark('Tying sacks at the mill'),
  shelter: mark('Sheltering from the rain'),
  chat: mark('Having a chat'),
};

/**
 * The worker's day (v1.6): out of the hut in the morning, a lunch break, back to rest in the
 * evening. Field workers in the lowland take a basket of the harvest to the barn twice a day.
 */
export type WorkerPhase = 'rest' | 'work' | 'break' | 'deliver';

export function workerPhaseAt(hour: number, deliversToBarn: boolean): WorkerPhase {
  const h = ((hour % 24) + 24) % 24;
  if (h < 5.75 || h >= 17.5) return 'rest';
  if (h >= 12 && h < 12.75) return 'break';
  if (deliversToBarn && ((h >= 10 && h < 10.5) || (h >= 15 && h < 15.5))) return 'deliver';
  return 'work';
}
