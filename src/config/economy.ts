/** Economy tuning. All values are data so balancing never needs code changes. */

export const STARTING_COINS = 60;

/** Until levels arrive in Phase 3, the player is treated as level 1. */
export const PLAYER_LEVEL = 1;

export interface WarehouseLevel {
  /** Item stacks (slots) the warehouse holds. */
  capacity: number;
  upgradeCost: number | null;
}

export const WAREHOUSE_LEVELS: readonly WarehouseLevel[] = [
  { capacity: 16, upgradeCost: 120 },
  { capacity: 24, upgradeCost: 300 },
  { capacity: 32, upgradeCost: 600 },
  { capacity: 40, upgradeCost: null },
];

export const ORDERS = {
  slots: 3,
  /** A fresh order arrives this long after one is delivered or set aside. */
  refillAfterDeliveryMs: 30_000,
  refillAfterDiscardMs: 60_000,
  /** Orders pay better than the market. */
  rewardMultiplier: 1.4,
  rewardBonus: 5,
} as const;

export const REQUESTERS: readonly string[] = [
  'Bu Sari',
  'Pak Budi',
  'Warung Mbok Ijah',
  'Pak Made',
  'Bu Ratna',
  'Koperasi Desa',
  'Kang Asep',
  'Bu Lestari',
  'Pak Yohanes',
  'Ci Mei',
];
