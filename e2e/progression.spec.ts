import { expect, test } from '@playwright/test';
import { STAND, calmWeather, continueFromPreparedSave, enableDiagnostics, readSaved, readSavedJson, watchErrors } from './helpers';

test.skip(({ isMobile }) => isMobile, 'desktop progression flows');

test('main quest: claim the reward once from the tracker, and it is saved', async ({ page }) => {
  const errors = watchErrors(page);
  await continueFromPreparedSave(page, { ...STAND.barn, coins: 60, data: { quests: { mainIndex: 0, mainProgress: 3, side: [], sideDone: [], daily: { day: '', items: [] } } } });
  const tracker = page.getByLabel('Current quest');
  await expect(tracker).toContainText('A first harvest');
  await tracker.getByRole('button', { name: 'Claim reward' }).click();
  await expect(page.locator('.toast').filter({ hasText: 'Quest complete: A first harvest' })).toBeVisible();
  await expect(tracker).toContainText('Market day');
  await expect(tracker.getByRole('button', { name: 'Claim reward' })).toHaveCount(0);
  await expect.poll(() => readSavedJson(page, 'quests.mainIndex')).toBe(1);
  await expect.poll(() => readSaved(page, 'coins')).toBe(85);
  expect(errors).toEqual([]);
});

test('region gate: before opening it, the card previews the region from the real data', async ({ page }) => {
  const errors = watchErrors(page);
  await continueFromPreparedSave(page, { ...STAND.highlandGate, coins: 120 });
  await expect(page.locator('.action-touch')).toContainText('Gate to the Highland Plantation');
  const card = page.getByRole('region', { name: 'Region details' });
  await expect(card).toContainText('Highland Plantation');
  await expect(card).toContainText('Cool terraced slopes');
  await expect(card).toContainText('Crops: Strawberry, Tea, Coffee');
  await expect(card).toContainText('Gather: wood (Sumatran pine)');
  await expect(card.locator('li.is-missing')).toHaveText(['✗ Level 5 needed (you: 1)', '✗ 500 coins to open']);
  expect(errors).toEqual([]);
});

test('region gate: opens at level 5 for 500 coins and stays open after reload', async ({ page }) => {
  const errors = watchErrors(page);
  await continueFromPreparedSave(page, { ...STAND.highlandGate, coins: 800, data: { xp: 500, levelRewardsClaimed: 5 } });
  await expect(page.locator('.action-touch')).toContainText('Gate to the Highland Plantation');
  await expect(page.getByRole('region', { name: 'Region details' }).locator('li.is-ok')).toHaveCount(2);
  await page.keyboard.press('KeyE');
  const dialog = page.getByRole('dialog', { name: 'Highland Plantation' });
  await expect(dialog.locator('.reqs li.is-met')).toHaveCount(2);
  await dialog.getByRole('button', { name: 'Open the gate' }).click();
  await expect(page.locator('.toast').filter({ hasText: 'The gate to the Highland Plantation is open!' })).toBeVisible();
  await expect.poll(() => readSavedJson(page, 'regions')).toEqual(['tropical-lowland', 'highland-plantation']);
  await expect.poll(() => readSaved(page, 'coins')).toBe(300);
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.locator('.action-touch')).toContainText('Road to the Highland Plantation');
  await expect(page.getByRole('region', { name: 'Region details' })).toContainText('Open: walk on through');
  expect(errors).toEqual([]);
});

