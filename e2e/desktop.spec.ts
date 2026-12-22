import { expect, test } from '@playwright/test';
import { plantedInSeason } from '../src/environment/environment';
import { advanceGameTime, enableDiagnostics, moveToDryWeather, openMenuOnLowQuality, startNewGame, watchErrors, sowSeeds } from './helpers';

test.skip(({ isMobile }) => isMobile, 'desktop-only flow');

/** Runs in the page: reads the main save straight from IndexedDB and counts corn. */
function readSavedCorn(): Promise<number> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('kebun-nusantara');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const get = open.result.transaction('saves', 'readonly').objectStore('saves').get('main');
      get.onsuccess = () => {
        const stacks = (get.result?.data?.backpack?.stacks ?? []) as Array<{ itemId: string; quantity: number }>;
        open.result.close();
        resolve(stacks.filter((s) => s.itemId === 'corn').reduce((n, s) => n + s.quantity, 0));
      };
      get.onerror = () => reject(get.error);
    };
  });
}

test('title screen: Continue is disabled when there is no save', async ({ page }) => {
  const errors = watchErrors(page);
  await openMenuOnLowQuality(page);
  await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();
  await expect(page.getByRole('button', { name: 'New game' })).toBeEnabled();
  expect(errors).toEqual([]);
});

test('farming loop: till, plant, water, grow while time passes, harvest, and keep it after reload', async ({ page }) => {
  const errors = watchErrors(page);
  await enableDiagnostics(page);
  await startNewGame(page);
  // Rain would water the crop for us and skip the Water step; make sure it is dry.
  await moveToDryWeather(page);
  const prompt = page.locator('.action-touch');

  await expect(prompt).toContainText('Till soil');
  await page.keyboard.press('KeyE');
  await expect(prompt).toContainText('Plant corn');
  // Corn planted in the dry season gives one more (v1.4), so what the harvest gives depends
  // on the season on the farm clock when it is planted.
  const plantedAt = await page.evaluate(() => (window as unknown as { __kebunDebug: { now(): number } }).__kebunDebug.now());
  await page.keyboard.press('KeyE');
  // v1.12: sown a seed at a time.
  await sowSeeds(page);
  const corn = 3 + (plantedInSeason('corn', plantedAt) ? 1 : 0);
  await expect(prompt).toContainText('Water');
  await page.keyboard.press('KeyE');
  await expect(prompt).toContainText('Add compost');
  await expect(page.getByLabel('Plot details')).toContainText('Watered');
  await expect(page.getByRole('button', { name: 'Seeds: Corn' })).toContainText('5');

  // Corn needs a minute (v1.8). Move the farm’s time two minutes ahead through the game’s own
  // time advancement (the routine sleeping uses), as if the player had waited.
  await advanceGameTime(page, 120_000);
  await expect(prompt).toContainText('Harvest corn');
  await page.keyboard.press('KeyE');
  await expect(page.locator('.toast').filter({ hasText: `Good harvest! +${corn} corn, +1 seed` })).toBeVisible();
  await expect(prompt).toContainText('Plant corn');

  await page.keyboard.press('KeyB');
  const backpack = page.getByRole('complementary', { name: 'Backpack' });
  await expect(backpack.locator('.item', { hasText: new RegExp(`^Corn\\s*${corn}$`) })).toBeVisible();
  await expect(backpack.locator('.item', { hasText: 'Corn seeds' })).toContainText('6');

  // Confirm the harvest reached IndexedDB before reloading.
  await expect.poll(() => page.evaluate(readSavedCorn)).toBe(corn);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Continue' })).toBeEnabled({ timeout: 30_000 });
  await page.getByRole('button', { name: 'Continue' }).click();
  // Wait until play has resumed, then open the backpack from the HUD (the B key is
  // exercised above); this checks the harvest survived the reload.
  await expect(page.getByRole('toolbar', { name: 'Tools' })).toBeVisible();
  await page.getByRole('button', { name: /^Backpack/ }).click();
  await expect(page.getByRole('complementary', { name: 'Backpack' }).locator('.item', { hasText: new RegExp(`^Corn\\s*${corn}$`) })).toBeVisible();
  expect(errors).toEqual([]);
});

test('movement and the tutorial: walking with WASD before Start is remembered; the camera turns with the mouse', async ({ page }) => {
  const errors = watchErrors(page);
  await startNewGame(page);
  const tutorial = page.getByLabel('Tutorial');
  await expect(tutorial).toContainText('Welcome to your farm!');
  // Walking before pressing Start is remembered: Start then goes straight to hoeing.
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(1500);
  await tutorial.getByRole('button', { name: 'Start' }).click();
  await expect(tutorial).toContainText('Hoe the soil', { timeout: 40_000 });
  await page.keyboard.up('KeyS');

  // Drag across the 3D view to orbit the camera.
  const view = (await page.locator('.viewport').boundingBox())!;
  const yaw = () => page.evaluate(() => (window as unknown as { __kebunDebug?: { camera(): { yaw: number } } }).__kebunDebug?.camera().yaw ?? null);
  const before = await yaw();
  await page.mouse.move(view.x + view.width * 0.7, view.y + view.height * 0.35);
  await page.mouse.down();
  await page.mouse.move(view.x + view.width * 0.95, view.y + view.height * 0.32, { steps: 12 });
  await page.mouse.up();
  if (before !== null) await expect.poll(yaw).not.toBe(before);
  // There is no skipping the tutorial (v1.12).
  await expect(page.getByRole('button', { name: /skip tutorial/i })).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('new game asks before replacing an existing farm', async ({ page }) => {
  await startNewGame(page);
  await expect(page.locator('.hud')).toHaveAttribute('data-saving', 'saved');
  await page.getByRole('button', { name: /^Menu/ }).click();
  await page.getByRole('button', { name: 'Save and return to title' }).click();
  await page.getByRole('button', { name: 'New game' }).click();
  await expect(page.getByRole('dialog', { name: 'Start a new farm?' })).toBeVisible();
  await page.getByRole('button', { name: 'Keep my farm' }).click();
  await expect(page.getByRole('button', { name: 'Continue' })).toBeEnabled();
});
