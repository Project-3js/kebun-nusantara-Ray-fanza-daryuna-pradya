import { expect, test } from '@playwright/test';
import { continueFromPreparedSave, enableDiagnostics, readSavedJson, watchErrors } from './helpers';

/** South of meadow-1 (alang-alang at -12, -21), facing it. */
const AT_ALANG = { x: -12, z: -22.3, facing: 0 };

test.describe('desktop: weed clearing', () => {
  test.skip(({ isMobile }) => isMobile, 'keyboard flow');

  test('clear alang-alang with the sickle, get fiber, and it stays cleared after reload', async ({ page }) => {
    const errors = watchErrors(page);
    await continueFromPreparedSave(page, { ...AT_ALANG, items: [] });
    const prompt = page.locator('.action-touch');
    await expect(prompt).toContainText('Clear alang-alang');
    await page.keyboard.press('KeyE');
    await expect(page.locator('.toast').filter({ hasText: 'Cleared the alang-alang. You got 2 fiber.' })).toBeVisible();
    await expect(page.getByRole('toolbar', { name: 'Tools' }).getByRole('button', { name: 'Sickle' })).toHaveAttribute('aria-pressed', 'true');
    await expect.poll(() => readSavedJson(page, 'nature.weeds.meadow-1.clearedAt')).toBeGreaterThan(0);
    await page.getByRole('button', { name: /^Backpack/ }).click();
    await expect(page.getByRole('complementary', { name: 'Backpack' }).locator('.item', { hasText: 'Fiber' })).toContainText('2');
    // Clearing again is impossible: the patch is gone, so no clearing prompt is offered.
    await expect(page.locator('.action-touch').filter({ hasText: 'Clear alang-alang' })).toHaveCount(0);

    await page.reload();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('toolbar', { name: 'Tools' })).toBeVisible();
    await expect(page.locator('.action-touch').filter({ hasText: 'Clear alang-alang' })).toHaveCount(0);
    await expect.poll(() => readSavedJson(page, 'nature.weeds.meadow-1.clearedAt')).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });
});

test.describe('phone: weed clearing by touch', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch flow');

  test('pick the sickle and clear with the action button; the camera stays still', async ({ page }) => {
    const errors = watchErrors(page);
    await enableDiagnostics(page);
    await continueFromPreparedSave(page, { ...AT_ALANG, items: [] });
    const camera = () => page.evaluate(() => (window as unknown as { __kebunDebug: { camera(): { yaw: number; pitch: number } } }).__kebunDebug.camera());
    const sickle = page.getByRole('toolbar', { name: 'Tools' }).getByRole('button', { name: 'Sickle' });
    const before = await camera();
    await sickle.tap();
    await expect(sickle).toHaveAttribute('aria-pressed', 'true');
    const after = await camera();
    expect(after.yaw).toBeCloseTo(before.yaw, 4);
    expect(after.pitch).toBeCloseTo(before.pitch, 4);
    await page.locator('.action-button').tap();
    await expect(page.locator('.toast').filter({ hasText: 'Cleared the alang-alang' })).toBeVisible();
    await expect.poll(() => readSavedJson(page, 'nature.weeds.meadow-1.clearedAt')).toBeGreaterThan(0);
    expect(errors).toEqual([]);
  });
});
