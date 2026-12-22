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

  test('hold E to chop: release keeps progress, holding again resumes, the sengon falls once; the stump stays after reload', async ({ page }) => {
    const errors = watchErrors(page);
    await continueFromPreparedSave(page, { ...AT_SENGON, items: [] });
    const prompt = page.locator('.action-touch');
    await expect(prompt).toContainText('Hold to chop sengon (0/3)');
    await expect(prompt.locator('kbd')).toHaveText('Hold E');

    // A quick press doesn't chop; it explains how.
    await page.keyboard.press('KeyE');
    await expect(page.locator('.toast').filter({ hasText: 'Hold E' })).toBeVisible();
    expect(await readSavedJson(page, 'nature.trees.woodlot-1')).toBeUndefined();

    // Hold until the first hit lands, then let go.
    await page.keyboard.down('KeyE');
    await expect.poll(() => readSavedJson(page, 'nature.trees.woodlot-1.hits'), { intervals: [50] }).toBeGreaterThanOrEqual(1);
    await page.keyboard.up('KeyE');
    const kept = (await readSavedJson(page, 'nature.trees.woodlot-1.hits')) as number;
    expect(kept).toBeLessThan(3);
    // Released: nothing more happens, and the progress is kept.
    await page.waitForTimeout(1500);
    expect(await readSavedJson(page, 'nature.trees.woodlot-1.hits')).toBe(kept);
    await expect(prompt).toContainText(`Hold to chop sengon (${kept}/3)`);

    // Holding again resumes from there and fells the tree exactly once.
    await page.keyboard.down('KeyE');
    await expect(page.locator('.toast').filter({ hasText: 'Timber! You got 3 wood.' })).toBeVisible();
    await page.waitForTimeout(1000);
    await page.keyboard.up('KeyE');
    await expect(page.locator('.toast').filter({ hasText: 'Timber!' })).toHaveCount(1);
    await expect(prompt).toContainText('Sengon stump');
    await expect(page.getByRole('toolbar', { name: 'Tools' }).getByRole('button', { name: 'Axe' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: /^Backpack/ }).click();
    await expect(page.getByRole('complementary', { name: 'Backpack' }).locator('.item', { hasText: 'Wood' })).toContainText('3');
    await expect.poll(() => readSavedJson(page, 'nature.trees.woodlot-1.felledAt')).not.toBeNull();
    expect(await readSavedJson(page, 'nature.trees.woodlot-1.logs')).toBe(0);

    await page.reload();
    await page.getByRole('button', { name: 'Continue' }).click();
    await expect(page.getByRole('toolbar', { name: 'Tools' })).toBeVisible();
    await expect(prompt).toContainText('Sengon stump');
    expect(errors).toEqual([]);
  });

  test('the mouse can hold the action button to chop, and walking away stops it', async ({ page }) => {
    const errors = watchErrors(page);
    await continueFromPreparedSave(page, { ...AT_SENGON, items: [] });
    const press = page.locator('.action-button');
    await expect(press).toBeVisible();
    const box = (await press.boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    await expect.poll(() => readSavedJson(page, 'nature.trees.woodlot-1.hits'), { intervals: [50] }).toBeGreaterThanOrEqual(1);
    // Walking (S, away from the tree) stops chopping even with the button still down.
    await page.keyboard.down('KeyS');
    await page.waitForTimeout(600);
    await page.keyboard.up('KeyS');
    const after = await readSavedJson(page, 'nature.trees.woodlot-1.hits');
    await page.waitForTimeout(1500);
    expect(await readSavedJson(page, 'nature.trees.woodlot-1.hits')).toBe(after);
    await page.mouse.up();
    expect(after).toBeLessThan(3);
    expect(errors).toEqual([]);
  });

  test('a protected banyan cannot be cut', async ({ page }) => {
    const errors = watchErrors(page);
    await continueFromPreparedSave(page, { ...AT_BANYAN, items: [] });
    const prompt = page.locator('.action-touch');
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

  test('press and hold the action button to chop; releasing stops; the camera stays still', async ({ page }) => {
    const errors = watchErrors(page);
    await page.addInitScript(() => window.localStorage.setItem('kebun-debug', '1'));
    await continueFromPreparedSave(page, { x: -8, z: -36.3, facing: 0, items: [] });
    const action = page.locator('.action-button');
    await expect(action).toHaveAttribute('aria-label', 'Hold to chop sengon (0/3)');
    await expect(page.locator('.chop-ring')).toBeVisible();
    const before = await camera(page);
    const box = (await action.boundingBox())!;
    const point = { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
    const cdp = await page.context().newCDPSession(page);

    // Hold with one finger until the first hit, then lift it.
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await expect.poll(() => readSavedJson(page, 'nature.trees.woodlot-3.hits'), { intervals: [50] }).toBeGreaterThanOrEqual(1);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    const kept = (await readSavedJson(page, 'nature.trees.woodlot-3.hits')) as number;
    await page.waitForTimeout(1500);
    expect(await readSavedJson(page, 'nature.trees.woodlot-3.hits')).toBe(kept);

    // Hold again until the tree falls.
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await expect(page.locator('.toast').filter({ hasText: 'Timber!' })).toBeVisible();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
    await expect.poll(() => readSavedJson(page, 'nature.trees.woodlot-3.felledAt')).not.toBeNull();
    await expect(page.locator('.toast').filter({ hasText: 'Timber!' })).toHaveCount(1);
    await expect(page.getByRole('toolbar', { name: 'Tools' }).getByRole('button', { name: 'Axe' })).toHaveAttribute('aria-pressed', 'true');

    // Holding the button never turned the camera.
    const after = await camera(page);
    expect(after.yaw).toBeCloseTo(before.yaw, 4);
    expect(after.pitch).toBeCloseTo(before.pitch, 4);
    expect(errors).toEqual([]);
  });
});
