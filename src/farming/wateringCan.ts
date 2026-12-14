/**
 * The farmer's watering can (v1.2). Each watering by hand uses one canful's worth; the can is
 * filled at the well by the farmhouse. Rain and hired workers water crops without it.
 */

import { t } from '../i18n/i18n';

export interface WateringCan {
  /** Waterings left, 0…CAN_CAPACITY. */
  water: number;
}

/** Enough for most of the home field, or all of another region's plots, on one fill. */
export const CAN_CAPACITY = 10;

export const CAN_EMPTY_MESSAGE = 'The watering can is empty. Fill it at the well near the farmhouse.';
export const CAN_FULL_MESSAGE = 'Your watering can is already full.';

export function fullCan(): WateringCan {
  return { water: CAN_CAPACITY };
}

export function isValidCan(v: unknown): v is WateringCan {
  if (typeof v !== 'object' || v === null) return false;
  const water = (v as { water?: unknown }).water;
  return Number.isInteger(water) && (water as number) >= 0 && (water as number) <= CAN_CAPACITY;
}

export type FillResult = { ok: true; can: WateringCan; added: number; message: string } | { ok: false; message: string };

/** Fills the can to the brim at the well. A full can is left as it is. */
export function fillCan(can: WateringCan): FillResult {
  if (can.water >= CAN_CAPACITY) return { ok: false, message: t(CAN_FULL_MESSAGE) };
  return { ok: true, can: fullCan(), added: CAN_CAPACITY - can.water, message: t('Watering can filled ({n}/{max}).', { n: CAN_CAPACITY, max: CAN_CAPACITY }) };
}

/** Uses one watering's worth, or refuses when the can is empty. */
export function pourWater(can: WateringCan): { ok: true; can: WateringCan } | { ok: false; message: string } {
  if (can.water <= 0) return { ok: false, message: t(CAN_EMPTY_MESSAGE) };
  return { ok: true, can: { water: can.water - 1 } };
}
