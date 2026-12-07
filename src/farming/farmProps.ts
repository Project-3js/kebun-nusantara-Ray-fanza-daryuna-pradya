import { t } from '../i18n/i18n';
import { COMPOST_RECIPE, SEED_CRATE } from '../config/gameConfig';
import { getCrop } from '../config/crops';
import { FERTILIZER_ITEM_ID, getItem } from '../config/items';
import { applyDeltas, summarize, type Container } from '../inventory/inventory';

/** Rules for the seed crate and compost bin that sit beside the field. */

export type PropResult = { ok: true; backpack: Container; message: string } | { ok: false; message: string };

export function totalSeeds(backpack: Container): number {
  return summarize(backpack)
    .filter((s) => getItem(s.itemId)?.kind === 'seed')
    .reduce((sum, s) => sum + s.quantity, 0);
}

export function seedCrateAvailable(backpack: Container): boolean {
  return totalSeeds(backpack) < SEED_CRATE.availableBelow;
}

/** Free seeds, so running out of seeds can never stop the player from farming. */
export function claimSeedCrate(backpack: Container): PropResult {
  if (!seedCrateAvailable(backpack)) return { ok: false, message: t('The crate refills when you’re nearly out of seeds.') };
  const crop = getCrop(SEED_CRATE.cropId);
  if (!crop) return { ok: false, message: t('The crate is empty.') };
  const result = applyDeltas(backpack, [{ itemId: crop.seed.itemId, delta: SEED_CRATE.grantQuantity }]);
  if (!result.ok) return { ok: false, message: t('Your backpack is full.') };
  return { ok: true, backpack: result.container, message: t('+{n} {crop} seeds', { n: SEED_CRATE.grantQuantity, crop: t(crop.displayName).toLowerCase() }) };
}

/** The produce stack the compost bin would use: the most plentiful crop with enough to spare. */
export function compostCandidate(backpack: Container): { itemId: string; name: string } | null {
  const produce = summarize(backpack)
    .filter((s) => getItem(s.itemId)?.kind === 'produce' && s.quantity >= COMPOST_RECIPE.produceRequired)
    .sort((a, b) => b.quantity - a.quantity);
  const first = produce[0];
  if (!first) return null;
  return { itemId: first.itemId, name: getItem(first.itemId)?.name ?? first.itemId };
}

export function makeCompost(backpack: Container): PropResult {
  const candidate = compostCandidate(backpack);
  if (!candidate) return { ok: false, message: t('Compost needs {n} of one crop.', { n: COMPOST_RECIPE.produceRequired }) };
  const result = applyDeltas(backpack, [
    { itemId: candidate.itemId, delta: -COMPOST_RECIPE.produceRequired },
    { itemId: FERTILIZER_ITEM_ID, delta: COMPOST_RECIPE.fertilizerOutput },
  ]);
  if (!result.ok) return { ok: false, message: t('Your backpack is full.') };
  return { ok: true, backpack: result.container, message: t('+{n} compost', { n: COMPOST_RECIPE.fertilizerOutput }) };
}
