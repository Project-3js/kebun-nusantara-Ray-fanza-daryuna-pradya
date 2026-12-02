import { expect, test, type Page } from '@playwright/test';
import { advanceGameTime, continueFromPreparedSave, enableDiagnostics, readSavedJson, watchErrors } from './helpers';

/** At the foot of the farmhouse stairs, facing the door. */
const AT_DOOR = { x: -13, z: -3.4, facing: Math.PI };
const MORNING = /^0[6-7]:\d\d/;
const DAY_MS = 24 * 60_000;

/** Moves the farm’s time (no offset yet in these saves) to 22:00 through the game clock. */
async function goToEvening(page: Page): Promise<void> {
  const now = await page.evaluate(() => Date.now());
  const into = now % DAY_MS;
  const target = 22 * 60_000;
  await advanceGameTime(page, (target - into + DAY_MS) % DAY_MS || DAY_MS);
}

async function gameTimeLabel(page: Page): Promise<string> {
  return (await page.locator('.env-pill__time').innerText()).trim();
}

test.describe('desktop: sleeping', () => {
  test.skip(({ isMobile }) => isMobile, 'keyboard flow');

  test('go to bed, cancel, then sleep until 06:00; control returns and the morning is saved', async ({ page }) => {
    const errors = watchErrors(page);
    await enableDiagnostics(page);
    await continueFromPreparedSave(page, { ...AT_DOOR, items: [] });
    await goToEvening(page);
    await expect(page.locator('.prompt')).toContainText('Go to bed');
    const offsetBefore = (await readSavedJson(page, 'clockOffsetMs')) as number;

    // Cancelling changes nothing.
    await page.keyboard.press('KeyE');
    const dialog = page.getByRole('dialog', { name: 'Sleep until morning?' });
    await expect(dialog).toContainText('You’ll wake at 06:00');
    await dialog.getByRole('button', { name: 'Stay up' }).click();
    await expect(dialog).toBeHidden();
    await expect.poll(() => readSavedJson(page, 'clockOffsetMs')).toBe(offsetBefore);

    // Sleeping moves the farm’s time to 06:00.
    await page.keyboard.press('KeyE');
    await dialog.getByRole('button', { name: 'Sleep' }).click();
    const wake = page.getByRole('button', { name: /Good morning/ });
    await expect(wake).toBeVisible();
    await expect(wake).toContainText('06:00');
    await expect.poll(() => readSavedJson(page, 'clockOffsetMs')).toBeGreaterThan(offsetBefore);
    await wake.click();
    await expect(wake).toHaveCount(0);
    expect(await gameTimeLabel(page)).toMatch(MORNING);

    // Control is back: gameplay keys work.
    await page.keyboard.press('KeyB');
    await expect(page.getByRole('complementary', { name: 'Backpack' })).toBeVisible();

    // Right after waking it is too early for bed again: no repeated sleeping.
    await page.keyboard.press('KeyB');
    await expect(page.locator('.prompt')).toContainText('Too early for bed');

    // The farm’s later time survives a reload.
    const offset = (await readSavedJson(page, 'clockOffsetMs')) as number;
    await page.reload();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('toolbar', { name: 'Tools' })).toBeVisible();
    expect(await gameTimeLabel(page)).toMatch(MORNING);
    expect(await readSavedJson(page, 'clockOffsetMs')).toBeGreaterThanOrEqual(offset);
    expect(errors).toEqual([]);
  });
});

test.describe('phone: sleeping by touch', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch flow');

  test('tap the door, confirm Sleep, and tap through the morning screen', async ({ page }) => {
    const errors = watchErrors(page);
    await enableDiagnostics(page);
    await continueFromPreparedSave(page, { ...AT_DOOR, items: [] });
    await goToEvening(page);
    await page.locator('.action-button').tap();
    const dialog = page.getByRole('dialog', { name: 'Sleep until morning?' });
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'Sleep' }).tap();
    const wake = page.getByRole('button', { name: /Good morning/ });
    await expect(wake).toContainText('06:00');
    await wake.tap();
    await expect(wake).toHaveCount(0);
    expect(await gameTimeLabel(page)).toMatch(MORNING);
    await expect.poll(() => readSavedJson(page, 'clockOffsetMs')).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });
});
