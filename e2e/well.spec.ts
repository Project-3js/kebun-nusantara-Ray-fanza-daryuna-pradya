import { expect, test, type Page } from '@playwright/test';
import { continueFromPreparedSave, enableDiagnostics, moveToDryWeather, readSavedJson, watchErrors, sowSeeds } from './helpers';

type Well = { water: number | null; busy: boolean; depth: number; full: boolean; pose: string };
type Debug = { well(): Well; toScreen(x: number, z: number, lift?: number): { x: number; y: number }; lookToward(x: number, z: number): void };
const well = (page: Page): Promise<Well> => page.evaluate(() => (window as unknown as { __kebunDebug: Debug }).__kebunDebug.well());
/** Where a point of the world is on screen, after turning the camera towards it and letting it settle. */
async function toScreen(page: Page, x: number, z: number, lift = 0): Promise<{ x: number; y: number }> {
  await page.evaluate(([px, pz]) => (window as unknown as { __kebunDebug: Debug }).__kebunDebug.lookToward(px!, pz!), [x, z] as const);
  await page.waitForTimeout(700);
  return page.evaluate(([px, pz, l]) => (window as unknown as { __kebunDebug: Debug }).__kebunDebug.toScreen(px!, pz!, l), [x, z, lift] as const);
}

const WELL = { x: -7.2, z: -4.2 };
/** The first plot of the home field, which the farmer faces at the start. */
const PLOT_0 = { x: -1.9, z: 1.4 };
const EMPTY = 'The watering can is empty. Fill it at the well near the farmhouse.';

/** Starts at the field gate with an empty watering can, on a dry day, with plot 0 planted. */
async function emptyCanWithPlantedPlot(page: Page, touch: boolean): Promise<void> {
  await enableDiagnostics(page);
  await continueFromPreparedSave(page, { x: -1.9, z: -0.15, facing: 0, data: { wateringCan: { water: 0 } } });
  // Rain would water the crop for us.
  await moveToDryWeather(page);
  if (touch) {
    const action = page.locator('.action-button');
    await expect(action).toHaveAttribute('aria-label', 'Till soil');
    await action.tap();
    await expect(action).toHaveAttribute('aria-label', 'Plant corn');
    await action.tap();
    await sowSeeds(page);
  } else {
    const prompt = page.locator('.action-touch');
    await expect(prompt).toContainText('Till soil');
    await page.keyboard.press('KeyE');
    await expect(prompt).toContainText('Plant corn');
    await page.keyboard.press('KeyE');
    await sowSeeds(page);
  }
}

test.describe('desktop: the well', () => {
  test.skip(({ isMobile }) => isMobile, 'keyboard and mouse');

  test('an empty can cannot water; the well fills it (the bucket goes down and comes up full), and watering uses it', async ({ page }) => {
    const errors = watchErrors(page);
    await emptyCanWithPlantedPlot(page, false);
    const prompt = page.locator('.action-touch');
    const can = page.getByRole('toolbar', { name: 'Tools' }).getByRole('button', { name: /^Water: / });
    await expect(can).toHaveAccessibleName('Water: 0 of 10 left');
    await expect(can.locator('.tool__badge')).toHaveText('0');
    await expect(can.locator('.tool__badge')).toHaveClass(/is-empty/);
    // With nothing in the can, the Auto tool offers the compost first.
    await expect(prompt).toContainText('Add compost');
    // With the Water tool, watering is offered but refused, pointing to the well.
    await page.keyboard.press('Digit4');
    await expect(can).toHaveAttribute('aria-pressed', 'true');
    await expect(prompt).toContainText('Water');
    await expect(prompt).toContainText(EMPTY);
    await page.keyboard.press('KeyE');
    await expect(page.locator('.toast').filter({ hasText: EMPTY })).toHaveCount(1);
    expect(await readSavedJson(page, 'plots.0.state.wateredAt')).toBeNull();

    // Click the well: the farmer walks there.
    const w = await toScreen(page, WELL.x, WELL.z, 1.0);
    // Right into the well's open mouth: that counts as the well too.
    await page.mouse.click(w.x, w.y);
    await expect(prompt).toContainText('Fill the watering can (0/10)', { timeout: 20_000 });
    await page.keyboard.press('KeyE');
    await expect(page.locator('.toast').filter({ hasText: 'Watering can filled (10/10).' })).toHaveCount(1);
    // The bucket goes down into the well and comes up full while the farmer holds out the can.
    await expect.poll(async () => (await well(page)).busy).toBe(true);
    await expect.poll(async () => (await well(page)).full, { intervals: [50] }).toBe(true);
    await expect.poll(async () => (await well(page)).busy).toBe(false);
    expect((await well(page)).water).toBe(10);
    await expect(can).toHaveAccessibleName('Water: 10 of 10 left');
    await expect.poll(() => readSavedJson(page, 'wateringCan.water')).toBe(10);
    // Full already: it says so and nothing happens.
    await expect(prompt).toContainText('Your watering can is full (10/10).');
    await page.keyboard.press('KeyE');
    await expect(page.locator('.toast').filter({ hasText: 'Your watering can is already full.' })).toHaveCount(1);
    expect((await well(page)).busy).toBe(false);

    // Back to the plot: watering now works and uses one.
    const p = await toScreen(page, PLOT_0.x, PLOT_0.z, 0.2);
    await page.mouse.click(p.x, p.y);
    await expect(prompt).toContainText('Water', { timeout: 20_000 });
    await expect(prompt).not.toContainText(EMPTY);
    await page.keyboard.press('KeyE');
    await expect(can).toHaveAccessibleName('Water: 9 of 10 left');
    await expect.poll(() => readSavedJson(page, 'plots.0.state.wateredAt')).not.toBeNull();
    await expect.poll(() => readSavedJson(page, 'wateringCan.water')).toBe(9);
    expect(errors).toEqual([]);
  });
});

test.describe('phone: the well', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch');

  test('tap the well to walk there, fill the can with the action button, and water by tap', async ({ page }) => {
    const errors = watchErrors(page);
    await emptyCanWithPlantedPlot(page, true);
    const action = page.locator('.action-button');
    await expect(action).toHaveAttribute('aria-label', 'Add compost');
    await page.getByRole('button', { name: 'Water: 0 of 10 left' }).tap();
    await expect(action).toHaveAttribute('aria-label', 'Water');
    await expect(action).toBeDisabled();
    await expect(page.locator('.action-touch__reason')).toHaveText(EMPTY);

    const w = await toScreen(page, WELL.x, WELL.z, 1.0);
    await page.touchscreen.tap(w.x, w.y);
    await expect(action).toHaveAttribute('aria-label', 'Fill the watering can (0/10)', { timeout: 20_000 });
    await action.tap();
    await expect(page.locator('.toast').filter({ hasText: 'Watering can filled (10/10).' })).toHaveCount(1);
    await expect(page.getByRole('button', { name: 'Water: 10 of 10 left' })).toBeVisible();
    await expect.poll(async () => (await well(page)).busy).toBe(false);

    const p = await toScreen(page, PLOT_0.x, PLOT_0.z, 0.2);
    await page.touchscreen.tap(p.x, p.y);
    await expect(action).toHaveAttribute('aria-label', 'Water', { timeout: 20_000 });
    await expect(action).toBeEnabled();
    await action.tap();
    await expect(page.getByRole('button', { name: 'Water: 9 of 10 left' })).toBeVisible();
    await expect.poll(() => readSavedJson(page, 'wateringCan.water')).toBe(9);
    expect(errors).toEqual([]);
  });
});
