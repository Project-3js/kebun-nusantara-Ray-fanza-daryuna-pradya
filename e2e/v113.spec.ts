import { expect, test, type Page } from '@playwright/test';
import { plotLayout, slotFor } from '../src/config/gameConfig';
import { getCrop } from '../src/config/crops';
import { SOW, sowHole } from '../src/crafting/minigames';
import { STAND, advanceGameTime, callBuyer, continueFromPreparedSave, enableDiagnostics, patchSaveAndContinue, readSaved, readSavedJson, serveBuyer, sowSeeds, watchErrors } from './helpers';

/**
 * v1.13, after the mentor's second look: a seed that misses its hole is lost (and the hole waits
 * for another), the village has roads, a gapura on each road out and street lamps that light up
 * at night, the level and saving moved into the Menu, buyers of different kinds, and the game
 * says how long the wait is while crops grow.
 */

type Light = { id: string | null; intensity: number };
type Debug = {
  now(): number;
  advanceTime(ms: number): number;
  open(id: string): void;
  sowAt(ms: number): { filled: number; misses: number } | null;
  lights(): { budget: number; sources: string[]; lights: Light[] };
  nextBuyerKind(kind: string): void;
  hint(): { id: string; kind: string; text: string } | null;
  idle(): void;
};
const debug = <T>(page: Page, fn: (d: Debug) => T): Promise<T> => page.evaluate(`(${fn.toString()})(window.__kebunDebug)`) as Promise<T>;

const FIELD = slotFor('plot-0-0')!;
const FIELD_INDEX = plotLayout().findIndex((s) => s.id === 'plot-0-0');
const tilledField = (): Array<{ id: string; state: unknown }> => plotLayout().map((s) => ({ id: s.id, state: s.id === 'plot-0-0' ? { kind: 'tilled' } : { kind: 'wild' } }));
const STATS = { tilled: 0, planted: 0, watered: 0, fertilized: 0, harvested: 0, sold: 0, ordersDelivered: 0, produced: 0, foraged: 0, discovered: 0, questsClaimed: 0 };

/** Moves the farm clock on to the given hour. */
async function goToHour(page: Page, hour: number): Promise<void> {
  const day = 24 * 60_000;
  const now = await debug(page, (d) => d.advanceTime(0));
  await advanceGameTime(page, (hour * 60_000 - (now % day) + day) % day || day);
}

