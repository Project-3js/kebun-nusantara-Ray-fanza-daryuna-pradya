import { expect, test, type Page } from '@playwright/test';
import { continueFromPreparedSave, readSavedJson, watchErrors } from './helpers';

/** South of woodlot-1 (a sengon at -20, -35), facing it. */
const AT_SENGON = { x: -20, z: -36.3, facing: 0 };
/** South of the protected village banyan (19, -35). */
const AT_BANYAN = { x: 19, z: -37.0, facing: 0 };

async function camera(page: Page): Promise<{ yaw: number; pitch: number; zoom: number }> {
  return page.evaluate(() => (window as unknown as { __kebunDebug: { camera(): { yaw: number; pitch: number; zoom: number } } }).__kebunDebug.camera());
}

test.describe('desktop: tree cutting', () => {
  test.skip(({ isMobile }) => isMobile, 'keyboard flow');

  test('chop a sengon down with the axe, get wood, and the stump stays after reload', async ({ page }) => {
    const errors = watchErrors(page);
    await continueFromPreparedSave(page, { ...AT_SENGON, items: [] });
    const prompt = page.locator('.prompt');
    await expect(prompt).toContainText('Chop sengon (0/3)');
    for (const done of [1, 2]) {
      await page.keyboard.press('KeyE');
      await expect(prompt).toContainText(`Chop sengon (${done}/3)`);
    }
    await expect.poll(() => readSavedJson(page, 'nature.trees.woodlot-1.hits')).toBe(2);
    await page.keyboard.press('KeyE');
    await expect(page.locator('.toast').filter({ hasText: 'Timber! You got 3 wood.' })).toBeVisible();
    await expect(prompt).toContainText('Sengon stump');
    await expect(page.getByRole('toolbar', { name: 'Tools' }).getByRole('button', { name: 'Axe' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: /^Backpack/ }).click();
    await expect(page.getByRole('complementary', { name: 'Backpack' }).locator('.item', { hasText: 'Wood' })).toContainText('3');
    await expect.poll(() => readSavedJson(page, 'nature.trees.woodlot-1.felledAt')).not.toBeNull();

    await page.reload();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('toolbar', { name: 'Tools' })).toBeVisible();
    await expect(prompt).toContainText('Sengon stump');
    expect(errors).toEqual([]);
  });

  test('a protected banyan cannot be cut', async ({ page }) => {
    const errors = watchErrors(page);
    await continueFromPreparedSave(page, { ...AT_BANYAN, items: [] });
    const prompt = page.locator('.prompt');
    await expect(prompt).toContainText('Banyan (protected)');
    await expect(prompt).toContainText('never cut');
    await page.keyboard.press('KeyE');
    await expect(page.locator('.toast').filter({ hasText: 'never cut' })).toBeVisible();
    await expect.poll(() => readSavedJson(page, 'nature.trees')).toEqual({});
    expect(errors).toEqual([]);
  });
});

test.describe('phone: tree cutting by touch', () => {
  test.skip(({ isMobile }) => !isMobile, 'touch flow');

  test('pick the axe from the toolbar and chop with the action button; the camera stays still', async ({ page }) => {
    const errors = watchErrors(page);
    await page.addInitScript(() => window.localStorage.setItem('kebun-debug', '1'));
    await continueFromPreparedSave(page, { x: -8, z: -36.3, facing: 0, items: [] });
    const axe = page.getByRole('toolbar', { name: 'Tools' }).getByRole('button', { name: 'Axe' });
    const before = await camera(page);
    await axe.tap();
    await expect(axe).toHaveAttribute('aria-pressed', 'true');
    const after = await camera(page);
    expect(after.yaw).toBeCloseTo(before.yaw, 4);
    expect(after.pitch).toBeCloseTo(before.pitch, 4);
    const action = page.locator('.action-button');
    for (const done of [1, 2]) {
      await action.tap();
      await expect.poll(() => readSavedJson(page, 'nature.trees.woodlot-3.hits')).toBe(done);
    }
    await action.tap();
    await expect(page.locator('.toast').filter({ hasText: 'Timber!' })).toBeVisible();
    await expect.poll(() => readSavedJson(page, 'nature.trees.woodlot-3.felledAt')).not.toBeNull();
    expect(errors).toEqual([]);
  });
});