test('workers: hire, assign, and they harvest while the game is closed', async ({ page }) => {
  const errors = watchErrors(page);
  await continueFromPreparedSave(page, { ...STAND.workerHut, coins: 500, data: { xp: 150, levelRewardsClaimed: 3 } });
  // Plant the first four lowland plots through the save, starting now.
  await page.getByRole('button', { name: /^Menu/ }).click();
  await page.getByRole('button', { name: 'Save and return to title' }).click();
  const now = await page.evaluate(() => Date.now());
  await page.evaluate(
    async ({ plantedAt, count }) => {
      const fnv = (t: string): string => {
        let h = 0x811c9dc5;
        for (let i = 0; i < t.length; i++) {
          h ^= t.charCodeAt(i);
          h = Math.imul(h, 0x01000193);
        }
        return (h >>> 0).toString(16).padStart(8, '0');
      };
      const db = await new Promise<IDBDatabase>((res) => {
        const r = indexedDB.open('kebun-nusantara');
        r.onsuccess = () => res(r.result);
      });
      const rec = await new Promise<{ data: { plots: Array<{ id: string; state: unknown }> }; checksum: string }>((res) => {
        const g = db.transaction('saves').objectStore('saves').get('main');
        g.onsuccess = () => res(g.result);
      });
      rec.data.plots = rec.data.plots.map((p, i) => (i < count ? { ...p, state: { kind: 'planted', cropId: 'corn', plantedAt, wateredAt: null, fertilized: false } } : p));
      rec.checksum = fnv(JSON.stringify(rec.data));
      await new Promise<void>((res) => {
        const tx = db.transaction('saves', 'readwrite');
        tx.objectStore('saves').put(rec);
        tx.oncomplete = () => res();
      });
      db.close();
    },
    { plantedAt: now, count: 4 },
  );
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.locator('.action-touch')).toContainText('Visit the worker hut');
  await page.keyboard.press('KeyE');
  const dialog = page.getByRole('dialog', { name: 'Worker hut' });
  await dialog.getByRole('button', { name: 'Hire a field worker' }).click();
  await expect(page.locator('.toast').filter({ hasText: 'joined your farm' })).toBeVisible();
  await dialog.getByLabel('Job for Pak Joko').selectOption('tropical-lowland');
  await expect.poll(() => readSavedJson(page, 'workers.list.0.assignment')).toBe('tropical-lowland');
  await page.keyboard.press('Escape');

  // Close the game for ten minutes.
  await page.getByRole('button', { name: /^Menu/ }).click();
  await page.getByRole('button', { name: 'Save and return to title' }).click();
  await page.clock.setSystemTime(new Date(now + 10 * 60_000));
  await page.reload();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.locator('.toast').filter({ hasText: 'Your workers' })).toContainText('harvested');
  await expect.poll(() => readSaved(page, 'warehouseItems')).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('villager side quest: accept from Mbok Ijah and hand over the tomatoes once', async ({ page }) => {
  const errors = watchErrors(page);
  // v1.6: Mbok Ijah keeps her warung from early morning until the evening; on a dry morning
  // nobody is sheltering on her bench in front of the farmer.
  await enableDiagnostics(page);
  await continueFromPreparedSave(page, { ...STAND.mbokIjah, coins: 60, items: [{ itemId: 'tomato', quantity: 8 }], hour: 9 });
  await calmWeather(page);
  await expect(page.locator('.action-touch')).toContainText('Talk to Mbok Ijah');
  await page.keyboard.press('KeyE');
  const dialog = page.getByRole('dialog', { name: 'Mbok Ijah' });
  await dialog.getByRole('button', { name: 'Accept' }).click();
  await dialog.locator('.quest.is-ready').getByRole('button', { name: 'Claim' }).click();
  await expect(page.locator('.toast').filter({ hasText: 'Tomatoes for the warung complete' })).toBeVisible();
  await expect.poll(() => readSavedJson(page, 'quests.sideDone')).toEqual(['side-ijah-tomato']);
  await expect(dialog.getByRole('button', { name: 'Claim' })).toHaveCount(0);
  await expect.poll(() => readSaved(page, 'coins')).toBe(100);
  expect(errors).toEqual([]);
});

test('exploration: discover the old shrine once and find rare seeds', async ({ page }) => {
  const errors = watchErrors(page);
  await continueFromPreparedSave(page, { ...STAND.shrine, items: [] });
  await expect(page.locator('.action-touch')).toContainText('Look around');
  await page.keyboard.press('KeyE');
  await expect(page.locator('.toast').filter({ hasText: 'Discovered: Old banyan shrine' })).toBeVisible();
  await expect(page.locator('.action-touch')).toContainText('Old banyan shrine');
  await page.keyboard.press('KeyB');
  await expect(page.getByRole('complementary', { name: 'Backpack' }).locator('.item', { hasText: 'Honey Pineapple seeds' })).toContainText('4');
  await expect.poll(() => readSavedJson(page, 'exploration.discovered')).toEqual(['old-shrine']);
  expect(errors).toEqual([]);
});