test.describe('desktop', () => {
  test.skip(({ isMobile }) => isMobile, 'keyboard and mouse');

  test('sowing: a seed beside its hole is lost and the hole waits for another; out of seeds, the sowing ends', async ({ page }) => {
    const errors = watchErrors(page);
    await enableDiagnostics(page);
    await continueFromPreparedSave(page, { x: FIELD.x, z: FIELD.z, facing: 0, items: [{ itemId: 'seed-corn', quantity: 2 }], data: { plots: tilledField() } });
    const prompt = page.locator('.action-touch');
    await expect(prompt).toContainText('Plant corn');
    await page.keyboard.press('KeyE');
    const bar = page.getByRole('status', { name: 'Sowing' });
    await expect(bar).toContainText('Seed 1 of 3');
    const seeds = page.getByRole('button', { name: 'Seeds: Corn' });
    await expect(seeds).toContainText('2');

    // Pressed with the seed far from its hole (at the middle of the row, the first hole being at
    // a fifth of it): lost, and still the first hole.
    const P = SOW.periodMs;
    const sowAt = (ms: number): Promise<{ filled: number; misses: number } | null> => page.evaluate((at) => (window as unknown as { __kebunDebug: Debug }).__kebunDebug.sowAt(at), ms);
    expect(await sowAt(0.25 * P)).toEqual({ filled: 0, misses: 1 });
    await expect(bar).toContainText('Missed: −1 seed');
    await expect(bar).toContainText('1 lost');
    await expect(bar).toContainText('Seed 1 of 3');
    await expect(prompt).toContainText('Sow seed 1 of 3');
    await expect(seeds).toContainText('1');

    // Then all three over their holes (on the next swing): planted, with a smaller head start.
    const before = await debug(page, (d) => d.now());
    for (let seed = 0; seed < SOW.seeds; seed += 1) {
      const at = P + (sowHole(seed) * P) / 2;
      const r = await sowAt(at);
      if (seed < SOW.seeds - 1) expect(r).toEqual({ filled: seed + 1, misses: 1 });
    }
    await expect(bar).toBeHidden();
    await expect(page.locator('.toast').filter({ hasText: 'Sown, one seed lost: a small head start.' })).toBeVisible();
    await expect.poll(() => readSavedJson(page, `plots.${FIELD_INDEX}.state.kind`)).toBe('planted');
    const plantedAt = (await readSavedJson(page, `plots.${FIELD_INDEX}.state.plantedAt`)) as number;
    const growMs = getCrop('corn')!.growthDurationSec * 1000;
    expect(before - plantedAt).toBeGreaterThan(growMs * 0.05 - 2_000);
    expect(before - plantedAt).toBeLessThan(growMs * 0.05 + 2_000);
    // One lost, one planted: none left.
    await expect.poll(() => readSavedJson(page, 'backpack.stacks')).toEqual([]);

    // One seed only, and it misses: lost, and with none left the sowing ends; the plot waits.
    await patchSaveAndContinue(page, { x: FIELD.x, z: FIELD.z, facing: 0, items: [{ itemId: 'seed-corn', quantity: 1 }], data: { plots: tilledField() } });
    await expect(prompt).toContainText('Plant corn');
    await page.keyboard.press('KeyE');
    await expect(bar).toBeVisible();
    expect(await sowAt(0.25 * P)).toBeNull();
    await expect(bar).toBeHidden();
    await expect(page.locator('.toast').filter({ hasText: 'Out of seeds: the ones that missed their holes are lost.' })).toBeVisible();
    await expect.poll(() => readSavedJson(page, 'backpack.stacks')).toEqual([]);
    expect(await readSavedJson(page, `plots.${FIELD_INDEX}.state.kind`)).toBe('tilled');
    expect(errors).toEqual([]);
  });

  test('sowing by pressing E in time: every seed in its hole', async ({ page }) => {
    const errors = watchErrors(page);
    await enableDiagnostics(page);
    await continueFromPreparedSave(page, { x: FIELD.x, z: FIELD.z, facing: 0, items: [{ itemId: 'seed-corn', quantity: 3 }], data: { plots: tilledField() } });
    await expect(page.locator('.action-touch')).toContainText('Plant corn');
    await page.keyboard.press('KeyE');
    await sowSeeds(page);
    await expect(page.locator('.toast').filter({ hasText: 'Every seed in its hole! It gets a head start.' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Seeds: Corn' })).toContainText('2');
    expect(errors).toEqual([]);
  });

  test('the village: street lamps light up at night and share the real lights with torches', async ({ page }) => {
    const errors = watchErrors(page);
    await enableDiagnostics(page);
    await continueFromPreparedSave(page, { ...STAND.mill });
    const sources = (await debug(page, (d) => d.lights())).sources;
    expect(sources.filter((s) => s.startsWith('village:lamp:')).length).toBeGreaterThanOrEqual(10);
    expect(sources).toEqual(expect.arrayContaining(['village:gapura:west', 'village:gapura:east', 'village:gapura:north']));
    await goToHour(page, 22);
    await expect(page.locator('.env-pill')).toContainText('22:');
    // Low graphics (as in all tests): one real light, on the lamp by the mill, nearest the farmer.
    await expect.poll(async () => (await debug(page, (d) => d.lights())).lights[0]!.intensity).toBeGreaterThan(3);
    expect((await debug(page, (d) => d.lights())).lights[0]!.id).toBe('village:lamp:mill');
    await goToHour(page, 12);
    await expect.poll(async () => (await debug(page, (d) => d.lights())).lights[0]!.intensity).toBe(0);
    expect(errors).toEqual([]);
  });

  test('the top bar keeps coins and the weather; the level and saving are in the Menu', async ({ page }) => {
    const errors = watchErrors(page);
    await enableDiagnostics(page);
    await continueFromPreparedSave(page, { ...STAND.barn });
    const topLeft = page.locator('.topbar__left');
    await expect(topLeft.locator('.coin-pill')).toBeVisible();
    await expect(topLeft.locator('.env-pill')).toBeVisible();
    await expect(topLeft.locator(':scope > *')).toHaveCount(2);
    await page.getByRole('button', { name: /^Menu/ }).click();
    const status = page.locator('.menu-status');
    await expect(status).toContainText('Level 1');
    await expect(status).toContainText('XP to the next level');
    await expect(status).toContainText('Saved automatically');
    expect(errors).toEqual([]);
  });

  test('buyers: once the stall is known, a bulk buyer wants a lot and pays a bonus for the lot', async ({ page }) => {
    const errors = watchErrors(page);
    await enableDiagnostics(page);
    await continueFromPreparedSave(page, { ...STAND.market, items: [{ itemId: 'corn', quantity: 12 }], data: { stats: { ...STATS, sold: 10 } } });
    await debug(page, (d) => d.open('market'));
    const stall = page.getByRole('dialog', { name: 'Market stall' });
    // v1.14: called straight to the counter (they walk up from the gapura otherwise).
    await callBuyer(page, 'bulk');
    const buyer = stall.getByRole('region', { name: /^Buyer: / });
    await expect(buyer).toBeVisible();
    await expect(buyer).toContainText('Buys in bulk');
    const bonusText = (await buyer.locator('.buyer__tip').textContent()) ?? '';
    const bonus = Number(/\+(\d+)/.exec(bonusText)?.[1] ?? NaN);
    expect(bonus).toBeGreaterThan(0);
    const coins = await readSaved(page, 'coins');
    const sold = await serveBuyer(page);
    expect(sold.quantity).toBeGreaterThanOrEqual(5);
    await expect.poll(() => readSaved(page, 'coins')).toBe(coins + sold.quantity * sold.offer + bonus);
    expect(errors).toEqual([]);
  });

  test('while crops grow, the game says how long the wait is and what to do meanwhile', async ({ page }) => {
    const errors = watchErrors(page);
    await enableDiagnostics(page);
    // Tomatoes: three minutes to grow, long enough to be waiting.
    await continueFromPreparedSave(page, { x: FIELD.x, z: FIELD.z, facing: 0, items: [{ itemId: 'seed-tomato', quantity: 3 }], data: { plots: tilledField(), selectedSeedCropId: 'tomato' }, hour: 10 });
    const prompt = page.locator('.action-touch');
    await expect(prompt).toContainText('Plant tomato');
    await page.keyboard.press('KeyE');
    await sowSeeds(page);
    // Watered with the Auto tool (unless the rain did it): nothing left to do but wait.
    await expect(prompt).toContainText(/Water|Growing/);
    if ((await prompt.textContent())?.includes('Water')) {
      await page.keyboard.press('KeyE');
      await expect(prompt).toContainText('Growing');
    }
    await expect.poll(async () => (await debug(page, (d) => d.hint()))?.kind, { timeout: 45_000 }).toBe('suggest');
    expect((await debug(page, (d) => d.hint()))!.text).toMatch(/^Next harvest in (about \d+ min|under a minute)\. While crops grow: /);
    expect(errors).toEqual([]);
  });
});

test.describe('phone', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch');

  test('sow by tapping the row in time, then a buyer in a hurry is served by tapping', async ({ page }) => {
    const errors = watchErrors(page);
    await enableDiagnostics(page);
    await continueFromPreparedSave(page, { x: FIELD.x, z: FIELD.z, facing: 0, items: [{ itemId: 'seed-corn', quantity: 3 }, { itemId: 'corn', quantity: 4 }], data: { plots: tilledField(), stats: { ...STATS, sold: 10 } } });
    const action = page.locator('.action-button');
    await expect(action).toHaveAttribute('aria-label', 'Plant corn');
    await action.tap();
    await sowSeeds(page);
    await expect(page.locator('.toast').filter({ hasText: 'Every seed in its hole! It gets a head start.' })).toBeVisible();
    await expect.poll(() => readSavedJson(page, `plots.${FIELD_INDEX}.state.kind`)).toBe('planted');

    await debug(page, (d) => d.open('market'));
    const stall = page.getByRole('dialog', { name: 'Market stall' });
    // v1.14: called straight to the counter (they walk up from the gapura otherwise).
    await callBuyer(page, 'hurried');
    const buyer = stall.getByRole('region', { name: /^Buyer: / });
    await expect(buyer).toContainText('In a hurry');
    const sold = await serveBuyer(page);
    expect(sold.quantity).toBeLessThanOrEqual(2);
    expect(errors).toEqual([]);
  });
});
